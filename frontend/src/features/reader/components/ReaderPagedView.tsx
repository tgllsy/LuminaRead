import React, { useRef, useEffect, useState } from 'react'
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

  const prevPosRef = useRef({ ch: chapterIndex, sp: clampedSpreadIndex })
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | null>(null)
  const [turnKey, setTurnKey] = useState(0)

  useEffect(() => {
    const prev = prevPosRef.current
    if (prev.ch !== chapterIndex || prev.sp !== clampedSpreadIndex) {
      const dir = chapterIndex > prev.ch || (chapterIndex === prev.ch && clampedSpreadIndex > prev.sp) ? 'next' : 'prev'
      setTurnDir(dir)
      setTurnKey((k) => k + 1)
      prevPosRef.current = { ch: chapterIndex, sp: clampedSpreadIndex }
    }
  }, [chapterIndex, clampedSpreadIndex])

  const animMode = typography.eInkMode || typography.theme === 'eink' ? 'instant' : (typography.pageTurnAnimation || 'curl')
  const turnAnimClass = !turnDir || animMode === 'instant'
    ? ''
    : animMode === 'slide'
    ? (turnDir === 'next' ? 'page-turn-slide-next' : 'page-turn-slide-prev')
    : (turnDir === 'next' ? 'page-turn-curl-next' : 'page-turn-curl-prev')

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between w-full h-full select-none relative group/paged">
      {/* Running Header */}
      <div className="flex items-center justify-between text-[11px] opacity-55 pb-2.5 border-b border-current/10 shrink-0 font-sans tracking-wide">
        <span className="truncate max-w-[45%]">{book.title}</span>
        <span className="truncate max-w-[45%] text-right">{currentChapter.title}</span>
      </div>

      {/* Spread Content with Book-Spine Gutter & Turn Animation */}
      <div className="flex-1 min-h-0 relative overflow-hidden py-4">
        {/* Left/Right Subtle Hover Edge Navigation Hints */}
        {hasPrev && (
          <button
            type="button"
            data-no-hud-toggle="true"
            onClick={(e) => { e.stopPropagation(); onPageTurnScreen('prev') }}
            aria-label="上一页"
            className="hidden sm:flex items-center justify-center absolute left-0 top-1/2 -translate-y-1/2 z-10 w-8 h-16 rounded-r-xl bg-current/[0.04] hover:bg-current/[0.09] opacity-0 group-hover/paged:opacity-100 transition-all duration-200 active:scale-95"
          >
            <ChevronLeft className="w-4 h-4 opacity-70" />
          </button>
        )}
        {hasNext && (
          <button
            type="button"
            data-no-hud-toggle="true"
            onClick={(e) => { e.stopPropagation(); onPageTurnScreen('next') }}
            aria-label="下一页"
            className="hidden sm:flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 z-10 w-8 h-16 rounded-l-xl bg-current/[0.04] hover:bg-current/[0.09] opacity-0 group-hover/paged:opacity-100 transition-all duration-200 active:scale-95"
          >
            <ChevronRight className="w-4 h-4 opacity-70" />
          </button>
        )}

        {/* Dual-Spread Entity Book Spine Crease */}
        {isDual && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-2 left-1/2 -translate-x-1/2 w-10 bg-gradient-to-r from-transparent via-black/[0.06] dark:via-black/40 to-transparent z-[2]"
          >
            <div className="mx-auto h-full w-px bg-current/10" />
          </div>
        )}

        <div
          key={`turn-${turnKey}`}
          className={`h-full overflow-hidden ${turnAnimClass} ${
            isDual ? 'grid grid-cols-2 gap-10 xl:gap-14' : 'flex flex-col'
          }`}
        >
          <div style={textStyle} className={`min-h-0 overflow-hidden select-text ${fontClass}`}>
            {spread.left.map((item) => renderParagraph(item, chapterIndex))}
          </div>
          {isDual && (
            <div style={textStyle} className={`min-h-0 overflow-hidden select-text ${fontClass}`}>
              {spread.right.map((item) => renderParagraph(item, chapterIndex))}
            </div>
          )}
        </div>
      </div>

      {/* Running Footer & Page Controls */}
      <div data-no-hud-toggle="true" className="flex items-center justify-between gap-2 pt-2.5 border-t border-current/10 text-xs font-sans shrink-0">
        <button
          type="button"
          disabled={!hasPrev}
          onClick={(e) => { e.stopPropagation(); onPageTurnScreen('prev') }}
          className="px-3.5 py-1.5 rounded-full border border-current/15 disabled:opacity-30 hover:bg-current/5 active:scale-95 transition-all flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />上一页
        </button>

        <div className="flex items-center gap-2.5 opacity-70 text-[11px] font-mono">
          <span>第 {clampedSpreadIndex + 1} / {totalSpreads} 页</span>
          <span>·</span>
          <span>{progressPercent}%</span>
          {readingEstimateText && <span className="hidden sm:inline font-sans">· {readingEstimateText}</span>}
          {chapterIndex < chapters.length - 1 && clampedSpreadIndex >= totalSpreads - 1 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onSelectChapter(chapterIndex + 1) }}
              className="text-[#1b88ee] font-sans font-semibold hover:underline active:scale-95 transition-transform"
            >
              下一章 →
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={!hasNext}
          onClick={(e) => { e.stopPropagation(); onPageTurnScreen('next') }}
          className="px-3.5 py-1.5 rounded-full border border-current/15 disabled:opacity-30 hover:bg-current/5 active:scale-95 transition-all flex items-center gap-1"
        >
          下一页<ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
