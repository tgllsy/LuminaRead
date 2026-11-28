import { create } from 'zustand'
import type { JumpTarget } from '../shared/types'
import { STORAGE_KEYS, readStorageJson, writeStorageJson, removeStorageKey } from '../shared/storage/safeStorage'
import { requestStopLocalTts } from './ttsStopBridge'

export type AppNavPage = 'shelf' | 'discovery' | 'search' | 'stats' | 'sources' | 'notes' | 'tts'

const VALID_NAV_PAGES: readonly AppNavPage[] = [
  'shelf',
  'discovery',
  'search',
  'stats',
  'sources',
  'notes',
  'tts',
]

function parseAppNavPage(raw: string | null): AppNavPage {
  if (raw && (VALID_NAV_PAGES as readonly string[]).includes(raw)) {
    return raw as AppNavPage
  }
  return 'shelf'
}

interface ReaderNavSession {
  bookId: string
  chapterIndex: number
  paragraphIndex?: number
}

const STORAGE_KEY = STORAGE_KEYS.LAST_NAV_SESSION

function getInitialState() {
  let isReaderOpen = false
  let activeBookId: string | null = null
  let chapterIndex = 0
  let jumpTarget: JumpTarget | null = null
  let activePage: AppNavPage = 'shelf'

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    activePage = parseAppNavPage(params.get('tab'))

    const bookParam = params.get('book')
    const chParam = params.get('ch')
    if (bookParam) {
      isReaderOpen = true
      activeBookId = bookParam
      if (chParam !== null) {
        chapterIndex = Math.max(0, parseInt(chParam, 10) || 0)
        jumpTarget = { bookId: bookParam, chapterIndex }
      } else {
        jumpTarget = null
      }
    } else {
      const parsed = readStorageJson<Partial<ReaderNavSession> | null>(STORAGE_KEY, null)
      if (parsed?.bookId) {
        activeBookId = parsed.bookId
        chapterIndex = parsed.chapterIndex || 0
      }
    }
  }

  return {
    isReaderOpen,
    activeBookId,
    chapterIndex,
    jumpTarget,
    openTabBookIds: activeBookId ? [activeBookId] : [],
    activePage,
  }
}

interface ReaderNavState {
  isReaderOpen: boolean
  activeBookId: string | null
  chapterIndex: number
  jumpTarget: JumpTarget | null
  openTabBookIds: string[]
  tabChapters: Record<string, number>
  activePage: AppNavPage

  openBook: (target: JumpTarget, pushHistory?: boolean) => void
  closeReader: (pushHistory?: boolean) => void
  switchBookTab: (bookId: string) => void
  closeBookTab: (bookId: string) => void
  setChapterIndex: (chIdx: number, replaceHistory?: boolean) => void
  setActivePage: (page: AppNavPage) => void
  syncFromBrowserUrl: () => void
}

const persistSession = (bookId: string | null, chIdx: number) => {
  if (bookId) {
    writeStorageJson(STORAGE_KEY, { bookId, chapterIndex: chIdx })
  } else {
    removeStorageKey(STORAGE_KEY)
  }
}

let replaceUrlTimer: ReturnType<typeof setTimeout> | null = null

const applyHistoryUrl = (bookId: string | null, chIdx: number, replace: boolean, page?: string) => {
  if (typeof window === 'undefined') return
  try {
    const currentUrl = new URL(window.location.href)
    if (bookId) {
      currentUrl.searchParams.set('book', bookId)
      currentUrl.searchParams.set('ch', String(chIdx))
    } else {
      currentUrl.searchParams.delete('book')
      currentUrl.searchParams.delete('ch')
    }

    if (page && page !== 'shelf') {
      currentUrl.searchParams.set('tab', page)
    } else if (page === 'shelf') {
      currentUrl.searchParams.delete('tab')
    }

    const nextSearch = currentUrl.searchParams.toString()
    const nextHref = nextSearch
      ? `${currentUrl.pathname}?${nextSearch}${currentUrl.hash}`
      : `${currentUrl.pathname}${currentUrl.hash}`

    if (replace) {
      window.history.replaceState({ bookId, chIdx, page }, '', nextHref)
    } else {
      window.history.pushState({ bookId, chIdx, page }, '', nextHref)
    }
  } catch {
    // Ignore browser SecurityError when history.replaceState is throttled during rapid scrubbing
  }
}

const updateUrl = (bookId: string | null, chIdx: number, replace = false, page?: string) => {
  if (typeof window === 'undefined') return
  if (replaceUrlTimer) {
    clearTimeout(replaceUrlTimer)
    replaceUrlTimer = null
  }
  if (replace) {
    replaceUrlTimer = setTimeout(() => {
      replaceUrlTimer = null
      applyHistoryUrl(bookId, chIdx, true, page)
    }, 150)
  } else {
    applyHistoryUrl(bookId, chIdx, false, page)
  }
}

function computeClosedTabState(state: ReaderNavState, bookId: string): Partial<ReaderNavState> {
  const nextTabs = state.openTabBookIds.filter((id) => id !== bookId)
  const nextTabChapters = { ...state.tabChapters }
  delete nextTabChapters[bookId]
  if (state.activeBookId !== bookId) {
    return { openTabBookIds: nextTabs, tabChapters: nextTabChapters }
  }
  if (nextTabs[0]) {
    const nextId = nextTabs[0]
    const savedCh = nextTabChapters[nextId]
    const nextCh = savedCh ?? 0
    updateUrl(nextId, nextCh, true)
    persistSession(nextId, nextCh)
    return {
      openTabBookIds: nextTabs,
      tabChapters: nextTabChapters,
      activeBookId: nextId,
      chapterIndex: nextCh,
      jumpTarget: savedCh !== undefined ? { bookId: nextId, chapterIndex: savedCh } : null,
    }
  }
  updateUrl(null, 0, true)
  persistSession(null, 0)
  return {
    openTabBookIds: nextTabs,
    tabChapters: nextTabChapters,
    activeBookId: null,
    isReaderOpen: false,
    jumpTarget: null,
  }
}

export const useReaderNavStore = create<ReaderNavState>((set, get) => {
  const init = getInitialState()

  return {
    ...init,
    tabChapters: init.activeBookId ? { [init.activeBookId]: init.chapterIndex } : {},

    openBook: (target, pushHistory = true) => {
      const prevActiveBookId = get().activeBookId
      if (prevActiveBookId && prevActiveBookId !== target.bookId) {
        requestStopLocalTts(`Navigated to book ${target.bookId}`)
      }
      const explicitCh = target.chapterIndex ?? get().tabChapters[target.bookId]
      const hasSpecificCh = explicitCh !== undefined
      const chIdx = explicitCh ?? 0
      const enrichedTarget: JumpTarget | null = hasSpecificCh
        ? { ...target, chapterIndex: chIdx }
        : (target.paragraphIndex !== undefined || target.scrollOffset !== undefined)
        ? target
        : null

      set((state) => ({
        isReaderOpen: true,
        activeBookId: target.bookId,
        chapterIndex: chIdx,
        jumpTarget: enrichedTarget,
        tabChapters: hasSpecificCh ? { ...state.tabChapters, [target.bookId]: chIdx } : state.tabChapters,
        openTabBookIds: state.openTabBookIds.includes(target.bookId) ? state.openTabBookIds : [...state.openTabBookIds, target.bookId],
      }))
      if (hasSpecificCh) {
        persistSession(target.bookId, chIdx)
      }
      if (pushHistory) updateUrl(target.bookId, hasSpecificCh ? chIdx : 0, false, get().activePage)
    },

    closeReader: (pushHistory = true) => {
      set({ isReaderOpen: false })
      if (pushHistory) updateUrl(null, 0, false, get().activePage)
    },

    switchBookTab: (bookId) => {
      const prevActiveBookId = get().activeBookId
      if (prevActiveBookId && prevActiveBookId !== bookId) {
        requestStopLocalTts(`Switched tab to book ${bookId}`)
      }
      const savedCh = get().tabChapters[bookId]
      const nextCh = savedCh ?? 0
      set((state) => ({
        activeBookId: bookId,
        chapterIndex: nextCh,
        jumpTarget: savedCh !== undefined ? { bookId, chapterIndex: savedCh } : null,
        openTabBookIds: state.openTabBookIds.includes(bookId) ? state.openTabBookIds : [...state.openTabBookIds, bookId],
      }))
      updateUrl(bookId, nextCh, true, get().activePage)
      persistSession(bookId, nextCh)
    },

    closeBookTab: (bookId) => {
      if (get().activeBookId === bookId) {
        requestStopLocalTts(`Closed tab for active book ${bookId}`)
      }
      set((state) => computeClosedTabState(state, bookId))
    },

    setChapterIndex: (chIdx, replaceHistory = true) => {
      const { activeBookId, chapterIndex, jumpTarget } = get()
      if (chIdx === chapterIndex && activeBookId && get().tabChapters[activeBookId] === chIdx) {
        if (!jumpTarget || jumpTarget.chapterIndex === chIdx) return
      }
      set((state) => ({
        chapterIndex: chIdx,
        jumpTarget: state.jumpTarget && state.jumpTarget.chapterIndex === chIdx ? state.jumpTarget : null,
        tabChapters: activeBookId ? { ...state.tabChapters, [activeBookId]: chIdx } : state.tabChapters,
      }))
      if (activeBookId) {
        persistSession(activeBookId, chIdx)
        updateUrl(activeBookId, chIdx, replaceHistory, get().activePage)
      }
    },

    setActivePage: (page) => {
      set({ activePage: page })
      const { activeBookId, chapterIndex, isReaderOpen } = get()
      updateUrl(isReaderOpen ? activeBookId : null, chapterIndex, false, page)
    },

    syncFromBrowserUrl: () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      const activePage = parseAppNavPage(params.get('tab'))

      const bookParam = params.get('book')
      const chParam = params.get('ch')
      if (!bookParam) {
        set({ isReaderOpen: false, activePage })
        return
      }
      const ch = chParam ? Math.max(0, parseInt(chParam, 10) || 0) : 0
      set((state) => ({
        isReaderOpen: true,
        activeBookId: bookParam,
        chapterIndex: ch,
        jumpTarget: { bookId: bookParam, chapterIndex: ch },
        openTabBookIds: state.openTabBookIds.includes(bookParam) ? state.openTabBookIds : [...state.openTabBookIds, bookParam],
        activePage,
      }))
      persistSession(bookParam, ch)
    },
  }
})
