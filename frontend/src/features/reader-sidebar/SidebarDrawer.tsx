import React, { useMemo } from 'react'
import { X, Pin, PinOff } from 'lucide-react'
import type { SidebarDrawerProps } from './types'
import { TocTab, SearchInBookTab, HighlightsTab, BookmarksTab } from './components/SidebarTabs'

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  isOpen, isPinned = false, canPin = false, onTogglePin, dockSide, theme = 'light',
  activeTab, onTabChange, onClose, book, toc, currentChapterIndex,
  highlights, bookmarks, initialSearchQuery = '',
  onSelectChapter, onDeleteHighlight, onDeleteBookmark,
}) => {
  const isDark = theme === 'dark'
  const effectiveDock = dockSide ?? (isPinned ? 'right' : 'none')
  const isDocked = Boolean(effectiveDock !== 'none' && isPinned && canPin)
  const isLeftDock = effectiveDock === 'left'
  const closeIfOverlay = () => { if (!isDocked) onClose() }

  const safeToc = useMemo(() => (Array.isArray(toc) ? toc : []), [toc])
  const safeHighlights = useMemo(() => (Array.isArray(highlights) ? highlights : []), [highlights])
  const safeBookmarks = useMemo(() => (Array.isArray(bookmarks) ? bookmarks : []), [bookmarks])

  if (!isOpen) return null

  const normalizedTab = activeTab === 'highlights' ? 'notes' : activeTab
  const drawer = (
    <aside
      data-no-hud-toggle="true"
      onClick={(e) => e.stopPropagation()}
      className={`fixed top-0 bottom-0 ${isLeftDock ? 'left-0 border-r' : 'right-0 border-l'} w-full sm:w-[340px] lg:w-[360px] xl:w-[380px] h-dvh z-50 flex flex-col shadow-2xl select-text ${
        isDark ? 'bg-[#1a1d24]/95 text-slate-100 border-slate-800' : 'bg-white/95 text-slate-900 border-slate-200'
      }`}
    >
      <header className={`p-3 border-b space-y-2 shrink-0 ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold truncate">{book.title}</div>
          <div className="flex items-center gap-1 shrink-0">
            {canPin && onTogglePin && (
              <button type="button" onClick={onTogglePin} className="p-1.5 rounded-lg hover:bg-current/10" title={isPinned ? '取消固定' : '固定侧栏'}>
                {isPinned ? <PinOff className="w-3.5 h-3.5 text-[#1b88ee]" /> : <Pin className="w-3.5 h-3.5" />}
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1 text-xs">
          {([
            { id: 'toc', label: `目录 (${safeToc.length})` },
            { id: 'notes', label: `笔记 (${safeHighlights.length})` },
            { id: 'bookmarks', label: `书签 (${safeBookmarks.length})` },
            { id: 'search', label: '搜索' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`py-1.5 rounded-lg font-medium truncate ${normalizedTab === t.id ? 'bg-[#1b88ee] text-white' : 'hover:bg-current/5 opacity-75'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {normalizedTab === 'toc' && <TocTab toc={safeToc} currentChapterIndex={currentChapterIndex} isDark={isDark} onSelectChapter={onSelectChapter} onCloseIfOverlay={closeIfOverlay} />}
        {normalizedTab === 'search' && <SearchInBookTab bookId={book.id} initialQuery={initialSearchQuery} isDark={isDark} onSelectChapter={onSelectChapter} onCloseIfOverlay={closeIfOverlay} />}
        {normalizedTab === 'notes' && <HighlightsTab book={book} highlights={safeHighlights} isDark={isDark} onSelectChapter={onSelectChapter} onDeleteHighlight={onDeleteHighlight} onCloseIfOverlay={closeIfOverlay} />}
        {normalizedTab === 'bookmarks' && <BookmarksTab bookmarks={safeBookmarks} isDark={isDark} onSelectChapter={onSelectChapter} onDeleteBookmark={onDeleteBookmark} onCloseIfOverlay={closeIfOverlay} />}
      </div>
    </aside>
  )

  if (isDocked) return drawer
  return <div data-no-hud-toggle="true" onClick={onClose} className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs">{drawer}</div>
}

export default SidebarDrawer
