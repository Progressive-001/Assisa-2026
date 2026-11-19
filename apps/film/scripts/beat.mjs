// Where the beat is in a piece of music, in numbers, for cutting the film to it without hearing it.
//
//   node scripts/beat.mjs public/audio/mixkit-music-1084.mp3
//
// The track is decoded by Remotion's ffmpeg to mono 11025 Hz 16-bit sound in a temporary file (in
// FILM_TMP if that is set, else the system's temp folder), which is read and then deleted. What is
// printed, as JSON: the length, the tempo with its runners-up, the first beats, a guess at the
// downbeat, the level of every second, and the moments where the music lifts.
//
// How: the "onset strength" of each 10 ms step is how much the spectrum grew since the step before.
// The tempo is the beat length at which that curve best repeats (its autocorrelation, 70 to 180 BPM),
// then fine-tuned so a steady grid of beats lands on the onsets across the whole track.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const RATE = 11025
const HOP = 110 // one step: about 10 ms
const FRAME = 256 // the stretch of sound looked at around each step: about 23 ms
const FPS = RATE / HOP
const MIN_BPM = 70
const MAX_BPM = 180

const source = process.argv[2]
if (!source || !existsSync(source)) {
  console.error('usage: node scripts/beat.mjs <audio file>')
  process.exit(2)
}

// ── Decode ──────────────────────────────────────────────────────────────────────────────────────

/** The track as mono samples from -1 to 1. Remotion's ffmpeg writes PCM inside a WAV file, so skip its header. */
function decode(file) {
  const cli = join(dirname(createRequire(import.meta.url).resolve('@remotion/cli/package.json')), 'remotion-cli.js')
  const folder = process.env.FILM_TMP || tmpdir()
  mkdirSync(folder, { recursive: true })
  const temp = join(folder, `beat-${process.pid}.wav`)
  try {
    execFileSync(process.execPath, [cli, 'ffmpeg', '-v', 'error', '-y', '-i', resolve(file), '-vn', '-ac', '1', '-ar', String(RATE), '-c:a', 'pcm_s16le', '-f', 'wav', temp], {
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    const bytes = readFileSync(temp)
    let at = 12
    while (at + 8 <= bytes.length) {
      const size = bytes.readUInt32LE(at + 4)
      if (bytes.toString('latin1', at, at + 4) === 'data') {
        const count = Math.min(size, bytes.length - at - 8) >> 1
        return Float32Array.from({ length: count }, (_, i) => bytes.readInt16LE(at + 8 + i * 2) / 32768)
      }
      at += 8 + size + (size & 1)
    }
    throw new Error('ffmpeg wrote no sound')
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}

// ── Onset strength ──────────────────────────────────────────────────────────────────────────────

/** An in-place FFT for the fixed frame length. */
const fft = (() => {
  const cos = Float64Array.from({ length: FRAME / 2 }, (_, k) => Math.cos((-2 * Math.PI * k) / FRAME))
  const sin = Float64Array.from({ length: FRAME / 2 }, (_, k) => Math.sin((-2 * Math.PI * k) / FRAME))
  return (re, im) => {
    for (let i = 1, j = 0; i < FRAME; i++) {
      let bit = FRAME >> 1
      for (; j & bit; bit >>= 1) j ^= bit
      j ^= bit
      if (i < j) {
        const t = re[i]
        re[i] = re[j]
        re[j] = t
      }
    }
    for (let len = 2; len <= FRAME; len <<= 1) {
      const step = FRAME / len
      for (let i = 0; i < FRAME; i += len) {
        for (let k = 0; k < len / 2; k++) {
          const a = i + k
          const b = a + len / 2
          const tr = re[b] * cos[k * step] - im[b] * sin[k * step]
          const ti = re[b] * sin[k * step] + im[b] * cos[k * step]
          re[b] = re[a] - tr
          im[b] = im[a] - ti
          re[a] += tr
          im[a] += ti
        }
      }
    }
  }
})()

/**
 * Step by step through the track: `onset` is how much the whole spectrum grew (spectral flux),
 * `low` is the energy below about 170 Hz, `lowOnset` is how much that grew, `power` is the plain level.
 */
function analyse(x) {
  const steps = Math.floor(x.length / HOP)
  const window = Float64Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME))
  const norm = 2 / window.reduce((a, b) => a + b, 0)
  const onset = new Float64Array(steps)
  const low = new Float64Array(steps)
  const lowOnset = new Float64Array(steps)
  const power = new Float64Array(steps)
  const re = new Float64Array(FRAME)
  const im = new Float64Array(FRAME)
  let before = new Float64Array(FRAME / 2)
  let now = new Float64Array(FRAME / 2)
  let lowBefore = 0
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < FRAME; i++) {
      const at = s * HOP - FRAME / 2 + i
      re[i] = at >= 0 && at < x.length ? x[at] * window[i] : 0
      im[i] = 0
    }
    fft(re, im)
    let grew = 0
    let bass = 0
    for (let k = 1; k < FRAME / 2; k++) {
      const mag = Math.hypot(re[k], im[k]) * norm
      now[k] = Math.log1p(100 * mag)
      if (now[k] > before[k]) grew += now[k] - before[k]
      if (k <= 4) bass += mag * mag
    }
    onset[s] = s === 0 ? 0 : grew
    low[s] = bass
    lowOnset[s] = s === 0 ? 0 : Math.max(0, Math.sqrt(bass) - lowBefore)
    lowBefore = Math.sqrt(bass)
    ;[before, now] = [now, before]
    let sum = 0
    for (let i = s * HOP; i < (s + 1) * HOP; i++) sum += x[i] * x[i]
    power[s] = sum / HOP
  }
  // Keep only what stands above the local average (one second wide), so loud passages don't swamp quiet ones.
  const half = Math.round(FPS / 2)
  const total = new Float64Array(steps + 1)
  for (let s = 0; s < steps; s++) total[s + 1] = total[s] + onset[s]
  const stood = onset.map((v, s) => {
    const a = Math.max(0, s - half)
    const b = Math.min(steps, s + half + 1)
    return Math.max(0, v - (total[b] - total[a]) / (b - a))
  })
  // A light blur (±10 ms) so a beat a hair off the grid still counts.
  const soft = stood.map((v, s) => (2 * v + (stood[s - 1] ?? v) + (stood[s + 1] ?? v)) / 4)
  return { steps, onset: soft, low, lowOnset, power }
}

/** A curve read between its steps. */
const between = (curve, at) => {
  const i = Math.floor(at)
  if (i < 0 || i + 1 >= curve.length) return 0
  return curve[i] + (curve[i + 1] - curve[i]) * (at - i)
}

// ── Tempo ───────────────────────────────────────────────────────────────────────────────────────

/** How well the onset curve repeats at each whole-step lag, 1 for a perfect repeat. */
function autocorrelate(curve, longest) {
  const mean = curve.reduce((a, b) => a + b, 0) / curve.length
  const out = new Float64Array(longest + 1)
  for (let lag = 0; lag <= longest; lag++) {
    let sum = 0
    for (let i = 0; i + lag < curve.length; i++) sum += (curve[i] - mean) * (curve[i + lag] - mean)
    out[lag] = sum / (curve.length - lag)
  }
  return out.map((v) => v / out[0])
}

/** Every tempo from 70 to 180 BPM in tenths, scored by how well the curve repeats after 1, 2, 3 and 4 beats. */
function tempoScores(onset) {
  const longest = Math.ceil((4 * FPS * 60) / MIN_BPM) + 2
  const repeat = autocorrelate(onset, longest)
  const scores = []
  for (let tenth = MIN_BPM * 10; tenth <= MAX_BPM * 10; tenth++) {
    const bpm = tenth / 10
    const lag = (FPS * 60) / bpm
    scores.push({ bpm, score: (between(repeat, lag) + between(repeat, 2 * lag) + between(repeat, 3 * lag) + between(repeat, 4 * lag)) / 4 })
  }
  return scores
}

/** The best few tempos: peaks of the score, at least 4% apart. */
function tempoCandidates(scores, count) {
  const peaks = scores.filter((s, i) => i > 0 && i < scores.length - 1 && s.score > scores[i - 1].score && s.score >= scores[i + 1].score)
  peaks.sort((a, b) => b.score - a.score)
  const kept = []
  for (const peak of peaks) {
    if (kept.every((k) => Math.abs(Math.log(peak.bpm / k.bpm)) > 0.04)) kept.push(peak)
    if (kept.length === count) break
  }
  return kept
}

/** For a beat length in steps: the phase where a steady grid of beats collects the most onset strength, and how much. */
function bestPhase(onset, period, fine = 0.25) {
  let best = { phase: 0, score: -1 }
  for (let phase = 0; phase < period; phase += fine) {
    let sum = 0
    let count = 0
    for (let at = phase; at < onset.length - 1; at += period) {
      sum += between(onset, at)
      count++
    }
    if (sum / count > best.score) best = { phase, score: sum / count }
  }
  return best
}

/** Fine-tune a tempo (±1.2%) so one steady grid fits the whole track; a hundredth of a BPM matters over two minutes. */
function refine(onset, bpm) {
  let best = { bpm, phase: 0, score: -1 }
  for (let i = -120; i <= 120; i++) {
    const tried = bpm * (1 + i / 10000)
    const fit = bestPhase(onset, (FPS * 60) / tried, 0.5)
    if (fit.score > best.score) best = { bpm: tried, ...fit }
  }
  return best
}

/** How a tempo relates to the chosen one, when it is a simple ratio of it. */
function relation(bpm, chosen) {
  const ratios = [
    [2, 'double time'],
    [1 / 2, 'half time'],
    [3 / 2, 'three beats for every two'],
    [2 / 3, 'two beats for every three'],
    [4 / 3, 'four beats for every three'],
    [3 / 4, 'three beats for every four'],
  ]
  for (const [ratio, name] of ratios) if (Math.abs(bpm / chosen / ratio - 1) < 0.02) return name
  return 'unrelated'
}

// ── Report ──────────────────────────────────────────────────────────────────────────────────────

const round = (v, places = 3) => Number(v.toFixed(places))
const db = (power) => round(10 * Math.log10(Math.max(power, 1e-12)), 1)

const sound = decode(source)
const duration = sound.length / RATE
const { steps, onset, low, lowOnset, power } = analyse(sound)

const scores = tempoScores(onset)
const candidates = tempoCandidates(scores, 3)
if (candidates.length === 0) {
  console.log(JSON.stringify({ file: source, duration: round(duration), error: 'no steady beat found between 70 and 180 BPM' }, null, 2))
  process.exit(0)
}
const fitted = refine(onset, candidates[0].bpm)
const period = (FPS * 60) / fitted.bpm // steps per beat
const { phase, score: onBeat } = bestPhase(onset, period)
const average = onset.reduce((a, b) => a + b, 0) / steps
let offBeatSum = 0
let offBeatCount = 0
for (let at = phase + period / 2; at < steps - 1; at += period) {
  offBeatSum += between(onset, at)
  offBeatCount++
}
const beatSeconds = 60 / fitted.bpm
const first = phase / FPS // tested on click tracks with known answers: within 3 ms
const beats = []
for (let t = first; t < duration; t += beatSeconds) beats.push(t)

// Downbeat: which of the four beats of the bar is heaviest in the bass, by energy and by fresh bass onsets.
const bassEnergy = [0, 0, 0, 0]
const bassOnset = [0, 0, 0, 0]
const counted = [0, 0, 0, 0]
beats.forEach((t, k) => {
  const at = t * FPS
  let energy = 0
  for (let s = Math.max(0, Math.round(at) - 1); s <= Math.min(steps - 1, Math.round(at + period / 4)); s++) energy += low[s]
  let hit = 0
  for (let s = Math.max(0, Math.round(at) - 2); s <= Math.min(steps - 1, Math.round(at) + 2); s++) hit = Math.max(hit, lowOnset[s])
  bassEnergy[k % 4] += energy
  bassOnset[k % 4] += hit
  counted[k % 4]++
})
const shares = (sums) => {
  const means = sums.map((v, i) => v / Math.max(1, counted[i]))
  const all = means.reduce((a, b) => a + b, 0) || 1
  return means.map((v) => round(v / all, 2))
}
const energyShare = shares(bassEnergy)
const onsetShare = shares(bassOnset)
const top = (list) => list.indexOf(Math.max(...list))
const second = (list) => list.indexOf([...list].sort((a, b) => b - a)[1])
const lead = (list) => {
  const sorted = [...list].sort((a, b) => b - a)
  return sorted[0] / Math.max(sorted[1], 1e-9)
}

/** The mean level between two times (seconds), from the 10 ms steps. */
const running = new Float64Array(steps + 1)
for (let s = 0; s < steps; s++) running[s + 1] = running[s] + power[s]
const level = (from, to) => {
  const a = Math.max(0, Math.round(from * FPS))
  const b = Math.min(steps, Math.round(to * FPS))
  return (running[b] - running[a]) / Math.max(1, b - a)
}

const down = top(energyShare)
const agree = top(onsetShare) === down
const clear = agree && lead(energyShare) >= 1.25
const bassWords = `Beat ${down + 1} of the first four carries the most bass energy, ${round(lead(energyShare), 2)} times beat ${second(energyShare) + 1}`
const downbeatNote = clear
  ? `${bassWords}, and the bass onsets agree. Taken as the downbeat; bass can also sit on beats 2 and 4, so check it against where the music changes section.`
  : `UNCERTAIN. ${bassWords}` +
    (agree ? ', which is too close to call.' : `, and bass onsets point to beat ${top(onsetShare) + 1} instead.`) +
    ' Treat the bar line as a guess; the beat grid itself does not depend on it.'

// Level of each whole second.
const rms = []
for (let s = 0; s + 1 <= duration; s++) {
  let sum = 0
  for (let i = s * RATE; i < (s + 1) * RATE; i++) sum += sound[i] * sound[i]
  rms.push(db(sum / RATE))
}

// Lifts: where the 4 s after are loudest against the 4 s before, at least 4 s apart, snapped to a beat.
const rises = []
for (let t = 4; t <= duration - 4; t += 0.05) {
  const beforeIt = level(t - 4, t)
  const afterIt = level(t, t + 4)
  rises.push({ t, before: beforeIt, after: afterIt, rise: 10 * Math.log10((afterIt + 1e-7) / (beforeIt + 1e-7)) })
}
rises.sort((a, b) => b.rise - a.rise)
const lifts = []
for (const r of rises) {
  if (r.rise < 1 || lifts.length === 5) break
  if (lifts.some((l) => Math.abs(l.t - r.t) < 4)) continue
  lifts.push(r)
}
const firstDown = beats[down]
const barSeconds = 4 * beatSeconds
const liftReport = lifts
  .sort((a, b) => a.t - b.t)
  .map((l) => {
    const k = Math.max(0, Math.min(beats.length - 1, Math.round((l.t - first) / beatSeconds)))
    const bars = (beats[k] - firstDown) / barSeconds
    return {
      time: round(beats[k]),
      beat: k + 1,
      bar: Math.floor(bars + 1e-6) + 1,
      beatInBar: (((k - down) % 4) + 4) % 4 + 1,
      nearestDownbeat: round(firstDown + Math.round(bars) * barSeconds),
      riseDb: round(l.rise, 1),
      beforeDb: db(l.before),
      afterDb: db(l.after),
    }
  })

const strongest = candidates[0].score
const report = {
  file: source,
  duration: round(duration),
  tempo: {
    bpm: round(fitted.bpm, 2),
    beatSeconds: round(beatSeconds, 4),
    barSeconds: round(barSeconds, 4),
    autocorrelationBpm: candidates[0].bpm,
    candidates: candidates.map((c, i) => ({
      bpm: c.bpm,
      strength: round(c.score / strongest, 2),
      relation: i === 0 ? 'chosen' : relation(c.bpm, candidates[0].bpm),
    })),
    repeatStrength: round(strongest, 2),
    onBeatContrast: round(onBeat / average, 2),
    offBeatContrast: round(offBeatSum / Math.max(1, offBeatCount) / average, 2),
    note:
      'strength is each runner-up against the chosen tempo (1 = as good). repeatStrength is how well the onsets repeat beat after beat (1 = perfectly). ' +
      'onBeatContrast is the onset strength on the beat grid against the track average over the whole track: well above 1 means one steady tempo holds from start to end. ' +
      'If offBeatContrast is close to onBeatContrast the grid may sit half a beat out.',
  },
  beats: {
    first: round(first),
    firstEight: beats.slice(0, 8).map((t) => round(t)),
    count: beats.length,
  },
  downbeat: {
    assumes: '4/4',
    beatOfFirstFour: down + 1,
    firstDownbeat: round(firstDown),
    barSeconds: round(barSeconds, 4),
    bassEnergyShare: energyShare,
    bassOnsetShare: onsetShare,
    certain: clear,
    note: downbeatNote,
  },
  rms,
  lifts: liftReport,
}

// Print as JSON, with plain lists of numbers kept on one line.
console.log(JSON.stringify(report, null, 2).replace(/\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g, (_, list) => `[${list.replace(/\s+/g, ' ')}]`))
