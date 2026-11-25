// "Are you still there?" is for a kiosk somebody has walked away from: it hides the form at once,
// then wipes it. It must never cut in on someone who is there. It used to count only touches and new
// messages, so it could come up over Assisa's own voice, or while the customer read the read-back;
// and then gave ten seconds before wiping everything (audit, 25 Nov 2026).
//
// Now: Assisa speaking and the customer's voice count as someone being there; an open read-back
// gets longer, because reading is slow and quiet; and the answer to "Are you still there?" gets
// half a minute. An abandoned kiosk is still hidden, then wiped, within a bounded time.
import { describe, expect, it } from 'vitest'
import { HELP_WAIT_MS, READING_MS, STILL_THERE_MS, VOICE_CAP_MS, WIPE_AFTER_S } from '../../src/features/kiosk/kiosk'
import { leftAlone, quietLimit } from '../../src/features/kiosk/stillThere'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const T0 = 1_000_000
const MIN = 60_000

describe('how long the kiosk may sit quiet before it asks', () => {
  it('a minute in the conversation', () => {
    expect(quietLimit({})).toBe(STILL_THERE_MS)
    expect(STILL_THERE_MS).toBe(MIN)
  })
  it('longer with the read-back open: they are reading and checking every detail', () => {
    expect(quietLimit({ reading: true })).toBe(READING_MS)
    expect(READING_MS).toBeGreaterThanOrEqual(2 * MIN)
    // Still bounded: a read-back left on the screen is somebody's details in a public hall.
    expect(READING_MS).toBeLessThanOrEqual(5 * MIN)
  })
  it('longest when they have gone to fetch a staff member (the form is hidden already)', () => {
    expect(quietLimit({ helping: true })).toBe(HELP_WAIT_MS)
    expect(quietLimit({ helping: true, reading: true })).toBe(HELP_WAIT_MS)
    expect(HELP_WAIT_MS).toBeGreaterThan(READING_MS)
  })
})

describe('has the customer walked away?', () => {
  it('nobody has touched, typed or spoken for a minute: yes', () => {
    expect(leftAlone(T0 + STILL_THERE_MS, T0, {})).toBe(false)
    expect(leftAlone(T0 + STILL_THERE_MS + 1, T0, {})).toBe(true)
  })
  it('a touch, a key or a new message starts the minute again', () => {
    const touched = T0 + 50_000
    expect(leftAlone(T0 + 90_000, touched, {})).toBe(false)
    expect(leftAlone(touched + STILL_THERE_MS + 1, touched, {})).toBe(true)
  })

  it('never while Assisa is speaking, however long since the last touch', () => {
    // She has been reading the form back for 40 seconds; the last touch was 75 seconds ago.
    expect(leftAlone(T0 + 75_000, T0, { speakingSince: T0 + 35_000 })).toBe(false)
    expect(leftAlone(T0 + 75_000, T0, {})).toBe(true)
  })
  it('when she stops, the minute starts from her last word', () => {
    const lastWord = T0 + 75_000
    expect(leftAlone(lastWord + 59_000, lastWord, {})).toBe(false)
    expect(leftAlone(lastWord + STILL_THERE_MS + 1, lastWord, {})).toBe(true)
  })
  it('never while the customer’s own voice is heard, in the middle of a long answer', () => {
    expect(leftAlone(T0 + 90_000, T0, { hearingSince: T0 + 20_000 })).toBe(false)
  })
  it('a voice that never stops (a fault, or the noise of the hall) does not keep a form on show for ever', () => {
    expect(leftAlone(T0 + VOICE_CAP_MS - 1, T0, { speakingSince: T0 })).toBe(false)
    expect(leftAlone(T0 + VOICE_CAP_MS + 1, T0, { speakingSince: T0 })).toBe(true)
    expect(leftAlone(T0 + VOICE_CAP_MS + 1, T0, { hearingSince: T0 })).toBe(true)
    expect(VOICE_CAP_MS).toBeGreaterThanOrEqual(90_000)
  })

  it('with the read-back open: not after a minute, not after two', () => {
    expect(leftAlone(T0 + STILL_THERE_MS + 1, T0, { reading: true })).toBe(false)
    expect(leftAlone(T0 + 2 * MIN, T0, { reading: true })).toBe(false)
  })
  it('but a read-back nobody is at is still hidden in the end', () => {
    expect(leftAlone(T0 + READING_MS + 1, T0, { reading: true })).toBe(true)
  })
  it('gone for a staff member: the form waits, hidden, then the kiosk asks', () => {
    expect(leftAlone(T0 + READING_MS + 1, T0, { helping: true })).toBe(false)
    expect(leftAlone(T0 + HELP_WAIT_MS + 1, T0, { helping: true })).toBe(true)
  })
})

describe('after “Are you still there?”', () => {
  it('half a minute to answer, not ten seconds', () => {
    expect(WIPE_AFTER_S).toBeGreaterThanOrEqual(30)
  })
  it('and an abandoned kiosk is still wiped soon: hidden within a minute, gone within two', () => {
    expect(WIPE_AFTER_S).toBeLessThanOrEqual(60)
    expect(STILL_THERE_MS / 1000 + WIPE_AFTER_S).toBeLessThanOrEqual(120)
  })
  it.each([['English', EN], ['Pidgin', PCM]] as const)('%s: says the form is hidden, and how to stay', (_name, lines) => {
    expect(lines.kioskAway.trim()).toMatch(/\?$/)
    expect(lines.kioskAwaySub.length).toBeGreaterThan(0)
    expect(lines.kioskStillHere.length).toBeGreaterThan(0)
    expect(lines.kioskWiping({ seconds: WIPE_AFTER_S })).toContain(String(WIPE_AFTER_S))
  })
})
