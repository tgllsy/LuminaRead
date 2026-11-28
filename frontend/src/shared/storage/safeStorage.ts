/**
 * Single Source of Truth for browser storage keys and safe JSON persistence.
 */
export const STORAGE_KEYS = {
  LAST_NAV_SESSION: 'luminaread_last_nav_session',
  TTS_PREFS: 'luminaread_tts_prefs_v1',
  TTS_GLOBAL_CHECKPOINT: 'luminaread_tts_checkpoint_v1',
  TTS_GLOBAL_LOCK: 'luminaread_tts_global_lock',
  TYPOGRAPHY_SETTINGS: 'luminaread_typography_v2',
  PDF_EYECARE_FILTER: 'luminaread_pdf_eyecare_filter',
  PDF_SPREAD_MODE: 'luminaread_pdf_spread_mode',
  PDF_ZOOM: 'luminaread_pdf_zoom',
  SIDEBAR_PINNED: 'luminaread_sidebar_pinned',
  SIDEBAR_DOCK: 'luminaread_sidebar_dock',
  CAPSULE_POSITION: 'luminaread_capsule_pos_v1',
} as const

export const getBookTtsCheckpointKey = (bookId: string): string =>
  `luminaread_tts_book_${bookId}`

export function readStorageString(key: string, storage: 'local' | 'session' = 'local'): string | null {
  if (typeof window === 'undefined') return null
  try {
    const target = storage === 'session' ? window.sessionStorage : window.localStorage
    return target.getItem(key)
  } catch {
    return null
  }
}

export function writeStorageString(
  key: string,
  value: string,
  storage: 'local' | 'session' = 'local'
): void {
  if (typeof window === 'undefined') return
  try {
    const target = storage === 'session' ? window.sessionStorage : window.localStorage
    target.setItem(key, value)
  } catch {
    // QuotaExceededError or private mode storage restriction
  }
}

export function removeStorageKey(key: string, storage: 'local' | 'session' = 'local'): void {
  if (typeof window === 'undefined') return
  try {
    const target = storage === 'session' ? window.sessionStorage : window.localStorage
    target.removeItem(key)
  } catch {
    // ignore
  }
}

export function readStorageJson<T>(
  key: string,
  fallback: T,
  storage: 'local' | 'session' = 'local'
): T {
  const raw = readStorageString(key, storage)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeStorageJson<T>(
  key: string,
  value: T,
  storage: 'local' | 'session' = 'local'
): void {
  try {
    writeStorageString(key, JSON.stringify(value), storage)
  } catch {
    // ignore serialization failure
  }
}
