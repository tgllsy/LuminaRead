import type {
  BookSummary,
  HighlightItem,
  JumpTarget,
  FullTextChapterHit,
  FullTextSearchResponse,
  ExportMarkdownResponse,
  SyncLifeOsResponse,
} from '../../shared/types'

export interface HeatmapCell {
  date: string
  minutes: number
  words: number
  level: number
}

export interface StatsOverview {
  total_reading_seconds: number
  total_reading_hours: number
  today_reading_minutes: number
  total_books: number
  reading_books: number
  finished_books: number
  total_words_in_library: number
  highlights_count: number
  notes_count: number
  streak_days: number
  heatmap: HeatmapCell[]
}

export interface GlobalSearchModalProps {
  isOpen: boolean
  onClose: () => void
  initialQuery?: string
  onJumpToResult: (target: JumpTarget) => void
  asPage?: boolean
}

export interface ReadingStatsModalProps {
  isOpen: boolean
  onClose: () => void
  books: BookSummary[]
  asPage?: boolean
}

export type {
  BookSummary,
  HighlightItem,
  JumpTarget,
  FullTextChapterHit,
  FullTextSearchResponse,
  ExportMarkdownResponse,
  SyncLifeOsResponse,
}
