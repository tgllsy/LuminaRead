import React, { useState, useEffect } from 'react'
import { X, Loader2, Download, Share2 } from 'lucide-react'
import { searchStatsApi } from '../api/searchStatsApi'
import { exportApi, downloadMarkdownFile } from '../../../shared/api/exportApi'
import type { ReadingStatsModalProps, StatsOverview } from '../types'

const HEAT_CLS = [
  'bg-slate-200/80 dark:bg-slate-800',
  'bg-emerald-200 dark:bg-emerald-900/90',
  'bg-emerald-400 dark:bg-emerald-700',
  'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]',
  'bg-emerald-600 shadow-[0_0_12px_rgba(16,185,129,0.55)]',
]

export const ReadingStatsModal: React.FC<ReadingStatsModalProps> = ({ isOpen, onClose, books, asPage = false }) => {
  const [stats, setStats] = useState<StatsOverview | null>(null)
  const [loading, setLoading] = useState(false)
  const [exportBookId, setExportBookId] = useState(books[0]?.id || '')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setLoading(true)
    searchStatsApi.getReadingStats().then(setStats).catch(() => {}).finally(() => setLoading(false))
  }, [isOpen])

  if (!isOpen) return null

  const handleExport = async () => {
    const id = exportBookId || books[0]?.id
    if (!id) return
    try {
      const res = await exportApi.exportMarkdown(id)
      downloadMarkdownFile(res.markdown, res.filename || 'notes.md')
      setMsg('已导出 Markdown')
    } catch { setMsg('导出失败') }
  }

  const handleSync = async () => {
    try { await exportApi.syncLifeOs(exportBookId || undefined); setMsg('已同步至 LifeOS') } catch { setMsg('同步失败') }
  }

  const body = (
    <div className={`w-full ${asPage ? 'max-w-4xl mx-auto px-4 py-6 animate-in fade-in-0' : 'max-w-3xl max-h-[85vh] rounded-2xl border liquid-glass p-5 overflow-y-auto animate-in fade-in-0 zoom-in-95'} space-y-5`}>
      <header className="flex items-center justify-between pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <h2 className="text-lg font-bold tracking-tight">阅读统计与导出</h2>
        {!asPage && <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-90 transition-all"><X className="w-4 h-4" /></button>}
      </header>

      {loading || !stats ? (
        <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-[#1b88ee]" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[
              { label: '累计阅读', value: `${stats.total_reading_hours.toFixed(1)}h` },
              { label: '今日阅读', value: `${stats.today_reading_minutes}m` },
              { label: '连续打卡', value: `${stats.streak_days}天` },
              { label: '藏书 / 划线', value: `${stats.total_books} / ${stats.highlights_count}` },
            ].map((c) => (
              <div key={c.label} className="p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-br from-white to-sky-50/50 dark:from-slate-900/75 dark:to-sky-950/25 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-xl font-bold font-mono text-[#1b88ee]">{c.value}</div>
                <div className="text-xs text-slate-500 mt-1">{c.label}</div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/75 dark:bg-slate-900/50 space-y-2.5">
            <div className="text-xs font-semibold text-slate-500">近 35 天阅读热力图</div>
            <div className="grid grid-cols-7 gap-1.5">
              {(stats.heatmap || []).map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date} · ${cell.minutes} 分钟`}
                  className={`h-6 rounded-md cursor-default transition-transform duration-150 hover:scale-125 hover:z-10 ${HEAT_CLS[Math.min(4, Math.max(0, cell.level))]}`}
                />
              ))}
            </div>
          </div>

          {books.length > 0 && (
            <div className="p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/75 dark:bg-slate-900/50 space-y-3 text-xs">
              <div className="font-semibold">笔记导出与 LifeOS 同步</div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={exportBookId || books[0]?.id || ''} onChange={(e) => setExportBookId(e.target.value)} className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent outline-none focus:border-[#1b88ee]">
                  {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                </select>
                <button type="button" onClick={handleExport} className="px-3.5 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] active:scale-95 transition-all text-white shadow-sm shadow-[#1b88ee]/25 flex items-center gap-1.5"><Download className="w-3.5 h-3.5" />导出 Markdown</button>
                <button type="button" onClick={handleSync} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all flex items-center gap-1.5"><Share2 className="w-3.5 h-3.5" />同步 LifeOS</button>
              </div>
              {msg && <div className="text-emerald-500 animate-in fade-in-0">{msg}</div>}
            </div>
          )}
        </>
      )}
    </div>
  )

  return asPage ? body : <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-0" onClick={onClose}><div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">{body}</div></div>
}
