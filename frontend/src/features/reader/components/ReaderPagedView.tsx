import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { BookSummary, BookChapter, ReaderTypography, PageSpread, PageSliceItem } from '../types'
import { FONT_FAMILY_MAP, FONT_CLASS_MAP } from '../constants'

interface ReaderPagedViewProps {
  isDual: boolean
  typography: ReaderTypography
  book: BookSummary
  chapters: BookChapter[]
  chapterIndex: number
  currentChapter: BookChapter
  paginatedSpreads: PageSpread[]
  clampedSpreadIndex: number
  progressPercent: number
  readingEstimateText?: string
  onPageTurnScreen: (direction: 'prev' | 'next') => void
  onSelectChapter: (nextIdx: number) => void
  renderParagraph: (item: PageSliceItem, chIdx: number) => React.ReactNode
}

export const ReaderPagedView: React.FC<ReaderPagedViewProps> = ({
  isDual, typography, book, chapters, chapterIndex, currentChapter,
  paginatedSpreads, clampedSpreadIndex, progressPercent, readingEstimateText,
  onPageTurnScreen, onSelectChapter, renderParagraph,
}) => {
  const spread = paginatedSpreads[clampedSpreadIndex] || { left: [], right: [] }
  const totalSpreads = Math.max(1, paginatedSpreads.length)
  const fontClass = FONT_CLASS_MAP[typography.fontFamily] || 'reader-font-serif'
  const textStyle: React.CSSProperties = {
    fontSize: `${typography.fontSize}px`,
    lineHeight: typography.lineHeight,
    fontFamily: FONT_FAMILY_MAP[typography.fontFamily],
  }
  const hasPrev = clampedSpreadIndex > 0 || chapterIndex > 0
  const hasNext = clampedSpreadIndex < totalSpreads - 1 || chapterIndex < chapters.length - 1

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between w-full h-full select-none">
      {/* Running Header */}
      <div className="flex items-center justify-between text-[11px] opacity-55 pb-2 border-b border-current/10 shrink-0 font-sans">
        <span className="truncate max-w-[45%]">{book.title}</span>
        <span className="truncate max-w-[45%] text-right">{currentChapter.title}</span>
      </div>

      {/* Spread Content */}
      <div
        className={`flex-1 min-h-0 overflow-hidden py-3 ${
          isDual ? 'grid grid-cols-2 gap-8 divide-x divide-current/10' : 'flex flex-col'
        }`}
      >
        <div style={textStyle} className={`min-h-0 overflow-hidden select-text ${fontClass}`}>
          {spread.left.map((item) => renderParagraph(item, chapterIndex))}
        </div>
        {isDual && (
          <div style={textStyle} className={`min-h-0 overflow-hidden pl-8 select-text ${fontClass}`}>
            {spread.right.map((item) => renderParagraph(item, chapterIndex))}
          </div>
        )}
      </div>

      {/* Running Footer & Page Controls */}
      <div data-no-hud-toggle="true" className="flex items-center justify-between gap-2 pt-2 border-t border-current/10 text-xs font-sans shrink-0">
        <button
          type="button"
          disabled={!hasPrev}
          onClick={(e) => { e.stopPropagation(); onPageTurnScreen('prev') }}
          className="px-3 py-1.5 rounded-lg border border-current/15 disabled:opacity-30 hover:bg-current/5 flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />上一页
        </button>

        <div className="flex items-center gap-3 opacity-70 text-[11px]">
          <span>第 {clampedSpreadIndex + 1}/{totalSpreads} 页</span>
          <span>·</span>
          <span>{progressPercent}%</span>
          {readingEstimateText && <span className="hidden sm:inline">· {readingEstimateText}</span>}
          {chapterIndex < chapters.length - 1 && clampedSpreadIndex >= totalSpreads - 1 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onSelectChapter(chapterIndex + 1) }}
              className="text-[#1b88ee] font-semibold hover:underline"
            >
              下一章 →
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={!hasNext}
          onClick={(e) => { e.stopPropagation(); onPageTurnScreen('next') }}
          className="px-3 py-1.5 rounded-lg border border-current/15 disabled:opacity-30 hover:bg-current/5 flex items-center gap-1"
        >
          下一页<ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
