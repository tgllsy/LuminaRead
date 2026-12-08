import type { ReaderTypography, HighlightItem } from '../../shared/types'

export type { ReaderTypography, HighlightItem }
export type WeReadBottomTab = 'progress' | 'theme' | 'font'
export type CopilotAskMode = 'explain' | 'example' | 'socratic' | 'bilingual'

export interface SelectionAnchorRect {
  top: number
  left: number
  bottom: number
  width: number
}

export interface HighlightPayload {
  color: HighlightItem['color']
  style_type: HighlightItem['style_type']
  note: string
}

export interface TypographyPanelProps {
  isOpen: boolean
  onClose: () => void
  settings: ReaderTypography
  onChange: (patch: Partial<ReaderTypography>) => void
  activeTab?: WeReadBottomTab
  onTabChange?: (tab: WeReadBottomTab) => void
  chapterIndex?: number
  totalChapters?: number
  chapterTitle?: string
  progressPercent?: number
  onSelectChapter?: (idx: number) => void
  onOpenToc?: () => void
  onOpenNotesOrIdeas?: () => void
  onOpenAI?: () => void
  onOpenTTS?: () => void
  isTtsActive?: boolean
  getChapterTitle?: (idx: number) => string
  bookId?: string
}

export interface SelectionPopoverProps {
  selectedText: string
  paragraphIndex: number
  existingHighlight?: HighlightItem | null
  openNoteEditorInitially?: boolean
  anchorRect?: SelectionAnchorRect | null
  theme?: ReaderTypography['theme']
  onClose: () => void
  onCreateOrUpdateHighlight: (payload: HighlightPayload) => void
  onDeleteHighlight?: (id: string) => void
  onAskAICopilot: (text: string, mode: CopilotAskMode) => void
  onSearchInBook: (text: string) => void
  onGeneratePoster?: (text: string, note?: string) => void
  onStartTTSFromParagraph?: (paragraphIndex: number) => void
}
