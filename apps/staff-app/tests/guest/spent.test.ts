// @vitest-environment jsdom
// The demo's allowance, remembered across page loads.
//
// One demo is one form started. The count lives in the browser, so leaving the page and coming back
// does not hand the demos back: a limit that a reload resets is not a limit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMOS_ALLOWED, demosBackAt, demosLeft, forgetSpent, keepSpent, noteDemoStarted, RESET_HOURS, spentDemos, watchSpent } from '../../src/features/guest/spent'

const HOUR = RESET_HOURS * 60 * 60 * 1000

beforeEach(() => forgetSpent())
afterEach(() => vi.useRealTimers())

describe('the demos a visitor has spent', () => {
  it('start at none, of two', () => {
    expect(DEMOS_ALLOWED).toBe(2)
    expect(spentDemos().demos).toBe(0)
    expect(demosLeft(spentDemos())).toBe(2)
  })

  it('go up by one for each form started, and are written to the browser for the next page load', () => {
    noteDemoStarted()
    expect(JSON.parse(localStorage.getItem('assisa.demo.spent.v2') ?? '{}').demos).toBe(1)
    expect(spentDemos().demos).toBe(1)
    expect(demosLeft(spentDemos())).toBe(1)
    noteDemoStarted()
    expect(JSON.parse(localStorage.getItem('assisa.demo.spent.v2') ?? '{}').demos).toBe(2)
    expect(demosLeft(spentDemos())).toBe(0)
  })

  it('never go past the two, and never come back by themselves while the hour is open', () => {
    const now = Date.now()
    noteDemoStarted(now)
    noteDemoStarted(now)
    noteDemoStarted(now)
    expect(spentDemos(now).demos).toBe(2)
    expect(spentDemos(now + HOUR - 1000).demos).toBe(2)
  })

  it('come back after the reset, so a visitor is not locked out for ever', () => {
    const now = Date.now()
    noteDemoStarted(now)
    noteDemoStarted(now)
    expect(spentDemos(now + HOUR + 1000).demos).toBe(0)
    // And the first form after that is the first of two again.
    noteDemoStarted(now + HOUR + 2000)
    expect(spentDemos(now + HOUR + 2000).demos).toBe(1)
  })

  it('are kept, not refunded, when the visitor starts over', () => {
    noteDemoStarted()
    keepSpent()
    expect(spentDemos().demos).toBe(1)
  })

  it('say when they are back: an hour after the last form was started', () => {
    const at = new Date(2026, 10, 25, 14, 40).getTime()
    expect(demosBackAt(spentDemos(at))).toBe(0)
    noteDemoStarted(at)
    expect(demosBackAt(spentDemos(at))).toBe(at + HOUR)
  })
})

describe('another tab spends a demo', () => {
  it('this page reads the new count, not the one it remembered', () => {
    const now = Date.now()
    expect(spentDemos(now).demos).toBe(0)
    const seen = vi.fn()
    const stop = watchSpent(seen)
    // The other tab wrote its own count; the browser tells this page with a storage event.
    localStorage.setItem('assisa.demo.spent.v2', JSON.stringify({ demos: 2, at: now }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'assisa.demo.spent.v2' }))
    expect(seen).toHaveBeenCalledTimes(1)
    expect(spentDemos(now).demos).toBe(2)
    expect(demosLeft(spentDemos(now))).toBe(0)
    // Another key changing is none of its business.
    window.dispatchEvent(new StorageEvent('storage', { key: 'something.else' }))
    expect(seen).toHaveBeenCalledTimes(1)
    stop()
  })

  it('the other tab clearing storage puts this page back to none', () => {
    const now = Date.now()
    noteDemoStarted(now)
    expect(spentDemos(now).demos).toBe(1)
    const stop = watchSpent(() => undefined)
    localStorage.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
    expect(spentDemos(now).demos).toBe(0)
    stop()
  })
})
