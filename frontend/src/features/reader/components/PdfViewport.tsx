import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, BookOpen, ScrollText, Maximize2 } from 'lucide-react'
import type { BookSummary, PdfBookMeta, PdfSpreadMode, PdfMode } from '../types'
import { PdfCanvasPage } from './PdfCanvasPage'

interface PdfViewportProps {
  book: BookSummary
  pdfMeta: PdfBookMeta | null
  pdfCanvasPage: number
  totalPdfPages: number
  pdfSpreadMode: PdfSpreadMode
  pdfZoom: number
  pdfFilterStyle: React.CSSProperties
  pdfMode?: PdfMode
  onSwitchPdfMode?: (mode: PdfMode) => void
  onJumpToPdfPage: (page: number) => void
  onSetPdfSpreadMode: (mode: PdfSpreadMode) => void
  onSetPdfZoom: (zoomOrUpdater: number | ((prev: number) => number)) => void
  onOpenLightbox: (url: string, title: string, pageNum: number) => void
}

export const PdfViewport: React.FC<PdfViewportProps> = ({
  book, pdfMeta, pdfCanvasPage, totalPdfPages, pdfSpreadMode, pdfZoom, pdfFilterStyle,
  onSwitchPdfMode, onJumpToPdfPage, onSetPdfSpreadMode, onSetPdfZoom, onOpenLightbox,
}) => {
  const [fitMode, setFitMode] = useState<'page' | 'width'>('width')
  const [pageInput, setPageInput] = useState(String(pdfCanvasPage))

  const total = Math.max(totalPdfPages, pdfMeta?.total_pages || 1, 1)
  const isDouble = pdfSpreadMode === 'double' && pdfCanvasPage + 1 <= total
  const pages = [pdfCanvasPage, ...(isDouble ? [pdfCanvasPage + 1] : [])]
  const step = isDouble ? 2 : 1

  const jump = (target: number) => {
    const clamped = Math.max(1, Math.min(total, target))
    setPageInput(String(clamped))
    onJumpToPdfPage(clamped)
  }

  return (
    <div className="w-full flex flex-col items-center gap-3 select-none">
      {/* Compact Responsive Control Bar */}
      <div
        data-no-hud-toggle="true"
        className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-2 w-full px-3 py-2 rounded-xl border border-current/15 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md text-xs font-sans shadow-sm"
      >
        <div className="flex items-center gap-1.5">
          <button type="button" disabled={pdfCanvasPage <= 1} onClick={() => jump(pdfCanvasPage - step)} className="p-1.5 rounded-lg border border-current/15 disabled:opacity-35 hover:bg-current/5">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <form
            onSubmit={(e) => { e.preventDefault(); const n = Number(pageInput); if (Number.isFinite(n)) jump(n) }}
            className="flex items-center gap-1"
          >
            <input
              type="number"
              min={1}
              max={total}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => setPageInput(String(pdfCanvasPage))}
              className="w-12 text-center rounded border border-current/20 bg-transparent py-0.5 font-mono"
            />
            <span className="opacity-60">/ {total}</span>
          </form>
          <button type="button" disabled={pdfCanvasPage >= total} onClick={() => jump(pdfCanvasPage + step)} className="p-1.5 rounded-lg border border-current/15 disabled:opacity-35 hover:bg-current/5">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => onSetPdfZoom((z) => Math.max(60, z - 15))} className="p-1.5 rounded-lg hover:bg-current/10" title="缩小">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono w-10 text-center">{pdfZoom}%</span>
          <button type="button" onClick={() => onSetPdfZoom((z) => Math.min(220, z + 15))} className="p-1.5 rounded-lg hover:bg-current/10" title="放大">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setFitMode((m) => (m === 'width' ? 'page' : 'width'))} className="px-2 py-1 rounded-lg border border-current/15 hover:bg-current/5">
            {fitMode === 'width' ? '适宽' : '整页'}
          </button>
          <button type="button" onClick={() => onSetPdfSpreadMode(pdfSpreadMode === 'single' ? 'double' : 'single')} className="hidden md:flex items-center gap-1 px-2 py-1 rounded-lg border border-current/15 hover:bg-current/5">
            <BookOpen className="w-3.5 h-3.5" />{pdfSpreadMode === 'single' ? '单页' : '双页'}
          </button>
          {onSwitchPdfMode && (
            <button type="button" onClick={() => onSwitchPdfMode('hybrid')} className="flex items-center gap-1 px-2 py-1 rounded-lg border border-current/15 hover:bg-current/5" title="切换图文重排">
              <ScrollText className="w-3.5 h-3.5" /><span className="hidden sm:inline">重排</span>
            </button>
          )}
        </div>
      </div>

      {/* Rendered PDF Page Canvas(es) */}
      <div className={`w-full grid gap-3 ${isDouble ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {pages.map((pNum) => (
          <div key={pNum} className="relative group rounded-xl overflow-hidden shadow-md border border-current/10 bg-white">
            <PdfCanvasPage
              bookId={book.id}
              pageNum={pNum}
              pdfZoom={pdfZoom}
              fitMode={fitMode}
              isDouble={isDouble}
              pdfFilterStyle={pdfFilterStyle}
            />
            <button
              type="button"
              data-no-hud-toggle="true"
              onClick={() => onOpenLightbox(`/api/books/${encodeURIComponent(book.id)}/pdf-page/${pNum}`, `${book.title} · 第 ${pNum} 页`, pNum)}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity"
              title="高清大图查看"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
