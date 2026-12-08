import React, { useState, useEffect, useRef } from 'react'
import { Search, Download, Settings, Loader2, Check, X, BookOpen, RefreshCw } from 'lucide-react'
import { discoveryApi } from '../api/discoveryApi'
import type { BookDiscoveryModalProps, ExternalBookResult, DownloadTask } from '../types'

const SOURCE_TABS = [
  { id: 'all', label: '全部' },
  { id: 'zlib', label: 'Z-Library' },
  { id: 'annas_archive', label: "Anna's Archive" },
  { id: 'gutenberg', label: 'Gutenberg' },
  { id: 'internet_archive', label: 'Archive.org' },
  { id: 'opds', label: 'OPDS' },
  { id: 'wikisource', label: '维基文库' },
]

export const BookDiscoveryModal: React.FC<BookDiscoveryModalProps> = ({
  isOpen, onClose, onBookDownloaded, onOpenSourceSettings, asPage = false,
}) => {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('all')
  const [format, setFormat] = useState('all')
  const [results, setResults] = useState<ExternalBookResult[]>([])
  const [tasks, setTasks] = useState<DownloadTask[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState<Record<string, 'loading' | 'done' | 'error'>>({})
  const abortRef = useRef<AbortController | null>(null)

  const loadTasks = () => {
    discoveryApi.fetchDownloadTasks().then(setTasks).catch(() => {})
  }

  useEffect(() => {
    if (!isOpen) return
    loadTasks()
    return () => { abortRef.current?.abort() }
  }, [isOpen])

  if (!isOpen) return null

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!query.trim()) return
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true); setError('')
    try {
      const list = await discoveryApi.searchBooks({ q: query.trim(), source, format }, ctrl.signal)
      if (!ctrl.signal.aborted) setResults(list)
    } catch (err: any) {
      if (!ctrl.signal.aborted) setError(err?.message || '搜书失败')
    } finally {
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }

  const handleDownload = async (item: ExternalBookResult) => {
    const key = item.remote_id || item.download_url || item.title
    setDownloading((p) => ({ ...p, [key]: 'loading' }))
    try {
      const res = await discoveryApi.downloadBook(item)
      setDownloading((p) => ({ ...p, [key]: 'done' }))
      loadTasks()
      if (res.book?.id) onBookDownloaded(res.book.id, false)
    } catch {
      setDownloading((p) => ({ ...p, [key]: 'error' }))
    }
  }

  const content = (
    <div className={`w-full ${asPage ? 'max-w-5xl mx-auto px-4 py-6 animate-in fade-in-0 slide-in-from-bottom-2' : 'max-w-4xl max-h-[88vh] p-5 rounded-2xl border liquid-glass overflow-hidden flex flex-col animate-in fade-in-0 zoom-in-95'}`}>
      <header className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold tracking-tight">全网搜书</h2>
          <p className="text-xs text-slate-500">跨多书源聚合检索并一键入库</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onOpenSourceSettings} className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all">
            <Settings className="w-3.5 h-3.5" />书源配置
          </button>
          {!asPage && <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all"><X className="w-4 h-4" /></button>}
        </div>
      </header>

      <form onSubmit={runSearch} className="py-4 space-y-3">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入书名、作者或 ISBN..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#1b88ee] focus:ring-2 focus:ring-[#1b88ee]/15 transition-all"
          />
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#1b88ee]">
            <option value="all">全部格式</option>
            <option value="epub">EPUB</option>
            <option value="pdf">PDF</option>
            <option value="mobi">MOBI</option>
            <option value="txt">TXT</option>
          </select>
          <button type="submit" disabled={loading || !query.trim()} className="px-4 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white text-sm font-medium shadow-sm shadow-[#1b88ee]/25 flex items-center gap-1.5 disabled:opacity-50">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}搜索
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SOURCE_TABS.map((s) => (
            <button key={s.id} type="button" onClick={() => setSource(s.id)} className={`px-3 py-1 rounded-full text-xs transition-all active:scale-95 ${source === s.id ? 'bg-[#1b88ee] text-white font-medium shadow-sm shadow-[#1b88ee]/25' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'}`}>
              {s.label}
            </button>
          ))}
        </div>
      </form>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs mb-3 animate-in fade-in-0">{error}</div>}

      <div className="space-y-2.5 flex-1 overflow-y-auto">
        {results.map((item, i) => {
          const key = item.remote_id || item.download_url || String(i)
          const st = downloading[key]
          return (
            <div key={key} className="p-3.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/65 flex items-center justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#1b88ee]/35">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="font-semibold text-sm truncate">{item.title}</div>
                <div className="text-xs text-slate-500 flex flex-wrap gap-2">
                  <span>{item.author || '未知作者'}</span>
                  <span className="uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">{item.format}</span>
                  {item.file_size && <span>{item.file_size}</span>}
                  <span>{item.source_type || item.source_id}</span>
                </div>
              </div>
              <button
                type="button"
                disabled={st === 'loading'}
                onClick={() => handleDownload(item)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1 shrink-0 transition-all active:scale-95 ${
                  st === 'done' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-[#1b88ee] text-white hover:bg-[#1677d2] shadow-sm shadow-[#1b88ee]/25'
                }`}
              >
                {st === 'loading' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : st === 'done' ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                {st === 'loading' ? '下载中' : st === 'done' ? '已入库' : st === 'error' ? '重试' : '下载入库'}
              </button>
            </div>
          )
        })}
        {!loading && results.length === 0 && <div className="py-12 text-center text-xs text-slate-400">输入关键词开始检索全网电子书</div>}
      </div>

      {tasks.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>最近下载任务 ({tasks.length})</span>
            <button type="button" onClick={loadTasks} className="hover:text-[#1b88ee] flex items-center gap-1 transition-colors"><RefreshCw className="w-3 h-3" />刷新</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {tasks.slice(0, 6).map((t) => (
              <div key={t.id} className="p-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 text-xs flex items-center justify-between gap-2 transition-all hover:border-[#1b88ee]/35">
                <div className="min-w-0">
                  <div className="font-medium truncate">{t.title || t.book_title}</div>
                  <div className="text-[11px] text-slate-500">{t.status} · {t.progress}%</div>
                </div>
                {t.local_book_id && (
                  <button type="button" onClick={() => onBookDownloaded(t.local_book_id!, true)} className="px-2.5 py-1 rounded-lg bg-[#1b88ee]/15 hover:bg-[#1b88ee]/25 active:scale-95 transition-all text-[#1b88ee] flex items-center gap-1 shrink-0">
                    <BookOpen className="w-3 h-3" />阅读
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  return asPage ? content : <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-0" onClick={onClose}><div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">{content}</div></div>
}
