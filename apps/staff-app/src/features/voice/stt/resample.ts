// Bringing the microphone's audio to the rate the analyser expects.
//
// Asking the browser for 16 kHz is only a request. Chrome usually grants it; Safari — on iOS in
// particular — ignores it and runs the microphone at the device's own rate, usually 44.1 or 48 kHz.
// Everything in ../focus assumes 16 kHz: the 512-sample frame is 32 ms, the pitch search looks at
// lags for 70–400 Hz, and the silence and wait timers count frames. Handed 48 kHz samples raw, that
// frame becomes 10.7 ms, the pitch band shifts, and a 1.1 s silence arrives after 0.37 s of audio —
// so she cut the customer off a third of the way through a sentence, and the audio she did keep
// played back three times too fast for the transcriber to make words from.
//
// One sample stream in, one 16 kHz stream out. A block from the browser is not a frame: 128 samples
// at 48 kHz is only ~43 at 16 kHz. So resampled samples are queued, and each frame is taken from the
// queue when there are enough of them. Nothing is stored beyond the queue.

import { FRAME, RATE } from '../focus/frames'

/**
 * Turns whatever the microphone gave us into 16 kHz, block by block, without dropping a sample
 * between blocks. Linear interpolation is enough for speech at this rate: it leaves no audible
 * artefact, and it keeps the pitch and the loudness the analyser measures intact.
 */
export class Resampler {
  /** The rate the browser actually gave (what the console and the tests report). */
  readonly from: number
  private readonly step: number
  /** Samples not yet read, at the browser's rate. */
  private pending = new Float32Array(0)
  /** Where the next output sample is read from: 2.4 means 2.4 samples into `pending`. */
  private at = 0
  /** Resampled samples waiting to become a frame, at 16 kHz. */
  private queue: number[] = []

  constructor(from: number) {
    this.from = from
    this.step = from / RATE
  }

  get passthrough() {
    return this.from === RATE
  }

  /** How many 16 kHz samples are waiting to be made into frames. */
  get ready() {
    return this.queue.length
  }

  /** Add a block from the microphone (at the browser's rate). */
  push(input: Float32Array): void {
    if (this.passthrough) {
      for (let i = 0; i < input.length; i++) this.queue.push(input[i])
      return
    }
    const joined = new Float32Array(this.pending.length + input.length)
    joined.set(this.pending, 0)
    joined.set(input, this.pending.length)

    while (this.at + 1 < joined.length) {
      const i0 = Math.floor(this.at)
      const frac = this.at - i0
      const a = joined[i0]
      this.queue.push(a + (joined[i0 + 1] - a) * frac)
      this.at += this.step
    }

    // Drop the samples already used, and move the read position to the start of what remains. The
    // fractional part is carried in `at`, so the stream continues exactly where it left off.
    const used = Math.min(Math.floor(this.at), joined.length)
    this.pending = joined.slice(used)
    this.at -= used
  }

  /** Take one frame's worth (16 kHz) if there is enough; false when the queue is still filling. */
  next(out: Float32Array = new Float32Array(FRAME)): Float32Array | null {
    if (this.queue.length < out.length) return null
    for (let i = 0; i < out.length; i++) out[i] = this.queue[i]
    this.queue.splice(0, out.length)
    return out
  }
}

/** Convenience for tests and callers that have a whole recording: every full frame, in one go. */
export function framesAt16k(samples: Float32Array, from: number, blockSize = 512): Float32Array[] {
  const r = new Resampler(from)
  const frames: Float32Array[] = []
  const frame = new Float32Array(FRAME)
  for (let at = 0; at < samples.length; at += blockSize) {
    r.push(samples.subarray(at, Math.min(samples.length, at + blockSize)))
    for (let f = r.next(frame); f; f = r.next(frame)) frames.push(f.slice())
  }
  return frames
}
