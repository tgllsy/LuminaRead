import React, { useEffect, useState, useRef } from 'react'
import { X, ChevronLeft, ChevronRight, List, StickyNote, Sparkles, Headphones, Sun, Type, SlidersHorizontal, Minus, Plus, Moon } from 'lucide-react'
import type { TypographyPanelProps, WeReadBottomTab } from '../types'
import { FONTS, THEME_OPTIONS, PAGE_TURN_OPTIONS } from '../constants'
import { useSlidingPill, CONTINUITY_EASE } from '../../../shared/helpers/motionHelpers'

const TABS: ReadonlyArray<{ id: WeReadBottomTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'progress', label: '进度', icon: SlidersHorizontal },
  { id: 'theme', label: '主题', icon: Sun },
  { id: 'font', label: '排版', icon: Type },
]

export const TypographyPanel: React.FC<TypographyPanelProps> = ({
  isOpen, onClose, settings, onChange, activeTab: propTab, onTabChange,
  chapterIndex = 0, totalChapters = 1, chapterTitle = '', progressPercent = 0,
  onSelectChapter, onOpenToc, onOpenNotesOrIdeas, onOpenAI, onOpenTTS, isTtsActive, getChapterTitle,
}) => {
  const [innerTab, setInnerTab] = useState<WeReadBottomTab>(propTab || 'font')
  const [dragY, setDragY] = useState(0)
  const touchStartYRef = useRef<number | null>(null)
  const tabsRef = useRef<HTMLDivElement | null>(null)
  const tab = propTab || innerTab
  const setTab = (t: WeReadBottomTab) => { setInnerTab(t); onTabChange?.(t) }
  const pill = useSlidingPill(tabsRef, tab)

  useEffect(() => {
    if (!isOpen) { setDragY(0); return }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isDark = settings.theme === 'dark'
  const panelCls = isDark
    ? 'liquid-glass-dark text-slate-100 border-white/10 shadow-[0_-12px_40px_rgba(0,0,0,0.6)]'
    : 'liquid-glass text-slate-900 border-slate-200/90 shadow-[0_-12px_40px_rgba(15,23,42,0.16)]'
  const subCls = isDark ? 'bg-white/[0.07] hover:bg-white/[0.12] text-slate-200' : 'bg-slate-100/90 hover:bg-slate-200/80 text-slate-700'
  const activeCls = 'bg-[#1b88ee] text-white shadow-sm shadow-[#1b88ee]/30 font-medium'
  const maxIdx = Math.max(0, totalChapters - 1)
  const previewTitle = getChapterTitle?.(chapterIndex) || chapterTitle || `第 ${chapterIndex + 1} 章`

  const onDragStart = (e: React.TouchEvent) => { if (e.touches.length === 1) touchStartYRef.current = e.touches[0].clientY }
  const onDragMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return
    const dy = e.touches[0].clientY - touchStartYRef.current
    if (dy > 6) setDragY(dy)
  }
  const onDragEnd = () => {
    const dismiss = dragY > 64
    setDragY(0); touchStartYRef.current = null
    if (dismiss) onClose()
  }

  return (
    <div className="fixed inset-0 z-[120] flex flex-col justify-end sm:items-end sm:justify-center sm:p-5 pointer-events-none select-none">
      <div className="fixed inset-0 bg-slate-950/30 backdrop-blur-[2px] pointer-events-auto animate-in fade-in-0" onClick={onClose} />
      <div
        style={dragY > 0 ? { transform: `translateY(${dragY}px)`, transition: 'none' } : undefined}
        className={`relative z-10 w-full sm:w-[400px] rounded-t-3xl sm:rounded-3xl border pointer-events-auto overflow-hidden animate-in fade-in-0 slide-in-from-bottom sm:zoom-in-95 ${panelCls}`}
      >
        {/* Mobile Swipe Handle */}
        <div onTouchStart={onDragStart} onTouchMove={onDragMove} onTouchEnd={onDragEnd} className="sm:hidden pt-2.5 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none">
          <div className={`w-10 h-1 rounded-full ${isDark ? 'bg-white/25' : 'bg-slate-300'}`} />
        </div>

        {/* Header with Shared Sliding Pill */}
        <div className={`flex items-center justify-between px-4 h-12 border-b ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
          <div ref={tabsRef} className={`relative flex items-center gap-1 p-1 rounded-xl ${isDark ? 'bg-white/[0.06]' : 'bg-slate-100/90'}`}>
            {pill.ready && (
              <div
                aria-hidden="true"
                style={{
                  left: pill.left, width: pill.width, height: pill.height,
                  transition: pill.animate ? `left 260ms ${CONTINUITY_EASE}, width 260ms ${CONTINUITY_EASE}` : 'none',
                }}
                className="absolute top-1 rounded-lg bg-[#1b88ee] shadow-sm shadow-[#1b88ee]/30 pointer-events-none"
              />
            )}
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                data-pill-key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative z-10 px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  tab === id ? 'text-white' : isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-current/10 active:scale-90 transition-all"><X className="w-4 h-4" /></button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[64vh] overflow-y-auto text-xs">
          {tab === 'progress' && (
            <div className="space-y-4 animate-in fade-in-0">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold truncate text-sm">{previewTitle}</div>
                <span className="font-mono text-[#1b88ee] font-semibold shrink-0">{progressPercent}%</span>
              </div>
              <div className="flex items-center gap-2.5">
                <button type="button" disabled={chapterIndex <= 0} onClick={() => onSelectChapter?.(Math.max(0, chapterIndex - 1))} className={`p-2 rounded-xl disabled:opacity-35 active:scale-90 transition-all ${subCls}`}><ChevronLeft className="w-4 h-4" /></button>
                <input type="range" min={0} max={maxIdx} value={Math.min(chapterIndex, maxIdx)} onChange={(e) => onSelectChapter?.(Number(e.target.value))} className="lumina-range flex-1" />
                <button type="button" disabled={chapterIndex >= maxIdx} onClick={() => onSelectChapter?.(Math.min(maxIdx, chapterIndex + 1))} className={`p-2 rounded-xl disabled:opacity-35 active:scale-90 transition-all ${subCls}`}><ChevronRight className="w-4 h-4" /></button>
              </div>
              <div className="text-[11px] opacity-60 text-center font-mono">第 {chapterIndex + 1} / {totalChapters} 章</div>
            </div>
          )}

          {tab === 'theme' && (
            <div className="space-y-4 animate-in fade-in-0">
              <div className="space-y-2">
                <div className="flex justify-between opacity-70"><span>护眼亮度</span><span className="font-mono">{settings.brightness ?? 100}%</span></div>
                <input type="range" min={55} max={100} value={settings.brightness ?? 100} onChange={(e) => onChange({ brightness: Number(e.target.value) })} className="lumina-range w-full" />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = settings.theme === opt.theme && (settings.bgTexture || 'plain') === opt.bgTexture
                  return (
                    <button
                      key={`${opt.theme}-${opt.bgTexture}`}
                      type="button"
                      onClick={() => onChange({ theme: opt.theme, bgTexture: opt.bgTexture, eInkMode: opt.theme === 'eink' })}
                      className={`h-11 rounded-xl border flex items-center justify-center gap-1 font-medium transition-all active:scale-95 ${opt.swatch} ${opt.darkText ? 'text-slate-800' : 'text-slate-100'} ${
                        active ? 'ring-2 ring-[#1b88ee] ring-offset-1 shadow-sm scale-[1.02]' : 'hover:scale-[1.02]'
                      }`}
                    >
                      {opt.theme === 'dark' && <Moon className="w-3 h-3" />}
                      <span className="text-[11px]">{opt.label}</span>
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="opacity-70">阅读模式</span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => onChange({ continuousScroll: true })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.continuousScroll ? activeCls : subCls}`}>上下滚动</button>
                  <button type="button" onClick={() => onChange({ continuousScroll: false })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${!settings.continuousScroll ? activeCls : subCls}`}>左右翻页</button>
                </div>
              </div>
              {!settings.continuousScroll && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="opacity-70">分页栏数</span>
                    <div className="flex gap-1.5">
                      {(['single', 'dual'] as const).map((mode) => (
                        <button key={mode} type="button" onClick={() => onChange({ layoutMode: mode })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.layoutMode === mode ? activeCls : subCls}`}>{mode === 'single' ? '单栏' : '双栏'}</button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="opacity-70">翻页动画</span>
                    <div className="flex gap-1.5">
                      {PAGE_TURN_OPTIONS.map((opt) => (
                        <button key={opt.id} type="button" onClick={() => onChange({ pageTurnAnimation: opt.id })} className={`px-2.5 py-1.5 rounded-xl transition-all active:scale-95 ${(settings.pageTurnAnimation || 'curl') === opt.id ? activeCls : subCls}`}>{opt.label}</button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'font' && (
            <div className="space-y-4 animate-in fade-in-0">
              <div className="space-y-1.5">
                <div className="flex justify-between opacity-70"><span>字号</span><span className="font-mono">{settings.fontSize}px</span></div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => onChange({ fontSize: Math.max(14, settings.fontSize - 1) })} className={`p-1.5 rounded-lg active:scale-90 transition-all ${subCls}`}><Minus className="w-3.5 h-3.5" /></button>
                  <input type="range" min={14} max={28} step={1} value={settings.fontSize} onChange={(e) => onChange({ fontSize: Number(e.target.value) })} className="lumina-range flex-1" />
                  <button type="button" onClick={() => onChange({ fontSize: Math.min(28, settings.fontSize + 1) })} className={`p-1.5 rounded-lg active:scale-90 transition-all ${subCls}`}><Plus className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between opacity-70"><span>行距</span><span className="font-mono">{settings.lineHeight.toFixed(2)}</span></div>
                <input type="range" min={1.2} max={2.2} step={0.05} value={settings.lineHeight} onChange={(e) => onChange({ lineHeight: Number(e.target.value) })} className="lumina-range w-full" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between opacity-70"><span>页宽</span><span className="font-mono">{settings.pageWidth}px</span></div>
                <input type="range" min={640} max={1120} step={40} value={settings.pageWidth} onChange={(e) => onChange({ pageWidth: Number(e.target.value) })} className="lumina-range w-full" />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {FONTS.map((f) => (
                  <button key={f.id} type="button" onClick={() => onChange({ fontFamily: f.id })} className={`py-2 px-1.5 rounded-xl text-center truncate transition-all active:scale-95 ${settings.fontFamily === f.id ? activeCls : subCls}`}>{f.shortLabel}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button type="button" onClick={() => onChange({ chineseVariant: settings.chineseVariant === 'traditional' ? 'simplified' : 'traditional' })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.chineseVariant === 'traditional' ? activeCls : subCls}`}>
                  繁简：{settings.chineseVariant === 'traditional' ? '繁体' : '简体'}
                </button>
                <button type="button" onClick={() => onChange({ firstLineIndent: !settings.firstLineIndent })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.firstLineIndent !== false ? activeCls : subCls}`}>首行缩进</button>
                <button type="button" onClick={() => onChange({ dropCap: !settings.dropCap })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.dropCap ? activeCls : subCls}`}>首字下沉</button>
                <button type="button" onClick={() => onChange({ eInkMode: !settings.eInkMode })} className={`px-3 py-1.5 rounded-xl transition-all active:scale-95 ${settings.eInkMode ? activeCls : subCls}`}>墨水屏</button>
              </div>
            </div>
          )}
        </div>

        {(onOpenToc || onOpenNotesOrIdeas || onOpenAI || onOpenTTS) && (
          <div className={`sm:hidden grid grid-cols-4 border-t pb-[env(safe-area-inset-bottom,0px)] ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
            {onOpenToc && <button type="button" onClick={() => { onClose(); onOpenToc() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px] active:scale-95 transition-transform"><List className="w-4 h-4" />目录</button>}
            {onOpenNotesOrIdeas && <button type="button" onClick={() => { onClose(); onOpenNotesOrIdeas() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px] active:scale-95 transition-transform"><StickyNote className="w-4 h-4" />笔记</button>}
            {onOpenAI && <button type="button" onClick={() => { onClose(); onOpenAI() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px] active:scale-95 transition-transform"><Sparkles className="w-4 h-4" />AI 伴读</button>}
            {onOpenTTS && <button type="button" onClick={() => { onClose(); onOpenTTS() }} className={`py-2.5 flex flex-col items-center gap-1 text-[11px] active:scale-95 transition-transform ${isTtsActive ? 'text-[#1b88ee] font-semibold' : ''}`}><Headphones className="w-4 h-4" />听书</button>}
          </div>
        )}
      </div>
    </div>
  )
}
