import React from 'react'
import { ArrowLeft, BookmarkPlus, Languages, Search, Highlighter, X, Headphones, FileText } from 'lucide-react'
import type { BookSummary, ReaderTypography, PdfMode } from '../types'
import { getEffectiveThemeStyle } from '../constants'
import { useTypographyStore } from '../../../stores/typographyStore'

interface ReaderTopNavbarProps {
  book: BookSummary
  chapterTitle: string
  chapterIndex: number
  totalChapters: number
  progressPercent: number
  typography: ReaderTypography
  openTabBooks: BookSummary[]
  onSwitchBookTab: (bookId: string) => void
  onCloseBookTab?: (bookId: string) => void
  onBackToShelf: () => void
  onToggleBilingual: () => void
  bilingualLoading: boolean
  onAddBookmark: () => void
  pdfMode: PdfMode
  onTogglePdfMode: () => void
  immersiveHudVisible: boolean
  showTypography: boolean
  onOpenImmersiveHud: () => void
  onOpenSearch: () => void
  onOpenNotes: () => void
  hasHighlights: boolean
  readingEstimateText?: string
  onOpenTTS?: () => void
}

export const ReaderTopNavbar: React.FC<ReaderTopNavbarProps> = (props) => {
  const {
    book, chapterTitle, chapterIndex, totalChapters, progressPercent, typography,
    openTabBooks, onSwitchBookTab, onCloseBookTab, onBackToShelf, onToggleBilingual,
    bilingualLoading, onAddBookmark, pdfMode, onTogglePdfMode, immersiveHudVisible,
    showTypography, onOpenImmersiveHud, onOpenSearch, onOpenNotes, hasHighlights,
    readingEstimateText, onOpenTTS,
  } = props
  const themeStyle = getEffectiveThemeStyle(typography)
  const isDark = typography.theme === 'dark'
  const toggleChineseVariant = useTypographyStore((s) => s.toggleChineseVariant)
  const variant = typography.chineseVariant
  const pdfLabel = pdfMode === 'page_canvas' ? '原版' : pdfMode === 'text_only' ? '纯文' : '混合'
  const iconBtn = 'p-1.5 rounded-lg hover:bg-current/10 active:scale-95 transition-all'

  return (
    <>
      {/* Desktop Frosted Header */}
      <header className={`hidden lg:flex sticky top-0 z-30 h-12 px-4 items-center justify-between gap-3 border-b select-none ${isDark ? 'liquid-glass-dark' : 'liquid-glass'} ${themeStyle.header}`}>
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" onClick={onBackToShelf} className="px-2.5 py-1.5 rounded-xl hover:bg-current/10 active:scale-95 transition-all text-xs font-medium flex items-center gap-1 shrink-0">
            <ArrowLeft className="w-3.5 h-3.5" />书架
          </button>
          <span className="h-3.5 w-px bg-current/15 shrink-0" />
          {openTabBooks.length > 1 ? (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-md">
              {openTabBooks.map((tb) => {
                const active = tb.id === book.id
                return (
                  <div
                    key={tb.id}
                    onClick={() => onSwitchBookTab(tb.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs cursor-pointer shrink-0 transition-all ${
                      active ? 'bg-[#1b88ee]/15 text-[#1b88ee] font-semibold shadow-2xs' : 'opacity-65 hover:opacity-100 hover:bg-current/5'
                    }`}
                  >
                    <span className="truncate max-w-[120px]">{tb.title}</span>
                    {onCloseBookTab && openTabBooks.length > 1 && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); onCloseBookTab(tb.id) }} className="hover:text-rose-500 transition-colors"><X className="w-3 h-3" /></button>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-xs font-semibold truncate max-w-xs">{book.title}</div>
          )}
          <span className="opacity-30 text-xs">/</span>
          <span className="text-xs opacity-65 truncate max-w-[220px]">{chapterTitle}</span>
        </div>

        <div className="flex items-center gap-1 text-xs shrink-0">
          <span className="font-mono opacity-60 mr-2 text-[11px]">{chapterIndex + 1}/{totalChapters} · {progressPercent}%{readingEstimateText ? ` · ${readingEstimateText}` : ''}</span>
          {book.format === 'pdf' && (
            <button type="button" onClick={onTogglePdfMode} className="px-2.5 py-1 rounded-lg hover:bg-current/10 active:scale-95 transition-all flex items-center gap-1" title="切换 PDF 视图">
              <FileText className="w-3.5 h-3.5" />{pdfLabel}
            </button>
          )}
          <button type="button" onClick={() => toggleChineseVariant(`${book.title}${chapterTitle}`)} className={`px-2 py-1 rounded-lg hover:bg-current/10 active:scale-95 transition-all ${variant && variant !== 'original' ? 'text-[#1b88ee] font-bold bg-[#1b88ee]/10' : ''}`} title="繁简切换">
            {variant === 'traditional' ? '繁' : '简'}
          </button>
          <button type="button" onClick={onToggleBilingual} className={`${iconBtn} ${typography.bilingualMode ? 'text-[#1b88ee] bg-[#1b88ee]/10' : ''}`} title={bilingualLoading ? '翻译中...' : '双语对照'}>
            <Languages className="w-4 h-4" />
          </button>
          <button type="button" onClick={onAddBookmark} className={iconBtn} title="添加书签"><BookmarkPlus className="w-4 h-4" /></button>
          <button type="button" onClick={onOpenSearch} className={iconBtn} title="书内搜索"><Search className="w-4 h-4" /></button>
          <button type="button" onClick={onOpenNotes} className={`${iconBtn} ${hasHighlights ? 'text-amber-500' : ''}`} title="划线与笔记"><Highlighter className="w-4 h-4" /></button>
          {onOpenTTS && <button type="button" onClick={onOpenTTS} className={iconBtn} title="语音朗读"><Headphones className="w-4 h-4" /></button>}
        </div>
      </header>

      {/* Mobile Compact Header */}
      <div
        onClick={onOpenImmersiveHud}
        className={`lg:hidden sticky top-0 z-20 px-4 py-1.5 pt-[calc(0.375rem+env(safe-area-inset-top,0px))] flex items-center justify-between text-[11px] cursor-pointer select-none transition-opacity duration-200 ${
          immersiveHudVisible || showTypography ? 'opacity-0 pointer-events-none' : 'opacity-65 hover:opacity-100'
        } ${themeStyle.subtext}`}
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          <button type="button" onClick={(e) => { e.stopPropagation(); onBackToShelf() }} className="flex items-center gap-1 shrink-0 font-medium active:scale-95 transition-transform">
            <ArrowLeft className="w-3.5 h-3.5" />书架
          </button>
          <span className="opacity-40">·</span>
          <span className="truncate">{chapterTitle}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 font-mono">
          <span>{chapterIndex + 1}/{totalChapters} · {progressPercent}%</span>
          {book.format === 'pdf' && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onTogglePdfMode() }} className="px-1.5 py-0.5 rounded bg-current/10 font-sans text-[10px]">{pdfLabel}</button>
          )}
        </div>
      </div>
    </>
  )
}
