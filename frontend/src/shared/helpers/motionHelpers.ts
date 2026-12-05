import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

export const CONTINUITY_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function isEinkMode(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.classList.contains('eink-mode')
}

export function isDesktopViewport(): boolean {
  if (typeof window === 'undefined') return true
  return window.innerWidth >= 768
}

/**
 * Runs a state update inside the View Transitions API when supported and motion is enabled;
 * degrades synchronously on unsupported browsers, Tauri WebViews without VT, reduced-motion, or e-ink mode.
 */
export function runViewTransition(update: () => void): void {
  if (typeof document === 'undefined' || prefersReducedMotion() || isEinkMode()) {
    update()
    return
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> }
  }
  if (typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(update)
      return
    } catch {
      // Fallback to direct synchronous update
    }
  }
  update()
}

const activeAnimations = new WeakMap<HTMLElement, Animation>()

export function animateFlip(
  el: HTMLElement,
  fromRect: DOMRect,
  opts?: { duration?: number; easing?: string }
): void {
  if (isEinkMode()) return
  const prev = activeAnimations.get(el)
  if (prev) prev.cancel()

  const toRect = el.getBoundingClientRect()
  const dx = fromRect.left - toRect.left
  const dy = fromRect.top - toRect.top
  const sx = toRect.width > 0 ? fromRect.width / toRect.width : 1
  const sy = toRect.height > 0 ? fromRect.height / toRect.height : 1

  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) {
    return
  }
  if (typeof el.animate !== 'function') return

  if (prefersReducedMotion()) {
    const anim = el.animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })
    activeAnimations.set(el, anim)
    return
  }

  const duration = opts?.duration ?? (isDesktopViewport() ? 280 : 400)
  const easing = opts?.easing ?? CONTINUITY_EASE
  const anim = el.animate(
    [
      { transformOrigin: 'top left', transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})` },
      { transformOrigin: 'top left', transform: 'translate3d(0, 0, 0) scale(1, 1)' },
    ],
    { duration, easing }
  )
  activeAnimations.set(el, anim)
}

export interface SlidingPillRect {
  left: number
  width: number
  height: number
  ready: boolean
  animate: boolean
}

/**
 * Measures active tab geometry inside a scrollable/flex container for a single shared sliding pill.
 * Resizes recalculate silently without triggering transition animation.
 */
export function useSlidingPill(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string
): SlidingPillRect {
  const [rect, setRect] = useState<SlidingPillRect>({
    left: 0,
    width: 0,
    height: 0,
    ready: false,
    animate: false,
  })

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    const target = container.querySelector<HTMLElement>(`[data-pill-key="${CSS.escape(activeKey)}"]`)
    if (!target) {
      setRect((prev) => (prev.ready ? { ...prev, ready: false } : prev))
      return
    }
    setRect((prev) => ({
      left: target.offsetLeft,
      width: target.offsetWidth,
      height: target.offsetHeight,
      ready: true,
      animate: prev.ready && !prefersReducedMotion() && !isEinkMode(),
    }))
  }, [containerRef, activeKey])

  useEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      const target = container.querySelector<HTMLElement>(`[data-pill-key="${CSS.escape(activeKey)}"]`)
      if (!target) return
      setRect({
        left: target.offsetLeft,
        width: target.offsetWidth,
        height: target.offsetHeight,
        ready: true,
        animate: false,
      })
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [containerRef, activeKey])

  return rect
}
