// The customer has spoken, and their words are on their way to be turned into text. A connection
// that drops, or goes quiet, must not cost them the answer: the same recording is asked for again,
// once, before anything is given up. They never have to repeat themselves for a blip on the line.

/** How long the words for a recording may take: a short answer is back in a second or two; a long
 *  one takes longer to go up a slow line. */
export const wordsWaitMs = (samples: number, rate = 16000) => 8000 + Math.round((samples / rate) * 1000)

/** The service took too long to answer. */
export class TookTooLong extends Error {
  constructor() {
    super('listening took too long')
  }
}

/**
 * Ask, and if it fails or takes longer than `waitMs`, ask once more. `signal` stops a request that
 * was given up on. `final`: a failure that asking again won't mend (no credit, not set up).
 */
export async function askTwice<T>(ask: (signal: AbortSignal) => Promise<T>, waitMs: number, final: (e: unknown) => boolean = () => false): Promise<T> {
  for (let tries = 0; ; tries++) {
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        stop.abort()
        reject(new TookTooLong())
      }, waitMs)
    })
    try {
      return await Promise.race([ask(stop.signal), late])
    } catch (e) {
      if (tries >= 1 || final(e)) throw e
    } finally {
      clearTimeout(timer)
    }
  }
}
