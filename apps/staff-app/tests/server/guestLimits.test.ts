// Guests can't run up the OpenAI bill: caps per visitor per hour, and for all guests per day.
import { beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { guestAllowed, resetGuestLimits, setVisitorSecret, visitorKey, visitorSecretFrom } from '../../server/guestLimits.ts'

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

// A plain hash of an IP address can be undone by trying every address; a keyed code can't without the key.
describe('visitor codes', () => {
  it('are not a plain hash of the address, so a copy of the counts can’t be turned back into addresses', () => {
    setVisitorSecret('a-long-secret-for-this-test')
    const plain = createHash('sha256').update('1.2.3.4').digest('hex').slice(0, 16)
    expect(visitorKey('1.2.3.4')).not.toBe(plain)
    expect(visitorKey('1.2.3.4')).toMatch(/^[0-9a-f]{16}$/)
  })
  it('stay the same for one visitor under one key, so the hourly caps still work', () => {
    setVisitorSecret('key-one')
    const first = visitorKey('1.2.3.4')
    expect(visitorKey('1.2.3.4')).toBe(first)
    expect(visitorKey('5.6.7.8')).not.toBe(first)
    setVisitorSecret('key-two')
    expect(visitorKey('1.2.3.4')).not.toBe(first)
  })
  it('use VISITOR_SECRET, else the Upstash token every server copy shares, else a random key', () => {
    expect(visitorSecretFrom({ VISITOR_SECRET: 's', UPSTASH_REDIS_REST_TOKEN: 't' })).toBe('s')
    expect(visitorSecretFrom({ UPSTASH_REDIS_REST_TOKEN: 't' })).toBe('t')
    expect(visitorSecretFrom({ KV_REST_API_TOKEN: 'k' })).toBe('k')
    expect(visitorSecretFrom({})).toBeUndefined()
    // Nothing set: the key stays as it was (random for this process), not empty.
    setVisitorSecret('kept')
    const before = visitorKey('1.2.3.4')
    setVisitorSecret(undefined)
    expect(visitorKey('1.2.3.4')).toBe(before)
  })
})
