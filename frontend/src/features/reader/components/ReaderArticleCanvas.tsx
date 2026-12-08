import React, { useMemo } from 'react'
import { Eye } from 'lucide-react'
import type {
  BookSummary, BookChapter, PdfBookMeta, PdfMode, PdfSpreadMode,
  ReaderTypography, HighlightItem, PageSpread, PageSliceItem, ReturnAnchorState,
} from '../types'
import { FONT_FAMILY_MAP } from '../constants'
import { ReaderRenderProvider, type ReaderRenderContextValue } from '../context/ReaderRenderContext'
import { PdfViewport } from './PdfViewport'
import { ParagraphRenderer } from './ParagraphRenderer'
import { ReaderPagedView } from './ReaderPagedView'
import { ReaderContinuousScrollView } from './ReaderContinuousScrollView'
import { useTtsReadingFollow } from '../hooks'

export interface ReaderArticleCanvasProps extends ReaderRenderContextValue {
  articleRef: React.RefObject<HTMLDivElement | null>
  onCanvasClick: (e: React.MouseEvent) => void
  onSpreadWheel: (e: React.WheelEvent) => void
  onTouchStartCapture: (e: React.TouchEvent<HTMLElement>) => void
  onTouchEnd: (e: React.TouchEvent<HTMLElement>) => void
  pdfMode: PdfMode
  effectiveLayoutMode: 'single' | 'dual'
  isDualSpread: boolean
  themeStyle: { page: string; subtext: string }
  fontClass: string
  chapters: BookChapter[]
  currentChapter: BookChapter
  isContinuousSingleScroll: boolean
  connectedChapterIndices: number[]
  returnAnchor: ReturnAnchorState | null
  onReturnAnchorClick: () => void
  pdfEyeCareFilter: boolean
  onTogglePdfEyeCareFilter: () => void
  pdfCanvasPage: number
  pdfMeta: PdfBookMeta | null
  pdfSpreadMode: PdfSpreadMode
  pdfZoom: number
  pdfFilterStyle: React.CSSProperties
  paragraphs: string[]
  chapterHighlights: HighlightItem[]
  highlights: HighlightItem[]
  paginatedSpreads: PageSpread[]
  clampedSpreadIndex: number
  progressPercent: number
  bottomSentinelRef: React.RefObject<HTMLDivElement | null>
  chapterStreamRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>
  onSelectChapter: (nextIdx: number) => void
  onPageTurnScreen: (direction: 'prev' | 'next') => void
  onAppendNextContinuousChapter: () => void
  onSetPdfSpreadMode: (mode: PdfSpreadMode) => void
  onSetPdfZoom: (zoomOrUpdater: number | ((prev: number) => number)) => void
  onJumpToPdfPage: (page: number) => void
  readingEstimateText?: string
}

export const ReaderArticleCanvas: React.FC<ReaderArticleCanvasProps> = (props) => {
  const {
    articleRef, onCanvasClick, onSpreadWheel, onTouchStartCapture, onTouchEnd,
    book, pdfMode, effectiveLayoutMode, typography, isDualSpread, themeStyle, fontClass,
    chapters, chapterIndex, currentChapter, isContinuousSingleScroll, connectedChapterIndices,
    returnAnchor, onReturnAnchorClick, pdfEyeCareFilter, onTogglePdfEyeCareFilter,
    onSwitchPdfMode, pdfCanvasPage, pdfMeta, totalPdfPages, pdfSpreadMode, pdfZoom, pdfFilterStyle,
    paragraphs, chapterHighlights, highlights, paginatedSpreads, clampedSpreadIndex, progressPercent,
    readingEstimateText, bottomSentinelRef, chapterStreamRefs, paragraphRefs,
    onSelectChapter, onPageTurnScreen, onAppendNextContinuousChapter,
    onSetPdfSpreadMode, onSetPdfZoom, onJumpToPdfPage, onOpenLightbox,
  } = props

  useTtsReadingFollow({ activeBookId: book.id, chapterIndex, ttsActivePara: props.ttsActivePara, paragraphRefs, isContinuousSingleScroll })

  const renderCtx = useMemo<ReaderRenderContextValue>(() => ({
    typography, book, chapterIndex, totalPdfPages, pdfMode,
    referenceDividerIdx: props.referenceDividerIdx,
    isCurrentChapterReference: props.isCurrentChapterReference,
    highlightKeyword: props.highlightKeyword,
    isListeningMode: props.isListeningMode,
    ttsActivePara: props.ttsActivePara,
    flashedParaIndex: props.flashedParaIndex,
    focusedPara: props.focusedPara,
    bilingualMap: props.bilingualMap,
    touchStartRef: props.touchStartRef,
    paragraphRefs,
    onOpenCitationMarker: props.onOpenCitationMarker,
    onJumpBackFromFootnoteDef: props.onJumpBackFromFootnoteDef,
    onStartTtsAtParagraph: props.onStartTtsAtParagraph,
    onSelectHighlightForNote: props.onSelectHighlightForNote,
    onTextMouseUp: props.onTextMouseUp,
    onOpenLightbox,
    onSwitchPdfMode,
    onSelectPdfCanvasPage: props.onSelectPdfCanvasPage,
  }), [props])

  const renderParagraph = (item: number | PageSliceItem, targetChIdx: number, overrideParas?: string[]) => {
    const targetParas = overrideParas ?? (targetChIdx === chapterIndex ? paragraphs : String(chapters[targetChIdx]?.content || '').split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean))
    const targetChapterObj = chapters[targetChIdx] || currentChapter
    const targetChHighlights = targetChIdx === chapterIndex ? chapterHighlights : highlights.filter((h) => h.chapter_index === targetChIdx)
    return (
      <ParagraphRenderer
        key={typeof item === 'number' ? `p-${targetChIdx}-${item}` : `sp-${item.pIdx}-${item.sliceStart}`}
        item={item}
        targetChIdx={targetChIdx}
        targetParas={targetParas}
        targetChapterObj={targetChapterObj}
        targetChHighlights={targetChHighlights}
      />
    )
  }

  const isPageCanvas = book.format === 'pdf' && pdfMode === 'page_canvas'
  const maxWidth = isPageCanvas ? '1240px' : effectiveLayoutMode === 'dual' ? `${Math.max(960, typography.pageWidth + 200)}px` : `${typography.pageWidth}px`
  const showTopHeader = !isDualSpread && isContinuousSingleScroll && (!paragraphs[0]?.trim().startsWith('#') || Boolean(returnAnchor) || book.format === 'pdf')

  return (
    <ReaderRenderProvider value={renderCtx}>
      <article
        ref={articleRef}
        onClick={onCanvasClick}
        onWheel={onSpreadWheel}
        onTouchStartCapture={onTouchStartCapture}
        onTouchEnd={onTouchEnd}
        style={{ maxWidth, fontFamily: FONT_FAMILY_MAP[typography.fontFamily] }}
        className={`reader-article-canvas w-full transition-[background-color,color,max-width,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${themeStyle.page} ${fontClass} ${
          !isContinuousSingleScroll && !isPageCanvas
            ? 'h-full flex flex-col justify-between px-5 sm:px-10 py-4 sm:py-6 sm:rounded-2xl sm:border sm:shadow-[0_12px_40px_rgba(15,23,42,0.07)] dark:sm:shadow-[0_16px_48px_rgba(0,0,0,0.45)]'
            : 'px-4 sm:px-12 py-6 sm:py-11 sm:rounded-2xl sm:border sm:shadow-[0_12px_40px_rgba(15,23,42,0.06)] dark:sm:shadow-[0_16px_48px_rgba(0,0,0,0.42)]'
        }`}
      >
        {showTopHeader && (
          <div className="mb-7 pb-4 border-b border-current/10 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl sm:text-[1.65rem] font-bold tracking-tight leading-snug">{currentChapter.title}</h1>
            <div className="flex items-center gap-2 text-xs font-sans">
              {book.format === 'pdf' && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onTogglePdfEyeCareFilter() }} className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 transition-all active:scale-95 ${pdfEyeCareFilter ? 'border-[#1b88ee] bg-[#1b88ee]/10 text-[#1b88ee]' : 'border-current/15 opacity-75 hover:opacity-100'}`}>
                  <Eye className="w-3.5 h-3.5" />护眼滤镜
                </button>
              )}
              {returnAnchor && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onReturnAnchorClick() }} className="px-2.5 py-1 rounded-lg bg-[#1b88ee]/15 text-[#1b88ee] font-medium hover:bg-[#1b88ee]/25 transition-colors active:scale-95">
                  ↩ 返回 {returnAnchor.label}
                </button>
              )}
            </div>
          </div>
        )}

        {isPageCanvas ? (
          <PdfViewport
            book={book} pdfMeta={pdfMeta} pdfCanvasPage={pdfCanvasPage} totalPdfPages={totalPdfPages}
            pdfSpreadMode={pdfSpreadMode} pdfZoom={pdfZoom} pdfFilterStyle={pdfFilterStyle}
            pdfMode={pdfMode} onSwitchPdfMode={onSwitchPdfMode} onJumpToPdfPage={onJumpToPdfPage}
            onSetPdfSpreadMode={onSetPdfSpreadMode} onSetPdfZoom={onSetPdfZoom} onOpenLightbox={onOpenLightbox}
          />
        ) : !isContinuousSingleScroll ? (
          <ReaderPagedView
            isDual={effectiveLayoutMode === 'dual'} typography={typography} book={book} chapters={chapters}
            chapterIndex={chapterIndex} currentChapter={currentChapter} paginatedSpreads={paginatedSpreads}
            clampedSpreadIndex={clampedSpreadIndex} progressPercent={progressPercent} readingEstimateText={readingEstimateText}
            onPageTurnScreen={onPageTurnScreen} onSelectChapter={onSelectChapter}
            renderParagraph={(item, chIdx) => renderParagraph(item, chIdx)}
          />
        ) : (
          <ReaderContinuousScrollView
            typography={typography} chapters={chapters} chapterIndex={chapterIndex} currentChapter={currentChapter}
            connectedChapterIndices={connectedChapterIndices} paragraphs={paragraphs} isContinuousSingleScroll={isContinuousSingleScroll}
            progressPercent={progressPercent} readingEstimateText={readingEstimateText}
            bottomSentinelRef={bottomSentinelRef} chapterStreamRefs={chapterStreamRefs}
            onSelectChapter={onSelectChapter} onAppendNextContinuousChapter={onAppendNextContinuousChapter}
            renderParagraph={(pIdx, chIdx, paras) => renderParagraph(pIdx, chIdx, paras)}
          />
        )}
      </article>
    </ReaderRenderProvider>
  )
}
