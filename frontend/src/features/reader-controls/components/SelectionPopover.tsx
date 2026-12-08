import React, { useState, useEffect } from 'react'
import { Copy, Check, Sparkles, Languages, Search, StickyNote, Trash2, Headphones, X } from 'lucide-react'
import type { SelectionPopoverProps, HighlightItem } from '../types'
import { HIGHLIGHT_COLORS, HIGHLIGHT_STYLES } from '../constants'

export const SelectionPopover: React.FC<SelectionPopoverProps> = ({
  selectedText, paragraphIndex, existingHighlight, openNoteEditorInitially = false,
  anchorRect, theme = 'parchment', onClose, onCreateOrUpdateHighlight, onDeleteHighlight,
  onAskAICopilot, onSearchInBook, onStartTTSFromParagraph,
}) => {
  const [color, setColor] = useState<HighlightItem['color']>(existingHighlight?.color || 'yellow')
  const [styleType, setStyleType] = useState<HighlightItem['style_type']>(existingHighlight?.style_type || 'marker')
  const [note, setNote] = useState(existingHighlight?.note || '')
  const [showNote, setShowNote] = useState(openNoteEditorInitially)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const isDark = theme === 'dark'
  const surfaceCls = isDark
    ? 'liquid-glass-dark text-slate-100 border-white/12 shadow-[0_16px_42px_rgba(0,0,0,0.65)]'
    : 'liquid-glass text-slate-900 border-slate-200/90 shadow-[0_14px_38px_rgba(15,23,42,0.18)]'
  const btnCls = isDark
    ? 'hover:bg-white/10 text-slate-200 active:scale-95 transition-all'
    : 'hover:bg-slate-900/[0.06] text-slate-700 active:scale-95 transition-all'

  const saveHighlight = (c = color, st = styleType, n = note) => {
    onCreateOrUpdateHighlight({ color: c, style_type: st, note: n })
  }

  const handleCopy = () => {
    navigator.clipboard?.writeText(selectedText).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640 && anchorRect
  const placeAbove = Boolean(anchorRect && anchorRect.top > 190)
  const style: React.CSSProperties = isDesktop && anchorRect
    ? {
        position: 'fixed',
        top: Math.max(12, placeAbove ? anchorRect.top - 12 : anchorRect.bottom + 12),
        left: Math.min(window.innerWidth - 360, Math.max(12, anchorRect.left + anchorRect.width / 2 - 174)),
        transform: placeAbove ? 'translateY(-100%)' : undefined,
        width: 348,
      }
    : {}

  return (
    <div
      style={style}
      className={`${
        isDesktop
          ? 'animate-in fade-in-0 zoom-in-95'
          : 'fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] animate-in fade-in-0 slide-in-from-bottom-3'
      } z-[130] rounded-2xl border p-3 space-y-2.5 text-xs select-none ${surfaceCls}`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Color Dots & Style Pills */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10">
        <div className="flex items-center gap-2">
          {HIGHLIGHT_COLORS.map((c) => {
            const active = color === c.id
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => { setColor(c.id); saveHighlight(c.id, styleType, note) }}
                className={`w-6 h-6 rounded-full ${c.dot} flex items-center justify-center transition-all duration-150 active:scale-90 ${
                  active ? `scale-110 ring-2 ring-offset-2 ${c.ring} shadow-sm` : 'opacity-80 hover:opacity-100 hover:scale-105'
                }`}
              >
                {active && <Check className="w-3 h-3 text-white stroke-[3]" />}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-1">
          {HIGHLIGHT_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => { setStyleType(st.id); saveHighlight(color, st.id, note) }}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-all active:scale-95 ${
                styleType === st.id ? 'bg-[#1b88ee] text-white shadow-xs' : btnCls
              }`}
            >
              {st.label}
            </button>
          ))}
          <button type="button" onClick={onClose} className={`p-1 rounded-lg ${btnCls}`}><X className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {/* Action Pills */}
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" onClick={() => setShowNote((v) => !v)} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 font-medium ${showNote ? 'bg-[#1b88ee] text-white shadow-xs' : btnCls}`}>
          <StickyNote className="w-3.5 h-3.5" />想法
        </button>
        <button type="button" onClick={() => onAskAICopilot(selectedText, 'explain')} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 font-medium ${btnCls}`}>
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />AI 解读
        </button>
        <button type="button" onClick={() => onAskAICopilot(selectedText, 'bilingual')} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 font-medium ${btnCls}`}>
          <Languages className="w-3.5 h-3.5 text-sky-500" />翻译
        </button>
        <button type="button" onClick={() => onSearchInBook(selectedText)} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 ${btnCls}`}>
          <Search className="w-3.5 h-3.5" />书内搜
        </button>
        {onStartTTSFromParagraph && (
          <button type="button" onClick={() => { onStartTTSFromParagraph(paragraphIndex); onClose() }} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 ${btnCls}`}>
            <Headphones className="w-3.5 h-3.5" />朗读
          </button>
        )}
        <button type="button" onClick={handleCopy} className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1 ${btnCls}`}>
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}{copied ? '已复制' : '复制'}
        </button>
        {existingHighlight && onDeleteHighlight && (
          <button type="button" onClick={() => { onDeleteHighlight(existingHighlight.id); onClose() }} className="px-2.5 py-1.5 rounded-xl flex items-center gap-1 text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all">
            <Trash2 className="w-3.5 h-3.5" />删除
          </button>
        )}
      </div>

      {/* Inline Note Input */}
      {showNote && (
        <div className="space-y-2 pt-2 border-t border-current/10 animate-in fade-in-0 slide-in-from-top-2">
          <textarea
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="写下你的想法或批注..."
            className={`w-full rounded-xl border p-2.5 text-xs outline-none resize-none transition-colors focus:border-[#1b88ee] ${
              isDark ? 'bg-slate-900/90 border-white/10 text-slate-100' : 'bg-white/90 border-slate-200 text-slate-900'
            }`}
          />
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={() => setShowNote(false)} className={`px-3 py-1.5 rounded-xl ${btnCls}`}>取消</button>
            <button type="button" onClick={() => { saveHighlight(color, styleType, note); onClose() }} className="px-3.5 py-1.5 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] text-white font-medium shadow-sm active:scale-95 transition-all">保存批注</button>
          </div>
        </div>
      )}
    </div>
  )
}
