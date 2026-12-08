import type { BookSummary, HighlightItem, BookmarkItem, FullTextSearchResponse, ReaderTypography } from '../../shared/types'

export type SidebarDrawerTab = 'toc' | 'search' | 'notes' | 'bookmarks' | 'highlights'

export interface TocItem {
  id: string
  index: number
  title: string
  wordCount: number
  level?: number
}

export interface SidebarDrawerProps {
  isOpen: boolean
  isPinned?: boolean
  canPin?: boolean
  onTogglePin?: () => void
  dockSide?: 'left' | 'right' | 'none'
  onToggleDockSide?: (side: 'left' | 'right' | 'none') => void
  theme?: ReaderTypography['theme']
  activeTab: SidebarDrawerTab
  onTabChange: (tab: 'toc' | 'search' | 'notes' | 'bookmarks') => void
  onClose: () => void
  book: BookSummary
  toc: TocItem[]
  currentChapterIndex: number
  highlights: HighlightItem[]
  bookmarks: BookmarkItem[]
  initialSearchQuery?: string
  onSelectChapter: (chapterIndex: number, paragraphIndex?: number, keyword?: string) => void
  onDeleteHighlight: (id: string) => void
  onDeleteBookmark: (id: string) => void
}

export type { BookSummary, HighlightItem, BookmarkItem, FullTextSearchResponse, ReaderTypography }
