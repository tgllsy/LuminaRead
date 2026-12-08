import {
  computeActiveSentence,
  isNonSpokenMarkerParagraph,
  computeSentenceProgress,
  resolveSentenceVoice,
  cleanTtsSpokenText,
} from '../helpers'
import { useTtsStore } from '../../../stores/ttsStore'
import { stopAllRegisteredDeckAudios } from './gaplessAudioDeck'

export interface PlaybackDispatchParams {
  sessionId: number
  getSessionId: () => number
  text: string
  idx: number
  currentParas: string[]
  voiceToUse: string
  baseVoice?: string
  initialSeekSec: number
  ttsRate: number
  fetchNeuralAudio: (text: string, voice: string) => Promise<{ blobUrl: string; durationMs: number; cacheHit: boolean }>
  prefetchParagraph: (text: string, voice: string) => void
  getOrCreateAudio: () => HTMLAudioElement
  setDurationSec: (dur: number) => void
  setCurrentTimeSec: (cur: number) => void
  setActiveSentenceSnippet: (snip: string) => void
  setTtsLoading: (loading: boolean) => void
  persistCheckpoint: (idx: number, snip: string, cur: number, total: number, voice: string, rate: number) => void
  lastCheckpointWriteRef: React.MutableRefObject<number>
  onNextParagraph: () => void
  onPlaybackError: () => void
  preloadStandbyDeck?: (url: string, rate: number) => void
}

function speakWebSpeechFallback(
  rawText: string,
  ttsRate: number,
  sessionId: number,
  getSessionId: () => number,
  onProgress: (snip: string) => void,
  onDone: () => void,
  onFail: () => void
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onFail()
    return
  }
  const text = cleanTtsSpokenText(rawText)
  if (!text) {
    onDone()
    return
  }
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = Math.max(0.5, Math.min(2.0, ttsRate))
    u.lang = /[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US'
    u.onboundary = (e) => {
      if (sessionId !== getSessionId()) return
      const ratio = Math.min(1, Math.max(0, (e.charIndex || 0) / Math.max(1, text.length)))
      onProgress(computeActiveSentence(rawText, ratio))
    }
    u.onend = () => { if (sessionId === getSessionId()) onDone() }
    u.onerror = () => { if (sessionId === getSessionId()) onFail() }
    window.speechSynthesis.speak(u)
  } catch {
    onFail()
  }
}

function bindAudioEvents(audio: HTMLAudioElement, p: PlaybackDispatchParams, estDur: number): void {
  let rafId: number | null = null
  let lastProgressTick = 0
  const stopRaf = () => { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null } }

  const tickKtv = (now: number) => {
    if (p.sessionId !== p.getSessionId() || audio.paused || audio.ended) { stopRaf(); return }
    if (now - lastProgressTick >= 66 && Number.isFinite(audio.duration) && audio.duration > 0) {
      lastProgressTick = now
      const ratio = Math.min(1, Math.max(0, (audio.currentTime || 0) / audio.duration))
      const { activeSentence, sentenceProgress } = computeSentenceProgress(p.text, ratio)
      const store = useTtsStore.getState()
      if (store.activeSentence !== activeSentence) store.setActiveSentence(activeSentence)
      if (Math.abs(store.sentenceProgress - sentenceProgress) >= 0.015) store.setSentenceProgress(sentenceProgress)
    }
    rafId = requestAnimationFrame(tickKtv)
  }

  const flushCheckpoint = () => {
    if (p.sessionId !== p.getSessionId()) return
    const cur = audio.currentTime || 0
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : estDur
    const snip = computeActiveSentence(p.text, Math.min(1, Math.max(0, cur / Math.max(0.1, dur))))
    p.lastCheckpointWriteRef.current = Date.now()
    p.persistCheckpoint(p.idx, snip, cur, p.currentParas.length, p.voiceToUse, p.ttsRate)
  }

  const syncMediaSession = (playing: boolean) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      const st = useTtsStore.getState()
      navigator.mediaSession.metadata = new MediaMetadata({
        title: st.audioStatus.chapterTitle || `第 ${p.idx + 1} 段`,
        artist: st.audioStatus.bookTitle || st.checkpoint?.bookTitle || '阅境伴读',
        album: 'LuminaRead',
      })
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
      navigator.mediaSession.setActionHandler('play', () => {
        if (p.sessionId === p.getSessionId()) { stopAllRegisteredDeckAudios(audio); audio.play().catch(() => {}) }
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        if (p.sessionId === p.getSessionId()) { audio.pause(); flushCheckpoint() }
      })
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        if (p.sessionId === p.getSessionId()) p.onNextParagraph()
      })
    } catch {}
  }

  audio.onplay = () => {
    if (p.sessionId !== p.getSessionId()) return
    syncMediaSession(true)
    stopRaf()
    rafId = requestAnimationFrame(tickKtv)
  }
  audio.onpause = () => { stopRaf(); syncMediaSession(false); flushCheckpoint() }
  audio.onloadedmetadata = () => {
    if (p.sessionId !== p.getSessionId() || !Number.isFinite(audio.duration) || audio.duration <= 0) return
    p.setDurationSec(audio.duration)
    if (p.initialSeekSec > 0.5 && p.initialSeekSec < audio.duration - 0.5) audio.currentTime = p.initialSeekSec
    stopRaf()
    rafId = requestAnimationFrame(tickKtv)
  }
  audio.ontimeupdate = () => {
    if (p.sessionId !== p.getSessionId()) return
    const cur = audio.currentTime || 0
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : estDur
    const snip = computeActiveSentence(p.text, Math.min(1, Math.max(0, cur / Math.max(0.1, dur))))
    p.setCurrentTimeSec(cur)
    p.setDurationSec(dur)
    p.setActiveSentenceSnippet(snip)
    if (Date.now() - p.lastCheckpointWriteRef.current >= 2000) flushCheckpoint()
    if (!rafId && !audio.paused && !audio.ended) rafId = requestAnimationFrame(tickKtv)
  }
  audio.onended = () => { stopRaf(); if (p.sessionId === p.getSessionId()) p.onNextParagraph() }
  audio.onerror = () => {
    stopRaf()
    flushCheckpoint()
    if (p.sessionId !== p.getSessionId()) return
    p.setTtsLoading(false)
    speakWebSpeechFallback(p.text, p.ttsRate, p.sessionId, p.getSessionId, p.setActiveSentenceSnippet, p.onNextParagraph, p.onPlaybackError)
  }
}

export async function dispatchAudioPlayback(p: PlaybackDispatchParams): Promise<void> {
  try {
    const baseVoice = p.baseVoice || p.voiceToUse
    let prefetched = 0
    for (let i = p.idx + 1; i < p.currentParas.length && prefetched < 3; i++) {
      const ahead = p.currentParas[i]?.trim()
      if (!ahead || isNonSpokenMarkerParagraph(ahead)) continue
      const aheadVoice = resolveSentenceVoice(ahead, baseVoice)
      p.prefetchParagraph(ahead, aheadVoice)
      if (prefetched === 0 && p.preloadStandbyDeck) {
        p.fetchNeuralAudio(ahead, aheadVoice)
          .then((e) => { if (p.sessionId === p.getSessionId()) p.preloadStandbyDeck?.(e.blobUrl, p.ttsRate) })
          .catch(() => {})
      }
      prefetched += 1
    }

    let entry: { blobUrl: string; durationMs: number; cacheHit: boolean }
    try {
      entry = await p.fetchNeuralAudio(p.text, p.voiceToUse)
    } catch {
      if (p.sessionId !== p.getSessionId()) return
      await new Promise((r) => setTimeout(r, 250))
      if (p.sessionId !== p.getSessionId()) return
      entry = await p.fetchNeuralAudio(p.text, p.voiceToUse)
    }
    if (p.sessionId !== p.getSessionId()) return

    p.setTtsLoading(false)
    const audio = p.getOrCreateAudio()
    audio.preload = 'auto'
    if (audio.src !== entry.blobUrl) audio.src = entry.blobUrl
    audio.playbackRate = p.ttsRate
    audio.setAttribute('playsinline', 'true')
    if ('preservesPitch' in audio) (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true

    const estDur = Math.max(0.5, entry.durationMs / 1000)
    p.setDurationSec(estDur)
    bindAudioEvents(audio, p, estDur)

    if (p.sessionId !== p.getSessionId()) { audio.pause(); audio.removeAttribute('src'); audio.load(); return }
    if (audio.paused) {
      stopAllRegisteredDeckAudios(audio)
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel() } catch {}
      }
      await audio.play()
    }
  } catch (err: unknown) {
    if (p.sessionId !== p.getSessionId()) return
    const e = err as { name?: string; message?: string } | null
    if (e?.name === 'AbortError' || e?.message?.includes?.('interrupted')) return
    p.setTtsLoading(false)
    if (e?.name === 'NotAllowedError') { p.onPlaybackError(); return }
    speakWebSpeechFallback(p.text, p.ttsRate, p.sessionId, p.getSessionId, p.setActiveSentenceSnippet, p.onNextParagraph, p.onPlaybackError)
  }
}
