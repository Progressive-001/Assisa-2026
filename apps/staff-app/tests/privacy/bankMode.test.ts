// Bank Privacy Mode as the browser knows it (features/privacy/bankMode.ts): only what the server
// says, only for a signed-in session, and never on a guess.
import { afterEach, describe, expect, it } from 'vitest'
import { setGuest } from '../../src/features/guest/guest'
import { bankPrivacyMode, guestDemoOpen, mustStayOnDevice, privacyFromStatus, privacyKnown, setServerPrivacy } from '../../src/features/privacy/bankMode'

afterEach(() => {
  setServerPrivacy(null)
  setGuest(false)
})

describe('Bank Privacy Mode, in the browser', () => {
  it('reads the server’s status answer; an older server that says nothing has neither', () => {
    expect(privacyFromStatus({ privacy: { bank: true }, demo: { open: false } })).toEqual({ bank: true, demoOpen: false })
    expect(privacyFromStatus({ privacy: { bank: false }, demo: { open: true } })).toEqual({ bank: false, demoOpen: true })
    expect(privacyFromStatus({})).toEqual({ bank: false, demoOpen: true })
    expect(privacyFromStatus({ privacy: { bank: 'yes' } })?.bank).toBe(false)
  })

  it('no answer from the server is "not known", never "off"', () => {
    expect(privacyFromStatus(null)).toBeNull()
    expect(privacyFromStatus(undefined)).toBeNull()
  })

  it('what the browser could send out by itself is held back until it is known', () => {
    // A signed-in session, before the server has answered (or when it can't be reached).
    expect(mustStayOnDevice()).toBe(true)
    setServerPrivacy({ bank: false, demoOpen: true })
    expect(mustStayOnDevice()).toBe(false)
    setServerPrivacy({ bank: true, demoOpen: false })
    expect(mustStayOnDevice()).toBe(true)
    // A demo visitor is never held to it.
    setServerPrivacy(null)
    setGuest(true)
    expect(mustStayOnDevice()).toBe(false)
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
