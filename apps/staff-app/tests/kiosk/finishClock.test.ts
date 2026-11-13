// The kiosk's last screen keeps the ticket number until the customer taps "Done". Only a screen left
// alone counts down and clears, for the next customer.
import { describe, expect, it } from 'vitest'
import { finishLeft } from '../../src/features/kiosk/finishClock'
import { FINISH_CLEAR_S, FINISH_STAYS_S } from '../../src/features/kiosk/kiosk'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

describe('the finish screen’s clock', () => {
  it('no countdown while the customer may still be copying the number', () => {
    expect(finishLeft(0)).toBeUndefined()
    // The old screen cleared at 15 seconds, whatever the customer was doing.
    expect(finishLeft(15)).toBeUndefined()
    expect(finishLeft(FINISH_STAYS_S - 1)).toBeUndefined()
    expect(FINISH_STAYS_S).toBeGreaterThanOrEqual(60)
  })

  it('left alone long enough, it counts down, then clears', () => {
    expect(finishLeft(FINISH_STAYS_S)).toBe(FINISH_CLEAR_S)
    expect(finishLeft(FINISH_STAYS_S + 1)).toBe(FINISH_CLEAR_S - 1)
    expect(finishLeft(FINISH_STAYS_S + FINISH_CLEAR_S)).toBe(0)
    expect(finishLeft(FINISH_STAYS_S + FINISH_CLEAR_S + 30)).toBe(0)
  })

  it('a touch (the quiet spell starts again) stops the countdown', () => {
    // The hook sets the quiet spell back to nothing on any touch or key.
    expect(finishLeft(FINISH_STAYS_S + 5)).toBe(FINISH_CLEAR_S - 5)
    expect(finishLeft(0)).toBeUndefined()
  })

  it('says so in words, in English and Pidgin', () => {
    expect(EN.kioskTakeTime).toBe('Take your time. Tap Done when you have your number.')
    expect(PCM.kioskTakeTime).toContain('Done')
    for (const T of [EN, PCM]) expect(T.kioskTakeTime).not.toMatch(/\bAI\b|artificial/i)
  })
})
