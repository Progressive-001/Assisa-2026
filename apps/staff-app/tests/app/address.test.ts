// The staff console's addresses: every page has one, an address opens its page, and nothing about a
// customer is ever written in one. Runs in Node: the browser's address bar is a stand-in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addressOf, isConsoleAddress, keepShown, setAddress, shownIn, titleOf, viewAt, viewHere } from '../../src/app/address'
import type { View } from '../../src/app/store'
import { isApprovePath } from '../../src/features/case/approvePath'
import { isGuestPath } from '../../src/features/guest/guest'
import { isKioskPath } from '../../src/features/kiosk/kiosk'

const PAGES: [View, string][] = [
  [{ name: 'dashboard' }, '/'],
  [{ name: 'requests' }, '/requests'],
  [{ name: 'request', id: 'AR-7K2MQ9' }, '/requests/AR-7K2MQ9'],
  [{ name: 'new', id: 'AR-7K2MQ9' }, '/requests/AR-7K2MQ9/live'],
  [{ name: 'forms' }, '/forms'],
  [{ name: 'form', id: 'form-3fa9c1d2e0' }, '/forms/form-3fa9c1d2e0'],
]

/** A stand-in for the browser's address bar and its history. */
function browserAt(path: string) {
  const steps = [path]
  let at = 0
  const location = {
    get pathname() {
      return steps[at].replace(/\?.*$/, '')
    },
    get search() {
      return steps[at].includes('?') ? steps[at].slice(steps[at].indexOf('?')) : ''
    },
  }
  const history = {
    pushState: (_: unknown, __: string, to: string) => {
      steps.splice(at + 1, steps.length, to)
      at++
    },
    replaceState: (_: unknown, __: string, to: string) => {
      steps[at] = to
    },
  }
  vi.stubGlobal('window', { location, history })
  return { steps, back: () => at--, here: () => steps[at] }
}

afterEach(() => vi.unstubAllGlobals())

describe('the console’s addresses', () => {
  it('give every page its own address, and an address opens its page', () => {
    for (const [view, address] of PAGES) {
      expect(addressOf(view)).toBe(address)
      expect(viewAt(address)).toEqual(view)
    }
    // No two pages share one.
    expect(new Set(PAGES.map(([, a]) => a)).size).toBe(PAGES.length)
  })

  it('open the same page with a slash at the end, or with something after ? or #', () => {
    expect(viewAt('/requests/')).toEqual({ name: 'requests' })
    expect(viewAt('/requests/AR-7K2MQ9/')).toEqual({ name: 'request', id: 'AR-7K2MQ9' })
    expect(viewAt('/requests?show=needs')).toEqual({ name: 'requests' })
    expect(viewAt('/forms#top')).toEqual({ name: 'forms' })
    expect(viewAt('')).toEqual({ name: 'dashboard' })
  })

  it('carry an ID safely, whatever is in it', () => {
    const odd: View = { name: 'request', id: 'AR 12/3?x#y' }
    expect(addressOf(odd)).toBe('/requests/AR%2012%2F3%3Fx%23y')
    expect(viewAt(addressOf(odd))).toEqual(odd)
  })

  it('are not a page when mistyped: the console then shows the dashboard', () => {
    for (const path of ['/nowhere', '/requests/AR-1/live/more', '/requests/AR-1/edit', '/forms/form-1/x', '/requests/%E0%A4%A', '/kiosk', '/try', '/approve/abc']) expect(viewAt(path)).toBeUndefined()
    browserAt('/nowhere')
    expect(viewHere()).toEqual({ name: 'dashboard' })
  })

  it('never mistake a console page for the kiosk, the demo or an approval link', () => {
    // A form or request whose ID ends like one of the other doors.
    for (const path of ['/forms/kiosk', '/forms/try', '/requests/try', '/requests/kiosk/live']) {
      expect(isConsoleAddress(path)).toBe(true)
      expect(viewAt(path)).toBeDefined()
    }
    // The other doors are not the console's.
    for (const path of ['/', '/kiosk', '/kiosk/b', '/try', '/approve/abc.def', '/requestsx', '/formsy/1']) expect(isConsoleAddress(path)).toBe(false)
    expect(isKioskPath('/kiosk')).toBe(true)
    expect(isGuestPath('/try')).toBe(true)
    expect(isApprovePath('/approve/abc.def')).toBe(true)
  })

  it('open the page at the address on arriving (a reload, a colleague’s link)', () => {
    browserAt('/requests/AR-7K2MQ9')
    expect(viewHere()).toEqual({ name: 'request', id: 'AR-7K2MQ9' })
  })

  it('follow the page: a new step for Back, in place for a page that is gone, nothing when already there', () => {
    const browser = browserAt('/')
    setAddress({ name: 'requests' })
    setAddress({ name: 'request', id: 'AR-1' })
    expect(browser.steps).toEqual(['/', '/requests', '/requests/AR-1'])
    // Already there: no second step to go back through.
    setAddress({ name: 'request', id: 'AR-1' })
    expect(browser.steps).toHaveLength(3)
    // Back returns to the list.
    browser.back()
    expect(viewHere()).toEqual({ name: 'requests' })
    // A discarded draft: its address is replaced, not kept to go back to.
    setAddress({ name: 'new', id: 'AR-2' })
    setAddress({ name: 'dashboard' }, 'replace')
    expect(browser.steps).toEqual(['/', '/requests', '/'])
  })
})

describe('the list’s view in the address', () => {
  const VIEWS = ['needs', 'solved', 'team', 'all', 'draft'] as const

  it('is read from ?show=, and only when it is one of the list’s views', () => {
    expect(shownIn('?show=needs', VIEWS)).toBe('needs')
    expect(shownIn('?show=draft&x=1', VIEWS)).toBe('draft')
    expect(shownIn('?show=everything', VIEWS)).toBeUndefined()
    expect(shownIn('', VIEWS)).toBeUndefined()
  })

  it('is kept in place (not a step to go back through); the usual view has the plain address', () => {
    const browser = browserAt('/requests')
    keepShown('needs', 'all')
    expect(browser.here()).toBe('/requests?show=needs')
    keepShown('solved', 'all')
    expect(browser.steps).toEqual(['/requests?show=solved'])
    keepShown('all', 'all')
    expect(browser.here()).toBe('/requests')
  })

  it('is never written on another page’s address', () => {
    const browser = browserAt('/requests/AR-1')
    keepShown('needs', 'all')
    expect(browser.here()).toBe('/requests/AR-1')
  })
})

describe('the tab’s name', () => {
  it('says the kind of page, never who it is about', () => {
    expect(titleOf({ name: 'dashboard' })).toBe('Dashboard · Assisa Staff')
    expect(titleOf({ name: 'requests' })).toBe('Requests · Assisa Staff')
    expect(titleOf({ name: 'request', id: 'AR-7K2MQ9' })).toBe('Request · Assisa Staff')
    expect(titleOf({ name: 'new', id: 'AR-7K2MQ9' })).toBe('Request · Assisa Staff')
    expect(titleOf({ name: 'form', id: 'form-1' })).not.toMatch(/form-1/)
  })
})
