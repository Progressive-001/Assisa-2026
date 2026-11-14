// Guest mode: the /try address, the header the server caps on, and the onboarding checks.
import { afterEach, describe, expect, it } from 'vitest'
import { guestHeaders, isGuestPath, setGuest, setGuestDemo } from '../../src/features/guest/guest'
import { checkOnboarding, submitOnboarding } from '../../src/features/guest/onboarding'
import { opening } from '../../src/features/assistant/agent'

describe('guest mode', () => {
  afterEach(() => setGuest(false))
  it('never offers a guest a staff member (there is none in the demo)', () => {
    setGuest(true)
    expect(opening().say.join(' ')).toMatch(/Would you like to speak or type\?/)
    expect(opening().say.join(' ')).not.toMatch(/staff/)
    setGuest(false)
    expect(opening().say.join(' ')).toMatch(/have a staff member help/)
  })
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
  it('a guest’s paid requests carry their demo’s random id (for the cost per conversation), never the staff’s', () => {
    setGuestDemo('3f2b8c1e-demo-id')
    expect(guestHeaders()).toEqual({})
    setGuest(true)
    expect(guestHeaders()).toEqual({ 'X-Assisa-Guest': '1', 'X-Assisa-Demo': '3f2b8c1e-demo-id' })
    setGuestDemo('')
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
    expect(await submitOnboarding(ok, 30_000)).toEqual({ sent: false })
  })
})
