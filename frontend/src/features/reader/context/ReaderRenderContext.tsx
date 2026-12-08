import React, { createContext, useContext } from 'react'
import type { BookSummary, HighlightItem, ReaderTypography } from '../types'
import type { SelectionAnchorRect } from '../../reader-controls/types'

export interface ReaderRenderContextValue {
  typography: ReaderTypography
  book: BookSummary
  chapterIndex: number
  totalPdfPages: number
  pdfMode: string
  referenceDividerIdx: number
  isCurrentChapterReference: boolean
  highlightKeyword: string
  isListeningMode: boolean
  ttsActivePara: number | null
  flashedParaIndex: number | null
  focusedPara: { chapterIndex: number; paragraphIndex: number } | null
  bilingualMap: Record<number, string>
  touchStartRef: React.MutableRefObject<{ x: number; y: number; time: number } | null>
  paragraphRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>
  onOpenCitationMarker: (rawMarker: string, sourceParaIdx: number, sourceChapterIdx?: number) => void
  onJumpBackFromFootnoteDef: (key: string) => void
  onStartTtsAtParagraph: (chIdx: number, pIdx: number) => void
  onSelectHighlightForNote: (hl: HighlightItem, pIdx: number, anchorRect?: SelectionAnchorRect | null) => void
  onTextMouseUp: (pIdx: number, chIdx: number) => void
  onOpenLightbox: (url: string, title: string, pageNum?: number) => void
  onSwitchPdfMode: (mode: 'hybrid' | 'page_canvas' | 'text_only') => void
  onSelectPdfCanvasPage: (pageNum: number) => void
}

const ReaderRenderContext = createContext<ReaderRenderContextValue | null>(null)

export const ReaderRenderProvider = ReaderRenderContext.Provider

export function useReaderRenderContext(): ReaderRenderContextValue {
  const ctx = useContext(ReaderRenderContext)
  if (!ctx) throw new Error('useReaderRenderContext must be used within ReaderRenderProvider')
  return ctx
}
