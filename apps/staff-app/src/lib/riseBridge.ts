// The hand-over from one /try screen to the next.
//
// The sheet a visitor is looking at (the form that waits at the foot of the welcome, or their own
// uploaded page) is the sheet they are about to fill. So when they choose, it does not vanish and
// come back: it rises to exactly where the next screen puts its own sheet, stays there while that
// screen is built underneath, and then gives way to the real one in the same place.
//
// How: the sheet is copied onto a cover that lies over the page below the bar, so it outlives the
// screen it came from when the app swaps screens. It keeps what is drawn on it all the way up, so
// the visitor is never left looking at a blank sheet, however long the next screen takes to build.
// When the real form is ready underneath, the copy gives way to it in a split second. The
// copy moves on a spring, not a timed curve,
// because where it is going is only known once the next screen has been laid out, and a spring
// takes a new target in mid-flight without a jolt. Nothing here listens, speaks or spends.

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The next screen's sheet: the form screen's page, or a sheet that names itself. */
const TARGET = '[data-form-sheet], [data-rise-target]'
/** What the copy needs from the screen it left: colours and type that were set on its parents. */
const KEEP = ['--cust-primary', '--cust-primary-text', '--cust-text', '--cust-text-secondary', '--cust-border', '--cust-surface', '--cust-focus', '--kp-quiet', '--kdo-quiet', '--kdo-faint', '--kdo-chip', '--kdo-lit', '--kdo-zone']
/** A spring that settles in about a quarter of a second with no bounce: the whole hand-over is over
 *  in a split second, so the visitor is never left looking at a blank sheet. */
const STIFF = 420
const DAMP = 41
/** The words above the sheet fade under the cover for this long before the screens swap. */
const COVER_MS = 120
/** The real sheet takes this long to show through the copy. */
const LEAVE_MS = 140
/** The cover lifts a moment first, so the paper stays white while the screen around it comes in; then the copy goes. */
const SHEET_AFTER_MS = 40
/** How many frames the next screen's sheet must hold still before the copy gives way to it. */
const STEADY = 3
/** The soonest the copy gives way after the screens swap. */
const AT_LEAST_MS = 120
/** A next screen that never shows a sheet: the cover lifts anyway. */
const GIVE_UP_MS = 2500

type Spot = { left: number; top: number; width: number }

let stop: (() => void) | null = null

/** End a hand-over that is under way, at once: the visitor went back before it finished. */
export const cancelRise = (): void => stop?.()

/**
 * Carry `sheet` to the next screen's sheet. `go` swaps the screens (it is called once, when the
 * cover hides the swap). With reduced motion, in tests, or where a browser cannot animate, `go`
 * is simply called. `after` is called when the hand-over is over, however it ended.
 */
export function riseTo(sheet: HTMLElement, go: () => void, after?: () => void): void {
  if (import.meta.env.MODE === 'test' || reduceMotion() || typeof window.requestAnimationFrame !== 'function') {
    go()
    after?.()
    return
  }
  stop?.()

  const from = sheet.getBoundingClientRect()
  // (The last bar in the page is the one held over the swap, when there is one: it is never missing.)
  const bar = () => Math.max(0, [...document.querySelectorAll('.kb-bar')].pop()?.getBoundingClientRect().bottom ?? 0)
  const seen = getComputedStyle(sheet)

  const cover = document.createElement('div')
  cover.className = 'kp-bridge-cover'
  cover.setAttribute('aria-hidden', 'true')
  cover.style.top = `${bar()}px`

  const copy = sheet.cloneNode(true) as HTMLElement
  copy.removeAttribute('id')
  copy.removeAttribute('data-rise-target')
  copy.setAttribute('aria-hidden', 'true')
  copy.setAttribute('inert', '')
  copy.classList.add('kp-bridge-sheet')
  for (const name of KEEP) {
    const value = seen.getPropertyValue(name)
    if (value) copy.style.setProperty(name, value)
  }
  copy.style.fontFamily = seen.fontFamily
  copy.style.fontSize = seen.fontSize
  // Every sheet runs to the foot of the screen, so the copy does too, wherever it stops.
  copy.style.height = `${Math.max(from.height, window.innerHeight)}px`

  const at: Spot = { left: from.left, top: from.top, width: from.width }
  const speed: Spot = { left: 0, top: 0, width: 0 }
  // Until the next screen is there: where the form screen puts its page. 116px under the bar on a
  // wide screen, 158px on a tablet and 151px on a phone (her line has a row of its own there, and a
  // phone's page buttons sit above the page). Aiming at the right place from the start means the
  // sheet only ever goes up: it never passes its place and comes back down.
  const under = matchMedia('(max-width: 760px)').matches ? 151 : matchMedia('(max-width: 1000px)').matches ? 158 : 116
  // The bar settles a little shorter as the choice is made, and the page sits under the settled
  // bar. So the aim follows the shortest bar on show until the next screen's own sheet is found:
  // the sheet goes to its place in one move, with no second small step at the end.
  let lowest = bar()
  const settledBar = () => {
    for (const e of document.querySelectorAll('.kb-bar')) {
      const r = e.getBoundingClientRect()
      if (r.height > 0) lowest = Math.min(lowest, r.bottom)
    }
    return lowest
  }
  let aim: Spot = { left: from.left, top: Math.min(from.top, settledBar() + under), width: from.width }
  const place = () => {
    copy.style.left = `${at.left}px`
    copy.style.top = `${at.top}px`
    copy.style.width = `${at.width}px`
  }
  place()
  document.body.append(cover, copy)
  // The sheet it was copied from is out of sight at once, so there are never two.
  sheet.style.visibility = 'hidden'
  // (Read once, so the browser draws the cover clear before it starts to fade in.)
  void cover.offsetWidth
  cover.classList.add('is-on')

  let frame = 0
  let last = performance.now()
  let wentAt = 0
  let steady = 0
  let found: DOMRect | null = null
  let leaving = false
  let done = false
  const timers: number[] = []

  // The bar is the same bar on both sides of the swap, but the app takes it down and puts it up
  // again. A copy holds its place for those frames, and goes once the next screen's own bar is there.
  let held: HTMLElement | null = null
  let barThere = 0
  const holdBar = () => {
    const live = document.querySelector<HTMLElement>('.kb-bar')
    if (!live) return
    const bar = live.cloneNode(true) as HTMLElement
    // A language switch that has faded out already is not carried over.
    live.querySelectorAll<HTMLElement>('.kp-langslot').forEach((slot, i) => {
      if (getComputedStyle(slot).opacity === '0' || getComputedStyle(slot).display === 'none') bar.querySelectorAll('.kp-langslot')[i]?.remove()
    })
    bar.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'))
    // (The same box the form screen's bar sits in: FormTopBar.tsx.)
    held = document.createElement('div')
    held.className = 'kiosk kb is-demo is-peek kf-top kp-bridge-bar'
    held.setAttribute('aria-hidden', 'true')
    held.setAttribute('inert', '')
    held.append(bar)
    document.body.append(held)
  }
  const dropBar = () => {
    const bar = held
    if (!bar) return
    held = null
    bar.classList.add('is-leaving')
    timers.push(window.setTimeout(() => bar.remove(), 260))
  }

  const end = () => {
    if (done) return
    done = true
    cancelAnimationFrame(frame)
    timers.forEach((t) => window.clearTimeout(t))
    cover.remove()
    copy.remove()
    held?.remove()
    document.querySelectorAll('.kp-bridge-bar').forEach((e) => e.remove())
    if (sheet.isConnected) sheet.style.visibility = ''
    if (stop === end) stop = null
    after?.()
  }
  stop = end

  const leave = () => {
    if (leaving) return
    leaving = true
    cover.classList.add('is-leaving')
    timers.push(window.setTimeout(() => copy.classList.add('is-leaving'), SHEET_AFTER_MS))
    timers.push(window.setTimeout(end, SHEET_AFTER_MS + LEAVE_MS + 60))
  }

  timers.push(
    window.setTimeout(() => {
      holdBar()
      wentAt = performance.now()
      go()
    }, COVER_MS),
  )

  const tick = (now: number) => {
    if (done) return
    // The real time since the last frame, so a slow device shows the same quick rise in fewer
    // frames, never a slower one.
    const passed = Math.min(0.12, Math.max(0.001, (now - last) / 1000))
    last = now

    if (!found) aim.top = Math.min(from.top, settledBar() + under)
    if (wentAt) {
      cover.style.top = `${bar()}px`
      const next = [...document.querySelectorAll<HTMLElement>(TARGET)].find((e) => e !== copy && !copy.contains(e) && e !== sheet && !sheet.contains(e) && e.getBoundingClientRect().width > 0)
      if (next) {
        const r = next.getBoundingClientRect()
        steady = found && Math.abs(found.top - r.top) < 0.5 && Math.abs(found.left - r.left) < 0.5 && Math.abs(found.width - r.width) < 0.5 ? steady + 1 : 0
        found = r
        // A page that is still being laid out can sit a little higher for a moment, until her line
        // above it is drawn and pushes it down. So the sheet goes higher than it was aimed only once
        // the page has stayed put: it never rises past its place and sinks back.
        const settled = r.top >= aim.top - 4 || steady >= 4
        aim = { left: r.left, top: settled ? r.top : aim.top, width: r.width }
      }
      // The next screen is drawn (its sheet is there) and it has a bar of its own again.
      if (held) {
        const kept = held
        const own = [...document.querySelectorAll<HTMLElement>('.kb-bar')].some((e) => !kept.contains(e) && e.getBoundingClientRect().height > 0)
        barThere = next && own ? barThere + 1 : 0
        if (barThere >= 3) dropBar()
      }
    }

    let moving = false
    // (Worked out in small steps, so the spring stays true however long the frame took.)
    const steps = Math.ceil(passed / 0.008)
    const dt = passed / steps
    for (const key of ['left', 'top', 'width'] as const) {
      for (let i = 0; i < steps; i++) {
        const pull = STIFF * (aim[key] - at[key]) - DAMP * speed[key]
        speed[key] += pull * dt
        at[key] += speed[key] * dt
      }
      if (Math.abs(aim[key] - at[key]) > 0.5 || Math.abs(speed[key]) > 8) moving = true
    }
    if (!moving) {
      at.left = aim.left
      at.top = aim.top
      at.width = aim.width
    }
    place()

    if (!leaving && wentAt) {
      const waited = now - wentAt
      // The real sheet is there, it has stopped moving, and the copy is exactly over it.
      const over = !!found && Math.abs(found.top - at.top) < 1 && Math.abs(found.left - at.left) < 1
      if ((over && steady >= STEADY && !moving && waited >= AT_LEAST_MS) || waited > GIVE_UP_MS) leave()
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
