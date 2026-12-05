export type DeckId = 'A' | 'B'

export interface GaplessAudioDeckManager {
  getActiveDeckId: () => DeckId
  getActiveAudio: () => HTMLAudioElement
  getStandbyAudio: () => HTMLAudioElement
  preloadStandby: (url: string, rate: number) => void
  swapAndPlay: () => HTMLAudioElement
  pauseAll: () => void
  resetAll: () => void
  destroy: () => void
  setPlaybackRate: (rate: number) => void
}

const registeredDeckAudios = new Set<HTMLAudioElement>()

function detachAudioElement(el: HTMLAudioElement): void {
  try {
    el.onplay = null
    el.onpause = null
    el.onended = null
    el.onerror = null
    el.ontimeupdate = null
    el.onloadedmetadata = null
    el.pause()
    el.removeAttribute('src')
    el.load()
  } catch {
    // ignore
  }
}

export function hasAnyPlayingDeckAudio(): boolean {
  for (const el of registeredDeckAudios) {
    if (!el.paused && !el.ended) return true
  }
  return false
}

export function stopAllRegisteredDeckAudios(exceptEl?: HTMLAudioElement | null): void {
  for (const el of registeredDeckAudios) {
    if (exceptEl && el === exceptEl) continue
    detachAudioElement(el)
  }
}

function createConfiguredAudioElement(): HTMLAudioElement {
  const el = new Audio()
  el.preload = 'auto'
  el.setAttribute('playsinline', 'true')
  if ('preservesPitch' in el) {
    ;(el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true
  }
  registeredDeckAudios.add(el)
  return el
}

export function createGaplessAudioDeckPool(): GaplessAudioDeckManager {
  let activeDeckId: DeckId = 'A'
  const deckA = createConfiguredAudioElement()
  const deckB = createConfiguredAudioElement()

  const getActiveDeckId = (): DeckId => activeDeckId

  const getActiveAudio = (): HTMLAudioElement => {
    return activeDeckId === 'A' ? deckA : deckB
  }

  const getStandbyAudio = (): HTMLAudioElement => {
    return activeDeckId === 'A' ? deckB : deckA
  }

  const preloadStandby = (url: string, rate: number): void => {
    const standby = getStandbyAudio()
    if (!url) return
    if (standby.src !== url) {
      standby.src = url
      standby.playbackRate = rate
      standby.preload = 'auto'
      standby.load()
    }
  }

  const swapAndPlay = (): HTMLAudioElement => {
    const prev = getActiveAudio()
    activeDeckId = activeDeckId === 'A' ? 'B' : 'A'
    const next = getActiveAudio()

    detachAudioElement(prev)

    return next
  }

  const pauseAll = (): void => {
    try {
      deckA.pause()
    } catch {
      // ignore
    }
    try {
      deckB.pause()
    } catch {
      // ignore
    }
  }

  const resetAll = (): void => {
    detachAudioElement(deckA)
    detachAudioElement(deckB)
  }

  const destroy = (): void => {
    resetAll()
    registeredDeckAudios.delete(deckA)
    registeredDeckAudios.delete(deckB)
  }

  const setPlaybackRate = (rate: number): void => {
    deckA.playbackRate = rate
    deckB.playbackRate = rate
  }

  return {
    getActiveDeckId,
    getActiveAudio,
    getStandbyAudio,
    preloadStandby,
    swapAndPlay,
    pauseAll,
    resetAll,
    destroy,
    setPlaybackRate,
  }
}
