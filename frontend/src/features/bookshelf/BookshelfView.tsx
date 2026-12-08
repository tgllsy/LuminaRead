import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  Upload, Search, LayoutGrid, List, Plus, Compass, BarChart3, StickyNote, Loader2, X,
} from 'lucide-react'
import type { BookshelfViewProps, BookSummary, ReadingLibrary, BookshelfViewMode, LibraryFormData } from './types'
import { bookshelfApi } from './api/bookshelfApi'
import { useBookOperations } from './hooks/useBookOperations'
import { LibraryModal, OrganizeBookModal } from './components/BookshelfModals'
import { BookshelfHeroBanner, BookCardItem } from './components/BookshelfCards'
import { useSlidingPill, CONTINUITY_EASE } from '../../shared/helpers/motionHelpers'

export const BookshelfView: React.FC<BookshelfViewProps> = ({
  books, openTabBookIds, onOpenBook, onOpenDiscovery, onOpenStats,
  onOpenGlobalSearch, onOpenNotesHub, onBooksChanged, onCloseBookTab,
}) => {
  const [libraries, setLibraries] = useState<ReadingLibrary[]>([])
  const [libraryFilter, setLibraryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [viewMode, setViewMode] = useState<BookshelfViewMode>('grid')
  const [isDragging, setIsDragging] = useState(false)
  const [libModal, setLibModal] = useState<{ open: boolean; editing: ReadingLibrary | null }>({ open: false, editing: null })
  const [organizeTarget, setOrganizeTarget] = useState<BookSummary | null>(null)
  const [reparsingId, setReparsingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const libTabsRef = useRef<HTMLDivElement | null>(null)
  const libPill = useSlidingPill(libTabsRef, libraryFilter)

  const refreshLibraries = useCallback(async () => {
    try { setLibraries(await bookshelfApi.fetchLibraries()) } catch {}
  }, [])

  useEffect(() => { refreshLibraries() }, [refreshLibraries])

  const ops = useBookOperations(onBooksChanged, refreshLibraries, onCloseBookTab)

  const mergedBooks = useMemo(() => {
    const map = new Map<string, BookSummary>()
    books.forEach((b) => map.set(b.id, b))
    Object.values(ops.optimisticBooksMap).forEach((b) => {
      const existing = map.get(b.id)
      if (!existing || existing.status === 'importing' || b.status === 'importing') map.set(b.id, { ...existing, ...b })
    })
    return Array.from(map.values())
  }, [books, ops.optimisticBooksMap])

  const filteredBooks = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return mergedBooks.filter((b) => {
      if (libraryFilter !== 'all' && (b.library_id || 'default') !== libraryFilter) return false
      if (statusFilter === 'reading' && b.status !== 'reading') return false
      if (statusFilter === 'finished' && b.status !== 'finished') return false
      if (statusFilter === 'unread' && b.status !== 'unread') return false
      if (q && !`${b.title} ${b.author} ${b.category || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [mergedBooks, libraryFilter, statusFilter, searchText])

  const heroBook = useMemo(() => {
    const recent = [...mergedBooks]
      .filter((b) => b.status !== 'importing' && b.status !== 'error' && (b.status as string) !== 'failed')
      .sort((a, b) => (b.last_read_at || b.progress?.updated_at || '').localeCompare(a.last_read_at || a.progress?.updated_at || ''))
    return recent.find((b) => b.status === 'reading') || recent[0]
  }, [mergedBooks])

  const failedBooks = useMemo(() => mergedBooks.filter((b) => b.status === 'error' || (b.status as string) === 'failed'), [mergedBooks])

  const handleUploadChange = (files: FileList | null) => {
    if (!files?.length) return
    const targetLib = libraryFilter === 'all' ? (libraries[0]?.id || 'default') : libraryFilter
    ops.uploadFiles(Array.from(files), '未分类', targetLib)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSaveLibrary = async (form: LibraryFormData) => {
    if (form.id) await bookshelfApi.updateLibrary(form.id, form)
    else await bookshelfApi.createLibrary(form)
    await refreshLibraries()
  }

  const handleDeleteLibrary = async (lib: ReadingLibrary) => {
    if (!window.confirm(`删除藏书馆「${lib.name}」？（书籍将保留并归入默认馆）`)) return
    await bookshelfApi.deleteLibrary(lib.id)
    if (libraryFilter === lib.id) setLibraryFilter('all')
    await refreshLibraries()
    onBooksChanged()
  }

  const handleReparse = async (book: BookSummary) => {
    setReparsingId(book.id)
    try { await bookshelfApi.reparseBook(book.id); onBooksChanged() } finally { setReparsingId(null) }
  }

  return (
    <div
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5 relative animate-in fade-in-0"
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setIsDragging(false) }}
      onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleUploadChange(e.dataTransfer.files) }}
    >
      <input ref={fileInputRef} type="file" multiple accept=".epub,.pdf,.mobi,.azw3,.txt" className="hidden" onChange={(e) => handleUploadChange(e.target.files)} />

      {isDragging && (
        <div className="fixed inset-4 z-50 rounded-3xl border-2 border-dashed border-[#1b88ee] bg-[#1b88ee]/10 backdrop-blur-sm flex items-center justify-center pointer-events-none animate-in fade-in-0 zoom-in-95">
          <div className="px-6 py-4 rounded-2xl bg-slate-900/90 text-white text-sm font-semibold shadow-2xl">松开鼠标即可批量导入 EPUB / PDF / MOBI / TXT</div>
        </div>
      )}

      {/* Top Action & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && searchText.trim()) onOpenGlobalSearch(searchText.trim()) }}
            placeholder="筛选书架（回车全书库 FTS5 检索）..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-slate-900/80 text-xs outline-none focus:border-[#1b88ee] focus:ring-2 focus:ring-[#1b88ee]/15 transition-all"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={ops.uploading} className="px-4 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] text-white font-semibold flex items-center gap-1.5 shadow-sm shadow-[#1b88ee]/25 active:scale-95 transition-all">
            {ops.uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}导入书籍
          </button>
          <button type="button" onClick={onOpenDiscovery} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition-all flex items-center gap-1.5"><Compass className="w-3.5 h-3.5" />找书</button>
          {onOpenNotesHub && <button type="button" onClick={onOpenNotesHub} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition-all flex items-center gap-1.5"><StickyNote className="w-3.5 h-3.5" />笔记</button>}
          <button type="button" onClick={onOpenStats} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition-all flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5" />统计</button>
          <button type="button" onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))} className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 active:scale-95 transition-all" title="切换视图">
            {viewMode === 'grid' ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {heroBook && <BookshelfHeroBanner book={heroBook} onOpenBook={onOpenBook} />}

      {(ops.uploadAlerts.length > 0 || failedBooks.length > 0) && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 flex items-center justify-between gap-2 animate-in fade-in-0">
          <span>{ops.uploadAlerts[0]?.message || `有 ${failedBooks.length} 本书导入失败`}</span>
          <button type="button" onClick={() => ops.clearFailedBooks(failedBooks)} className="px-2.5 py-1 rounded-lg bg-rose-500 text-white shrink-0 active:scale-95 transition-transform">清理</button>
        </div>
      )}

      {/* Libraries Sliding Pill & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div ref={libTabsRef} className="relative flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-full bg-slate-100/90 dark:bg-white/[0.06]">
          {libPill.ready && (
            <div
              aria-hidden="true"
              style={{
                left: libPill.left, width: libPill.width, height: libPill.height,
                transition: libPill.animate ? `left 280ms ${CONTINUITY_EASE}, width 280ms ${CONTINUITY_EASE}` : 'none',
              }}
              className="absolute top-1 rounded-full bg-[#1b88ee] shadow-sm shadow-[#1b88ee]/30 pointer-events-none"
            />
          )}
          <button data-pill-key="all" type="button" onClick={() => setLibraryFilter('all')} className={`relative z-10 px-3.5 py-1.5 rounded-full shrink-0 transition-colors ${libraryFilter === 'all' ? 'text-white font-semibold' : 'opacity-75 hover:opacity-100'}`}>
            全部 ({mergedBooks.length})
          </button>
          {libraries.map((lib) => (
            <div key={lib.id} data-pill-key={lib.id} className={`relative z-10 inline-flex items-center rounded-full shrink-0 transition-colors ${libraryFilter === lib.id ? 'text-white font-semibold' : 'opacity-75 hover:opacity-100'}`}>
              <button type="button" onClick={() => setLibraryFilter(lib.id)} className="px-3 py-1.5">{lib.name}</button>
              {lib.id !== 'default' && (
                <button type="button" onClick={() => handleDeleteLibrary(lib)} className="pr-2 opacity-65 hover:opacity-100" title="删除藏书馆"><X className="w-3 h-3" /></button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setLibModal({ open: true, editing: null })} className="relative z-10 px-2.5 py-1.5 rounded-full flex items-center gap-1 shrink-0 opacity-70 hover:opacity-100 hover:text-[#1b88ee] transition-colors">
            <Plus className="w-3 h-3" />新建馆
          </button>
        </div>
        <div className="flex items-center gap-1">
          {([['all', '全部'], ['reading', '在读'], ['unread', '未读'], ['finished', '已读']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setStatusFilter(id)} className={`px-2.5 py-1 rounded-xl transition-all active:scale-95 ${statusFilter === id ? 'bg-[#1b88ee]/15 text-[#1b88ee] font-semibold' : 'opacity-65 hover:opacity-100'}`}>{label}</button>
          ))}
        </div>
      </div>

      {/* Books Grid / List */}
      {filteredBooks.length === 0 ? (
        <div className="py-16 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
          <div className="text-sm text-slate-500">书架空空如也，拖拽 EPUB / PDF / MOBI / AZW3 / TXT 到此处即可导入</div>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white text-xs font-medium shadow-sm active:scale-95 transition-all">选择电子书文件</button>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5' : 'space-y-2.5'}>
          {filteredBooks.map((book) => (
            <BookCardItem
              key={book.id}
              book={book}
              viewMode={viewMode}
              isOpenTab={openTabBookIds.includes(book.id)}
              reparsing={reparsingId === book.id}
              onOpen={onOpenBook}
              onOrganize={setOrganizeTarget}
              onReparse={handleReparse}
              onDelete={ops.deleteBook}
            />
          ))}
        </div>
      )}

      <LibraryModal isOpen={libModal.open} editing={libModal.editing} onClose={() => setLibModal({ open: false, editing: null })} onSave={handleSaveLibrary} />
      <OrganizeBookModal book={organizeTarget} libraries={libraries} onClose={() => setOrganizeTarget(null)} onSave={ops.saveBookOrganization} />
    </div>
  )
}
