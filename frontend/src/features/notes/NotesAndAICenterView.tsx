import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { Search, Plus, Sparkles, Trash2, BookOpen, Download, Pin, Loader2, X } from 'lucide-react'
import { marked } from 'marked'
import { notesApi } from './api/notesApi'
import { exportApi, downloadMarkdownFile } from '../../shared/api/exportApi'
import { useSlidingPill } from '../../shared/helpers/motionHelpers'
import type { NotesAndAICenterViewProps, NotesSubTab, NotesHubOverviewResponse } from './types'

const HL_BORDER_MAP: Record<string, string> = {
  yellow: 'border-l-amber-400',
  blue: 'border-l-sky-400',
  pink: 'border-l-pink-400',
  green: 'border-l-emerald-400',
  purple: 'border-l-violet-400',
}

export const NotesAndAICenterView: React.FC<NotesAndAICenterViewProps> = ({
  books, onOpenBook, initialSubTab = 'all', initialBookId = 'all',
}) => {
  const [hub, setHub] = useState<NotesHubOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [subTab, setSubTab] = useState<NotesSubTab>(initialSubTab)
  const [bookId, setBookId] = useState(initialBookId)
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState<'none' | 'note' | 'ai'>('none')
  const [formBookId, setFormBookId] = useState(books[0]?.id || '')
  const [formQuote, setFormQuote] = useState('')
  const [formText, setFormText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const subTabBarRef = useRef<HTMLDivElement | null>(null)
  const subTabPill = useSlidingPill(subTabBarRef, subTab)

  const reload = useCallback(async () => {
    setLoading(true)
    try { setHub(await notesApi.fetchNotesHub()) } catch {} finally { setLoading(false) }
  }, [])

  useEffect(() => { reload() }, [reload])

  const q = query.trim().toLowerCase()
  const matchBook = (id: string) => bookId === 'all' || id === bookId

  const highlights = useMemo(() => (hub?.highlights || []).filter((h) => {
    if (!matchBook(h.book_id)) return false
    if (subTab === 'notes' && !h.note?.trim()) return false
    if (q && !`${h.selected_text} ${h.note} ${h.book_title || ''} ${h.chapter_title}`.toLowerCase().includes(q)) return false
    return true
  }), [hub, bookId, subTab, q])

  const conversations = useMemo(() => (hub?.ai_conversations || []).filter((c) => {
    if (!matchBook(c.book_id)) return false
    if (q && !`${c.question} ${c.answer_content} ${c.book_title} ${c.selected_text}`.toLowerCase().includes(q)) return false
    return true
  }), [hub, bookId, q])

  const bookmarks = useMemo(() => (hub?.bookmarks || []).filter((b) => {
    if (!matchBook(b.book_id)) return false
    if (q && !`${b.chapter_title} ${b.snippet} ${b.book_title || ''}`.toLowerCase().includes(q)) return false
    return true
  }), [hub, bookId, q])

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetBook = formBookId || books[0]?.id
    if (!targetBook || !formText.trim()) return
    setSubmitting(true)
    try {
      if (modal === 'note') {
        await notesApi.createNoteHighlight({
          bookId: targetBook, chapterIndex: 0, chapterTitle: '读书随笔',
          quote: formQuote.trim() || formText.trim().slice(0, 60), note: formText.trim(),
          color: 'yellow', style: 'marker',
        })
      } else {
        await notesApi.askAi({
          bookId: targetBook, chapterIndex: 0, chapterTitle: '全书问答',
          selectedText: formQuote.trim(), mode: 'custom', question: formText.trim(),
        })
      }
      setFormQuote(''); setFormText(''); setModal('none')
      await reload()
    } finally {
      setSubmitting(false)
    }
  }

  const handleExportMd = async () => {
    const id = bookId !== 'all' ? bookId : books[0]?.id
    if (!id) return
    const res = await exportApi.exportMarkdown(id)
    downloadMarkdownFile(res.markdown, res.filename || 'notes.md')
  }

  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4 animate-in fade-in-0">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight">笔记与 AI 问书中心</h1>
          <p className="text-xs text-slate-500">
            划线 {hub?.stats.total_highlights ?? 0} · 想法 {hub?.stats.total_notes ?? 0} · AI 对话 {hub?.stats.total_ai_conversations ?? 0} · 书签 {hub?.stats.total_bookmarks ?? 0}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button type="button" onClick={() => setModal('note')} className="px-3 py-1.5 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white font-medium shadow-sm shadow-[#1b88ee]/25 flex items-center gap-1"><Plus className="w-3.5 h-3.5" />写笔记</button>
          <button type="button" onClick={() => setModal('ai')} className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 active:scale-95 transition-all text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />问 AI</button>
          <button type="button" onClick={handleExportMd} className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center gap-1"><Download className="w-3.5 h-3.5" />导出 MD</button>
        </div>
      </header>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div ref={subTabBarRef} className="relative inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80">
          {subTabPill.ready && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1 rounded-lg bg-[#1b88ee] shadow-sm shadow-[#1b88ee]/30"
              style={{
                left: `${subTabPill.left}px`,
                width: `${subTabPill.width}px`,
                height: `${subTabPill.height}px`,
                transition: subTabPill.animate ? 'left 260ms cubic-bezier(0.32, 0.72, 0, 1), width 260ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
              }}
            />
          )}
          {([['all', '全部'], ['notes', '想法'], ['highlights', '划线'], ['ai', 'AI 对话'], ['bookmarks', '书签']] as const).map(([id, label]) => (
            <button
              key={id}
              data-pill-key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`relative z-10 px-3 py-1.5 rounded-lg transition-colors ${subTab === id ? 'text-white font-medium' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <select value={bookId} onChange={(e) => setBookId(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent outline-none focus:border-[#1b88ee] transition-colors">
          <option value="all">全部书籍</option>
          {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="检索笔记或对话..." className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent outline-none focus:border-[#1b88ee] focus:ring-2 focus:ring-[#1b88ee]/15 transition-all" />
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#1b88ee]" /></div>
      ) : (
        <div className="space-y-3 text-xs">
          {(subTab === 'all' || subTab === 'notes' || subTab === 'highlights') && highlights.map((hl) => {
            const accent = HL_BORDER_MAP[hl.color || 'yellow'] || 'border-l-amber-400'
            return (
              <div key={hl.id} className={`p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 border-l-[3.5px] ${accent} bg-white dark:bg-slate-900/65 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md`}>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" onClick={() => onOpenBook({ bookId: hl.book_id, chapterIndex: hl.chapter_index, paragraphIndex: hl.paragraph_index })} className="font-semibold text-[#1b88ee] hover:underline flex items-center gap-1 truncate">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />{hl.book_title || '书籍'} · {hl.chapter_title}
                  </button>
                  <button type="button" onClick={async () => { await notesApi.deleteHighlight(hl.id); reload() }} className="opacity-45 hover:opacity-100 hover:text-rose-500 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
                <blockquote className={`pl-3 border-l-2 ${accent} leading-relaxed opacity-90`}>{hl.selected_text}</blockquote>
                {hl.note && <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-200 leading-relaxed">{hl.note}</div>}
              </div>
            )
          })}

          {(subTab === 'all' || subTab === 'ai') && conversations.map((c) => (
            <div key={c.id} className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 border-l-[3.5px] border-l-amber-400/80 bg-white dark:bg-slate-900/65 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => onOpenBook({ bookId: c.book_id, chapterIndex: c.chapter_index, paragraphIndex: c.paragraph_index })} className="font-semibold text-amber-600 dark:text-amber-400 hover:underline truncate">
                  ✨ {c.book_title} · {c.answer_title || c.question}
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={async () => { await notesApi.updateAiConversation(c.id, { is_pinned: !c.is_pinned }); reload() }} className={`p-1 rounded transition-colors ${c.is_pinned ? 'text-[#1b88ee]' : 'opacity-45 hover:opacity-100'}`}><Pin className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={async () => { await notesApi.deleteAiConversation(c.id); reload() }} className="p-1 opacity-45 hover:opacity-100 hover:text-rose-500 transition-all"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              {c.question && <div className="font-medium opacity-80">Q: {c.question}</div>}
              <div className="prose prose-sm dark:prose-invert max-w-none opacity-90" dangerouslySetInnerHTML={{ __html: marked.parse(c.answer_content || '', { async: false }) as string }} />
            </div>
          ))}

          {(subTab === 'all' || subTab === 'bookmarks') && bookmarks.map((bm) => (
            <div key={bm.id} className="p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/65 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#1b88ee]/35">
              <button type="button" onClick={() => onOpenBook({ bookId: bm.book_id, chapterIndex: bm.chapter_index })} className="text-left min-w-0 flex-1 space-y-1">
                <div className="font-semibold text-[#1b88ee] truncate">{bm.book_title || '书签'} · {bm.chapter_title}</div>
                {bm.snippet && <div className="opacity-75 line-clamp-2">{bm.snippet}</div>}
              </button>
              <button type="button" onClick={async () => { await notesApi.deleteBookmark(bm.id); reload() }} className="opacity-45 hover:opacity-100 hover:text-rose-500 transition-all shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      )}

      {modal !== 'none' && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-0" onClick={() => setModal('none')}>
          <form onSubmit={handleSubmitModal} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl border liquid-glass p-5 space-y-3 text-xs animate-in fade-in-0 zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{modal === 'note' ? '新建读书笔记' : '向 AI 提问'}</h3>
              <button type="button" onClick={() => setModal('none')} className="p-1 rounded-lg hover:bg-current/10 transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <select value={formBookId || books[0]?.id || ''} onChange={(e) => setFormBookId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent outline-none focus:border-[#1b88ee]">
              {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
            </select>
            <input value={formQuote} onChange={(e) => setFormQuote(e.target.value)} placeholder="摘录原文（可选）..." className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent outline-none focus:border-[#1b88ee]" />
            <textarea required rows={4} value={formText} onChange={(e) => setFormText(e.target.value)} placeholder={modal === 'note' ? '记录你的思考...' : '输入你想问 AI 的问题...'} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent outline-none focus:border-[#1b88ee]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModal('none')} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-current/5 active:scale-95 transition-all">取消</button>
              <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white font-medium shadow-sm shadow-[#1b88ee]/25">{submitting ? '提交中...' : '提交'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
