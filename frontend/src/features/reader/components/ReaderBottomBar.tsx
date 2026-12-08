import React from 'react'
import { X, Headphones, Sparkles } from 'lucide-react'
import type { ReaderTypography, ReturnAnchorState } from '../types'

interface ReaderBottomBarProps {
  typography: ReaderTypography
  isScrolling: boolean
  immersiveHudVisible: boolean
  showTypography: boolean
  showAmbientTTS: boolean
  drawerOpen: boolean
  isCopilotOpen: boolean
  hasSelection: boolean
  hasFootnoteModal: boolean
  isTtsActive: boolean
  isTtsPlaying: boolean
  isTtsAmbientActive: boolean
  onOpenCopilot: () => void
  onOpenTTS: () => void
  bookmarkToast: string
  returnAnchor: ReturnAnchorState | null
  onReturnToAnchor: () => void
  onClearReturnAnchor: () => void
  readingEstimateText?: string
  isPageCanvas?: boolean
}

export const ReaderBottomBar: React.FC<ReaderBottomBarProps> = ({
  typography, isScrolling, immersiveHudVisible, showTypography, showAmbientTTS,
  drawerOpen, isCopilotOpen, hasSelection, hasFootnoteModal, isTtsActive,
  onOpenCopilot, onOpenTTS, bookmarkToast, returnAnchor, onReturnToAnchor, onClearReturnAnchor,
}) => {
  const isDark = typography.theme === 'dark'
  const hideOrbs = isScrolling || immersiveHudVisible || showTypography || showAmbientTTS || drawerOpen || isCopilotOpen || hasSelection || hasFootnoteModal
  const pillCls = isDark ? 'bg-slate-900/90 border-slate-700 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-800'

  return (
    <>
      {bookmarkToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-lg pointer-events-none">
          {bookmarkToast}
        </div>
      )}

      {returnAnchor && (
        <div data-no-hud-toggle="true" className={`fixed bottom-16 left-4 z-40 flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-lg text-xs ${pillCls}`}>
          <button type="button" onClick={onReturnToAnchor} className="text-[#1b88ee] font-medium hover:underline">
            ↩ 返回 {returnAnchor.label}
          </button>
          <button type="button" onClick={onClearReturnAnchor} className="opacity-60 hover:opacity-100"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {!hideOrbs && (
        <div data-no-hud-toggle="true" className="lg:hidden fixed right-4 bottom-5 z-40 flex items-center gap-2">
          <button type="button" onClick={onOpenCopilot} className={`w-10 h-10 rounded-full border shadow-lg flex items-center justify-center ${pillCls}`} title="AI 伴读">
            <Sparkles className="w-4 h-4 text-amber-500" />
          </button>
          <button type="button" onClick={onOpenTTS} className={`w-10 h-10 rounded-full border shadow-lg flex items-center justify-center ${isTtsActive ? 'bg-[#1b88ee] text-white border-[#1b88ee]' : pillCls}`} title="语音朗读">
            <Headphones className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  )
}
