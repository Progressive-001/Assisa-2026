// Guests can't run up the OpenAI bill: caps per visitor per hour, and for all guests per day.
import { beforeEach, describe, expect, it } from 'vitest'
import { guestAllowed, resetGuestLimits } from '../../server/guestLimits.ts'

describe('guest caps', async () => {
  beforeEach(() => resetGuestLimits())
  const t0 = Date.parse('2026-11-02T10:00:00Z')

  it('a visitor gets 40 understanding calls an hour, then no more until the hour is over', async () => {
    for (let i = 0; i < 40; i++) expect(await guestAllowed('understand', '1.2.3.4', 1000, t0 + i)).toBe(true)
    expect(await guestAllowed('understand', '1.2.3.4', 1000, t0 + 100)).toBe(false)
    expect(await guestAllowed('understand', '5.6.7.8', 1000, t0 + 100)).toBe(true) // another visitor
    expect(await guestAllowed('understand', '1.2.3.4', 1000, t0 + 61 * 60 * 1000)).toBe(true) // an hour later
  })
  it('each paid service has its own cap', async () => {
    for (let i = 0; i < 30; i++) await guestAllowed('stt', '1.2.3.4', 1000, t0)
    expect(await guestAllowed('stt', '1.2.3.4', 1000, t0)).toBe(false)
    expect(await guestAllowed('tts', '1.2.3.4', 1000, t0)).toBe(true)
  })
  it('a visitor can hear two full demos an hour (about 40 voice clips each)', async () => {
    for (let i = 0; i < 120; i++) expect(await guestAllowed('tts', '1.2.3.4', 100000, t0 + i)).toBe(true)
    expect(await guestAllowed('tts', '1.2.3.4', 100000, t0 + 200)).toBe(false)
  })
  it('all guests together stop at the daily limit, and start again the next day', async () => {
    for (let i = 0; i < 5; i++) expect(await guestAllowed('tts', `v${i}`, 5, t0)).toBe(true)
    expect(await guestAllowed('tts', 'someone-new', 5, t0)).toBe(false)
    expect(await guestAllowed('tts', 'someone-new', 5, t0 + 24 * 60 * 60 * 1000)).toBe(true)
  })
})
