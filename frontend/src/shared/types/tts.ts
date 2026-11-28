export interface TtsCheckpoint {
  bookId: string
  bookTitle: string
  bookAuthor?: string
  coverUrl?: string
  coverColor?: string
  chapterIndex: number
  chapterTitle: string
  paragraphIndex: number
  totalParagraphs: number
  snippet: string
  audioTimeSec: number
  voice: string
  rate: number
  updatedAt: number
}

export interface TtsAudioStatus {
  active: boolean
  playing: boolean
  paused: boolean
  loading: boolean
  ambientActive: boolean
  bookId?: string
  bookTitle?: string
  chapterIndex?: number
  chapterTitle?: string
  paragraphIndex?: number | null
  totalParagraphs?: number
  snippet?: string
  isDualRole?: boolean
}

export interface PlayParagraphRequest {
  nonce: number
  chapterIndex: number
  paragraphIndex: number
}
