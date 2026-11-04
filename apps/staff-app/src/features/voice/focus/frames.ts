// Sound analysis for focused listening, one short frame at a time (32 ms at 16 kHz).
// Pure arithmetic on numbers in memory: nothing is stored or sent anywhere.
//
// For each frame:
//  - db:       how loud it is (dBFS)
//  - voicing:  how clearly it repeats like a human voice does (0–1); fans, keyboards and most
//              room noise don't repeat, so they score low
//  - pitch:    the voice's pitch in Hz, when voiced
//  - flatness: how noise-like the spectrum is (1 = hiss, near 0 = a clear voice)
//  - colour:   12 numbers describing the voice's timbre (MFCCs), used for the session voiceprint

export const RATE = 16000
export const FRAME = 512
export const FRAME_MS = (FRAME / RATE) * 1000

export type Frame = { db: number; voicing: number; pitch: number; flatness: number; colour: Float32Array }

const BINS = FRAME / 2 + 1
const MELS = 26
export const COLOURS = 12

const HANN = Float32Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)))

// FFT tables (radix-2, in place).
const LOG2 = Math.log2(FRAME)
const REV = Uint16Array.from({ length: FRAME }, (_, i) => {
  let r = 0
  for (let b = 0; b < LOG2; b++) r |= ((i >> b) & 1) << (LOG2 - 1 - b)
  return r
})
const COS = Float32Array.from({ length: FRAME / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / FRAME))
const SIN = Float32Array.from({ length: FRAME / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / FRAME))

function fft(re: Float32Array, im: Float32Array) {
  for (let i = 0; i < FRAME; i++) {
    const j = REV[i]
    if (j > i) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= FRAME; size *= 2) {
    const half = size / 2
    const step = FRAME / size
    for (let start = 0; start < FRAME; start += size) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step]
        const s = SIN[k * step]
        const a = start + k
        const b = a + half
        const tr = re[b] * c - im[b] * s
        const ti = re[b] * s + im[b] * c
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
}

// Mel filterbank, 100–7000 Hz, and the DCT that turns it into timbre numbers.
const mel = (f: number) => 2595 * Math.log10(1 + f / 700)
const hz = (m: number) => 700 * (10 ** (m / 2595) - 1)
const FILTERS: { from: number; weights: Float32Array }[] = (() => {
  const lo = mel(100)
  const hi = mel(7000)
  const edges = Array.from({ length: MELS + 2 }, (_, i) => (hz(lo + ((hi - lo) * i) / (MELS + 1)) * FRAME) / RATE)
  return Array.from({ length: MELS }, (_, m) => {
    const [a, b, c] = [edges[m], edges[m + 1], edges[m + 2]]
    const from = Math.floor(a)
    const to = Math.ceil(c)
    const weights = Float32Array.from({ length: to - from + 1 }, (_, i) => {
      const k = from + i
      return k <= a || k >= c ? 0 : k <= b ? (k - a) / (b - a) : (c - k) / (c - b)
    })
    return { from, weights }
  })
})()
const DCT = Array.from({ length: COLOURS }, (_, n) => Float32Array.from({ length: MELS }, (_, m) => Math.cos((Math.PI * (n + 1) * (m + 0.5)) / MELS)))

// Flatness is measured where speech lives (300–4000 Hz).
const FLAT_FROM = Math.round((300 * FRAME) / RATE)
const FLAT_TO = Math.round((4000 * FRAME) / RATE)

// Pitch search: 70–400 Hz.
const LAG_MIN = Math.floor(RATE / 400)
const LAG_MAX = Math.ceil(RATE / 70)

const re = new Float32Array(FRAME)
const im = new Float32Array(FRAME)
const power = new Float32Array(BINS)
const centred = new Float32Array(FRAME)
const energy = new Float64Array(FRAME + 1)

export function analyse(x: Float32Array): Frame {
  // Loudness, and the frame without its DC offset.
  let mean = 0
  for (let i = 0; i < FRAME; i++) mean += x[i]
  mean /= FRAME
  let sum = 0
  for (let i = 0; i < FRAME; i++) {
    const v = x[i] - mean
    centred[i] = v
    sum += v * v
    energy[i + 1] = energy[i] + v * v
  }
  const rms = Math.sqrt(sum / FRAME)
  const db = 20 * Math.log10(rms + 1e-9)

  // Voicing and pitch: normalised autocorrelation (a voice repeats every pitch period).
  let best = 0
  let bestLag = 0
  for (let lag = LAG_MIN; lag <= LAG_MAX; lag++) {
    let xy = 0
    const n = FRAME - lag
    for (let i = 0; i < n; i++) xy += centred[i] * centred[i + lag]
    const xx = energy[n]
    const yy = energy[FRAME] - energy[lag]
    const r = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0
    if (r > best) {
      best = r
      bestLag = lag
    }
  }

  // Spectrum.
  for (let i = 0; i < FRAME; i++) {
    re[i] = centred[i] * HANN[i]
    im[i] = 0
  }
  fft(re, im)
  for (let k = 0; k < BINS; k++) power[k] = re[k] * re[k] + im[k] * im[k] + 1e-12

  let logSum = 0
  let linSum = 0
  for (let k = FLAT_FROM; k <= FLAT_TO; k++) {
    logSum += Math.log(power[k])
    linSum += power[k]
  }
  const bands = FLAT_TO - FLAT_FROM + 1
  const flatness = Math.exp(logSum / bands) / (linSum / bands)

  const logMel = new Float32Array(MELS)
  for (let m = 0; m < MELS; m++) {
    const { from, weights } = FILTERS[m]
    let e = 1e-10
    for (let i = 0; i < weights.length; i++) e += weights[i] * power[from + i]
    logMel[m] = Math.log(e)
  }
  const colour = new Float32Array(COLOURS)
  for (let n = 0; n < COLOURS; n++) {
    let c = 0
    for (let m = 0; m < MELS; m++) c += DCT[n][m] * logMel[m]
    colour[n] = c
  }

  return { db, voicing: best, pitch: bestLag ? RATE / bestLag : 0, flatness, colour }
}

/** Cut a recording into frames (the tail shorter than a frame is dropped). */
export function framesOf(samples: Float32Array): Float32Array[] {
  const out: Float32Array[] = []
  for (let at = 0; at + FRAME <= samples.length; at += FRAME) out.push(samples.subarray(at, at + FRAME))
  return out
}
