// Listening rests by itself after two minutes with no word from either side, and says so once, in
// the customer's language. A tap wakes it; a new line from Assisa starts the wait again.
import { describe, expect, it } from 'vitest'
import { LISTEN_REST_MS, restDue } from '../../src/features/voice/rest'
import { linesFor } from '../../src/features/language/lines'

describe('listening rests', () => {
  it('after two minutes with no word from either side, not before', () => {
    const start = 1_000_000
    expect(LISTEN_REST_MS).toBe(120_000)
    expect(restDue(start, start + 60_000)).toBe(false)
    expect(restDue(start, start + 119_999)).toBe(false)
    expect(restDue(start, start + 120_000)).toBe(true)
  })

  it('never before anything has been said', () => {
    expect(restDue(0, 10_000_000)).toBe(false)
  })

  it('says so once, gently, in English and Pidgin, and how to wake it', () => {
    expect(linesFor('en').listeningRested).toMatch(/stop listening for now.*Tap your picture/)
    expect(linesFor('pcm').listeningRested).toMatch(/stop to listen for now.*Tap your picture/)
    expect(linesFor('en').liveResting).toBe('Listening paused: tap your picture to talk')
  })

  it('the microphone is named while Assisa explains it', () => {
    expect(linesFor('en').choseVoice).toMatch(/tap the microphone beside the typing box/)
    expect(linesFor('en').micTag).toBe('Mute')
    expect(linesFor('pcm').micTag).toBe('Mute')
  })
})
