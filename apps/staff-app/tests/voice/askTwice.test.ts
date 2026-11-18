// The customer's recorded answer on its way to be turned into words: a blip on the line never
// costs them the answer. Nothing here calls a real service.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askTwice, TookTooLong, wordsWaitMs } from '../../src/features/voice/stt/askTwice'

afterEach(() => vi.useRealTimers())

describe('asking for the words of a recording', () => {
  it('asks once when the service answers', async () => {
    const ask = vi.fn(async () => 'My name is Ada')
    expect(await askTwice(ask, 1000)).toBe('My name is Ada')
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('asks again, with the same recording, when the service fails: the customer doesn’t repeat themselves', async () => {
    let n = 0
    const ask = vi.fn(async () => {
      if (++n === 1) throw new Error('listening service 500')
      return 'My name is Ada'
    })
    expect(await askTwice(ask, 1000)).toBe('My name is Ada')
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('gives up after the second failure (and says why), never asking for ever', async () => {
    const ask = vi.fn(async () => {
      throw new Error('offline')
    })
    await expect(askTwice(ask, 1000)).rejects.toThrow('offline')
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('a refusal that asking again won’t mend (no credit, not set up) is not asked twice', async () => {
    class Refused extends Error {}
    const ask = vi.fn(async () => {
      throw new Refused('no credit')
    })
    await expect(askTwice(ask, 1000, (e) => e instanceof Refused)).rejects.toBeInstanceOf(Refused)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('a service that goes quiet is given up on, stopped, and asked again', async () => {
    vi.useFakeTimers()
    const signals: AbortSignal[] = []
    const ask = vi.fn((signal: AbortSignal) => {
      signals.push(signal)
      // The first never answers; the second does.
      return signals.length === 1 ? new Promise<string>(() => {}) : Promise.resolve('fifty thousand naira')
    })
    const words = askTwice(ask, 9000)
    await vi.advanceTimersByTimeAsync(8900)
    expect(ask).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(await words).toBe('fifty thousand naira')
    expect(signals[0].aborted).toBe(true)
    expect(signals[1].aborted).toBe(false)
  })

  it('quiet both times: it says so, rather than leaving "Understanding…" on the screen', async () => {
    vi.useFakeTimers()
    const ask = vi.fn(() => new Promise<string>(() => {}))
    const words = askTwice(ask, 9000)
    const failed = expect(words).rejects.toBeInstanceOf(TookTooLong)
    await vi.advanceTimersByTimeAsync(18100)
    await failed
    expect(ask).toHaveBeenCalledTimes(2)
  })
})

describe('how long the words may take', () => {
  it('a short answer: about ten seconds; a long one gets longer to go up a slow line', () => {
    expect(wordsWaitMs(2 * 16000)).toBe(10000)
    expect(wordsWaitMs(30 * 16000)).toBe(38000)
  })
})
