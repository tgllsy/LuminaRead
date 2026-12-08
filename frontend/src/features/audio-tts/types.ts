import type { TtsCheckpoint, TtsAudioStatus, PlayParagraphRequest } from '../../shared/types/tts'

export type { TtsCheckpoint, TtsAudioStatus, PlayParagraphRequest }

export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'chapter_end'

export type ReaderTheme = 'light' | 'sepia' | 'parchment' | 'green' | 'sepia_green' | 'dark' | 'eink'

export interface NeuralVoiceOption {
  id: string
  name: string
  shortName: string
  badge: string
  category?: 'flagship' | 'podcast' | 'dialect' | 'bilingual' | 'drama'
  provider?: string
  recommended?: boolean
  gender: 'female' | 'male'
  lang: string
  description: string
}

export interface ParagraphSentenceInfo {
  index: number
  text: string
  cleanText: string
  startChar: number
  endChar: number
}

export interface CachedAudioBlob {
  blobUrl: string
  cacheHit: boolean
  durationMs: number
  engine: string
  voice: string
  dialogueVoice?: string
  isDualRole?: boolean
}

export interface VoicesApiResponse {
  voices: NeuralVoiceOption[]
  cache_stats?: { cached_clips: number }
}

export interface SynthesizeSpeechResponse {
  blob: Blob
  cacheHit: boolean
  durationMs: number
  engine: string
  isDualRole?: boolean
}

export interface AmbientAndTTSBarProps {
  isOpen: boolean
  onOpen?: () => void
  onClose: () => void
  onAudioStatusChange?: (status: TtsAudioStatus) => void
  onCheckpointSaved?: (cp: TtsCheckpoint) => void
  onSelectChapter?: (chapterIdx: number, paragraphIdx?: number) => void
  resumeRequestNonce?: number
  togglePlayPauseNonce?: number
  playParagraphRequest?: PlayParagraphRequest | null
  theme?: ReaderTheme
  bookId?: string
  bookTitle?: string
  bookAuthor?: string
  chapterTitle?: string
  coverUrl?: string
  coverColor?: string
  totalChapters?: number
  paragraphs: string[]
  chapterIndex?: number
  hasNextChapter?: boolean
  activeParagraphIndex: number | null
  onActiveParagraphChange: (index: number | null) => void
  onNextChapter: () => void
  getVisibleParagraphIndex?: () => number
  onOpenToc?: () => void
}
