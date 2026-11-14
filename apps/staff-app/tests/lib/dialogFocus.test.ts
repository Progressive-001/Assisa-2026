// A pop-up keeps the keyboard: at its last control Tab goes back to its first (and Shift+Tab the
// other way), never out to the page behind it. Runs in Node: only the rule, not the browser.
import { describe, expect, it } from 'vitest'
import { tabStop } from '../../src/lib/dialogFocus'

describe('Tab inside a pop-up', () => {
  it('goes round at the edges', () => {
    expect(tabStop(3, 2, false)).toBe(0)
    expect(tabStop(3, 0, true)).toBe(2)
  })

  it('is the browser’s own next control in between', () => {
    expect(tabStop(3, 0, false)).toBeNull()
    expect(tabStop(3, 1, false)).toBeNull()
    expect(tabStop(3, 1, true)).toBeNull()
    expect(tabStop(3, 2, true)).toBeNull()
  })

  it('comes back in when the keyboard is somewhere else', () => {
    expect(tabStop(3, -1, false)).toBe(0)
    expect(tabStop(3, -1, true)).toBe(2)
  })

  it('stays on the only control', () => {
    expect(tabStop(1, 0, false)).toBe(0)
    expect(tabStop(1, 0, true)).toBe(0)
  })

  it('does nothing when there is nothing to tab to', () => {
    expect(tabStop(0, -1, false)).toBeNull()
  })
})
