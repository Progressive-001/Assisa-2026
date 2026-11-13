import { useEffect, type RefObject } from 'react'

// A pop-up and the keyboard. While a pop-up is on screen the keyboard belongs to it: focus moves into
// it when it appears, Escape closes it when it can be closed, and focus goes back to where it was
// when it goes. One that covers the page (aria-modal) also keeps Tab going round its own controls,
// never out to the page behind.

const CONTROLS = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Where Tab goes at the edges of a pop-up with `count` controls, from the control at `at` (-1: none
 *  of them has the keyboard). `null`: the next control is the browser's own next one. */
export function tabStop(count: number, at: number, back: boolean): number | null {
  if (count <= 0) return null
  if (at < 0) return back ? count - 1 : 0
  if (back && at === 0) return count - 1
  if (!back && at === count - 1) return 0
  return null
}

/** The pop-up in `box` takes the keyboard while it is on screen. `onEscape`: what Escape does (leave it
 *  out for a pop-up that must be answered). */
export function useDialogFocus(box: RefObject<HTMLElement | null>, onEscape?: () => void) {
  useEffect(() => {
    const el = box.current
    if (!el) return
    const controls = () => [...el.querySelectorAll<HTMLElement>(CONTROLS)].filter((c) => c.getClientRects().length > 0)
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Another pop-up, open over this one, keeps the keyboard.
    const taken = !!before && !el.contains(before) && !!before.closest('[aria-modal="true"]')
    if (!taken && !el.contains(document.activeElement)) (controls()[0] ?? el).focus({ preventScroll: true })
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || el.getAttribute('aria-modal') !== 'true') return
      const list = controls()
      const to = tabStop(list.length, list.indexOf(document.activeElement as HTMLElement), e.shiftKey)
      if (to === null) return
      e.preventDefault()
      list[to].focus()
    }
    el.addEventListener('keydown', onTab)
    return () => {
      el.removeEventListener('keydown', onTab)
      // Back to the button that opened it, if that is still on screen.
      if (before?.isConnected && (!document.activeElement || document.activeElement === document.body || el.contains(document.activeElement))) before.focus({ preventScroll: true })
    }
  }, [box])
  useEffect(() => {
    if (!onEscape) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onEscape()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEscape])
}
