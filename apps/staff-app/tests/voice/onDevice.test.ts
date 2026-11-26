// Listening on the device (features/voice/stt/onDevice.ts): what it follows, how long an answer may
// take, and when a tablet is too slow for it. Nothing is loaded here: no model, no microphone.
import { describe, expect, it } from 'vitest'
import { hearsOnDevice, ON_DEVICE_LANGUAGES, onDeviceWaitMs, slowOnDevice, TOO_SLOW_AFTER } from '../../src/features/voice/stt/onDevice'

describe('listening on the device', () => {
  it('follows English only: Nigerian Pidgin is not offered by voice there', () => {
    expect(ON_DEVICE_LANGUAGES).toEqual(['en'])
    expect(hearsOnDevice('en')).toBe(true)
    expect(hearsOnDevice()).toBe(true)
    expect(hearsOnDevice('pcm')).toBe(false)
    expect(hearsOnDevice('yo')).toBe(false)
  })

  it('gives a long answer longer than a short one before giving up on it', () => {
    expect(onDeviceWaitMs(0)).toBe(20000)
    expect(onDeviceWaitMs(16000 * 5)).toBe(40000)
    expect(onDeviceWaitMs(16000 * 30)).toBeGreaterThan(onDeviceWaitMs(16000 * 5))
  })

  it('one slow answer is a blip; two running and the tablet is too slow, for the rest of the visit', () => {
    let count = { inARow: 0, tooSlow: false }
    count = slowOnDevice(count, true)
    expect(count).toEqual({ inARow: 1, tooSlow: false })
    // An answer that came in time starts the count again.
    count = slowOnDevice(count, false)
    expect(count).toEqual({ inARow: 0, tooSlow: false })
    for (let i = 0; i < TOO_SLOW_AFTER; i++) count = slowOnDevice(count, true)
    expect(count.tooSlow).toBe(true)
    // It doesn't get faster: a later quick answer (there is none: nothing listens) changes nothing.
    expect(slowOnDevice(count, false).tooSlow).toBe(true)
  })
})
