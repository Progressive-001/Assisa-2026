// The demo's allowance, remembered across page loads.
//
// It used to live only in the conversation in memory, so leaving the page and coming back started a
// fresh conversation with nothing sent: the pill said "2 free demos" again, every time. A limit that
// a reload resets is not a limit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GUEST_LIMITS } from '../../src/features/guest/guest'
import { demoLimits } from '../../src/features/guest/kioskDemo'
import { forgetSpent, keepSpent, noteSpent, RESET_HOURS, spentDemos } from '../../src/features/guest/spent'
import type { AssistedRequest } from '../../src/types'

/** A conversation that has sent `n` customer messages. */
function sent(n: number, at = Date.now()): AssistedRequest {
  return {
    id: 'AR-1',
    workflowId: 'txn-complaint',
    phase: 'ask',
    values: {},
    chat: Array.from({ length: n }, (_, i) => ({ id: i, from: 'customer' as const, text: 'x', at })),
  } as unknown as AssistedRequest
}

beforeEach(() => forgetSpent())
afterEach(() => vi.useRealTimers())

describe('the demos a visitor has spent', () => {
  it('are remembered after the page is gone', () => {
    noteSpent(8)
    // A new page load: nothing in memory, only what was written.
    expect(spentDemos().messages).toBe(8)
  })

  it('never go down while the window is open — a second tab cannot hand them back', () => {
    noteSpent(10)
    noteSpent(4)
    expect(spentDemos().messages).toBe(10)
  })

  it('come back after the reset, so a visitor is not locked out for ever', () => {
    const now = Date.now()
    noteSpent(25, now)
    expect(spentDemos(now).messages).toBe(25)
    expect(spentDemos(now + (RESET_HOURS * 60 * 60 * 1000 - 1000)).messages).toBe(25)
    expect(spentDemos(now + RESET_HOURS * 60 * 60 * 1000 + 1000).messages).toBe(0)
  })

  it('are kept, not refunded, when the visitor starts over', () => {
    noteSpent(9)
    keepSpent()
    expect(spentDemos().messages).toBe(9)
  })
})

describe('the allowance the pill reads', () => {
  it('counts what earlier visits spent, not only this conversation', () => {
    const now = Date.now()
    // A visitor who left after 20 answers, now on a fresh conversation with nothing sent yet.
    noteSpent(20, now)
    const l = demoLimits(sent(0, now), now, undefined, spentDemos(now).messages)
    expect(l.sent).toBe(0)
    // 25 allowed − 20 already spent = 5 left, which the pill shows as ½ of 2.
    expect(l.messagesLeft).toBe(GUEST_LIMITS.messages - 20)
  })

  it('is not reset by the reload that used to reset it', () => {
    const now = Date.now()
    noteSpent(12, now)
    const before = demoLimits(undefined, now, undefined, spentDemos(now).messages)
    const after = demoLimits(undefined, now, undefined, spentDemos(now).messages)
    expect(before.messagesLeft).toBe(after.messagesLeft)
    expect(after.messagesLeft).toBe(GUEST_LIMITS.messages - 12)
  })

  it('is spent: a visitor who used everything comes back to nothing left', () => {
    const now = Date.now()
    noteSpent(GUEST_LIMITS.messages, now)
    expect(demoLimits(undefined, now, undefined, spentDemos(now).messages).messagesLeft).toBe(0)
  })
})
