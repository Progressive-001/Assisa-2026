// Guest mode: the /try address, the header the server caps on, and the onboarding checks.
import { afterEach, describe, expect, it } from 'vitest'
import { guestHeaders, isGuestPath, setGuest } from './guest'
import { checkOnboarding, submitOnboarding } from './onboarding'

describe('guest mode', () => {
  afterEach(() => setGuest(false))
  it('lives at …/try', () => {
    expect(isGuestPath('/try')).toBe(true)
    expect(isGuestPath('/staff/try/')).toBe(true)
    expect(isGuestPath('/')).toBe(false)
    expect(isGuestPath('/trying')).toBe(false)
  })
  it('marks AI and voice requests as a guest’s only in guest mode', () => {
    expect(guestHeaders()).toEqual({})
    setGuest(true)
    expect(guestHeaders()).toEqual({ 'X-Assisa-Guest': '1' })
  })
})

describe('onboarding after the demo', () => {
  const ok = { institution: 'Example Bank Plc', name: 'Adaeze Okafor', role: 'Head of Operations', email: 'adaeze@bank.example', startWith: 'Transaction complaints', locations: '2–3' }
  it('needs an institution, a name and a work email', () => {
    expect(checkOnboarding(ok)).toEqual([])
    expect(checkOnboarding({ ...ok, institution: ' ', email: 'not-an-email' })).toHaveLength(2)
  })
  it('sends nothing until a destination is chosen', async () => {
    expect(await submitOnboarding(ok)).toEqual({ sent: false })
  })
})
