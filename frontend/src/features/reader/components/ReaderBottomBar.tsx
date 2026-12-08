import React, { useState, useRef, useEffect } from 'react'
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
  drawerOpen, isCopilotOpen, hasSelection, hasFootnoteModal, isTtsActive, isTtsPlaying,
  onOpenCopilot, onOpenTTS, bookmarkToast, returnAnchor, onReturnToAnchor, onClearReturnAnchor,
}) => {
  const isDark = typography.theme === 'dark'
  const [swipedHidden, setSwipedHidden] = useState(false)
  const touchStartYRef = useRef<number | null>(null)

  useEffect(() => {
    if (!isScrolling) setSwipedHidden(false)
  }, [isScrolling])

  const suppressOrbs = immersiveHudVisible || showTypography || showAmbientTTS || drawerOpen || isCopilotOpen || hasSelection || hasFootnoteModal
  const hideOrbs = suppressOrbs || isScrolling || swipedHidden
  const pillCls = isDark
    ? 'liquid-glass-dark border-white/15 text-slate-100'
    : 'liquid-glass border-slate-200/90 text-slate-800'

  return (
    <>
      {bookmarkToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-full bg-slate-900/92 text-white text-xs font-medium shadow-xl backdrop-blur-md pointer-events-none animate-in fade-in-0 slide-in-from-top-2">
          {bookmarkToast}
        </div>
      )}

      {returnAnchor && (
        <div
          data-no-hud-toggle="true"
          className={`fixed bottom-16 left-4 z-40 flex items-center gap-2 px-3.5 py-2 rounded-full border shadow-lg text-xs animate-in fade-in-0 slide-in-from-bottom-2 ${pillCls}`}
        >
          <button type="button" onClick={onReturnToAnchor} className="text-[#1b88ee] font-semibold hover:underline active:scale-95 transition-transform">
            ↩ 返回 {returnAnchor.label}
          </button>
          <button type="button" onClick={onClearReturnAnchor} className="opacity-60 hover:opacity-100"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {!suppressOrbs && (
        <div
          data-no-hud-toggle="true"
          onTouchStart={(e) => { touchStartYRef.current = e.touches[0]?.clientY ?? null }}
          onTouchMove={(e) => {
            if (touchStartYRef.current !== null && (e.touches[0]?.clientY ?? 0) - touchStartYRef.current > 24) setSwipedHidden(true)
          }}
          onTouchEnd={() => { touchStartYRef.current = null }}
          className={`lg:hidden fixed right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom,0px)+0.5rem)] z-40 flex items-center gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            hideOrbs ? 'opacity-0 translate-y-12 scale-90 pointer-events-none' : 'opacity-100 translate-y-0 scale-100'
          }`}
        >
          <button
            type="button"
            onClick={onOpenCopilot}
            className={`w-11 h-11 rounded-full border shadow-lg flex items-center justify-center active:scale-90 transition-transform ${pillCls}`}
            title="AI 伴读"
          >
            <Sparkles className="w-4 h-4 text-amber-500" />
          </button>
          <button
            type="button"
            onClick={onOpenTTS}
            className={`relative w-11 h-11 rounded-full border shadow-lg flex items-center justify-center active:scale-90 transition-transform ${
              isTtsActive ? 'bg-[#1b88ee] text-white border-[#1b88ee] shadow-[#1b88ee]/35' : pillCls
            }`}
            title="语音朗读"
          >
            <Headphones className="w-4 h-4" />
            {isTtsPlaying && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-slate-900 animate-pulse" />}
          </button>
        </div>
      )}
    </>
  )
}
