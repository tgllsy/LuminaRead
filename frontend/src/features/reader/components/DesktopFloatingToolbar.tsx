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

const ToolTipBtn: React.FC<{
  label: string
  active?: boolean
  badge?: string
  pulse?: boolean
  onClick: () => void
  children: React.ReactNode
}> = ({ label, active = false, badge, pulse = false, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className={`group/tb w-10 h-10 rounded-xl flex items-center justify-center relative transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-90 ${
      active
        ? 'bg-[#1b88ee] text-white shadow-md shadow-[#1b88ee]/30'
        : 'hover:bg-current/10 hover:scale-[1.04]'
    }`}
  >
    {children}
    {badge && (
      <span className="absolute top-1 right-1 text-[9px] font-bold leading-none px-1 py-0.5 rounded-full bg-amber-500 text-white shadow-xs">
        {badge}
      </span>
    )}
    {pulse && (
      <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
      </span>
    )}
    <span className="pointer-events-none absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-slate-900/92 text-white text-[11px] font-medium whitespace-nowrap shadow-lg opacity-0 translate-x-1 group-hover/tb:opacity-100 group-hover/tb:translate-x-0 transition-all duration-150">
      {label}
    </span>
  </button>
)

export const DesktopFloatingToolbar: React.FC<DesktopFloatingToolbarProps> = ({
  typography, onToggleLayoutMode, showTypography, activeBottomTab, onOpenTypographyTab,
  drawerOpen, drawerTab, onOpenDrawerTab, dockSide = 'none', onOpenCopilot, isCopilotOpen = false,
  onOpenTTS, highlightsCount, isTtsActive, isTtsPlaying, onToggleChinese, onToggleBilingual, bilingualLoading = false,
}) => {
  const isDark = typography.theme === 'dark'
  const glassCls = isDark
    ? 'liquid-glass-dark text-slate-300 border-white/10'
    : 'liquid-glass text-slate-600 border-slate-200/80'
  const rightPos = isCopilotOpen
    ? 'right-[440px] xl:right-[500px]'
    : dockSide === 'right' && drawerOpen
    ? 'right-[376px]'
    : 'right-4'

  return (
    <aside
      data-no-hud-toggle="true"
      className={`hidden lg:flex flex-col gap-1 p-1.5 rounded-2xl border fixed top-1/2 -translate-y-1/2 z-30 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${rightPos} ${glassCls}`}
    >
      <ToolTipBtn label="目录" active={drawerOpen && drawerTab === 'toc'} onClick={() => onOpenDrawerTab('toc')}>
        <ListOrdered className="w-4 h-4" />
      </ToolTipBtn>
      <ToolTipBtn
        label="划线与笔记"
        active={drawerOpen && drawerTab === 'notes'}
        badge={highlightsCount > 0 ? (highlightsCount > 99 ? '99+' : String(highlightsCount)) : undefined}
        onClick={() => onOpenDrawerTab('notes')}
      >
        <Highlighter className="w-4 h-4" />
      </ToolTipBtn>
      <ToolTipBtn label="书内搜索" active={drawerOpen && drawerTab === 'search'} onClick={() => onOpenDrawerTab('search')}>
        <Search className="w-4 h-4" />
      </ToolTipBtn>
      <div className="h-px bg-current/10 my-0.5 mx-1.5" />
      <ToolTipBtn label="字体与排版" active={showTypography && activeBottomTab === 'font'} onClick={() => onOpenTypographyTab('font')}>
        <Type className="w-4 h-4" />
      </ToolTipBtn>
      <ToolTipBtn label="主题与肌理" active={showTypography && activeBottomTab === 'theme'} onClick={() => onOpenTypographyTab('theme')}>
        {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </ToolTipBtn>
      <ToolTipBtn label={typography.layoutMode === 'dual' ? '切换单栏' : '切换双栏'} active={typography.layoutMode === 'dual'} onClick={onToggleLayoutMode}>
        <Columns2 className="w-4 h-4" />
      </ToolTipBtn>
      {onToggleBilingual && (
        <ToolTipBtn label={bilingualLoading ? '双语翻译中...' : '双语对照'} active={typography.bilingualMode} onClick={onToggleBilingual}>
          <Languages className="w-4 h-4" />
        </ToolTipBtn>
      )}
      {onToggleChinese && (
        <ToolTipBtn
          label="繁简转换"
          active={Boolean(typography.chineseVariant && typography.chineseVariant !== 'original')}
          onClick={onToggleChinese}
        >
          <span className="text-xs font-bold">{typography.chineseVariant === 'traditional' ? '繁' : '简'}</span>
        </ToolTipBtn>
      )}
      <div className="h-px bg-current/10 my-0.5 mx-1.5" />
      <ToolTipBtn label={isTtsPlaying ? '听书播放中' : '神经语音听书'} active={isTtsActive} pulse={isTtsPlaying} onClick={onOpenTTS}>
        <Headphones className="w-4 h-4" />
      </ToolTipBtn>
      <ToolTipBtn label="AI 伴读" active={isCopilotOpen} onClick={onOpenCopilot}>
        <Sparkles className="w-4 h-4" />
      </ToolTipBtn>
    </aside>
  )
}
