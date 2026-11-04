import { COLOURS, type Frame } from './frames'

// A voiceprint: the average timbre, pitch and loudness of someone's voiced speech.
// It is only a handful of numbers, kept in memory for one conversation, and it cannot be turned
// back into sound or words. It is used to tell "the customer at the screen" from "someone else".

export type Print = {
  /** Voiced frames counted. */
  n: number
  sum: Float64Array
  sq: Float64Array
  /** log2(pitch) of each voiced frame (capped, recent first kept). */
  pitches: number[]
  db: number
}

const MAX_PITCHES = 400

export const emptyPrint = (): Print => ({ n: 0, sum: new Float64Array(COLOURS), sq: new Float64Array(COLOURS), pitches: [], db: 0 })

/** A frame that says something about the speaker: clearly voiced, with a believable pitch. */
export const telling = (f: Frame) => f.voicing > 0.6 && f.flatness < 0.35 && f.pitch >= 70 && f.pitch <= 400

export function addFrame(p: Print, f: Frame) {
  if (!telling(f)) return
  for (let i = 0; i < COLOURS; i++) {
    p.sum[i] += f.colour[i]
    p.sq[i] += f.colour[i] * f.colour[i]
  }
  p.db = (p.db * p.n + f.db) / (p.n + 1)
  p.n++
  p.pitches.push(Math.log2(f.pitch))
  if (p.pitches.length > MAX_PITCHES) p.pitches.shift()
}

export function printOf(frames: Frame[]): Print {
  const p = emptyPrint()
  frames.forEach((f) => addFrame(p, f))
  return p
}

export function merge(into: Print, from: Print) {
  if (!from.n) return
  for (let i = 0; i < COLOURS; i++) {
    into.sum[i] += from.sum[i]
    into.sq[i] += from.sq[i]
  }
  into.db = (into.db * into.n + from.db * from.n) / (into.n + from.n)
  into.n += from.n
  into.pitches.push(...from.pitches)
  if (into.pitches.length > MAX_PITCHES) into.pitches.splice(0, into.pitches.length - MAX_PITCHES)
}

/** Keep a print adapting to the latest speech: older speech counts for less once there is plenty. */
export function fade(p: Print, keep: number) {
  if (p.n <= keep) return
  const k = keep / p.n
  for (let i = 0; i < COLOURS; i++) {
    p.sum[i] *= k
    p.sq[i] *= k
  }
  p.n = keep
}

const median = (xs: number[]) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** The smallest spread allowed per timbre number, so a very steady voice doesn't make every
 *  small difference look huge. */
const MIN_SPREAD = 2.5

/**
 * How different `other` sounds from `ref`: 0 is the same voice; above ~1 is a different voice
 * (thresholds in session.ts, measured on the test recordings). `levelGap`: how much quieter
 * `other` is, in dB (positive = quieter, usually farther away).
 */
export function compare(ref: Print, other: Print): { score: number; levelGap: number } {
  if (!ref.n || !other.n) return { score: 0, levelGap: 0 }
  let d = 0
  for (let i = 0; i < COLOURS; i++) {
    const mr = ref.sum[i] / ref.n
    const mo = other.sum[i] / other.n
    const spread = Math.max(MIN_SPREAD, Math.sqrt(Math.max(0, ref.sq[i] / ref.n - mr * mr)))
    d += ((mr - mo) / spread) ** 2
  }
  const colour = Math.sqrt(d / COLOURS)
  // Pitch: half an octave apart is a clear difference; intonation alone rarely moves the median that far.
  const pitch = Math.abs(median(ref.pitches) - median(other.pitches))
  return { score: colour + 2 * pitch, levelGap: ref.db - other.db }
}
