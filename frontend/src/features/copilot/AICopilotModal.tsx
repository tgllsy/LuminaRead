import React, { useState, useEffect, useRef, useCallback } from 'react'
import { X, Send, Sparkles, Loader2, BookmarkPlus, RotateCcw, BookOpen } from 'lucide-react'
import { marked } from 'marked'
import { copilotApi } from './api/copilotApi'
import { CopilotRecapPanel } from './components/CopilotRecapPanel'
import { useSlidingPill } from '../../shared/helpers/motionHelpers'
import type { AICopilotModalProps, ChatMessage, CopilotChatMode, SpoilerFreeRecapData } from './types'

const MODE_PILLS: Array<{ id: CopilotChatMode; label: string }> = [
  { id: 'explain', label: '精解' },
  { id: 'socratic', label: '苏格拉底' },
  { id: 'bilingual', label: '双语对照' },
  { id: 'intertextual', label: '跨书互文' },
  { id: 'book_rag', label: '全书问答' },
]

export const AICopilotModal: React.FC<AICopilotModalProps> = ({
  isOpen, onClose, book, currentChapterIndex, currentChapterTitle,
  chapterExcerpt = '', theme = 'light', initialMode = 'spoiler_free_recap',
  selectedText = '', paragraphIndex = 0, onSaveInsightAsNote, onJumpToCitation,
}) => {
  const isDark = theme === 'dark'
  const [tab, setTab] = useState<'chat' | 'recap'>(initialMode === 'spoiler_free_recap' ? 'recap' : 'chat')
  const [mode, setMode] = useState<CopilotChatMode>(initialMode === 'spoiler_free_recap' ? 'explain' : initialMode)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [recap, setRecap] = useState<SpoilerFreeRecapData | null>(null)
  const [recapLoading, setRecapLoading] = useState(false)
  const [recapError, setRecapError] = useState('')
  const [hasRendered, setHasRendered] = useState(isOpen)
  const abortRef = useRef<AbortController | null>(null)
  const endRef = useRef<HTMLDivElement | null>(null)
  const tabBarRef = useRef<HTMLDivElement | null>(null)
  const tabPill = useSlidingPill(tabBarRef, tab)

  useEffect(() => { if (isOpen) setHasRendered(true) }, [isOpen])

  const anchorText = selectedText.trim() || chapterExcerpt.trim() || `${book.title} - ${currentChapterTitle}`

  const loadRecap = useCallback(async () => {
    setRecapLoading(true)
    setRecapError('')
    try {
      const data = await copilotApi.fetchRecap({
        mode: 'spoiler_free_recap', book_id: book.id, book_title: book.title,
        current_chapter_index: currentChapterIndex, progress_percentage: book.progress?.percentage || 0,
      })
      setRecap(data)
    } catch (e: any) {
      setRecapError(e?.message || '前情回顾加载失败')
    } finally {
      setRecapLoading(false)
    }
  }, [book.id, book.title, book.progress?.percentage, currentChapterIndex])

  const sendQuery = useCallback(async (qMode: CopilotChatMode, question?: string) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    const q = (question ?? '').trim()
    if (q) setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', content: q }])
    setLoading(true)
    try {
      const res = await copilotApi.queryCopilot({
        mode: qMode, book_id: book.id, book_title: book.title,
        chapter_index: currentChapterIndex, chapter_title: currentChapterTitle,
        paragraph_index: paragraphIndex, selected_text: anchorText, question: q || undefined,
        history: messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
      }, ctrl.signal)
      if (ctrl.signal.aborted) return
      setMessages((prev) => [...prev, {
        id: `a_${Date.now()}`, role: 'assistant', title: res.title, content: res.content,
        follow_ups: res.follow_ups, citations: res.citations,
      }])
    } catch (e: any) {
      if (ctrl.signal.aborted) return
      setMessages((prev) => [...prev, { id: `e_${Date.now()}`, role: 'assistant', content: e?.message || 'AI 请求失败，请检查配置。', isError: true }])
    } finally {
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }, [anchorText, book.id, book.title, currentChapterIndex, currentChapterTitle, messages, paragraphIndex])

  useEffect(() => {
    if (!isOpen) return
    if (initialMode === 'spoiler_free_recap') {
      setTab('recap')
      if (!recap || recap.book_id !== book.id) loadRecap()
    } else {
      setTab('chat')
      setMode(initialMode)
      if (selectedText.trim()) sendQuery(initialMode)
    }
  }, [isOpen, initialMode, selectedText])

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading])
  useEffect(() => () => { abortRef.current?.abort() }, [])

  if (!hasRendered && !isOpen) return null

  const surfaceCls = isDark ? 'liquid-glass-dark text-slate-100' : 'liquid-glass text-slate-900'
  const cardCls = isDark ? 'bg-slate-800/55 border-slate-700/70' : 'bg-white/75 border-slate-200/80 shadow-xs'

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || loading) return
    const q = input.trim()
    setInput('')
    setTab('chat')
    sendQuery('custom', q)
  }

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 md:hidden transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />
      <aside
        data-no-hud-toggle="true"
        aria-hidden={!isOpen}
        onClick={(e) => e.stopPropagation()}
        className={`fixed top-0 right-0 bottom-0 z-50 w-full md:w-[420px] lg:w-[450px] xl:w-[480px] 2xl:w-[500px] border-l flex flex-col transition-all duration-300 ease-[cubic-bezier(.32,.72,0,1)] ${
          isOpen ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0 pointer-events-none'
        } ${surfaceCls}`}
      >
        <header className={`flex items-center justify-between px-4 h-12 border-b shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <div ref={tabBarRef} className={`relative inline-flex items-center p-0.5 rounded-xl text-xs ${isDark ? 'bg-white/[0.06]' : 'bg-slate-900/[0.05]'}`}>
              {tabPill.ready && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0.5 rounded-lg bg-[#1b88ee] shadow-sm shadow-[#1b88ee]/30"
                  style={{
                    left: `${tabPill.left}px`,
                    width: `${tabPill.width}px`,
                    height: `${tabPill.height}px`,
                    transition: tabPill.animate ? 'left 260ms cubic-bezier(0.32, 0.72, 0, 1), width 260ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
                  }}
                />
              )}
              <button type="button" data-pill-key="chat" onClick={() => setTab('chat')} className={`relative z-10 px-2.5 py-1 rounded-lg font-medium transition-colors ${tab === 'chat' ? 'text-white' : 'opacity-70 hover:opacity-100'}`}>AI 伴读</button>
              <button type="button" data-pill-key="recap" onClick={() => { setTab('recap'); if (!recap || recap.book_id !== book.id) loadRecap() }} className={`relative z-10 px-2.5 py-1 rounded-lg font-medium transition-colors ${tab === 'recap' ? 'text-white' : 'opacity-70 hover:opacity-100'}`}>回顾与图谱</button>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {tab === 'chat' && messages.length > 0 && (
              <button type="button" onClick={() => setMessages([])} className="p-1.5 rounded-lg hover:bg-current/10 active:scale-90 transition-all" title="清空会话"><RotateCcw className="w-3.5 h-3.5" /></button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 active:scale-90 transition-all"><X className="w-4 h-4" /></button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {tab === 'recap' ? (
            <CopilotRecapPanel data={recap} loading={recapLoading} error={recapError} isDark={isDark} onReload={loadRecap} onJumpToChapter={(ch) => onJumpToCitation?.(ch, 0)} />
          ) : (
            <>
              {selectedText && (
                <div className={`p-2.5 rounded-xl border text-xs opacity-85 line-clamp-3 border-l-2 border-l-[#1b88ee] ${cardCls}`}>
                  “{selectedText}”
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {MODE_PILLS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { setMode(m.id); sendQuery(m.id) }}
                    className={`px-2.5 py-1 rounded-full text-xs border transition-all active:scale-95 ${mode === m.id ? 'bg-[#1b88ee] text-white border-[#1b88ee] shadow-sm shadow-[#1b88ee]/25' : `${cardCls} hover:border-[#1b88ee]/40`}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {messages.map((msg) => (
                <div key={msg.id} className={`p-3.5 rounded-2xl text-xs leading-relaxed border animate-in fade-in-0 slide-in-from-bottom-2 ${msg.role === 'user' ? 'bg-[#1b88ee]/12 border-[#1b88ee]/30 ml-8' : msg.isError ? 'bg-rose-500/10 border-rose-500/30 text-rose-500' : cardCls}`}>
                  {msg.title && <div className="font-semibold mb-1 text-sm">{msg.title}</div>}
                  <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: marked.parse(msg.content || '', { async: false }) as string }} />
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-current/10 flex flex-wrap gap-1.5">
                      {msg.citations.map((c, i) => (
                        <button key={i} type="button" onClick={() => onJumpToCitation?.(c.chapter_index, c.paragraph_index)} className="px-2 py-0.5 rounded-md bg-[#1b88ee]/15 text-[#1b88ee] text-[11px] flex items-center gap-1 hover:bg-[#1b88ee]/25 transition-colors">
                          <BookOpen className="w-3 h-3" />{c.chapter_title || `第${c.chapter_index + 1}章`}
                        </button>
                      ))}
                    </div>
                  )}
                  {msg.role === 'assistant' && !msg.isError && onSaveInsightAsNote && (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={async () => { await onSaveInsightAsNote(anchorText.slice(0, 120), msg.content); setSavedId(msg.id) }}
                        className="text-[11px] text-[#1b88ee] hover:underline flex items-center gap-1"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />{savedId === msg.id ? '已存入笔记' : '存为笔记'}
                      </button>
                    </div>
                  )}
                  {msg.follow_ups && msg.follow_ups.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.follow_ups.map((fu, i) => (
                        <button key={i} type="button" onClick={() => sendQuery('custom', fu)} className="px-2.5 py-1 rounded-lg bg-current/[0.06] hover:bg-current/12 active:scale-[0.98] transition-all text-[11px] text-left">
                          {fu}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className={`p-3.5 rounded-2xl border space-y-2.5 animate-in fade-in-0 ${cardCls}`}>
                  <div className="flex items-center gap-2 text-xs opacity-75">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1b88ee]" />
                    <span>正在推演与检索文本...</span>
                  </div>
                  <div className="space-y-1.5 animate-pulse">
                    <div className="h-2.5 rounded-full bg-current/10 w-5/6" />
                    <div className="h-2.5 rounded-full bg-current/10 w-full" />
                    <div className="h-2.5 rounded-full bg-current/10 w-2/3" />
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className={`p-3 border-t flex items-center gap-2 shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="针对本章或全书提问..."
            className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition-colors focus:border-[#1b88ee] ${isDark ? 'bg-slate-900/70 border-slate-700' : 'bg-white/80 border-slate-200'}`}
          />
          <button type="submit" disabled={!input.trim() || loading} className="p-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white shadow-sm shadow-[#1b88ee]/25 disabled:opacity-40">
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </>
  )
}
