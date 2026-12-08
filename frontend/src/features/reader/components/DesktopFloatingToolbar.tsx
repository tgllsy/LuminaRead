import React from 'react'
import { ListOrdered, Highlighter, Search, Columns2, Sun, Moon, Headphones, Languages, Type, Sparkles } from 'lucide-react'
import type { ReaderTypography } from '../types'
import type { WeReadBottomTab } from '../../reader-controls'

interface DesktopFloatingToolbarProps {
  typography: ReaderTypography
  onToggleLayoutMode: () => void
  showTypography: boolean
  activeBottomTab: WeReadBottomTab
  onOpenTypographyTab: (tab: WeReadBottomTab) => void
  drawerOpen: boolean
  drawerTab: 'toc' | 'search' | 'notes' | 'bookmarks'
  onOpenDrawerTab: (tab: 'toc' | 'search' | 'notes') => void
  dockSide?: 'left' | 'right' | 'none'
  onOpenCopilot: () => void
  isCopilotOpen?: boolean
  onOpenTTS: () => void
  highlightsCount: number
  isTtsActive: boolean
  isTtsPlaying: boolean
  isTtsAmbientActive: boolean
  onToggleChinese?: () => void
  onToggleBilingual?: () => void
  bilingualLoading?: boolean
}

export const DesktopFloatingToolbar: React.FC<DesktopFloatingToolbarProps> = ({
  typography, onToggleLayoutMode, showTypography, activeBottomTab, onOpenTypographyTab,
  drawerOpen, drawerTab, onOpenDrawerTab, dockSide = 'none', onOpenCopilot, isCopilotOpen = false,
  onOpenTTS, highlightsCount, isTtsActive, onToggleChinese, onToggleBilingual, bilingualLoading = false,
}) => {
  const isDark = typography.theme === 'dark'
  const baseCls = isDark
    ? 'bg-[#1a1d24]/92 border-slate-700/80 text-slate-300'
    : 'bg-white/92 border-slate-200/90 text-slate-600'
  const activeCls = 'bg-[#1b88ee] text-white'
  const itemCls = (active: boolean) => `w-10 h-10 rounded-xl flex items-center justify-center transition-colors relative ${active ? activeCls : 'hover:bg-current/10'}`
  const rightPos = isCopilotOpen ? 'right-[440px] xl:right-[500px]' : dockSide === 'right' && drawerOpen ? 'right-[376px]' : 'right-4'

  return (
    <aside
      data-no-hud-toggle="true"
      className={`hidden lg:flex flex-col gap-1 p-1.5 rounded-2xl border shadow-lg backdrop-blur-md fixed top-1/2 -translate-y-1/2 z-30 transition-all ${rightPos} ${baseCls}`}
    >
      <button type="button" onClick={() => onOpenDrawerTab('toc')} className={itemCls(drawerOpen && drawerTab === 'toc')} title="目录"><ListOrdered className="w-4 h-4" /></button>
      <button type="button" onClick={() => onOpenDrawerTab('notes')} className={itemCls(drawerOpen && drawerTab === 'notes')} title="划线与笔记">
        <Highlighter className="w-4 h-4" />
        {highlightsCount > 0 && <span className="absolute top-1 right-1 text-[9px] font-bold leading-none px-1 rounded-full bg-amber-500 text-white">{highlightsCount > 99 ? '99+' : highlightsCount}</span>}
      </button>
      <button type="button" onClick={() => onOpenDrawerTab('search')} className={itemCls(drawerOpen && drawerTab === 'search')} title="书内搜索"><Search className="w-4 h-4" /></button>
      <div className="h-px bg-current/10 my-0.5" />
      <button type="button" onClick={() => onOpenTypographyTab('font')} className={itemCls(showTypography && activeBottomTab === 'font')} title="排版设置"><Type className="w-4 h-4" /></button>
      <button type="button" onClick={() => onOpenTypographyTab('theme')} className={itemCls(showTypography && activeBottomTab === 'theme')} title="主题背景">{isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}</button>
      <button type="button" onClick={onToggleLayoutMode} className={itemCls(typography.layoutMode === 'dual')} title="单双栏切换"><Columns2 className="w-4 h-4" /></button>
      {onToggleBilingual && (
        <button type="button" onClick={onToggleBilingual} className={itemCls(typography.bilingualMode)} title={bilingualLoading ? '翻译中...' : '双语对照'}><Languages className="w-4 h-4" /></button>
      )}
      {onToggleChinese && (
        <button type="button" onClick={onToggleChinese} className={`${itemCls(Boolean(typography.chineseVariant && typography.chineseVariant !== 'original'))} text-xs font-bold`} title="繁简转换">
          {typography.chineseVariant === 'traditional' ? '繁' : '简'}
        </button>
      )}
      <div className="h-px bg-current/10 my-0.5" />
      <button type="button" onClick={onOpenTTS} className={itemCls(isTtsActive)} title="语音朗读"><Headphones className="w-4 h-4" /></button>
      <button type="button" onClick={onOpenCopilot} className={itemCls(isCopilotOpen)} title="AI 伴读"><Sparkles className="w-4 h-4" /></button>
    </aside>
  )
}
