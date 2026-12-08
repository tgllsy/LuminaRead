import React from 'react'
import { Headphones, MessageSquareText } from 'lucide-react'
import type { PageSliceItem, HighlightItem, BookChapter, ParagraphSemanticStyle } from '../types'
import {
  parsePdfPageMarker, parseBookImageMarker, parseTableMarker, parsePoetryMarker, parseBlockquoteMarker,
  parseFootnoteDefinition, isRefDividerParagraph, classifyParagraphTypography, getParagraphClassName, filterHighlightsForParagraph,
} from '../helpers'
import { useReaderRenderContext } from '../context/ReaderRenderContext'
import { PdfPageFigure, BookImageFigure } from './ParagraphMarkerFigures'
import { TableFigure, PoetryFigure, BlockquoteFigure } from './PublicationFigures'
import { ParagraphHighlightedSpans } from './ParagraphHighlightedSpans'
import { BilingualMarkdownRenderer } from './BilingualMarkdownRenderer'
import { isNonSpokenMarkerParagraph } from '../../audio-tts'
import { useTtsStore } from '../../../stores/ttsStore'

interface ParagraphRendererProps {
  item: number | PageSliceItem
  targetChIdx: number
  targetParas: string[]
  targetChapterObj: BookChapter
  targetChHighlights: HighlightItem[]
}

export const ParagraphRenderer: React.FC<ParagraphRendererProps> = ({
  item, targetChIdx, targetParas, targetChapterObj, targetChHighlights,
}) => {
  const ctx = useReaderRenderContext()
  const pIdx = typeof item === 'number' ? item : item.pIdx
  const sliceStart = typeof item === 'number' ? undefined : item.sliceStart
  const sliceEnd = typeof item === 'number' ? undefined : item.sliceEnd
  const isContinuation = typeof item === 'number' ? false : Boolean(item.isContinuation)
  const itemKey = typeof item === 'number'
    ? `c-${targetChIdx}-p-${pIdx}`
    : `c-${targetChIdx}-p-${pIdx}-${sliceStart ?? 0}-${sliceEnd ?? 'end'}`

  const isTtsActive = useTtsStore((s) => {
    const a = s.audioStatus
    const engaged = Boolean(a.active && (a.playing || a.loading || a.paused) && (!a.bookId || a.bookId === ctx.book.id))
    const curCh = a.chapterIndex ?? ctx.focusedPara?.chapterIndex ?? ctx.chapterIndex
    const curPara = a.paragraphIndex ?? ctx.ttsActivePara
    return Boolean(engaged && targetChIdx === curCh && curPara === pIdx)
  })
  const activeSentence = useTtsStore((s) => (isTtsActive ? s.activeSentence : ''))

  const para = targetParas[pIdx]
  if (para === undefined) return null

  const pdfPageNum = parsePdfPageMarker(para)
  if (pdfPageNum !== null) {
    return (
      <PdfPageFigure
        book={ctx.book} pdfPageNum={pdfPageNum} totalPdfPages={ctx.totalPdfPages}
        pdfMode={ctx.pdfMode} itemKey={itemKey} pIdx={pIdx}
        onSwitchPdfMode={ctx.onSwitchPdfMode} onSelectPdfCanvasPage={ctx.onSelectPdfCanvasPage}
        onOpenLightbox={ctx.onOpenLightbox}
      />
    )
  }

  const bookImageUrl = parseBookImageMarker(para)
  if (bookImageUrl) {
    return (
      <BookImageFigure
        book={ctx.book} targetChapterObj={targetChapterObj} bookImageUrl={bookImageUrl}
        nextCap={targetParas[pIdx + 1] || ''} itemKey={itemKey} pIdx={pIdx} onOpenLightbox={ctx.onOpenLightbox}
      />
    )
  }

  const tableData = parseTableMarker(para)
  if (tableData) return <TableFigure data={tableData} itemKey={itemKey} pIdx={pIdx} />
  const poetryData = parsePoetryMarker(para)
  if (poetryData) return <PoetryFigure data={poetryData} itemKey={itemKey} pIdx={pIdx} />
  const quoteData = parseBlockquoteMarker(para)
  if (quoteData) return <BlockquoteFigure data={quoteData} itemKey={itemKey} pIdx={pIdx} />

  const fnDef = parseFootnoteDefinition(para)
  const isRefDivider = isRefDividerParagraph(para)
  const isAfterRefDivider = targetChIdx === ctx.chapterIndex && ctx.referenceDividerIdx >= 0 && pIdx > ctx.referenceDividerIdx
  const isSmallPrintRef = Boolean(fnDef) || ctx.isCurrentChapterReference || isAfterRefDivider
  const semantic = !fnDef && !isRefDivider && !isSmallPrintRef
    ? classifyParagraphTypography(para, targetParas[pIdx + 1])
    : { style: 'normal' as ParagraphSemanticStyle, cleanText: para }

  if (semantic.style === 'divider') {
    return (
      <div key={itemKey} data-para-index={pIdx} className="my-7 flex items-center justify-center gap-3 opacity-35 select-none">
        <span className="h-px w-10 bg-current" />
        <span className="text-[10px] tracking-[0.5em]">✦</span>
        <span className="h-px w-10 bg-current" />
      </div>
    )
  }
  if (semantic.style === 'code_block') {
    return (
      <pre key={itemKey} data-para-index={pIdx} className="my-4 p-3.5 rounded-xl bg-slate-900/90 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
        <code>{semantic.cleanText}</code>
      </pre>
    )
  }

  const rawText = fnDef ? fnDef.body : semantic.cleanText || para
  const isExplicitDropCap = rawText.startsWith('[[DROPCAP]]')
  const fullDisplayPara = isExplicitDropCap ? rawText.slice(11).trimStart() : rawText
  const isSliced = sliceStart !== undefined || sliceEnd !== undefined
  const isFinalSlice = !isSliced || (sliceEnd ?? fullDisplayPara.length) >= fullDisplayPara.length
  const displayPara = isSliced ? fullDisplayPara.slice(sliceStart ?? 0, sliceEnd ?? fullDisplayPara.length) : fullDisplayPara

  const paraHighlights = filterHighlightsForParagraph(targetChHighlights, pIdx, para, targetParas)
  const notesWithContent = paraHighlights.filter((h) => h.note?.trim())
  const isSearchFlashed = targetChIdx === ctx.chapterIndex && ctx.flashedParaIndex === pIdx
  const isParaFocused = ctx.isListeningMode && ctx.focusedPara?.chapterIndex === targetChIdx && ctx.focusedPara?.paragraphIndex === pIdx
  const isFirstBody = pIdx === 0 || (pIdx === 1 && /^#/.test(targetParas[0] || ''))
  const isDropCap = (Boolean(ctx.typography.dropCap) && isFirstBody && semantic.style === 'normal' && !isContinuation) || isExplicitDropCap
  const paraClass = getParagraphClassName(semantic.style, isRefDivider, isSmallPrintRef, !isDropCap && ctx.typography.firstLineIndent !== false && !isContinuation, isDropCap)
  const hasBilingual = Boolean(ctx.typography.bilingualMode && targetChIdx === ctx.chapterIndex && ctx.bilingualMap[pIdx])

  return (
    <div
      key={itemKey}
      tabIndex={-1}
      data-para-index={pIdx}
      data-chapter-index={targetChIdx}
      data-slice-start={sliceStart ?? 0}
      ref={(el) => { if (!isContinuation && targetChIdx === ctx.chapterIndex) ctx.paragraphRefs.current[pIdx] = el }}
      onMouseUp={() => ctx.onTextMouseUp(pIdx, targetChIdx)}
      onTouchEnd={() => ctx.onTextMouseUp(pIdx, targetChIdx)}
      className={`group/para outline-none break-inside-avoid rounded-xl transition-all duration-300 ${isFinalSlice ? 'mb-3.5' : 'mb-0'} select-text ${
        isSearchFlashed
          ? 'bg-amber-400/20 ring-2 ring-amber-400/75 px-3 py-1 -mx-3 shadow-sm'
          : isParaFocused
          ? 'bg-emerald-500/8 border-l-2 border-emerald-500/60 pl-3 pr-2 py-1 -ml-3.5'
          : isSmallPrintRef
          ? 'pl-3.5 py-1.5 border-l-2 border-current/20 bg-current/[0.025] rounded-r-xl'
          : hasBilingual ? '' : 'reader-para-contain'
      }`}
    >
      <p className={paraClass} style={{ lineHeight: semantic.style.startsWith('heading_') ? undefined : ctx.typography.lineHeight }}>
        {fnDef && !isContinuation && (
          <button
            type="button"
            data-no-hud-toggle="true"
            onClick={(e) => { e.stopPropagation(); ctx.onJumpBackFromFootnoteDef(fnDef.key) }}
            className="reader-ui-badge indent-0 inline-flex items-center gap-1 mr-2 px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-300 hover:bg-blue-600 hover:text-white text-[0.85em] font-mono font-bold select-none"
          >
            {fnDef.badge} ↩原文
          </button>
        )}

        <ParagraphHighlightedSpans
          displayPara={displayPara}
          paraHighlights={paraHighlights}
          itemKey={itemKey}
          pIdx={pIdx}
          sliceStart={sliceStart}
          highlightKeyword={ctx.highlightKeyword}
          hasFnDef={Boolean(fnDef)}
          isCurrentChapterReference={ctx.isCurrentChapterReference}
          activeSentenceSnippet={activeSentence}
          isTtsActive={isTtsActive}
          touchStartRef={ctx.touchStartRef}
          onOpenCitationMarker={(rawMarker, sourceParaIdx) => ctx.onOpenCitationMarker(rawMarker, sourceParaIdx, targetChIdx)}
          onSelectHighlightForNote={ctx.onSelectHighlightForNote}
        />

        {isFinalSlice && !isRefDivider && !isNonSpokenMarkerParagraph(para) && (
          <button
            type="button"
            data-no-hud-toggle="true"
            onClick={(e) => { e.stopPropagation(); ctx.onStartTtsAtParagraph(targetChIdx, pIdx) }}
            title="从此段开始听书"
            className={`reader-ui-badge indent-0 ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full align-middle transition-opacity select-none ${
              isTtsActive ? 'bg-amber-500/20 text-amber-500 opacity-100' : 'opacity-0 group-hover/para:opacity-70 hover:!opacity-100 hover:bg-current/10'
            }`}
          >
            <Headphones className="w-3 h-3" />
          </button>
        )}
      </p>

      {isFinalSlice && notesWithContent.length > 0 && (
        <div data-no-hud-toggle="true" className="mt-2 space-y-1.5">
          {notesWithContent.map((hl) => (
            <button
              key={hl.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                const r = e.currentTarget.getBoundingClientRect()
                ctx.onSelectHighlightForNote(hl, pIdx, { top: r.top, left: r.left, bottom: r.bottom, width: r.width })
              }}
              className="w-full text-left flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 border-l-[3px] border-l-amber-500 text-xs font-sans opacity-90 hover:opacity-100 hover:bg-amber-500/15 transition-all active:scale-[0.99]"
            >
              <MessageSquareText className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span className="line-clamp-2 leading-relaxed">{hl.note}</span>
            </button>
          ))}
        </div>
      )}

      {hasBilingual && <BilingualMarkdownRenderer bilingualText={ctx.bilingualMap[pIdx]} />}
    </div>
  )
}
