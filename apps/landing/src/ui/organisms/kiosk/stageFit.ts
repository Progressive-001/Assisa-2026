// How big the demo's stage is drawn, in one place, so two things agree on it: the stage itself
// (KioskStage) and the placeholder that holds its place on the page until the demo's code has
// arrived (DemoSection). The placeholder must be the stage's exact shape, or the page would jump
// under the visitor when the demo appears.

import { useEffect, useState, type RefObject } from 'react'

/** The stage is designed at the kiosk's own tablet size, so its layout is the kiosk's layout. */
export const WIDTH = 1180
export const HEIGHT = 872
/** A phone: the kiosk's own narrow layout (its own breakpoints), not the tablet shrunk. */
export const COMPACT = { below: 700, width: 400, height: 760 }
/** `fill` lets the stage grow past its design size, this far. */
const MAX_SCALE = 2

/**
 * How much room the visitor's screen leaves for the demo, so the stage can be drawn to fit it.
 *
 * The section is a tablet's shape at its design size — 1180 × 872 — and at the page's full column
 * width the stage is scaled *up*, so on a laptop the demo ran past the bottom of the screen: the
 * visitor had to scroll to see the end of the conversation and the foot of the form, and then scroll
 * back. Nobody watching a walkthrough should have to follow it with the mouse. So the stage is sized
 * to the screen it is on: as big as the column allows, never taller than what the window has left
 * once the section's own heading and the controls under the stage are accounted for. The demo reads a
 * little smaller and everything is in one view, which is the point of a section that plays itself.
 *
 * `first` is the room already measured by the placeholder, so the stage's first drawing is its last.
 */
export function useScreenRoom(shell: RefObject<HTMLDivElement | null>, on: boolean, first = 0) {
  const [room, setRoom] = useState(first)
  useEffect(() => {
    const measure = () => {
      const el = shell.current
      if (!el) return
      const bar = el.querySelector('.kiosk-stage-bar')
      const hint = el.querySelector('.kiosk-stage-hint')
      // How much of the window the demo does not get: everything from the section's own top to the
      // stage's top (the section's padding, its heading and lede, the gap above the stage), plus the
      // strip under the stage. Both tops move with the page as it scrolls, so their difference is the
      // same wherever the visitor is.
      const below = (bar?.getBoundingClientRect().height ?? 0) + (hint?.getBoundingClientRect().height ?? 0) + 18
      // Fit the stage into the screen that is actually left from its current top. The section heading
      // may still be visible when the stage loads; subtracting only the sticky header made the lower
      // part of the welcome/form disappear below the fold. In full screen the header is gone, so use
      // the stage's own top rather than the page header.
      const header = document.querySelector<HTMLElement>('header')?.offsetHeight ?? 0
      const stageTop = el.querySelector<HTMLElement>('.kiosk-stage-screen')?.getBoundingClientRect().top
        ?? el.getBoundingClientRect().top
      const top = on ? Math.max(0, stageTop) : Math.max(header, stageTop)
      setRoom(Math.max(360, window.innerHeight - top - below - 12))
    }
    measure()
    // Again once the fonts are in: a heading set in the real face is taller than its fallback, and the
    // stage would be a few pixels too tall for the screen that was measured before it.
    void document.fonts?.ready.then(measure)
    const ro = new ResizeObserver(measure)
    const head = shell.current?.closest('section')?.firstElementChild
    if (head) ro.observe(head)
    window.addEventListener('resize', measure)
    window.addEventListener('orientationchange', measure)
    // The section is lazy-loaded before it necessarily reaches the viewport; re-fit as the visitor
    // scrolls it into place so the placeholder and the demo use the room the visitor can actually see.
    window.addEventListener('scroll', measure, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('orientationchange', measure)
      window.removeEventListener('scroll', measure)
    }
  }, [shell, on])
  return room
}

/**
 * The kiosk's design width: wider than the tablet's 1180 when the room is, so the demo fills the room
 * it is given rather than being letterboxed inside it (see the note where KioskStage uses it).
 */
export function designWidth(columnWidth: number, room: number) {
  const shape = room > 0 ? (columnWidth / room) * HEIGHT : WIDTH
  return Math.round(Math.max(WIDTH, shape))
}

/**
 * The box the stage ends up in, for a column this wide and this much room: the same arithmetic as the
 * stage's own fit (Stage's `measure` in stageshow/kit/stage.tsx, with `fill` and `fitToHeight`), so
 * the placeholder drawn from it is the stage's size to the pixel.
 */
export function stageBox(columnWidth: number, room: number) {
  if (columnWidth <= 0 || room <= 0) return null
  const compact = columnWidth < COMPACT.below
  const designW = compact ? COMPACT.width : designWidth(columnWidth, room)
  const designH = compact ? COMPACT.height : HEIGHT
  const byWidth = columnWidth / designW
  const byHeight = room / designH
  const scale = Math.min(MAX_SCALE, byWidth, byHeight)
  // Fitted by height, the stage is narrower than its column and hugs its scene, centred.
  const hug = byHeight < byWidth ? Math.ceil(designW * scale) + 1 : 0
  return {
    height: designH * scale,
    marginTop: Math.max(0, (room - designH * scale) / 2),
    maxWidth: hug || undefined,
  }
}
