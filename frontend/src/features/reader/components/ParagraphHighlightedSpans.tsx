import React, { useMemo } from 'react'
import type { HighlightItem } from '../types'
import { HIGHLIGHT_CLASSES } from '../constants'
import { isTapTouch } from '../helpers'
import {
  parseRichTextRuns, getRunsPlainText, sliceRichRuns, renderRunWithKeyword, type RichTextRun,
} from '../../../shared/helpers/richTextHelpers'
import { computeHighlightSpanForParagraph } from '../helpers/highlightRangeHelpers'
import { findSentenceRangeInText } from '../../audio-tts'
import { KtvSentenceHighlight } from '../../../shared/ui/KtvSentenceHighlight'

interface ParagraphHighlightedSpansProps {
  displayPara: string
  paraHighlights: HighlightItem[]
  itemKey: string
  pIdx: number
  sliceStart?: number
  highlightKeyword: string
  hasFnDef: boolean
  isCurrentChapterReference: boolean
  activeSentenceSnippet?: string
  isTtsActive?: boolean
  touchStartRef: React.MutableRefObject<{ x: number; y: number; time: number } | null>
  onOpenCitationMarker: (rawMarker: string, sourceParaIdx: number) => void
  onSelectHighlightForNote: (hl: HighlightItem, pIdx: number, anchorRect?: import('../../reader-controls/types').SelectionAnchorRect | null) => void
}

const CITATION_REGEX = /(〔(?:注)?\d{1,3}〕|\^?\[(?:(?:注)?\d{1,3}|[①-⑳])\]|【(?:注)?\d{1,3}】|[①-⑳⑴-⒇]|\(注\d{1,3}\)|（注\d{1,3}）|\(\d{1,3}\)|（\d{1,3}）)/g
const CITATION_FULL = /^(?:〔(?:注)?\d{1,3}〕|\^?\[(?:(?:注)?\d{1,3}|[①-⑳])\]|【(?:注)?\d{1,3}】|[①-⑳⑴-⒇]|\(注\d{1,3}\)|（注\d{1,3}）|\(\d{1,3}\)|（\d{1,3}）)$/

export const ParagraphHighlightedSpans: React.FC<ParagraphHighlightedSpansProps> = ({
  displayPara, paraHighlights, itemKey, pIdx, sliceStart, highlightKeyword,
  hasFnDef, isCurrentChapterReference, activeSentenceSnippet, isTtsActive,
  touchStartRef, onOpenCitationMarker, onSelectHighlightForNote,
}) => {
  const runs = useMemo(() => parseRichTextRuns(displayPara), [displayPara])
  const plainText = useMemo(() => getRunsPlainText(runs), [runs])

  const renderSingleRun = (run: RichTextRun, keyPrefix: string): React.ReactNode => {
    if (!run.text) return null
    if (hasFnDef || isCurrentChapterReference) {
      return renderRunWithKeyword(run.text, run.styles, keyPrefix, highlightKeyword)
    }
    const parts = run.text.split(CITATION_REGEX)
    if (parts.length === 1) return renderRunWithKeyword(run.text, run.styles, keyPrefix, highlightKeyword)
    return (
      <React.Fragment key={keyPrefix}>
        {parts.map((part, idx) => {
          if (!part) return null
          if (CITATION_FULL.test(part)) {
            return (
              <sup
                key={`${keyPrefix}-cit-${idx}`}
                data-no-hud-toggle="true"
                onClick={(e) => { e.stopPropagation(); onOpenCitationMarker(part, pIdx) }}
                onTouchEnd={(e) => {
                  if (!isTapTouch(touchStartRef.current, e)) return
                  e.stopPropagation(); e.preventDefault(); onOpenCitationMarker(part, pIdx)
                }}
                title={`查看注释 ${part}`}
                className="reader-ui-badge indent-0 inline-flex items-center justify-center px-1.5 py-[1px] mx-0.5 -top-1 text-[0.72em] font-semibold leading-none rounded-md bg-blue-50 border border-blue-200/80 text-blue-700 dark:bg-blue-900/30 dark:border-blue-700/50 dark:text-blue-300 hover:bg-blue-600 hover:text-white cursor-pointer select-none"
              >
                {part.replace(/^（/, '(').replace(/）$/, ')')}
              </sup>
            )
          }
          return <React.Fragment key={`${keyPrefix}-pt-${idx}`}>{renderRunWithKeyword(part, run.styles, `${keyPrefix}-pt-${idx}`, highlightKeyword)}</React.Fragment>
        })}
      </React.Fragment>
    )
  }

  const renderRange = (start: number, end: number, keyPrefix: string) =>
    sliceRichRuns(runs, start, end).map((r, i) => renderSingleRun(r, `${keyPrefix}-r-${i}`))

  const matchedSpans = useMemo(() => (
    paraHighlights
      .map((hl) => computeHighlightSpanForParagraph(hl, pIdx, plainText, sliceStart))
      .filter((it): it is NonNullable<typeof it> => Boolean(it && it.start >= 0 && it.end > it.start))
      .sort((a, b) => a.start - b.start)
  ), [paraHighlights, pIdx, plainText, sliceStart])

  const ttsRange = useMemo(() => {
    if (!isTtsActive || !activeSentenceSnippet) return null
    const range = findSentenceRangeInText(plainText, activeSentenceSnippet)
    return range && range.end > range.start ? range : null
  }, [isTtsActive, activeSentenceSnippet, plainText])

  if (matchedSpans.length > 0) {
    const nodes: React.ReactNode[] = []
    let cursor = 0
    matchedSpans.forEach((span, sIdx) => {
      const effStart = Math.max(cursor, span.start)
      if (span.end <= effStart) return
      if (effStart > cursor) nodes.push(<React.Fragment key={`txt-${sIdx}`}>{renderRange(cursor, effStart, `${itemKey}-s-${sIdx}`)}</React.Fragment>)
      const hlClass = HIGHLIGHT_CLASSES[span.hl.color]?.[span.hl.style_type] || HIGHLIGHT_CLASSES.yellow.marker
      const isTtsInHl = Boolean(ttsRange && Math.max(effStart, ttsRange.start) < Math.min(span.end, ttsRange.end))
      const openNote = (el: HTMLElement) => {
        const r = el.getBoundingClientRect()
        onSelectHighlightForNote(span.hl, pIdx, { top: r.top, left: r.left, bottom: r.bottom, width: r.width })
      }
      nodes.push(
        <span
          key={`hl-${span.hl.id}-${sIdx}`}
          data-no-hud-toggle="true"
          data-tts-sentence-active={isTtsInHl ? 'true' : undefined}
          onClick={(e) => { e.stopPropagation(); openNote(e.currentTarget) }}
          onTouchEnd={(e) => { if (!isTapTouch(touchStartRef.current, e)) return; e.stopPropagation(); e.preventDefault(); openNote(e.currentTarget) }}
          className={`cursor-pointer transition-opacity active:opacity-75 ${hlClass} ${isTtsInHl ? 'reader-tts-active-sentence' : ''}`}
        >
          {renderRange(effStart, span.end, `${itemKey}-hl-${sIdx}`)}
          {span.hl.note?.trim() && (
            <sup className="reader-ui-badge indent-0 ml-0.5 px-1 rounded bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[0.65em] font-sans font-bold select-none">💭</sup>
          )}
        </span>
      )
      cursor = Math.max(cursor, span.end)
    })
    if (cursor < plainText.length) nodes.push(<React.Fragment key="txt-end">{renderRange(cursor, plainText.length, `${itemKey}-end`)}</React.Fragment>)
    return <>{nodes}</>
  }

  if (ttsRange) {
    return (
      <>
        {renderRange(0, ttsRange.start, `${itemKey}-tts-pre`)}
        <KtvSentenceHighlight sentenceText={plainText.slice(ttsRange.start, ttsRange.end)} fallbackContent={renderRange(ttsRange.start, ttsRange.end, `${itemKey}-tts-active`)} />
        {renderRange(ttsRange.end, plainText.length, `${itemKey}-tts-post`)}
      </>
    )
  }

  return <>{renderRange(0, plainText.length, itemKey)}</>
}
