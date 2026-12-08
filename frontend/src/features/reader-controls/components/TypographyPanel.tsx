import React, { useEffect, useState } from 'react'
import { X, ChevronLeft, ChevronRight, List, StickyNote, Sparkles, Headphones, Sun, Type, SlidersHorizontal } from 'lucide-react'
import type { TypographyPanelProps, WeReadBottomTab } from '../types'
import { FONTS, THEME_OPTIONS } from '../constants'

export const TypographyPanel: React.FC<TypographyPanelProps> = ({
  isOpen, onClose, settings, onChange, activeTab: propTab, onTabChange,
  chapterIndex = 0, totalChapters = 1, chapterTitle = '', progressPercent = 0,
  onSelectChapter, onOpenToc, onOpenNotesOrIdeas, onOpenAI, onOpenTTS, isTtsActive, getChapterTitle,
}) => {
  const [innerTab, setInnerTab] = useState<WeReadBottomTab>(propTab || 'font')
  const tab = propTab || innerTab
  const setTab = (t: WeReadBottomTab) => { setInnerTab(t); onTabChange?.(t) }

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const isDark = settings.theme === 'dark'
  const panelCls = isDark
    ? 'bg-[#181b22]/95 text-slate-100 border-slate-800'
    : 'bg-white/95 text-slate-900 border-slate-200'
  const subCls = isDark ? 'bg-slate-800/80 text-slate-200' : 'bg-slate-100 text-slate-700'
  const maxIdx = Math.max(0, totalChapters - 1)
  const previewTitle = getChapterTitle?.(chapterIndex) || chapterTitle || `第 ${chapterIndex + 1} 章`

  return (
    <div className="fixed inset-0 z-[120] flex flex-col justify-end sm:items-end sm:justify-center sm:p-4 pointer-events-none">
      <div className="fixed inset-0 bg-black/25 pointer-events-auto" onClick={onClose} />
      <div className={`relative z-10 w-full sm:w-[380px] rounded-t-2xl sm:rounded-2xl border shadow-2xl backdrop-blur-xl pointer-events-auto overflow-hidden ${panelCls}`}>
        {/* Tabs Header */}
        <div className={`flex items-center justify-between px-4 h-12 border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
          <div className="flex items-center gap-1">
            {([
              { id: 'progress', label: '进度', icon: SlidersHorizontal },
              { id: 'theme', label: '主题', icon: Sun },
              { id: 'font', label: '排版', icon: Type },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  tab === id ? 'bg-[#1b88ee] text-white' : isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
          {tab === 'progress' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium truncate">{previewTitle}</div>
                <span className="font-mono text-slate-400 shrink-0">{progressPercent}%</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={chapterIndex <= 0}
                  onClick={() => onSelectChapter?.(Math.max(0, chapterIndex - 1))}
                  className={`p-2 rounded-lg disabled:opacity-40 ${subCls}`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={maxIdx}
                  value={Math.min(chapterIndex, maxIdx)}
                  onChange={(e) => onSelectChapter?.(Number(e.target.value))}
                  className="flex-1 accent-[#1b88ee] cursor-pointer"
                />
                <button
                  type="button"
                  disabled={chapterIndex >= maxIdx}
                  onClick={() => onSelectChapter?.(Math.min(maxIdx, chapterIndex + 1))}
                  className={`p-2 rounded-lg disabled:opacity-40 ${subCls}`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="text-[11px] text-slate-400 text-center">第 {chapterIndex + 1} / {totalChapters} 章</div>
            </div>
          )}

          {tab === 'theme' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-slate-400">
                  <span>亮度</span>
                  <span className="font-mono">{settings.brightness ?? 100}%</span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={100}
                  value={settings.brightness ?? 100}
                  onChange={(e) => onChange({ brightness: Number(e.target.value) })}
                  className="w-full accent-[#1b88ee] cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = settings.theme === opt.theme && (settings.bgTexture || 'plain') === opt.bgTexture
                  return (
                    <button
                      key={`${opt.theme}-${opt.bgTexture}`}
                      type="button"
                      onClick={() => onChange({ theme: opt.theme, bgTexture: opt.bgTexture })}
                      className={`h-11 rounded-xl border flex items-center justify-center font-medium transition-all ${opt.swatch} ${
                        opt.theme === 'dark' ? 'text-slate-100' : 'text-slate-800'
                      } ${active ? 'ring-2 ring-[#1b88ee] ring-offset-1' : ''}`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-400">阅读模式</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChange({ continuousScroll: true })}
                    className={`px-3 py-1.5 rounded-lg ${settings.continuousScroll ? 'bg-[#1b88ee] text-white' : subCls}`}
                  >
                    上下滚动
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ continuousScroll: false })}
                    className={`px-3 py-1.5 rounded-lg ${!settings.continuousScroll ? 'bg-[#1b88ee] text-white' : subCls}`}
                  >
                    左右翻页
                  </button>
                </div>
              </div>
              {!settings.continuousScroll && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">分页栏数</span>
                  <div className="flex gap-1.5">
                    {(['single', 'dual'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onChange({ layoutMode: mode })}
                        className={`px-3 py-1.5 rounded-lg ${settings.layoutMode === mode ? 'bg-[#1b88ee] text-white' : subCls}`}
                      >
                        {mode === 'single' ? '单栏' : '双栏'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'font' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400"><span>字号</span><span className="font-mono">{settings.fontSize}px</span></div>
                <input type="range" min={14} max={28} step={1} value={settings.fontSize} onChange={(e) => onChange({ fontSize: Number(e.target.value) })} className="w-full accent-[#1b88ee]" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400"><span>行距</span><span className="font-mono">{settings.lineHeight.toFixed(2)}</span></div>
                <input type="range" min={1.2} max={2.2} step={0.05} value={settings.lineHeight} onChange={(e) => onChange({ lineHeight: Number(e.target.value) })} className="w-full accent-[#1b88ee]" />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-slate-400"><span>页宽</span><span className="font-mono">{settings.pageWidth}px</span></div>
                <input type="range" min={640} max={1120} step={40} value={settings.pageWidth} onChange={(e) => onChange({ pageWidth: Number(e.target.value) })} className="w-full accent-[#1b88ee]" />
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {FONTS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChange({ fontFamily: f.id })}
                    className={`py-2 px-1.5 rounded-lg text-center truncate ${settings.fontFamily === f.id ? 'bg-[#1b88ee] text-white font-medium' : subCls}`}
                  >
                    {f.shortLabel}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onChange({ chineseVariant: settings.chineseVariant === 'traditional' ? 'simplified' : 'traditional' })}
                  className={`px-3 py-1.5 rounded-lg ${settings.chineseVariant === 'traditional' ? 'bg-[#1b88ee] text-white' : subCls}`}
                >
                  繁简: {settings.chineseVariant === 'traditional' ? '繁体' : '简体'}
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ firstLineIndent: !settings.firstLineIndent })}
                  className={`px-3 py-1.5 rounded-lg ${settings.firstLineIndent ? 'bg-[#1b88ee] text-white' : subCls}`}
                >
                  首行缩进
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Quick Action Footer */}
        {(onOpenToc || onOpenNotesOrIdeas || onOpenAI || onOpenTTS) && (
          <div className={`sm:hidden grid grid-cols-4 border-t ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
            {onOpenToc && <button type="button" onClick={() => { onClose(); onOpenToc() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px]"><List className="w-4 h-4" />目录</button>}
            {onOpenNotesOrIdeas && <button type="button" onClick={() => { onClose(); onOpenNotesOrIdeas() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px]"><StickyNote className="w-4 h-4" />笔记</button>}
            {onOpenAI && <button type="button" onClick={() => { onClose(); onOpenAI() }} className="py-2.5 flex flex-col items-center gap-1 text-[11px]"><Sparkles className="w-4 h-4" />AI 伴读</button>}
            {onOpenTTS && <button type="button" onClick={() => { onClose(); onOpenTTS() }} className={`py-2.5 flex flex-col items-center gap-1 text-[11px] ${isTtsActive ? 'text-[#1b88ee]' : ''}`}><Headphones className="w-4 h-4" />听书</button>}
          </div>
        )}
      </div>
    </div>
  )
}
