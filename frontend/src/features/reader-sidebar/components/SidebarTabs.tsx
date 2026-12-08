import React, { useState, useEffect, useRef } from 'react'
import { Search, Trash2, Download, Share2, Loader2 } from 'lucide-react'
import type { BookSummary, HighlightItem, BookmarkItem, TocItem, FullTextSearchResponse } from '../types'
import { sidebarApi } from '../api/sidebarApi'
import { exportApi, downloadMarkdownFile } from '../../../shared/api/exportApi'

export const TocTab: React.FC<{
  toc: TocItem[]; currentChapterIndex: number; isDark: boolean
  onSelectChapter: (idx: number) => void; onCloseIfOverlay: () => void
}> = ({ toc, currentChapterIndex, isDark, onSelectChapter, onCloseIfOverlay }) => {
  const [filter, setFilter] = useState('')
  const activeRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'center' }) }, [currentChapterIndex])
  const list = filter.trim() ? toc.filter((t) => t.title.toLowerCase().includes(filter.trim().toLowerCase())) : toc
  return (
    <div className="p-3 space-y-2 text-xs">
      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="筛选目录章节..."
        className={`w-full px-3 py-1.5 rounded-lg border outline-none ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
      />
      <div className="space-y-0.5">
        {list.map((item) => {
          const active = item.index === currentChapterIndex
          return (
            <button
              key={item.id || item.index}
              ref={active ? activeRef : null}
              type="button"
              onClick={() => { onSelectChapter(item.index); onCloseIfOverlay() }}
              className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between gap-2 transition-colors ${
                active ? 'bg-[#1b88ee]/15 text-[#1b88ee] font-semibold' : 'hover:bg-current/5 opacity-85'
              }`}
              style={{ paddingLeft: `${12 + Math.min(3, item.level || 0) * 12}px` }}
            >
              <span className="truncate">{item.title}</span>
              {item.wordCount > 0 && <span className="text-[10px] opacity-50 shrink-0 font-mono">{item.wordCount}字</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const SearchInBookTab: React.FC<{
  bookId: string; initialQuery: string; isDark: boolean
  onSelectChapter: (ch: number, para?: number, kw?: string) => void; onCloseIfOverlay: () => void
}> = ({ bookId, initialQuery, isDark, onSelectChapter, onCloseIfOverlay }) => {
  const [q, setQ] = useState(initialQuery)
  const [loading, setLoading] = useState(false)
  const [res, setRes] = useState<FullTextSearchResponse | null>(null)

  const run = async (term: string) => {
    const clean = term.trim()
    if (!clean) { setRes(null); return }
    setLoading(true)
    try { setRes(await sidebarApi.searchInBook(bookId, clean)) } catch { setRes(null) } finally { setLoading(false) }
  }

  useEffect(() => { setQ(initialQuery); if (initialQuery.trim()) run(initialQuery) }, [initialQuery, bookId])

  return (
    <div className="p-3 space-y-3 text-xs">
      <form onSubmit={(e) => { e.preventDefault(); run(q) }} className="flex gap-1.5">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜索全书正文..."
          className={`flex-1 px-3 py-1.5 rounded-lg border outline-none ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
        />
        <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1b88ee] text-white"><Search className="w-3.5 h-3.5" /></button>
      </form>
      {loading && <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#1b88ee]" /></div>}
      {!loading && res && (
        <div className="space-y-2">
          <div className="opacity-60">找到 {res.chapter_hits.length} 处匹配</div>
          {res.chapter_hits.map((hit, i) => (
            <button
              key={`${hit.chapter_index}-${hit.paragraph_index}-${i}`}
              type="button"
              onClick={() => { onSelectChapter(hit.chapter_index, hit.paragraph_index, q); onCloseIfOverlay() }}
              className={`w-full text-left p-2.5 rounded-xl border space-y-1 hover:border-[#1b88ee]/60 ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
            >
              <div className="font-semibold text-[#1b88ee] truncate">{hit.chapter_title}</div>
              <div className="opacity-80 line-clamp-3 leading-relaxed">
                {hit.snippet_before}<mark className="bg-amber-300/60 dark:bg-amber-500/40 rounded px-0.5">{hit.match_text}</mark>{hit.snippet_after}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const HighlightsTab: React.FC<{
  book: BookSummary; highlights: HighlightItem[]; isDark: boolean
  onSelectChapter: (ch: number, para?: number) => void; onDeleteHighlight: (id: string) => void; onCloseIfOverlay: () => void
}> = ({ book, highlights, isDark, onSelectChapter, onDeleteHighlight, onCloseIfOverlay }) => {
  const [exportMsg, setExportMsg] = useState('')
  const handleExportMd = async () => {
    try {
      const res = await exportApi.exportMarkdown(book.id)
      downloadMarkdownFile(res.markdown, res.filename || `${book.title}-笔记.md`)
      setExportMsg('已导出 Markdown')
    } catch { setExportMsg('导出失败') }
    setTimeout(() => setExportMsg(''), 2000)
  }
  const handleSyncLifeOs = async () => {
    try { await exportApi.syncLifeOs(book.id); setExportMsg('已同步至 LifeOS') } catch { setExportMsg('同步失败') }
    setTimeout(() => setExportMsg(''), 2000)
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="opacity-65">共 {highlights.length} 条划线与想法</span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={handleExportMd} className="px-2 py-1 rounded-lg bg-current/5 hover:bg-current/10 flex items-center gap-1"><Download className="w-3 h-3" />MD</button>
          <button type="button" onClick={handleSyncLifeOs} className="px-2 py-1 rounded-lg bg-current/5 hover:bg-current/10 flex items-center gap-1"><Share2 className="w-3 h-3" />LifeOS</button>
        </div>
      </div>
      {exportMsg && <div className="text-[11px] text-emerald-500">{exportMsg}</div>}
      {highlights.length === 0 ? (
        <div className="py-12 text-center opacity-55">选中正文即可划线或记录想法</div>
      ) : (
        <div className="space-y-2">
          {highlights.map((hl) => (
            <div key={hl.id} className={`p-3 rounded-xl border space-y-1.5 ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => { onSelectChapter(hl.chapter_index, hl.paragraph_index); onCloseIfOverlay() }} className="text-[11px] text-[#1b88ee] truncate hover:underline">
                  {hl.chapter_title || `第 ${hl.chapter_index + 1} 章`}
                </button>
                <button type="button" onClick={() => onDeleteHighlight(hl.id)} className="opacity-50 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <p className="leading-relaxed line-clamp-3 cursor-pointer" onClick={() => { onSelectChapter(hl.chapter_index, hl.paragraph_index); onCloseIfOverlay() }}>{hl.selected_text}</p>
              {hl.note && <div className="p-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">{hl.note}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export const BookmarksTab: React.FC<{
  bookmarks: BookmarkItem[]; isDark: boolean
  onSelectChapter: (ch: number, para?: number) => void; onDeleteBookmark: (id: string) => void; onCloseIfOverlay: () => void
}> = ({ bookmarks, isDark, onSelectChapter, onDeleteBookmark, onCloseIfOverlay }) => (
  <div className="p-3 space-y-2 text-xs">
    {bookmarks.length === 0 ? (
      <div className="py-12 text-center opacity-55">暂无书签</div>
    ) : (
      bookmarks.map((bm) => (
        <div key={bm.id} className={`p-3 rounded-xl border flex items-start justify-between gap-2 ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
          <button type="button" onClick={() => { onSelectChapter(bm.chapter_index); onCloseIfOverlay() }} className="text-left min-w-0 flex-1 space-y-1">
            <div className="font-semibold text-[#1b88ee] truncate">{bm.chapter_title}</div>
            {bm.snippet && <div className="opacity-75 line-clamp-2">{bm.snippet}</div>}
          </button>
          <button type="button" onClick={() => onDeleteBookmark(bm.id)} className="opacity-50 hover:text-rose-500 shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))
    )}
  </div>
)
