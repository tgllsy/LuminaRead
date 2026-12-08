import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  Upload, Search, LayoutGrid, List, Plus, FolderCog, Trash2, RefreshCw,
  BookOpen, Compass, BarChart3, StickyNote, Loader2, X,
} from 'lucide-react'
import type { BookshelfViewProps, BookSummary, ReadingLibrary, BookshelfViewMode, LibraryFormData } from './types'
import { bookshelfApi } from './api/bookshelfApi'
import { useBookOperations } from './hooks/useBookOperations'
import { LibraryModal, OrganizeBookModal } from './components/BookshelfModals'

export const BookshelfView: React.FC<BookshelfViewProps> = ({
  books, openTabBookIds, onOpenBook, onOpenDiscovery, onOpenStats,
  onOpenGlobalSearch, onOpenNotesHub, onBooksChanged, onCloseBookTab,
}) => {
  const [libraries, setLibraries] = useState<ReadingLibrary[]>([])
  const [libraryFilter, setLibraryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [viewMode, setViewMode] = useState<BookshelfViewMode>('grid')
  const [libModal, setLibModal] = useState<{ open: boolean; editing: ReadingLibrary | null }>({ open: false, editing: null })
  const [organizeTarget, setOrganizeTarget] = useState<BookSummary | null>(null)
  const [reparsingId, setReparsingId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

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

  const heroBook = useMemo(() => mergedBooks.find((b) => b.status === 'reading') || mergedBooks[0], [mergedBooks])
  const failedBooks = useMemo(() => mergedBooks.filter((b) => b.status === 'error'), [mergedBooks])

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
      className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-5"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); handleUploadChange(e.dataTransfer.files) }}
    >
      <input ref={fileInputRef} type="file" multiple accept=".epub,.pdf,.mobi,.azw3,.txt" className="hidden" onChange={(e) => handleUploadChange(e.target.files)} />

      {/* Top Action & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && searchText.trim()) onOpenGlobalSearch(searchText.trim()) }}
              placeholder="筛选书架（回车全文检索）..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#1b88ee]"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={ops.uploading} className="px-3.5 py-2 rounded-xl bg-[#1b88ee] hover:bg-[#1677d2] text-white font-medium flex items-center gap-1.5 shadow-sm">
            {ops.uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}导入书籍
          </button>
          <button type="button" onClick={onOpenDiscovery} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><Compass className="w-3.5 h-3.5" />找书</button>
          {onOpenNotesHub && <button type="button" onClick={onOpenNotesHub} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><StickyNote className="w-3.5 h-3.5" />笔记</button>}
          <button type="button" onClick={onOpenStats} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"><BarChart3 className="w-3.5 h-3.5" />统计</button>
          <button type="button" onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800" title="切换视图">
            {viewMode === 'grid' ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Continue Reading Hero Banner */}
      {heroBook && heroBook.status !== 'importing' && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-[#1b88ee]/10 via-transparent to-transparent flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-15 rounded-lg overflow-hidden shrink-0 shadow flex items-center justify-center text-white text-[10px] font-serif text-center p-1" style={{ backgroundColor: heroBook.cover_color || '#2b593f' }}>
              {heroBook.cover_url ? <img src={heroBook.cover_url} alt={heroBook.title} className="w-full h-full object-cover" /> : heroBook.title.slice(0, 6)}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#1b88ee] font-semibold">继续阅读</div>
              <div className="font-bold text-sm sm:text-base truncate">{heroBook.title}</div>
              <div className="text-xs text-slate-500 truncate">{heroBook.author || '未知作者'} · 进度 {Math.round(heroBook.progress?.percentage || 0)}%</div>
            </div>
          </div>
          <button type="button" onClick={() => onOpenBook({ bookId: heroBook.id, chapterIndex: heroBook.progress?.chapter_index || 0 })} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0">
            <BookOpen className="w-3.5 h-3.5" />继续
          </button>
        </div>
      )}

      {/* Upload Alerts */}
      {(ops.uploadAlerts.length > 0 || failedBooks.length > 0) && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 flex items-center justify-between gap-2">
          <span>{ops.uploadAlerts[0]?.message || `有 ${failedBooks.length} 本书导入失败`}</span>
          <button type="button" onClick={() => ops.clearFailedBooks(failedBooks)} className="px-2.5 py-1 rounded-lg bg-rose-500 text-white shrink-0">清理</button>
        </div>
      )}

      {/* Libraries & Status Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button type="button" onClick={() => setLibraryFilter('all')} className={`px-3 py-1.5 rounded-full shrink-0 ${libraryFilter === 'all' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold' : 'bg-slate-100 dark:bg-slate-800'}`}>
            全部 ({mergedBooks.length})
          </button>
          {libraries.map((lib) => (
            <div key={lib.id} className={`inline-flex items-center rounded-full shrink-0 ${libraryFilter === lib.id ? 'bg-[#1b88ee] text-white font-semibold' : 'bg-slate-100 dark:bg-slate-800'}`}>
              <button type="button" onClick={() => setLibraryFilter(lib.id)} className="px-3 py-1.5">{lib.name}</button>
              {lib.id !== 'default' && (
                <button type="button" onClick={() => handleDeleteLibrary(lib)} className="pr-2 opacity-60 hover:opacity-100" title="删除藏书馆"><X className="w-3 h-3" /></button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setLibModal({ open: true, editing: null })} className="px-2.5 py-1.5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-1 shrink-0 hover:border-[#1b88ee]">
            <Plus className="w-3 h-3" />新建馆
          </button>
        </div>
        <div className="flex items-center gap-1">
          {([['all', '全部'], ['reading', '在读'], ['unread', '未读'], ['finished', '已读']] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setStatusFilter(id)} className={`px-2.5 py-1 rounded-lg ${statusFilter === id ? 'bg-[#1b88ee]/15 text-[#1b88ee] font-semibold' : 'opacity-65 hover:opacity-100'}`}>{label}</button>
          ))}
        </div>
      </div>

      {/* Books Grid / List */}
      {filteredBooks.length === 0 ? (
        <div className="py-16 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
          <div className="text-sm text-slate-500">书架空空如也，拖拽 EPUB / PDF / MOBI / AZW3 / TXT 到此处即可导入</div>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded-xl bg-[#1b88ee] text-white text-xs font-medium">选择电子书文件</button>
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4' : 'space-y-2'}>
          {filteredBooks.map((book) => {
            const pct = Math.round(book.progress?.percentage || 0)
            const isOpenTab = openTabBookIds.includes(book.id)
            const isImporting = book.status === 'importing'
            return (
              <div
                key={book.id}
                onClick={() => !isImporting && onOpenBook({ bookId: book.id, chapterIndex: book.progress?.chapter_index || 0 })}
                className={`group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 overflow-hidden cursor-pointer hover:border-[#1b88ee]/60 transition-all ${
                  viewMode === 'list' ? 'p-3 flex items-center gap-3.5' : 'flex flex-col'
                }`}
              >
                <div
                  className={`relative overflow-hidden flex items-center justify-center text-white font-serif text-center p-3 shrink-0 ${viewMode === 'list' ? 'w-12 h-16 rounded-lg text-[10px]' : 'aspect-[3/4] w-full text-sm'}`}
                  style={{ backgroundColor: book.cover_color || '#2b593f' }}
                >
                  {book.cover_url ? <img src={book.cover_url} alt={book.title} loading="lazy" className="w-full h-full object-cover" /> : <span className="line-clamp-3">{book.title}</span>}
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/55 text-[10px] uppercase font-sans">{book.format}</span>
                  {isOpenTab && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400" title="已打开标签页" />}
                  {isImporting && (
                    <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-1 p-2 text-[11px] font-sans">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{book.import_progress ?? 0}%</span>
                    </div>
                  )}
                </div>
                <div className={`${viewMode === 'list' ? 'flex-1 min-w-0 flex items-center justify-between gap-3' : 'p-2.5 flex-1 flex flex-col justify-between gap-1.5'}`}>
                  <div className="min-w-0">
                    <div className="font-semibold text-xs sm:text-sm truncate">{book.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">{book.author || '未知作者'}</div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-mono text-slate-400">{pct}%</span>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => setOrganizeTarget(book)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="归类"><FolderCog className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => handleReparse(book)} disabled={reparsingId === book.id} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800" title="重新解析">
                        <RefreshCw className={`w-3.5 h-3.5 ${reparsingId === book.id ? 'animate-spin' : ''}`} />
                      </button>
                      <button type="button" onClick={() => ops.deleteBook(book.id, book.title)} className="p-1 rounded hover:bg-rose-500/10 text-rose-500" title="删除"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <LibraryModal isOpen={libModal.open} editing={libModal.editing} onClose={() => setLibModal({ open: false, editing: null })} onSave={handleSaveLibrary} />
      <OrganizeBookModal book={organizeTarget} libraries={libraries} onClose={() => setOrganizeTarget(null)} onSave={ops.saveBookOrganization} />
    </div>
  )
}
