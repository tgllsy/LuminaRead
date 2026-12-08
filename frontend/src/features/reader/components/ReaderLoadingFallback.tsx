import React from 'react'
import { Loader2, ArrowLeft, RefreshCw } from 'lucide-react'
import type { BookSummary } from '../types'

interface ReaderLoadingFallbackProps {
  isHidden?: boolean
  fallbackBook?: BookSummary
  loadError?: string | null
  onRetry?: () => void
  onBackToShelf?: () => void
}

export const ReaderLoadingFallback: React.FC<ReaderLoadingFallbackProps> = ({
  isHidden = false, fallbackBook, loadError, onRetry, onBackToShelf,
}) => {
  if (isHidden) return null
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-6 text-center gap-4 bg-[#faf6ee] dark:bg-[#0f1117] text-slate-700 dark:text-slate-200">
      {loadError ? (
        <>
          <div className="text-sm font-medium text-rose-500 max-w-md">{loadError}</div>
          <div className="flex items-center gap-2">
            {onRetry && (
              <button type="button" onClick={onRetry} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white text-xs font-medium flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" />重试加载
              </button>
            )}
            {onBackToShelf && (
              <button type="button" onClick={onBackToShelf} className="px-4 py-2 rounded-xl border border-current/20 text-xs flex items-center gap-1.5">
                <ArrowLeft className="w-3.5 h-3.5" />返回书架
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <Loader2 className="w-7 h-7 animate-spin text-[#1b88ee]" />
          <div className="text-sm font-medium">{fallbackBook?.title || '正在加载书籍内容...'}</div>
        </>
      )}
    </div>
  )
}
