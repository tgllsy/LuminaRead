import React, { useEffect, useMemo, useRef, useState } from 'react'
import { X, Pin, PinOff } from 'lucide-react'
import { useSlidingPill } from '../../shared/helpers/motionHelpers'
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

  const [hasRendered, setHasRendered] = useState(isOpen)
  useEffect(() => { if (isOpen) setHasRendered(true) }, [isOpen])

  const safeToc = useMemo(() => (Array.isArray(toc) ? toc : []), [toc])
  const safeHighlights = useMemo(() => (Array.isArray(highlights) ? highlights : []), [highlights])
  const safeBookmarks = useMemo(() => (Array.isArray(bookmarks) ? bookmarks : []), [bookmarks])

  const normalizedTab = activeTab === 'highlights' ? 'notes' : activeTab
  const tabsRef = useRef<HTMLDivElement | null>(null)
  const tabPill = useSlidingPill(tabsRef, normalizedTab)

  if (!hasRendered && !isOpen) return null

  const hiddenSlideCls = isLeftDock ? '-translate-x-full' : 'translate-x-full'
  const drawer = (
    <aside
      data-no-hud-toggle="true"
      aria-hidden={!isOpen}
      onClick={(e) => e.stopPropagation()}
      className={`fixed top-0 bottom-0 ${isLeftDock ? 'left-0 border-r' : 'right-0 border-l'} w-full sm:w-[340px] lg:w-[360px] xl:w-[380px] h-dvh z-50 flex flex-col select-text transition-all duration-300 ease-[cubic-bezier(.32,.72,0,1)] ${
        isOpen ? 'translate-x-0 opacity-100' : `${hiddenSlideCls} opacity-0 pointer-events-none`
      } ${isDark ? 'liquid-glass-dark text-slate-100' : 'liquid-glass text-slate-900'}`}
    >
      <header className={`p-3 border-b space-y-2.5 shrink-0 ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-semibold truncate">{book.title}</div>
          <div className="flex items-center gap-1 shrink-0">
            {canPin && onTogglePin && (
              <button type="button" onClick={onTogglePin} className="p-1.5 rounded-lg hover:bg-current/10 active:scale-90 transition-all" title={isPinned ? '取消固定' : '固定侧栏'}>
                {isPinned ? <PinOff className="w-3.5 h-3.5 text-[#1b88ee]" /> : <Pin className="w-3.5 h-3.5" />}
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 active:scale-90 transition-all"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div ref={tabsRef} className={`relative grid grid-cols-4 gap-1 p-0.5 rounded-xl text-xs ${isDark ? 'bg-white/[0.06]' : 'bg-slate-900/[0.05]'}`}>
          {tabPill.ready && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 rounded-lg bg-[#1b88ee] shadow-sm shadow-[#1b88ee]/30"
              style={{
                left: `${tabPill.left}px`,
                width: `${tabPill.width}px`,
                height: `${tabPill.height}px`,
                transition: tabPill.animate ? 'left 260ms cubic-bezier(0.32, 0.72, 0, 1), width 260ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none',
              }}
            />
          )}
          {([
            { id: 'toc', label: `目录 (${safeToc.length})` },
            { id: 'notes', label: `笔记 (${safeHighlights.length})` },
            { id: 'bookmarks', label: `书签 (${safeBookmarks.length})` },
            { id: 'search', label: '搜索' },
          ] as const).map((t) => (
            <button
              key={t.id}
              data-pill-key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`relative z-10 py-1.5 rounded-lg font-medium truncate transition-colors ${normalizedTab === t.id ? 'text-white' : 'hover:opacity-100 opacity-70'}`}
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
  return (
    <>
      <div
        data-no-hud-toggle="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />
      {drawer}
    </>
  )
}

export default SidebarDrawer
