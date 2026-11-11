import Lenis, { type LenisOptions } from 'lenis'
import { useEffect } from 'react'

// Smooth scrolling for the page (Lenis): the mouse wheel glides; touch stays native (good for the kiosk).
// Off for anyone whose system asks for reduced motion, following that setting live.
// Inner scrollers (the chat, the form column, menus, pop-ups) keep their own native scrolling:
// with allowNestedScroll, Lenis leaves a wheel alone over an element that is overflow auto/scroll and
// can still scroll that way.

const REDUCE = '(prefers-reduced-motion: reduce)'

let lenis: Lenis | null = null
let extra: LenisOptions = {}
// Open pop-ups. The page scrolls again when the last one closes.
let locks = 0
let teardown: (() => void) | null = null

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.(REDUCE).matches

function create() {
  if (lenis) return
  lenis = new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, ...extra })
  if (locks > 0) lenis.stop()
}

function destroy() {
  lenis?.destroy()
  lenis = null
}

/** Starts smooth scrolling for the whole page, once. Returns a function that turns it off. */
export function initSmoothScroll(options: LenisOptions = {}): () => void {
  if (typeof window === 'undefined') return () => {}
  if (teardown) return teardown
  extra = options
  const query = window.matchMedia?.(REDUCE)
  const apply = () => (query?.matches ? destroy() : create())
  apply()
  query?.addEventListener?.('change', apply)
  const off = () => {
    query?.removeEventListener?.('change', apply)
    destroy()
    locks = 0
    teardown = null
  }
  teardown = off
  return off
}

/** The Lenis instance, or null when smooth scrolling is off. */
export const getLenis = () => lenis

/** Holds the page still behind a pop-up. Pair every call with startScroll(). */
export function stopScroll() {
  locks += 1
  lenis?.stop()
}

export function startScroll() {
  locks = Math.max(0, locks - 1)
  if (locks === 0) lenis?.start()
}

/** Holds the page still while a pop-up is on screen (mounted, or `active`). */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return
    stopScroll()
    return startScroll
  }, [active])
}

type ScrollOptions = { offset?: number; immediate?: boolean; block?: 'start' | 'center' }

// Where an element sits on the page, ignoring transforms: a reveal still sliding in would throw it off.
function pageTop(el: HTMLElement) {
  let top = el.offsetTop
  for (let node = el.offsetParent as HTMLElement | null; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop + node.clientTop
  return top
}

// Where the page should stop for an element: its start below scroll-padding and scroll-margin (the
// sticky header), or its middle in the middle of the screen.
function stopFor(el: HTMLElement, block: 'start' | 'center') {
  if (block === 'center') return pageTop(el) - (window.innerHeight - el.offsetHeight) / 2
  const px = (value: string) => Number.parseFloat(value) || 0
  return pageTop(el) - px(getComputedStyle(el).scrollMarginTop) - px(getComputedStyle(document.documentElement).scrollPaddingTop)
}

/** Glides the page to an element or a position; jumps when `immediate` or when motion is reduced. */
export function scrollToTarget(target: HTMLElement | number, { offset = 0, immediate = false, block = 'start' }: ScrollOptions = {}) {
  if (typeof window === 'undefined') return
  const at = () => (typeof target === 'number' ? target : stopFor(target, block)) + offset
  if (!lenis) {
    window.scrollTo({ top: at(), behavior: immediate || reducedMotion() ? 'instant' : 'smooth' })
    return
  }
  const run = (tries: number) => {
    if (!lenis) return
    // A pop-up that is closing still holds the page for a frame or two: wait for it.
    if (lenis.isStopped && !immediate && tries > 0) {
      requestAnimationFrame(() => run(tries - 1))
      return
    }
    // The page may have just changed: measure it again before going anywhere.
    lenis.resize()
    lenis.scrollTo(at(), { immediate, force: immediate })
  }
  run(10)
}

/** Back to the top of the page: a jump by default (a new page), or a glide. */
export function scrollToTop({ immediate = true }: { immediate?: boolean } = {}) {
  scrollToTarget(0, { immediate })
}
