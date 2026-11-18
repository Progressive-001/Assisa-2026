// The film's small sounds, made from nothing: whooshes, hits, ticks, a chime, pen and paper.
//
//   node scripts/make-sfx.mjs
//
// Writes 48 kHz, 16-bit, stereo WAV files into public/audio/sfx. Nothing is recorded and nothing is
// downloaded: every sound is noise and sine waves shaped in plain Node, from fixed seeds, so running
// it again writes the same bytes. Every file peaks at -6 dBFS (air.wav at -18), fades in and out so
// nothing clicks, and carries no DC offset. It prints where each sound is loudest, which is the
// moment to line up with the picture.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SR = 48000
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio', 'sfx')

// ── Building blocks ─────────────────────────────────────────────────────────────────────────────

/** A seeded random source, 0 to 1: the same seed always gives the same run of numbers. */
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const samples = (seconds) => Math.round(seconds * SR)
/** A curve over a sound: fn(t in seconds, u from 0 to 1, sample number). */
const make = (n, fn) => Float64Array.from({ length: n }, (_, i) => fn(i / SR, i / (n - 1), i))
const add = (a, b, gain = 1) => a.map((v, i) => v + gain * b[i])
const mul = (a, b) => a.map((v, i) => v * b[i])
const peakOf = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
/** The same sound, scaled so its loudest sample is `to`. */
const toPeak = (a, to = 1) => {
  const p = peakOf(a) || 1
  return a.map((v) => (v * to) / p)
}

const clamp = (v) => Math.min(1, Math.max(0, v))
/** A smooth step from 0 to 1 (half a cosine). */
const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u))
/** A bell that is 0 at both ends and 1 at `top` (0 to 1); `sharp` above 1 narrows it. */
const bell = (u, top, sharp = 1) => ease(u < top ? u / top : (1 - u) / (1 - top)) ** sharp
/** From pitch a to pitch b in equal musical steps. */
const glide = (a, b, u) => a * (b / a) ** clamp(u)
/** A struck sound's level: a smooth attack, then falling away; `decay` is the time to fall 26 dB. */
const hit = (t, attack, decay) => (t < 0 ? 0 : ease(t / attack) * Math.exp((-3 * t) / decay))

/** White noise, -1 to 1. */
function noise(n, seed) {
  const rng = mulberry32(seed)
  return Float64Array.from({ length: n }, () => rng() * 2 - 1)
}

/** A sine wave whose pitch may move: `freq` is a number or one value per sample. */
function osc(n, freq) {
  const out = new Float64Array(n)
  let phase = 0
  for (let i = 0; i < n; i++) {
    out[i] = Math.sin(phase)
    phase += (2 * Math.PI * (typeof freq === 'number' ? freq : freq[i])) / SR
  }
  return out
}

/**
 * A two-pole filter that stays stable while its frequency moves (a state-variable filter).
 * `kind` is 'lp', 'hp' or 'bp'; `freq` is a number or one value per sample; `q` is its sharpness.
 */
function filter(x, kind, freq, q = 0.707) {
  const out = new Float64Array(x.length)
  const k = 1 / q
  let s1 = 0
  let s2 = 0
  for (let i = 0; i < x.length; i++) {
    const f = Math.min(typeof freq === 'number' ? freq : freq[i], SR * 0.45)
    const g = Math.tan((Math.PI * f) / SR)
    const a1 = 1 / (1 + g * (g + k))
    const a2 = g * a1
    const v3 = x[i] - s2
    const band = a1 * s1 + a2 * v3
    const low = s2 + a2 * s1 + g * a2 * v3
    s1 = 2 * band - s1
    s2 = 2 * low - s2
    out[i] = kind === 'lp' ? low : kind === 'bp' ? k * band : x[i] - k * band - low
  }
  return out
}

/** Shaped noise in stereo: the two sides share most of it and differ by `width` (0 = mono). */
function wideNoise(n, seed, width, shape) {
  const mid = shape(noise(n, seed))
  const side = shape(noise(n, seed + 1))
  return [add(mid, side, width), add(mid, side, -width)]
}

/** One sound placed a little left (negative) or right (positive); `where` may be one value per sample. */
function pan(x, where) {
  const at = (i) => (typeof where === 'number' ? where : where[i])
  return [x.map((v, i) => v * (1 - at(i))), x.map((v, i) => v * (1 + at(i)))]
}

// ── The sounds ──────────────────────────────────────────────────────────────────────────────────

/** Air rushing past: noise through a band that sweeps from → top → to, loudest where the band is highest. */
function whoosh(seconds, seed, { from, top, to, loudestAt, q, width }) {
  const n = samples(seconds)
  const centre = make(n, (_, u) =>
    u < loudestAt ? glide(from, top, ease(u / loudestAt)) : glide(top, to, ease((u - loudestAt) / (1 - loudestAt))),
  )
  const level = make(n, (_, u) => bell(u, loudestAt, 1.5))
  const shape = (x) => mul(filter(filter(x, 'bp', centre, q), 'bp', centre, q), level)
  return wideNoise(n, seed, width, shape)
}

/** A thin line being drawn: only the airy top of the noise, above about 2 kHz. */
function swish(seconds, seed) {
  const n = samples(seconds)
  const centre = make(n, (_, u) => (u < 0.5 ? glide(3500, 7000, ease(u / 0.5)) : glide(7000, 4500, ease((u - 0.5) / 0.5))))
  const level = make(n, (_, u) => bell(u, 0.5, 1.3))
  const shape = (x) => {
    const top = filter(filter(x, 'hp', 2000), 'hp', 2000)
    const swept = filter(top, 'bp', centre, 0.9)
    return mul(filter(add(swept, top, 0.35), 'lp', 11000), level)
  }
  return wideNoise(n, seed, 0.4, shape)
}

/** A rise into a hit: noise and a sine climbing 220 → 660 Hz, growing as time squared. The end is cut by the fade-out. */
function riser(seconds, seed) {
  const n = samples(seconds)
  const centre = make(n, (_, u) => glide(500, 3200, u))
  const level = make(n, (_, u) => u * u)
  const tone = osc(n, make(n, (_, u) => glide(220, 660, u)))
  const [l, r] = wideNoise(n, seed, 0.4, (x) => filter(filter(x, 'bp', centre, 1.5), 'hp', 200))
  const loud = Math.max(peakOf(l), peakOf(r))
  const voice = (side) => mul(add(side.map((v) => v / loud), tone, 0.45), level)
  return [voice(l), voice(r)]
}

/** A deep soft hit: a sine falling from → to Hz, a touch of its octave so small speakers hear it, and a short dull thump. */
function impact(seconds, seed, { from, to, fall, attack, decay, octave, thump }) {
  const n = samples(seconds)
  const pitch = make(n, (t) => to + (from - to) * Math.exp(-t / fall))
  let out = mul(osc(n, pitch), make(n, (t) => hit(t, attack, decay)))
  out = add(out, mul(osc(n, pitch.map((f) => f * 2)), make(n, (t) => hit(t, attack, decay / 3))), octave)
  if (thump > 0) {
    const dull = toPeak(filter(filter(noise(n, seed), 'lp', 220), 'lp', 220))
    out = add(out, mul(dull, make(n, (t) => hit(t, 0.004, 0.06))), thump)
  }
  return [out, out]
}

/** One small dry tick: a burst of noise through a narrow band, with a trace of tone to give it a pitch. */
function tick(seconds, seed, centre, decay) {
  const n = samples(seconds)
  const click = toPeak(filter(noise(n, seed), 'bp', centre, 2.5))
  const tone = mul(osc(n, centre), make(n, (t) => Math.exp((-3 * t) / (decay / 2))))
  const out = mul(add(click, tone, 0.5), make(n, (t) => hit(t, 0.0004, decay)))
  return [out, out]
}

/** A soft round pop: a sine falling 520 → 240 Hz. */
function pop(seconds) {
  const n = samples(seconds)
  const pitch = make(n, (t) => 240 + 280 * Math.exp(-t / 0.03))
  const out = mul(osc(n, pitch), make(n, (t) => hit(t, 0.003, 0.07)))
  return [out, out]
}

/** A finger on glass: a tiny low thud and a faint click. */
function tap(seconds, seed) {
  const n = samples(seconds)
  const thud = mul(osc(n, make(n, (t) => 150 + 20 * Math.exp(-t / 0.01))), make(n, (t) => hit(t, 0.0015, 0.03)))
  const click = mul(toPeak(filter(noise(n, seed), 'bp', 2000, 3)), make(n, (t) => hit(t, 0.0003, 0.006)))
  const out = add(thud, click, 0.18)
  return [out, out]
}

/** A warm confirm chime: 880 Hz with its fifth and octave, quieter and shorter-lived, set a little apart left and right. */
function chime(seconds) {
  const n = samples(seconds)
  const partials = [
    { freq: 880, level: 1, decay: 0.9, where: 0 },
    { freq: 1318.5, level: 0.42, decay: 0.7, where: -0.25 },
    { freq: 1760, level: 0.25, decay: 0.5, where: 0.25 },
  ]
  let left = new Float64Array(n)
  let right = new Float64Array(n)
  for (const { freq, level, decay, where } of partials) {
    const [l, r] = pan(mul(osc(n, freq), make(n, (t) => level * hit(t, 0.004, decay))), where)
    left = add(left, l)
    right = add(right, r)
  }
  return [left, right]
}

/** Sparkle: nine short high pings, left then right, each quieter than the last. Pitches are drawn from one scale so they agree with the chime. */
function glimmer(seconds, seed) {
  const n = samples(seconds)
  const rng = mulberry32(seed)
  const scale = [2637, 2960, 3520, 3951, 4435, 5274, 5920] // A major pentatonic, 2.5 to 6 kHz
  let left = new Float64Array(n)
  let right = new Float64Array(n)
  for (let i = 0; i < 9; i++) {
    const at = 0.02 + i * 0.1 + rng() * 0.04
    const freq = scale[Math.floor(rng() * scale.length)]
    const level = (1 - (0.6 * i) / 8) * (0.75 + 0.25 * rng())
    const ping = make(n, (t) => level * Math.sin(2 * Math.PI * freq * (t - at)) * hit(t - at, 0.002, 0.12))
    const [l, r] = pan(ping, i % 2 ? 0.55 : -0.55)
    left = add(left, l)
    right = add(right, r)
  }
  return [left, right]
}

/**
 * A pen on paper: a run of short strokes of noise in a band. `swing` makes the strokes go back and
 * forth (the band rises on one and falls on the next), which is what a hard scribble does.
 */
function pen(seconds, seed, { count, length, gap, low, high, floor, ceiling, q, snap, swing }) {
  const n = samples(seconds)
  const rng = mulberry32(seed)
  const between = ([a, b]) => a + rng() * (b - a)
  const marks = []
  let at = 0
  for (let i = 0; i < count; i++) {
    const len = between(length)
    const a = swing ? low * (0.9 + 0.2 * rng()) : between([low, high])
    const b = swing ? high * (0.9 + 0.2 * rng()) : a * (0.85 + 0.3 * rng())
    const back = swing && i % 2 === 1
    marks.push({ at, len, level: 0.7 + 0.3 * rng(), from: back ? b : a, to: back ? a : b, where: swing ? (back ? -0.12 : 0.12) : 0 })
    at += len + between(gap)
  }
  // Stretch the run to fill the file, leaving a breath at each end.
  const last = marks[marks.length - 1]
  const fit = (seconds - 0.03) / (last.at + last.len)
  const centre = new Float64Array(n).fill(marks[0].from)
  const level = new Float64Array(n)
  const where = new Float64Array(n)
  let held = marks[0].from
  let mark = 0
  for (let i = 0; i < n; i++) {
    const t = i / SR - 0.012
    while (mark < marks.length - 1 && t >= marks[mark + 1].at * fit) mark++
    const m = marks[mark]
    const u = (t - m.at * fit) / (m.len * fit)
    if (u >= 0 && u <= 1) {
      held = glide(m.from, m.to, u)
      level[i] = m.level * Math.sin(Math.PI * u) ** snap
      where[i] = swing ? m.where : -0.1 + (0.2 * i) / n
    }
    centre[i] = held
  }
  // Paper is rough: the level trembles quickly under the stroke.
  const grain = toPeak(filter(noise(n, seed + 7), 'lp', 180))
  const rough = make(n, (_, __, i) => level[i] * (0.65 + 0.35 * grain[i]))
  const band = filter(filter(filter(noise(n, seed + 3), 'bp', centre, q), 'hp', floor), 'lp', ceiling)
  return pan(mul(band, rough), where)
}

/** A sheet of paper sliding or lifting: soft broadband noise whose level flutters slowly at random. */
function paper(seconds, seed) {
  const n = samples(seconds)
  const slow = toPeak(filter(noise(n, seed + 5), 'lp', 16))
  const quick = toPeak(filter(noise(n, seed + 6), 'lp', 70))
  const level = make(n, (_, u, i) => bell(u, 0.45, 1.2) * Math.max(0.15, 0.6 + 0.3 * slow[i] + 0.1 * quick[i]))
  const shape = (x) => mul(filter(filter(filter(x, 'hp', 180), 'lp', 5000), 'lp', 5000), level)
  return wideNoise(n, seed, 0.5, shape)
}

/** Almost nothing: low, quiet air under a held picture, swelling slowly and falling away. */
function air(seconds, seed) {
  const n = samples(seconds)
  const level = make(n, (_, u) => 0.3 + 0.7 * bell(u, 0.5, 1))
  const shape = (x) => mul(filter(filter(filter(x, 'hp', 70), 'lp', 700), 'lp', 700), level)
  return wideNoise(n, seed, 0.6, shape)
}

/** Every sound: its file, its length, how it is made, and the fades at its ends (seconds). */
const SOUNDS = [
  { name: 'whoosh-soft', seconds: 0.55, build: (s) => whoosh(s, 101, { from: 400, top: 2400, to: 900, loudestAt: 0.55, q: 1.2, width: 0.45 }) },
  { name: 'whoosh-long', seconds: 1.1, build: (s) => whoosh(s, 201, { from: 250, top: 1600, to: 500, loudestAt: 0.6, q: 1.2, width: 0.5 }) },
  { name: 'swish-thin', seconds: 0.28, build: (s) => swish(s, 301) },
  { name: 'riser', seconds: 1.4, build: (s) => riser(s, 401), fadeIn: 0.02, fadeOut: 0.015 },
  { name: 'impact-soft', seconds: 0.9, build: (s) => impact(s, 501, { from: 95, to: 42, fall: 0.07, attack: 0.005, decay: 0.35, octave: 0.1, thump: 0.35 }), fadeIn: 0.001, fadeOut: 0.05 },
  { name: 'sub-accent', seconds: 0.5, build: (s) => impact(s, 601, { from: 70, to: 45, fall: 0.08, attack: 0.012, decay: 0.3, octave: 0.06, thump: 0 }), fadeIn: 0.001, fadeOut: 0.04 },
  { name: 'tick', seconds: 0.05, build: (s) => tick(s, 701, 3000, 0.012), fadeIn: 0.0003, fadeOut: 0.005 },
  { name: 'tick-low', seconds: 0.06, build: (s) => tick(s, 701, 1500, 0.014), fadeIn: 0.0003, fadeOut: 0.005 },
  { name: 'pop', seconds: 0.12, build: (s) => pop(s), fadeIn: 0.0005, fadeOut: 0.012 },
  { name: 'tap', seconds: 0.1, build: (s) => tap(s, 901), fadeIn: 0.0003, fadeOut: 0.01 },
  { name: 'chime', seconds: 1.8, build: (s) => chime(s), fadeIn: 0.0005, fadeOut: 0.08 },
  { name: 'glimmer', seconds: 1.2, build: (s) => glimmer(s, 1101), fadeIn: 0.001, fadeOut: 0.04 },
  { name: 'scratch', seconds: 0.45, build: (s) => pen(s, 1201, { count: 5, length: [0.062, 0.08], gap: [0.006, 0.016], low: 1700, high: 3600, floor: 1000, ceiling: 5000, q: 1, snap: 0.4, swing: true }) },
  { name: 'write', seconds: 0.9, build: (s) => pen(s, 1301, { count: 9, length: [0.035, 0.095], gap: [0.012, 0.05], low: 1900, high: 3200, floor: 1500, ceiling: 4000, q: 1, snap: 1, swing: false }) },
  { name: 'paper', seconds: 0.6, build: (s) => paper(s, 1401), fadeIn: 0.01, fadeOut: 0.02 },
  { name: 'air', seconds: 2.5, build: (s) => air(s, 1501), fadeIn: 0.3, fadeOut: 0.3, peakDb: -18 },
]

// ── Finishing and writing ───────────────────────────────────────────────────────────────────────

/** Fade both ends, take out any DC offset, set the peak, and round to 16-bit samples. */
function finish([left, right], { fadeIn = 0.003, fadeOut = 0.008, peakDb = -6 }) {
  const n = left.length
  const rise = samples(fadeIn)
  const fall = samples(fadeOut)
  const fade = make(n, (_, __, i) => ease(i / rise) * ease((n - 1 - i) / fall))
  const sides = [left, right].map((side) => {
    const faded = mul(side, fade)
    // Take the offset out under the same fade, so the ends still sit at exactly zero.
    const offset = faded.reduce((sum, v) => sum + v, 0) / fade.reduce((sum, v) => sum + v, 0)
    return add(faded, fade, -offset)
  })
  const gain = (10 ** (peakDb / 20) * 32767) / Math.max(peakOf(sides[0]), peakOf(sides[1]))
  return sides.map((side) => Int16Array.from(side, (v) => Math.round(v * gain)))
}

/** Two sides of 16-bit samples → a 48 kHz stereo WAV file. */
function wav([left, right]) {
  const bytes = left.length * 4
  const out = Buffer.alloc(44 + bytes)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + bytes, 4)
  out.write('WAVE', 8)
  out.write('fmt ', 12)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(2, 22)
  out.writeUInt32LE(SR, 24)
  out.writeUInt32LE(SR * 4, 28)
  out.writeUInt16LE(4, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(bytes, 40)
  for (let i = 0; i < left.length; i++) {
    out.writeInt16LE(left[i], 44 + i * 4)
    out.writeInt16LE(right[i], 46 + i * 4)
  }
  return out
}

/** Where a finished sound is loudest: the middle of its loudest short stretch, and its single highest sample. */
function measure([left, right]) {
  const n = left.length
  const span = Math.min(samples(0.025), Math.max(samples(0.002), Math.round(n / 20)))
  let power = 0
  let most = -1
  let mostAt = 0
  let peak = 0
  let peakAt = 0
  let sum = 0
  for (let i = 0; i < n; i++) {
    power += left[i] * left[i] + right[i] * right[i]
    if (i >= span) power -= left[i - span] * left[i - span] + right[i - span] * right[i - span]
    if (i >= span - 1 && power > most) {
      most = power
      mostAt = i - (span - 1) / 2
    }
    const high = Math.max(Math.abs(left[i]), Math.abs(right[i]))
    if (high > peak) {
      peak = high
      peakAt = i
    }
    sum += left[i] + right[i]
  }
  return { loudest: mostAt / SR, peakAt: peakAt / SR, peakDb: 20 * Math.log10(peak / 32768), offset: sum / (2 * n) / 32768 }
}

mkdirSync(OUT, { recursive: true })
const row = (cells) => cells.map((cell, i) => (i === 0 ? String(cell).padEnd(18) : String(cell).padStart(10))).join('')
console.log(row(['file', 'seconds', 'loudest s', 'at %', 'peak s', 'peak dBFS', 'DC', 'sha1']))
for (const sound of SOUNDS) {
  const sides = finish(sound.build(sound.seconds), sound)
  const file = wav(sides)
  writeFileSync(join(OUT, `${sound.name}.wav`), file)
  const seconds = sides[0].length / SR
  const { loudest, peakAt, peakDb, offset } = measure(sides)
  console.log(
    row([
      `${sound.name}.wav`,
      seconds.toFixed(3),
      loudest.toFixed(3),
      Math.round((100 * loudest) / seconds),
      peakAt.toFixed(3),
      peakDb.toFixed(2),
      offset.toExponential(0),
      createHash('sha1').update(file).digest('hex').slice(0, 8),
    ]),
  )
}
console.log(`${SOUNDS.length} sounds written to ${OUT}`)
