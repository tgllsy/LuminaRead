import React, { useState, useEffect } from 'react'
import { Search, X, Loader2, BookOpen, Highlighter } from 'lucide-react'
import { searchStatsApi } from '../api/searchStatsApi'
import type { GlobalSearchModalProps, FullTextSearchResponse } from '../types'

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen, onClose, initialQuery = '', onJumpToResult, asPage = false,
}) => {
  const [query, setQuery] = useState(initialQuery)
  const [loading, setLoading] = useState(false)
  const [res, setRes] = useState<FullTextSearchResponse | null>(null)

  const run = async (q: string) => {
    const clean = q.trim()
    if (!clean) { setRes(null); return }
    setLoading(true)
    try { setRes(await searchStatsApi.search(clean)) } catch { setRes(null) } finally { setLoading(false) }
  }

  useEffect(() => {
    if (!isOpen) return
    setQuery(initialQuery)
    if (initialQuery.trim()) run(initialQuery)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !asPage) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, initialQuery, asPage, onClose])

  if (!isOpen) return null

  const body = (
    <div className={`w-full ${asPage ? 'max-w-4xl mx-auto px-4 py-6 animate-in fade-in-0 slide-in-from-bottom-2' : 'max-w-3xl max-h-[85vh] rounded-2xl border liquid-glass p-5 flex flex-col animate-in fade-in-0 zoom-in-95'}`}>
      <form onSubmit={(e) => { e.preventDefault(); run(query) }} className="flex items-center gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-transparent focus-within:border-[#1b88ee]/50 focus-within:ring-2 focus-within:ring-[#1b88ee]/15 bg-slate-100/70 dark:bg-slate-900/60 transition-all">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="全文检索所有书籍与划线笔记..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
        </div>
        <button type="submit" disabled={loading || !query.trim()} className="px-3.5 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white text-xs font-medium shadow-sm shadow-[#1b88ee]/25 disabled:opacity-50">
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '检索'}
        </button>
        {!asPage && <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all"><X className="w-4 h-4" /></button>}
      </form>

      <div className="flex-1 overflow-y-auto pt-4 space-y-4 text-xs">
        {res && (
          <div className="text-slate-500 animate-in fade-in-0">
            命中 <span className="font-semibold text-[#1b88ee]">{res.total_matches}</span> 处（覆盖 {res.books_matched} 本书，耗时 {res.elapsed_ms}ms）
          </div>
        )}
        {res?.chapter_hits && res.chapter_hits.length > 0 && (
          <div className="space-y-2">
            <div className="font-semibold flex items-center gap-1.5 text-slate-500"><BookOpen className="w-3.5 h-3.5" />正文匹配 ({res.chapter_hits.length})</div>
            {res.chapter_hits.map((hit, i) => (
              <button
                key={`${hit.id}-${i}`}
                type="button"
                onClick={() => { onJumpToResult({ bookId: hit.book_id, chapterIndex: hit.chapter_index, paragraphIndex: hit.paragraph_index, highlightKeyword: query }); if (!asPage) onClose() }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-[#1b88ee]/50 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1b88ee] truncate">{hit.book_title} · {hit.chapter_title}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">{hit.book_author}</span>
                </div>
                <p className="opacity-80 line-clamp-2 leading-relaxed">
                  {hit.snippet_before}<mark className="bg-amber-300/65 dark:bg-amber-500/40 rounded px-0.5">{hit.match_text}</mark>{hit.snippet_after}
                </p>
              </button>
            ))}
          </div>
        )}
        {res?.highlight_hits && res.highlight_hits.length > 0 && (
          <div className="space-y-2">
            <div className="font-semibold flex items-center gap-1.5 text-slate-500"><Highlighter className="w-3.5 h-3.5" />划线与笔记 ({res.highlight_hits.length})</div>
            {res.highlight_hits.map((hl) => (
              <button
                key={hl.id}
                type="button"
                onClick={() => { onJumpToResult({ bookId: hl.book_id, chapterIndex: hl.chapter_index, paragraphIndex: hl.paragraph_index }); if (!asPage) onClose() }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-amber-400/70 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 space-y-1"
              >
                <div className="font-semibold text-amber-600 dark:text-amber-400">{hl.book_title} · {hl.chapter_title}</div>
                <p className="opacity-85 line-clamp-2">{hl.selected_text}</p>
                {hl.note && <div className="text-slate-500">笔记：{hl.note}</div>}
              </button>
            ))}
          </div>
        )}
        {!loading && !res && <div className="py-12 text-center text-slate-400">输入关键词即可跨全书库 FTS5 极速全文检索</div>}
      </div>
    </div>
  )

  return asPage ? body : <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-0" onClick={onClose}><div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">{body}</div></div>
}
