import { useState, useRef, useEffect, useCallback } from 'react'
import type { AmbientAndTTSBarProps, NeuralVoiceOption, SleepTimerMode, TtsCheckpoint } from '../types'
import { DEFAULT_VOICES } from '../constants'
import { fetchVoicesApi, updateReadingProgress } from '../api/ttsApi'
import { createGaplessAudioDeckPool, stopAllRegisteredDeckAudios, type GaplessAudioDeckManager } from '../helpers/gaplessAudioDeck'
import { dispatchAudioPlayback } from '../helpers/ttsAudioSession'
import { useTtsSynthesis } from './useTtsSynthesis'
import {
  claimGlobalTtsSession,
  computeActiveSentence,
  isNonSpokenMarkerParagraph,
  loadBookTtsCheckpoint,
  loadGlobalTtsCheckpoint,
  loadTtsPreferences,
  resolveSentenceVoice,
  saveBookTtsCheckpoint,
  saveGlobalTtsCheckpoint,
  saveTtsPreferences,
} from '../helpers'
import { useTtsStore } from '../../../stores/ttsStore'

export function useTtsController(props: AmbientAndTTSBarProps) {
  const {
    isOpen, onAudioStatusChange, onCheckpointSaved, onSelectChapter,
    resumeRequestNonce = 0, togglePlayPauseNonce = 0, playParagraphRequest = null,
    bookId = '', bookTitle = '阅境在读书籍', bookAuthor = '阅境伴读', chapterTitle = '',
    coverUrl = '', coverColor = '#2b593f', paragraphs, chapterIndex = 0, hasNextChapter = true,
    activeParagraphIndex, onActiveParagraphChange, onNextChapter, getVisibleParagraphIndex, totalChapters = 1,
  } = props

  const initPrefs = useRef(loadTtsPreferences()).current
  const [voices, setVoices] = useState<NeuralVoiceOption[]>(DEFAULT_VOICES)
  const [selectedVoice, setSelectedVoiceState] = useState(initPrefs.voice || DEFAULT_VOICES[0].id)
  const [ttsRate, setTtsRateState] = useState(initPrefs.rate || 1.0)
  const [ttsPlaying, setTtsPlaying] = useState(false)
  const [ttsPaused, setTtsPaused] = useState(false)
  const [ttsLoading, setTtsLoading] = useState(false)
  const [currentTimeSec, setCurrentTimeSec] = useState(0)
  const [durationSec, setDurationSec] = useState(0)
  const [activeSentenceSnippet, setActiveSentenceSnippet] = useState('')
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off')
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0)

  const selectedVoiceRef = useRef(selectedVoice)
  const ttsRateRef = useRef(ttsRate)
  const sleepModeRef = useRef<SleepTimerMode>('off')
  const paragraphsRef = useRef(paragraphs)
  paragraphsRef.current = paragraphs
  const sessionRef = useRef(0)
  const autoAdvanceRef = useRef(false)
  const prevChapterRef = useRef(chapterIndex)
  const prevBookRef = useRef(bookId)
  const pendingResumeRef = useRef<{ bookId: string; chapterIndex: number; paragraphIndex: number; audioTimeSec: number } | null>(null)
  const lastCpWriteRef = useRef(0)
  const lastSyncRef = useRef(0)
  const { fetchNeuralAudio, prefetchParagraph, hasCachedAudio, abortInflight } = useTtsSynthesis()
  const deckRef = useRef<GaplessAudioDeckManager | null>(null)
  if (!deckRef.current && typeof window !== 'undefined') deckRef.current = createGaplessAudioDeckPool()

  const setSelectedVoice = useCallback((v: string) => {
    selectedVoiceRef.current = v
    setSelectedVoiceState(v)
    saveTtsPreferences(v, ttsRateRef.current)
  }, [])

  const setTtsRate = useCallback((r: number) => {
    ttsRateRef.current = r
    setTtsRateState(r)
    deckRef.current?.setPlaybackRate(r)
    saveTtsPreferences(selectedVoiceRef.current, r)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    let alive = true
    fetchVoicesApi().then((res) => { if (alive && res.voices?.length) setVoices(res.voices) }).catch(() => {})
    return () => { alive = false }
  }, [isOpen])

  const getOrCreateAudio = useCallback((): HTMLAudioElement => {
    if (!deckRef.current && typeof window !== 'undefined') deckRef.current = createGaplessAudioDeckPool()
    return deckRef.current ? deckRef.current.getActiveAudio() : new Audio()
  }, [])

  const abortAudio = useCallback(() => {
    abortInflight()
    deckRef.current?.resetAll()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel() } catch {}
    }
  }, [abortInflight])

  const stopTTS = useCallback(() => {
    sessionRef.current += 1
    autoAdvanceRef.current = false
    abortAudio()
    setTtsPlaying(false)
    setTtsPaused(false)
    setTtsLoading(false)
    setActiveSentenceSnippet('')
    useTtsStore.getState().setActiveSentence('')
    useTtsStore.getState().setSentenceProgress(0)
  }, [abortAudio])

  const persistCheckpoint = useCallback((idx: number, snippet: string, timeSec: number, totalParas: number, voice: string, rate: number) => {
    if (!bookId) return
    const cp: TtsCheckpoint = {
      bookId, bookTitle, bookAuthor, coverUrl, coverColor, chapterIndex, chapterTitle,
      paragraphIndex: idx, totalParagraphs: totalParas, audioTimeSec: timeSec,
      snippet, voice, rate, updatedAt: Date.now(),
    }
    saveGlobalTtsCheckpoint(cp)
    saveBookTtsCheckpoint(bookId, cp)
    onCheckpointSaved?.(cp)
  }, [bookId, bookTitle, bookAuthor, coverUrl, coverColor, chapterIndex, chapterTitle, onCheckpointSaved])

  const syncServerProgress = useCallback((idx: number, totalParas: number) => {
    if (!bookId || Date.now() - lastSyncRef.current < 8000) return
    lastSyncRef.current = Date.now()
    const pct = totalChapters > 0 ? Math.min(100, Math.round(((chapterIndex + (idx + 1) / Math.max(1, totalParas)) / totalChapters) * 100)) : 0
    updateReadingProgress(bookId, { chapter_index: chapterIndex, scroll_offset: 0, percentage: pct, reading_seconds_delta: 8 }).catch(() => {})
  }, [bookId, chapterIndex, totalChapters])

  const speakParagraphAtIndex = useCallback(async (startIdx: number, overrideVoice?: string, initialSeekSec = 0, isAutoAdvance = false) => {
    const paras = paragraphsRef.current
    if (paras.length === 0) return
    const sid = ++sessionRef.current
    stopAllRegisteredDeckAudios(getOrCreateAudio())
    if (!isAutoAdvance) abortAudio()

    let idx = Math.max(0, startIdx)
    while (idx < paras.length && isNonSpokenMarkerParagraph(paras[idx])) idx += 1
    if (idx >= paras.length) {
      if (sleepModeRef.current === 'chapter_end') {
        sleepModeRef.current = 'off'; setSleepMode('off'); setSleepRemainingSec(0)
      } else if (startIdx > 0 && hasNextChapter) {
        autoAdvanceRef.current = true
        onNextChapter()
        return
      }
      setTtsPlaying(false); setTtsPaused(false); setTtsLoading(false); onActiveParagraphChange(null)
      return
    }

    const text = paras[idx].trim()
    const baseVoice = overrideVoice || selectedVoiceRef.current
    const voiceToUse = resolveSentenceVoice(text, baseVoice)
    const initSnip = computeActiveSentence(text, 0)

    setTtsPlaying(true); setTtsPaused(false); setTtsLoading(!hasCachedAudio(text, voiceToUse))
    setCurrentTimeSec(initialSeekSec > 0 ? initialSeekSec : 0); setDurationSec(0)
    setActiveSentenceSnippet(initSnip)
    useTtsStore.getState().setActiveSentence(initSnip)
    useTtsStore.getState().setSentenceProgress(0)
    onActiveParagraphChange(idx)

    persistCheckpoint(idx, initSnip, Math.max(0, initialSeekSec), paras.length, voiceToUse, ttsRateRef.current)
    lastCpWriteRef.current = Date.now()
    syncServerProgress(idx, paras.length)
    claimGlobalTtsSession(bookId, stopTTS, getOrCreateAudio())

    await dispatchAudioPlayback({
      sessionId: sid, getSessionId: () => sessionRef.current, text, idx, currentParas: paras,
      voiceToUse, baseVoice, initialSeekSec, ttsRate: ttsRateRef.current,
      fetchNeuralAudio, prefetchParagraph, getOrCreateAudio,
      setDurationSec, setCurrentTimeSec,
      setActiveSentenceSnippet: (s) => { setActiveSentenceSnippet(s); useTtsStore.getState().setActiveSentence(s) },
      setTtsLoading, persistCheckpoint, lastCheckpointWriteRef: lastCpWriteRef,
      preloadStandbyDeck: (url, rate) => deckRef.current?.preloadStandby(url, rate),
      onNextParagraph: () => { deckRef.current?.swapAndPlay(); speakParagraphAtIndex(idx + 1, undefined, 0, true) },
      onPlaybackError: () => { setTtsPlaying(false); setTtsPaused(false); setTtsLoading(false); onActiveParagraphChange(null) },
    })
  }, [abortAudio, bookId, fetchNeuralAudio, getOrCreateAudio, hasCachedAudio, hasNextChapter, onActiveParagraphChange, onNextChapter, persistCheckpoint, prefetchParagraph, stopTTS, syncServerProgress])

  const togglePlayPause = useCallback(() => {
    const audio = getOrCreateAudio()
    if (ttsPlaying && !ttsPaused) {
      audio.pause()
      if (activeParagraphIndex !== null) {
        persistCheckpoint(activeParagraphIndex, activeSentenceSnippet, audio.currentTime || currentTimeSec, paragraphsRef.current.length, selectedVoiceRef.current, ttsRateRef.current)
      }
      setTtsPaused(true); setTtsPlaying(false); setTtsLoading(false)
      return
    }
    if (ttsPaused && audio.src) {
      audio.playbackRate = ttsRateRef.current
      audio.play().catch(() => {})
      setTtsPaused(false); setTtsPlaying(true)
      return
    }
    speakParagraphAtIndex(activeParagraphIndex ?? (getVisibleParagraphIndex ? getVisibleParagraphIndex() : 0))
  }, [activeParagraphIndex, activeSentenceSnippet, currentTimeSec, getOrCreateAudio, getVisibleParagraphIndex, persistCheckpoint, speakParagraphAtIndex, ttsPaused, ttsPlaying])

  const handleSelectSleepMode = useCallback((mode: SleepTimerMode) => {
    sleepModeRef.current = mode
    setSleepMode(mode)
    setSleepRemainingSec(mode === 'off' || mode === 'chapter_end' ? 0 : Number(mode) * 60)
  }, [])

  useEffect(() => {
    if (sleepRemainingSec <= 0) return
    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          sleepModeRef.current = 'off'; setSleepMode('off'); stopTTS(); onActiveParagraphChange(null)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [sleepRemainingSec > 0, stopTTS, onActiveParagraphChange])

  useEffect(() => {
    const active = ttsPlaying || ttsPaused || ttsLoading
    onAudioStatusChange?.({
      active, playing: ttsPlaying, paused: ttsPaused, loading: ttsLoading, ambientActive: false,
      bookId, bookTitle, chapterIndex, chapterTitle, paragraphIndex: activeParagraphIndex,
      totalParagraphs: paragraphs.length, snippet: activeSentenceSnippet,
    })
  }, [ttsPlaying, ttsPaused, ttsLoading, bookId, bookTitle, chapterIndex, chapterTitle, activeParagraphIndex, paragraphs.length, activeSentenceSnippet, onAudioStatusChange])

  const lastToggleRef = useRef(togglePlayPauseNonce)
  const lastPlayRef = useRef(playParagraphRequest?.nonce ?? 0)
  const lastResumeRef = useRef(resumeRequestNonce)

  useEffect(() => {
    if (togglePlayPauseNonce > lastToggleRef.current) { lastToggleRef.current = togglePlayPauseNonce; togglePlayPause() }
  }, [togglePlayPauseNonce, togglePlayPause])

  useEffect(() => {
    if (playParagraphRequest && playParagraphRequest.nonce > lastPlayRef.current) {
      lastPlayRef.current = playParagraphRequest.nonce
      if (playParagraphRequest.chapterIndex === chapterIndex && paragraphs.length > 0) speakParagraphAtIndex(playParagraphRequest.paragraphIndex)
      else { pendingResumeRef.current = { bookId, chapterIndex: playParagraphRequest.chapterIndex, paragraphIndex: playParagraphRequest.paragraphIndex, audioTimeSec: 0 }; onSelectChapter?.(playParagraphRequest.chapterIndex) }
    }
  }, [playParagraphRequest, bookId, chapterIndex, paragraphs.length, speakParagraphAtIndex, onSelectChapter])

  useEffect(() => {
    if (resumeRequestNonce > lastResumeRef.current && paragraphs.length > 0) {
      lastResumeRef.current = resumeRequestNonce
      const st = useTtsStore.getState()
      if (st.resumeTargetBookId !== bookId || Date.now() - st.resumeRequestTimestamp > 60000) return
      st.clearResumeRequest()
      const cp = loadBookTtsCheckpoint(bookId) || loadGlobalTtsCheckpoint()
      if (cp && (!cp.bookId || cp.bookId === bookId) && cp.chapterIndex === chapterIndex) speakParagraphAtIndex(cp.paragraphIndex, undefined, cp.audioTimeSec)
      else speakParagraphAtIndex(activeParagraphIndex ?? 0)
    }
  }, [resumeRequestNonce, bookId, chapterIndex, paragraphs.length, activeParagraphIndex, speakParagraphAtIndex])

  useEffect(() => {
    if (prevBookRef.current !== bookId) { prevBookRef.current = bookId; prevChapterRef.current = chapterIndex; stopTTS(); onActiveParagraphChange(null); return }
    if (paragraphs.length === 0) return
    const changed = prevChapterRef.current !== chapterIndex
    prevChapterRef.current = chapterIndex
    const pending = pendingResumeRef.current
    if (pending && pending.bookId === bookId && pending.chapterIndex === chapterIndex) { pendingResumeRef.current = null; speakParagraphAtIndex(pending.paragraphIndex, undefined, pending.audioTimeSec); return }
    if (autoAdvanceRef.current && changed) { autoAdvanceRef.current = false; speakParagraphAtIndex(0); return }
    if (changed && (ttsPlaying || ttsPaused)) { stopTTS(); onActiveParagraphChange(null) }
  }, [bookId, chapterIndex, paragraphs.length, speakParagraphAtIndex, stopTTS, onActiveParagraphChange, ttsPlaying, ttsPaused])

  const dismissed = useTtsStore((s) => s.listeningCapsuleDismissed)
  useEffect(() => { if (dismissed) { stopTTS(); onActiveParagraphChange(null) } }, [dismissed, stopTTS, onActiveParagraphChange])

  useEffect(() => () => { stopTTS(); deckRef.current?.destroy() }, [stopTTS])

  const stepPrevParagraph = useCallback(() => {
    let idx = (activeParagraphIndex ?? 0) - 1
    while (idx >= 0 && isNonSpokenMarkerParagraph(paragraphsRef.current[idx])) idx -= 1
    speakParagraphAtIndex(Math.max(0, idx))
  }, [activeParagraphIndex, speakParagraphAtIndex])

  const stepNextParagraph = useCallback(() => {
    speakParagraphAtIndex((activeParagraphIndex ?? 0) + 1)
  }, [activeParagraphIndex, speakParagraphAtIndex])

  return {
    voices, selectedVoice, setSelectedVoice, ttsRate, setTtsRate,
    ttsPlaying, ttsPaused, ttsLoading, currentTimeSec, durationSec,
    sleepMode, sleepRemainingSec, handleSelectSleepMode,
    getOrCreateAudio, stopTTS, speakParagraphAtIndex, togglePlayPause,
    stepPrevParagraph, stepNextParagraph,
  }
}
