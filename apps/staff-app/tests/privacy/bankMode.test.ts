// Bank Privacy Mode as the browser knows it (features/privacy/bankMode.ts): only what the server
// says, only for a signed-in session, and never on a guess.
import { afterEach, describe, expect, it } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { bankPrivacyMode, guestDemoOpen, privacyFromStatus, privacyKnown, setServerPrivacy } from '../../src/features/privacy/bankMode'

afterEach(() => {
  setServerPrivacy(null)
  setGuest(false)
})

describe('Bank Privacy Mode, in the browser', () => {
  it('reads the server’s status answer; an older server that says nothing has neither', () => {
    expect(privacyFromStatus({ privacy: { bank: true }, demo: { open: false } })).toEqual({ bank: true, demoOpen: false })
    expect(privacyFromStatus({ privacy: { bank: false }, demo: { open: true } })).toEqual({ bank: false, demoOpen: true })
    expect(privacyFromStatus({})).toEqual({ bank: false, demoOpen: true })
    expect(privacyFromStatus(null)).toEqual({ bank: false, demoOpen: true })
    expect(privacyFromStatus({ privacy: { bank: 'yes' } }).bank).toBe(false)
  })

  it('is not known until the server has been asked', () => {
    expect(privacyKnown()).toBe(false)
    expect(bankPrivacyMode()).toBe(false)
    setServerPrivacy({ bank: true, demoOpen: false })
    expect(privacyKnown()).toBe(true)
    expect(bankPrivacyMode()).toBe(true)
    expect(guestDemoOpen()).toBe(false)
  })

  it('is for signed-in sessions: a "Try the demo" visitor is never in it', () => {
    setServerPrivacy({ bank: true, demoOpen: true })
    setGuest(true)
    expect(bankPrivacyMode()).toBe(false)
    setGuest(false)
    expect(bankPrivacyMode()).toBe(true)
  })
})
