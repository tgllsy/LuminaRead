import type { TtsAudioStatus, TtsCheckpoint } from '../types/tts'
import {
  STORAGE_KEYS,
  getBookTtsCheckpointKey,
  readStorageJson,
  writeStorageJson,
} from './safeStorage'

export function loadGlobalTtsCheckpoint(): TtsCheckpoint | null {
  const parsed = readStorageJson<Partial<TtsCheckpoint> | null>(
    STORAGE_KEYS.TTS_GLOBAL_CHECKPOINT,
    null
  )
  if (parsed && typeof parsed.bookId === 'string') {
    return parsed as TtsCheckpoint
  }
  return null
}

export function saveGlobalTtsCheckpoint(cp: TtsCheckpoint): void {
  writeStorageJson(STORAGE_KEYS.TTS_GLOBAL_CHECKPOINT, cp)
}

export function loadBookTtsCheckpoint(bookId: string): TtsCheckpoint | null {
  if (!bookId) return null
  const parsed = readStorageJson<Partial<TtsCheckpoint> | null>(
    getBookTtsCheckpointKey(bookId),
    null
  )
  if (parsed && parsed.bookId === bookId) {
    return parsed as TtsCheckpoint
  }
  return null
}

export function saveBookTtsCheckpoint(bookId: string, cp: TtsCheckpoint): void {
  if (!bookId) return
  writeStorageJson(getBookTtsCheckpointKey(bookId), cp)
  writeStorageJson(STORAGE_KEYS.TTS_GLOBAL_CHECKPOINT, cp)
}

export function isSameTtsAudioStatus(
  prev?: TtsAudioStatus | null,
  next?: TtsAudioStatus | null
): boolean {
  if (prev === next) return true
  if (!prev || !next) return false
  return (
    prev.active === next.active &&
    prev.playing === next.playing &&
    prev.paused === next.paused &&
    prev.loading === next.loading &&
    prev.ambientActive === next.ambientActive &&
    prev.bookId === next.bookId &&
    prev.bookTitle === next.bookTitle &&
    prev.chapterIndex === next.chapterIndex &&
    prev.chapterTitle === next.chapterTitle &&
    prev.paragraphIndex === next.paragraphIndex
  )
}
