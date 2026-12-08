import type { BookSummary, ReaderTypography } from '../../shared/types'

export type CopilotChatMode = 'book_rag' | 'explain' | 'example' | 'socratic' | 'bilingual' | 'intertextual' | 'custom'
export type CopilotMode = 'spoiler_free_recap' | CopilotChatMode

export interface CharacterNode {
  id: string
  name: string
  role: string
  firstSeenChapter: number
  traits: string[]
  statusUpToNow: string
  keyEvents: string[]
}

export interface CharacterEdge {
  source: string
  target: string
  relation: string
}

export interface RecapPoint {
  chapter_index: number
  chapter_title: string
  summary: string
  key_quote: string
}

export interface SpoilerFreeRecapData {
  book_id: string
  book_title: string
  current_chapter_index: number
  total_chapters: number
  visible_chapters_count: number
  hidden_chapters_count: number
  spoiler_lock_badge: string
  recap_points: RecapPoint[]
  character_graph: { nodes: CharacterNode[]; edges: CharacterEdge[] }
}

export interface CopilotCitation {
  chapter_index: number
  chapter_title: string
  paragraph_index: number
  snippet: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  title?: string
  follow_ups?: string[]
  citations?: CopilotCitation[]
  isError?: boolean
}

export interface CopilotQueryPayload {
  mode: CopilotChatMode
  book_id: string
  book_title?: string
  chapter_index?: number
  chapter_title?: string
  paragraph_index?: number
  selected_text?: string
  question?: string
  history?: Array<{ role: 'user' | 'assistant'; content: string }>
}

export interface CopilotRecapPayload {
  mode: 'spoiler_free_recap'
  book_id: string
  book_title?: string
  current_chapter_index: number
  progress_percentage: number
}

export interface CopilotResponse {
  title?: string
  content: string
  follow_ups?: string[]
  citations?: CopilotCitation[]
}

export interface AICopilotModalProps {
  isOpen: boolean
  onClose: () => void
  book: BookSummary
  currentChapterIndex: number
  currentChapterTitle: string
  chapterText?: string
  chapterExcerpt?: string
  theme?: ReaderTypography['theme']
  initialMode?: CopilotMode
  selectedText?: string
  paragraphIndex?: number
  onSaveInsightAsNote?: (text: string, noteContent: string) => Promise<void>
  onJumpToCitation?: (chapterIndex: number, paragraphIndex: number) => void
}
