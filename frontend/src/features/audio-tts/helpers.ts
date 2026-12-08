import { TTS_PREFS_STORAGE_KEY } from './constants'
import { readStorageJson, writeStorageJson } from '../../shared/storage/safeStorage'
import { registerTtsStopHandler } from '../../stores/ttsStopBridge'
import { stopAllRegisteredDeckAudios } from './helpers/gaplessAudioDeck'

export { CITATION_STRIP_REGEX, cleanTtsSpokenText, cleanTtsTextPreservingQuotes } from './helpers/textSanitizer'
export {
  loadGlobalTtsCheckpoint,
  saveGlobalTtsCheckpoint,
  loadBookTtsCheckpoint,
  saveBookTtsCheckpoint,
  isSameTtsAudioStatus,
} from '../../shared/storage/ttsCheckpoint'
export {
  indexParagraphSentences,
  computeActiveSentenceInfo,
  findSentenceRangeInText,
  computeSentenceProgress,
} from './helpers/sentenceIndexer'

export function isNonSpokenMarkerParagraph(p: string | undefined): boolean {
  const trimmed = (p || '').trim()
  if (!trimmed || /^\[\[(?:PDF_PAGE|BOOK_IMAGE|DROPCAP):[^\]]+\]\]$/i.test(trimmed)) return true
  const stripped = trimmed.replace(/^>+\s*/, '').replace(/[><*#~^_=\\·•【】|`\-+]/g, '').trim()
  return !stripped || !/[\p{L}\p{N}]/u.test(stripped)
}

export function splitParagraphSentences(fullPara: string): string[] {
  return (fullPara.match(/[^。！？；…\n.!?]+(?:[。！？；…\n.!?]+["'”’」』]*|$)/g) || [fullPara])
    .map((s) => s.trim())
    .filter(Boolean)
}

export function computeActiveSentence(fullPara: string, progressRatio: number): string {
  const sentences = splitParagraphSentences(fullPara)
  if (sentences.length <= 1) return fullPara
  const totalChars = sentences.reduce((acc, s) => acc + s.length, 0)
  const target = Math.min(totalChars, Math.max(0, progressRatio * totalChars))
  let running = 0
  for (const s of sentences) {
    running += s.length
    if (running >= target) return s
  }
  return sentences[sentences.length - 1]
}

export function resolveSentenceVoice(text: string, baseVoice: string): string {
  if (!baseVoice.startsWith('drama-')) return baseVoice
  const isDialogue = /[“"「『].+?[”"」』]/.test(text)
  if (baseVoice === 'drama-yunjian-xiaoxiao') {
    return isDialogue ? 'zh-CN-XiaoxiaoNeural' : 'zh-CN-YunjianNeural'
  }
  return isDialogue ? 'zh-CN-XiaoxiaoNeural' : 'zh-CN-YunxiNeural'
}

export function stepChapterSeconds(
  paragraphs: string[],
  currentParaIndex: number | null,
  currentTimeSec: number,
  currentDurationSec: number,
  deltaSec: number,
  rate = 1.0
): { targetParagraphIndex: number; seekSecInParagraph: number } {
  const safeRate = Math.max(0.5, Math.min(2.5, rate || 1.0))
  const curIdx = Math.max(0, Math.min(paragraphs.length - 1, currentParaIndex ?? 0))
  const estDur = (i: number) => Math.max(0.8, (paragraphs[i]?.trim().length || 1) / (4.4 * safeRate))
  const curDur = currentDurationSec > 0.5 ? currentDurationSec : estDur(curIdx)
  let remaining = currentTimeSec + deltaSec
  if (remaining >= 0 && remaining < curDur) {
    return { targetParagraphIndex: curIdx, seekSecInParagraph: remaining }
  }
  if (remaining >= curDur) {
    remaining -= curDur
    for (let i = curIdx + 1; i < paragraphs.length; i++) {
      if (isNonSpokenMarkerParagraph(paragraphs[i])) continue
      const d = estDur(i)
      if (remaining < d || i === paragraphs.length - 1) {
        return { targetParagraphIndex: i, seekSecInParagraph: Math.max(0, Math.min(d - 0.2, remaining)) }
      }
      remaining -= d
    }
    return { targetParagraphIndex: Math.max(0, paragraphs.length - 1), seekSecInParagraph: 0 }
  }
  for (let i = curIdx - 1; i >= 0; i--) {
    if (isNonSpokenMarkerParagraph(paragraphs[i])) continue
    const d = estDur(i)
    remaining += d
    if (remaining >= 0) return { targetParagraphIndex: i, seekSecInParagraph: Math.max(0, remaining) }
  }
  return { targetParagraphIndex: 0, seekSecInParagraph: 0 }
}

export const loadTtsPreferences = () => readStorageJson<{ voice?: string; rate?: number }>(TTS_PREFS_STORAGE_KEY, {})
export const saveTtsPreferences = (voice: string, rate: number) => writeStorageJson(TTS_PREFS_STORAGE_KEY, { voice, rate })

// Cross-tab & single-session global TTS coordinator
let activeSession: { bookId: string; stop: () => void; audioEl?: HTMLAudioElement | null } | null = null
let broadcastChannel: BroadcastChannel | null = null
const TAB_ID = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
  ? crypto.randomUUID()
  : `tab_${Math.random().toString(36).slice(2)}`

function getChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel('luminaread_tts_global_channel')
      broadcastChannel.onmessage = (e: MessageEvent) => {
        if (e.data && e.data.senderTabId !== TAB_ID && (e.data.type === 'EXCLUSIVE_PLAY' || e.data.type === 'STOP_ALL')) {
          stopLocalTts()
        }
      }
    } catch { /* unsupported */ }
  }
  return broadcastChannel
}

export function stopLocalTts(): void {
  stopAllRegisteredDeckAudios()
  if (activeSession) {
    const s = activeSession
    activeSession = null
    try { s.stop() } catch {}
    if (s.audioEl) {
      try { s.audioEl.pause(); s.audioEl.removeAttribute('src'); s.audioEl.load() } catch {}
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try { window.speechSynthesis.cancel() } catch {}
  }
}

export function claimGlobalTtsSession(bookId: string, stop: () => void, audioEl?: HTMLAudioElement | null): void {
  if (activeSession && activeSession.stop !== stop) {
    try { activeSession.stop() } catch {}
  }
  activeSession = { bookId, stop, audioEl }
  try { getChannel()?.postMessage({ type: 'EXCLUSIVE_PLAY', bookId, senderTabId: TAB_ID }) } catch {}
}

registerTtsStopHandler(() => stopLocalTts())
