// Smooth scrolling (Lenis): off under reduced motion (and live when that setting changes), pop-ups hold
// the page still, and inner scrollers keep native scrolling. Runs in Node: the browser bits are stand-ins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { FakeLenis, made } = vi.hoisted(() => {
  const made: InstanceType<typeof FakeLenis>[] = []
  class FakeLenis {
    options: Record<string, unknown>
    isStopped = false
    destroyed = false
    scrolls: [unknown, Record<string, unknown>][] = []
    constructor(options: Record<string, unknown>) {
      this.options = options
      made.push(this)
    }
    stop() {
      this.isStopped = true
    }
    start() {
      this.isStopped = false
    }
    destroy() {
      this.destroyed = true
    }
    resize() {}
    scrollTo(target: unknown, options: Record<string, unknown>) {
      this.scrolls.push([target, options])
    }
  }
  return { FakeLenis, made }
})
vi.mock('lenis', () => ({ default: FakeLenis }))

import { getLenis, glideWithin, initSmoothScroll, scrollToTop, startScroll, stopScroll } from '../../src/lib/smoothScroll'

// A stand-in for the browser's reduced-motion setting, which the test can flip.
function motionSetting(reduce: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: reduce,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }
  return {
    query,
    set(next: boolean) {
      query.matches = next
      listeners.forEach((fn) => fn())
    },
  }
}

let off = () => {}
let scrolled: unknown[] = []
const live = () => made[made.length - 1]

function start(reduce: boolean) {
  const setting = motionSetting(reduce)
  scrolled = []
  vi.stubGlobal('window', { matchMedia: () => setting.query, scrollTo: (o: unknown) => scrolled.push(o), scrollY: 0, innerHeight: 800 })
  off = initSmoothScroll()
  return setting
}

beforeEach(() => {
  made.length = 0
})
afterEach(() => {
  off()
  vi.unstubAllGlobals()
})

describe('smooth scrolling', () => {
  it('is not created when the visitor asks for reduced motion', () => {
    start(true)
    expect(made).toHaveLength(0)
    expect(getLenis()).toBeNull()
    // Back to the top still works, as a plain jump.
    scrollToTop()
    expect(scrolled).toEqual([{ top: 0, behavior: 'instant' }])
  })

  it('is created once, gliding with autoRaf, anchors and native inner scrollers', () => {
    start(false)
    initSmoothScroll()
    expect(made).toHaveLength(1)
    expect(live().options).toMatchObject({ autoRaf: true, anchors: true, allowNestedScroll: true })
    expect(getLenis()).toBe(live())
  })

  it('follows a live change of the reduced-motion setting', () => {
    const setting = start(false)
    const first = live()
    setting.set(true)
    expect(first.destroyed).toBe(true)
    expect(getLenis()).toBeNull()
    setting.set(false)
    expect(made).toHaveLength(2)
    expect(getLenis()).toBe(live())
  })

  it('stops for a pop-up and starts again when the last one closes', () => {
    start(false)
    stopScroll()
    expect(live().isStopped).toBe(true)
    stopScroll() // a second pop-up over the first
    startScroll()
    expect(live().isStopped).toBe(true)
    startScroll()
    expect(live().isStopped).toBe(false)
    startScroll() // an extra close does no harm
    stopScroll()
    expect(live().isStopped).toBe(true)
    startScroll()
  })

  it('stays stopped if smooth scrolling comes on while a pop-up is open', () => {
    const setting = start(true)
    stopScroll()
    setting.set(false)
    expect(live().isStopped).toBe(true)
    startScroll()
    expect(live().isStopped).toBe(false)
  })

  it('sends page scrolls through Lenis, so they glide or jump on its terms', () => {
    start(false)
    scrollToTop()
    scrollToTop({ immediate: false })
    expect(live().scrolls).toEqual([
      [0, { immediate: true, force: true }],
      [0, { immediate: false, force: false }],
    ])
    expect(scrolled).toEqual([])
  })
})

// Lenis's own allowNestedScroll decides which inner elements keep native scrolling. Checked on the real
// Lenis, with stand-in elements: only overflow auto/scroll elements that actually overflow qualify.
describe('inner scrollers keep native scrolling', () => {
  type Box = { overflowY: string; overscroll?: string; scrollHeight: number; clientHeight: number; scrollTop?: number }
  let hasNestedScroll: (node: unknown, delta: { deltaX: number; deltaY: number }) => boolean

  beforeEach(async () => {
    const { default: RealLenis } = await vi.importActual<typeof import('lenis')>('lenis')
    hasNestedScroll = (RealLenis.prototype as unknown as { hasNestedScroll: typeof hasNestedScroll }).hasNestedScroll
    vi.stubGlobal('window', {
      getComputedStyle: (node: { box: Box }) => ({
        overflowX: 'visible',
        overflowY: node.box.overflowY,
        overscrollBehaviorX: 'auto',
        overscrollBehaviorY: node.box.overscroll ?? 'auto',
      }),
    })
  })

  const el = (box: Box) => ({ box, scrollTop: box.scrollTop ?? 100, scrollLeft: 0, scrollHeight: box.scrollHeight, clientHeight: box.clientHeight, scrollWidth: 300, clientWidth: 300 })
  const nested = (box: Box, deltaY = 40) => hasNestedScroll.call({}, el(box), { deltaX: 0, deltaY })

  it('leaves an overflowing auto or scroll element to the browser', () => {
    expect(nested({ overflowY: 'auto', scrollHeight: 900, clientHeight: 300 })).toBe(true)
    expect(nested({ overflowY: 'scroll', scrollHeight: 900, clientHeight: 300 })).toBe(true)
    expect(nested({ overflowY: 'auto', scrollHeight: 900, clientHeight: 300 }, -40)).toBe(true)
  })

  it('glides the page over elements that do not scroll', () => {
    expect(nested({ overflowY: 'auto', scrollHeight: 300, clientHeight: 300 })).toBe(false)
    expect(nested({ overflowY: 'hidden', scrollHeight: 900, clientHeight: 300 })).toBe(false)
    expect(nested({ overflowY: 'visible', scrollHeight: 900, clientHeight: 300 })).toBe(false)
  })

  it('hands over to the page at the end of a list, unless the list contains its scroll', () => {
    const atBottom = { overflowY: 'auto', scrollHeight: 900, clientHeight: 300, scrollTop: 600 }
    expect(nested(atBottom)).toBe(false)
    expect(nested({ ...atBottom, overscroll: 'contain' })).toBe(true)
  })
})

// An element that scrolls, driven by hand: the glide sets `scrollTop`, a frame at a time.
function scroller(scrollHeight = 1200, clientHeight = 600, scrollTop = 0) {
  const el = { scrollTop, scrollHeight, clientHeight }
  return el as unknown as HTMLElement
}

describe('gliding inside a list', () => {
  // A frame clock the test controls, so a 1.6 s glide runs in a few lines.
  let now = 0
  let pending: ((t: number) => void)[] = []
  beforeEach(() => {
    now = 0
    pending = []
    vi.stubGlobal('performance', { now: () => now })
    vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => {
      pending.push(fn)
      return pending.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })
  afterEach(() => vi.unstubAllGlobals())

  /** Runs the frames queued so far, advancing the clock by `step` each. */
  function frames(count: number, step = 16) {
    for (let i = 0; i < count; i++) {
      now += step
      const due = pending
      pending = []
      due.forEach((fn) => fn(now))
    }
  }

  it('travels to the end over many frames rather than all at once', () => {
    start(false)
    const el = scroller()
    glideWithin(el as HTMLElement, 600, { ms: 1600 })
    frames(10)
    const partway = el.scrollTop
    expect(partway).toBeGreaterThan(0)
    expect(partway).toBeLessThan(600)
    frames(120)
    expect(el.scrollTop).toBe(600)
  })

  it('clamps to what the list can actually scroll', () => {
    start(false)
    const el = scroller(1200, 600)
    glideWithin(el as HTMLElement, 5000, { ms: 400 })
    frames(40)
    expect(el.scrollTop).toBe(600)
  })

  it('jumps when the visitor asks for reduced motion', () => {
    start(true)
    const el = scroller()
    glideWithin(el as HTMLElement, 600, { ms: 1600 })
    expect(el.scrollTop).toBe(600)
    expect(pending).toHaveLength(0)
  })

  it('stops when a hand takes over the list, rather than dragging it back', () => {
    start(false)
    const el = scroller()
    glideWithin(el as HTMLElement, 600, { ms: 1600 })
    frames(4)
    // The visitor scrolls: the next frame finds the list somewhere the glide did not put it.
    el.scrollTop = 5
    frames(1)
    const where = el.scrollTop
    frames(60)
    expect(el.scrollTop).toBe(where)
  })
})
