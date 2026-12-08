import React, { useState, useEffect } from 'react'
import { Copy, Check, Sparkles, Languages, Search, StickyNote, Trash2, Headphones, X } from 'lucide-react'
import type { SelectionPopoverProps, HighlightItem } from '../types'
import { HIGHLIGHT_COLORS, HIGHLIGHT_STYLES } from '../constants'
import { getSurfaceClass } from '../helpers'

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
  const btnCls = isDark ? 'hover:bg-slate-700/80 text-slate-200' : 'hover:bg-slate-100 text-slate-700'

  const saveHighlight = (c = color, st = styleType, n = note) => {
    onCreateOrUpdateHighlight({ color: c, style_type: st, note: n })
  }

  const handleCopy = () => {
    navigator.clipboard?.writeText(selectedText).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  // Position near selection on desktop, docked bottom on small viewports
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640 && anchorRect
  const style: React.CSSProperties = isDesktop && anchorRect
    ? {
        position: 'fixed',
        top: Math.max(12, anchorRect.top > 180 ? anchorRect.top - 10 : anchorRect.bottom + 10),
        left: Math.min(window.innerWidth - 340, Math.max(12, anchorRect.left + anchorRect.width / 2 - 165)),
        transform: anchorRect.top > 180 ? 'translateY(-100%)' : undefined,
        width: 330,
      }
    : {}

  return (
    <div
      style={style}
      className={`${isDesktop ? '' : 'fixed inset-x-3 bottom-4'} z-[130] rounded-2xl border shadow-2xl p-3 space-y-2.5 text-xs ${getSurfaceClass(theme)}`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Colors & Styles */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              title={c.label}
              onClick={() => { setColor(c.id); saveHighlight(c.id, styleType, note) }}
              className={`w-6 h-6 rounded-full ${c.dot} transition-transform ${color === c.id ? 'scale-110 ring-2 ring-[#1b88ee] ring-offset-1' : 'opacity-80 hover:opacity-100'}`}
            />
          ))}
        </div>
        <div className="flex items-center gap-1">
          {HIGHLIGHT_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => { setStyleType(st.id); saveHighlight(color, st.id, note) }}
              className={`px-2 py-1 rounded-md text-[11px] ${styleType === st.id ? 'bg-[#1b88ee] text-white' : btnCls}`}
            >
              {st.label}
            </button>
          ))}
          <button type="button" onClick={onClose} className={`p-1 rounded-md ${btnCls}`}><X className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {/* Action Pills */}
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" onClick={() => setShowNote((v) => !v)} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${showNote ? 'bg-[#1b88ee] text-white' : btnCls}`}>
          <StickyNote className="w-3.5 h-3.5" />想法
        </button>
        <button type="button" onClick={() => onAskAICopilot(selectedText, 'explain')} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${btnCls}`}>
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />AI 解读
        </button>
        <button type="button" onClick={() => onAskAICopilot(selectedText, 'bilingual')} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${btnCls}`}>
          <Languages className="w-3.5 h-3.5 text-sky-500" />翻译
        </button>
        <button type="button" onClick={() => onSearchInBook(selectedText)} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${btnCls}`}>
          <Search className="w-3.5 h-3.5" />书内搜
        </button>
        {onStartTTSFromParagraph && (
          <button type="button" onClick={() => { onStartTTSFromParagraph(paragraphIndex); onClose() }} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${btnCls}`}>
            <Headphones className="w-3.5 h-3.5" />从此朗读
          </button>
        )}
        <button type="button" onClick={handleCopy} className={`px-2 py-1.5 rounded-lg flex items-center gap-1 ${btnCls}`}>
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}{copied ? '已复制' : '复制'}
        </button>
        {existingHighlight && onDeleteHighlight && (
          <button type="button" onClick={() => { onDeleteHighlight(existingHighlight.id); onClose() }} className="px-2 py-1.5 rounded-lg flex items-center gap-1 text-rose-500 hover:bg-rose-500/10">
            <Trash2 className="w-3.5 h-3.5" />删除
          </button>
        )}
      </div>

      {/* Inline Note Input */}
      {showNote && (
        <div className="space-y-2 pt-1 border-t border-slate-500/15">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="写下你的想法或批注..."
            className={`w-full rounded-xl border p-2 text-xs outline-none resize-none ${isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
          />
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={() => setShowNote(false)} className={`px-3 py-1.5 rounded-lg ${btnCls}`}>取消</button>
            <button type="button" onClick={() => { saveHighlight(color, styleType, note); onClose() }} className="px-3 py-1.5 rounded-lg bg-[#1b88ee] text-white font-medium">保存批注</button>
          </div>
        </div>
      )}
    </div>
  )
}
