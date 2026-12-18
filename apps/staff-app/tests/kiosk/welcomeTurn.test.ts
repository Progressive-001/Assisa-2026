// The welcome's Start button: which language a tap begins in when the screen has just turned.
import { describe, expect, it } from 'vitest'
import { noteTurn, startLanguage, TURN_GRACE_MS } from '../../src/features/kiosk/welcomeTurn'

describe('startLanguage', () => {
  it('begins in the language chosen on the switch, however recent the turn', () => {
    expect(startLanguage({ shown: 'pcm', before: 'en', turnedAt: 1000, now: 1100, chosen: 'pcm' })).toBe('pcm')
    expect(startLanguage({ shown: 'en', before: 'pcm', turnedAt: 1000, now: 1100, chosen: 'en' })).toBe('en')
  })

  it('begins in the earlier language when the screen turned inside the grace', () => {
    expect(startLanguage({ shown: 'pcm', before: 'en', turnedAt: 1000, now: 1000 })).toBe('en')
    expect(startLanguage({ shown: 'en', before: 'pcm', turnedAt: 1000, now: 1000 + TURN_GRACE_MS - 1 })).toBe('pcm')
  })

  it('begins in the language shown once the grace has passed', () => {
    expect(startLanguage({ shown: 'pcm', before: 'en', turnedAt: 1000, now: 1000 + TURN_GRACE_MS })).toBe('pcm')
    expect(startLanguage({ shown: 'pcm', before: 'en', turnedAt: 1000, now: 1000 + TURN_GRACE_MS + 5000 })).toBe('pcm')
  })

  it('begins in the language shown when nothing has turned yet', () => {
    expect(startLanguage({ shown: 'en', turnedAt: 0, now: 10 })).toBe('en')
  })
})

describe('noteTurn', () => {
  it('keeps the same note while the screen shows the same language', () => {
    const first = { shown: 'en' as const, at: 0 }
    expect(noteTurn(first, 'en', 500)).toBe(first)
  })

  it('notes what was shown before, and when, once the screen turns', () => {
    const first = { shown: 'en' as const, at: 0 }
    const second = noteTurn(first, 'pcm', 4000)
    expect(second).toEqual({ shown: 'pcm', before: 'en', at: 4000 })
    expect(noteTurn(second, 'en', 8000)).toEqual({ shown: 'en', before: 'pcm', at: 8000 })
  })

  it('makes a tap that lands before the turn was noted start the language that was read', () => {
    // The screen has drawn Pidgin, the note still says English: noted at the tap, it is a turn just now.
    const stale = { shown: 'en' as const, at: 0 }
    const now = 9000
    const last = noteTurn(stale, 'pcm', now)
    expect(startLanguage({ shown: 'pcm', before: last.before, turnedAt: last.at, now })).toBe('en')
  })
})
