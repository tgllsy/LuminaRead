import React, { useRef } from 'react'
import { Play, Headphones, FolderCog, RefreshCw, Trash2, Loader2 } from 'lucide-react'
import type { BookSummary, JumpTarget, BookshelfViewMode } from '../types'
import { prefetchBook } from '../../../utils/bookCache'
import { useTtsStore } from '../../../stores/ttsStore'

export const BookshelfHeroBanner: React.FC<{
  book: BookSummary
  onOpenBook: (target: JumpTarget) => void
}> = ({ book, onOpenBook }) => {
  const triggerOpenTtsModal = useTtsStore((s) => s.triggerOpenTtsModal)
  const triggerResumeTts = useTtsStore((s) => s.triggerResumeTts)
  const pct = Math.round(book.progress?.percentage || 0)
  const chIdx = book.progress?.chapter_index || 0
  const openTarget: JumpTarget = {
    bookId: book.id,
    chapterIndex: chIdx,
    paragraphIndex: typeof book.progress?.scroll_offset === 'number' ? Math.floor(book.progress.scroll_offset) : undefined,
  }

  return (
    <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-slate-900 via-[#151c2e] to-indigo-950 text-white p-4 sm:p-6 shadow-xl border border-white/10 select-none animate-in fade-in-0 slide-in-from-bottom-2">
      {/* Ambient Cover Aura */}
      <div
        aria-hidden="true"
        style={{ backgroundColor: book.cover_color || '#1b88ee' }}
        className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full opacity-25 blur-3xl"
      />
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div
            onClick={() => onOpenBook(openTarget)}
            style={{ backgroundColor: book.cover_color || '#2b593f' }}
            className="relative w-14 h-20 sm:w-16 sm:h-24 rounded-xl overflow-hidden shadow-lg border border-white/20 shrink-0 cursor-pointer group active:scale-95 transition-transform flex items-center justify-center p-1.5 text-center font-serif text-[10px]"
          >
            <div className="absolute left-0 inset-y-0 w-2 bg-gradient-to-r from-black/45 via-white/10 to-transparent z-10 pointer-events-none" />
            {book.cover_url ? (
              <img src={book.cover_url} alt={book.title} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
            ) : (
              <span className="line-clamp-3 leading-tight">{book.title}</span>
            )}
          </div>
          <div className="min-w-0 space-y-1.5 flex-1">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/10 text-sky-300 text-[10px] font-semibold tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />正在阅读 · 第 {chIdx + 1} 章
            </div>
            <h2 className="font-bold text-base sm:text-lg truncate tracking-tight">{book.title}</h2>
            <div className="text-xs text-slate-300/80 truncate">{book.author || '未知作者'}</div>
            <div className="flex items-center gap-2.5 max-w-xs pt-0.5">
              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div style={{ width: `${Math.max(2, pct)}%` }} className="h-full rounded-full bg-gradient-to-r from-sky-400 to-[#1b88ee] transition-all duration-500" />
              </div>
              <span className="text-[11px] font-mono text-sky-200">{pct}%</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenBook(openTarget)}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg shadow-[#1b88ee]/30 active:scale-95 transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-current" />继续阅读
          </button>
          <button
            type="button"
            onClick={() => { onOpenBook(openTarget); triggerOpenTtsModal(); triggerResumeTts(book.id) }}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium border border-white/15 flex items-center justify-center gap-1.5 backdrop-blur-md active:scale-95 transition-all"
          >
            <Headphones className="w-3.5 h-3.5 text-amber-300" />听书
          </button>
        </div>
      </div>
    </div>
  )
}

export const BookCardItem: React.FC<{
  book: BookSummary
  viewMode: BookshelfViewMode
  isOpenTab: boolean
  reparsing: boolean
  onOpen: (target: JumpTarget) => void
  onOrganize: (book: BookSummary) => void
  onReparse: (book: BookSummary) => void
  onDelete: (bookId: string, title: string) => void
}> = ({ book, viewMode, isOpenTab, reparsing, onOpen, onOrganize, onReparse, onDelete }) => {
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pct = Math.round(book.progress?.percentage || 0)
  const isImporting = book.status === 'importing'
  const isError = book.status === 'error' || (book.status as string) === 'failed'

  const handleEnter = () => {
    if (isImporting || isError) return
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(() => { prefetchBook(book.id, book.progress?.chapter_index).catch(() => {}) }, 200)
  }
  const handleLeave = () => { if (hoverTimerRef.current) { clearTimeout(hoverTimerRef.current); hoverTimerRef.current = null } }

  const handleClick = () => {
    handleLeave()
    if (isImporting || isError) return
    onOpen({
      bookId: book.id,
      chapterIndex: book.progress?.chapter_index || 0,
      paragraphIndex: typeof book.progress?.scroll_offset === 'number' ? Math.floor(book.progress.scroll_offset) : undefined,
    })
  }

  return (
    <div
      data-book-flip-id={book.id}
      onClick={handleClick}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      className={`group rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-slate-900/65 overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.98] ${
        isImporting ? 'cursor-wait ring-2 ring-[#1b88ee]/70' : isError ? 'cursor-default ring-2 ring-rose-500/70' : 'cursor-pointer hover:-translate-y-1.5 hover:shadow-[0_14px_28px_rgba(15,23,42,0.13)] dark:hover:shadow-[0_16px_32px_rgba(0,0,0,0.5)] hover:border-[#1b88ee]/50'
      } ${viewMode === 'list' ? 'p-3 flex items-center gap-3.5' : 'flex flex-col'}`}
    >
      <div
        className={`relative overflow-hidden flex items-center justify-center text-white font-serif text-center p-3 shrink-0 select-none ${
          viewMode === 'list' ? 'w-12 h-16 rounded-xl text-[10px]' : 'aspect-[3/4.2] w-full text-sm'
        }`}
        style={{ backgroundColor: book.cover_color || '#2b593f' }}
      >
        {/* 3D Book Spine Lighting Crease */}
        <div className="absolute left-0 inset-y-0 w-2.5 bg-gradient-to-r from-black/40 via-white/12 to-transparent z-10 pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 to-transparent z-[5] pointer-events-none" />
        {book.cover_url ? (
          <img
            src={book.cover_url}
            alt={book.title}
            loading="lazy"
            onError={(e) => { e.currentTarget.style.display = 'none' }}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="relative z-10 pl-1.5 pr-1 space-y-1.5">
            <div className="font-bold leading-snug line-clamp-3 drop-shadow-xs">{book.title}</div>
            {viewMode === 'grid' && book.author && <div className="text-[10px] font-sans opacity-80 truncate">{book.author}</div>}
          </div>
        )}
        <span className="absolute top-2 left-2.5 z-10 px-1.5 py-0.5 rounded-md bg-black/45 backdrop-blur-md text-[9px] uppercase font-mono font-semibold tracking-wider text-white/95">
          {book.format}
        </span>
        {isOpenTab && <span className="absolute top-2.5 right-2.5 z-10 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-black/30" title="已打开标签页" />}
        {viewMode === 'grid' && pct > 0 && !isImporting && (
          <div className="absolute inset-x-2.5 bottom-2 z-10 flex items-center gap-1.5">
            <div className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden">
              <div style={{ width: `${pct}%` }} className="h-full rounded-full bg-white" />
            </div>
            <span className="text-[9px] font-mono text-white/95">{pct}%</span>
          </div>
        )}
        {isImporting && (
          <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 p-3 text-[11px] font-sans">
            <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
            <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden"><div style={{ width: `${Math.max(8, book.import_progress ?? 8)}%` }} className="h-full bg-sky-400 transition-all" /></div>
            <span className="text-[10px] opacity-90">{book.import_progress ?? 0}%</span>
          </div>
        )}
      </div>

      <div className={viewMode === 'list' ? 'flex-1 min-w-0 flex items-center justify-between gap-3' : 'p-2.5 flex-1 flex flex-col justify-between gap-1.5'}>
        <div className="min-w-0">
          <div className="font-semibold text-xs sm:text-[13px] leading-snug book-card-title-clamp">{book.title}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{book.author || '未知作者'}</div>
        </div>
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] font-mono text-slate-400">{pct > 0 ? `已读 ${pct}%` : '未读'}</span>
          <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => onOrganize(book)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all" title="归类"><FolderCog className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => onReparse(book)} disabled={reparsing} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all" title="重新解析"><RefreshCw className={`w-3.5 h-3.5 ${reparsing ? 'animate-spin' : ''}`} /></button>
            <button type="button" onClick={() => onDelete(book.id, book.title)} className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500 active:scale-90 transition-all" title="删除"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>
    </div>
  )
}
