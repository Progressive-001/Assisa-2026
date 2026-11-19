// How loud Assisa's voice is, 30 times a second, for each of her recorded lines: the film's tablet
// moves with her real voice, and every beat that follows a line is timed from the line's real length.
//
//   node scripts/voice-levels.mjs        (after scripts/record-voice.mjs; rerun if a line is re-recorded)
//
// Reads public/audio/voice-*.wav, writes src/film/voice.json (small, committed: the film still
// renders, silently, on a computer that doesn't have the recordings).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const audio = join(here, '..', 'public', 'audio')
const FPS = 30
/** The level every line is brought to (dB, over the moments with sound). */
const EVEN = -22

/** The samples of a 16-bit PCM WAV, as one channel of numbers from -1 to 1, and its sample rate. */
function readWav(path) {
  const b = readFileSync(path)
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${path} is not a WAV file`)
  let rate = 24000
  let channels = 1
  let bits = 16
  let at = 12
  while (at + 8 <= b.length) {
    const id = b.toString('ascii', at, at + 4)
    const size = b.readUInt32LE(at + 4)
    if (id === 'fmt ') {
      channels = b.readUInt16LE(at + 10)
      rate = b.readUInt32LE(at + 12)
      bits = b.readUInt16LE(at + 22)
    }
    if (id === 'data') {
      if (bits !== 16) throw new Error(`${path}: expected 16-bit audio, found ${bits}-bit`)
      const end = Math.min(b.length, at + 8 + size)
      const count = Math.floor((end - at - 8) / (2 * channels))
      const out = new Float32Array(count)
      for (let i = 0; i < count; i++) out[i] = b.readInt16LE(at + 8 + i * 2 * channels) / 32768
      return { rate, samples: out }
    }
    at += 8 + size + (size % 2)
  }
  throw new Error(`${path}: no audio data found`)
}

const result = {}
for (const file of readdirSync(audio).filter((f) => /^voice-.+\.wav$/.test(f)).sort()) {
  const { rate, samples } = readWav(join(audio, file))
  const per = rate / FPS
  const frames = Math.ceil(samples.length / per)
  const rms = []
  for (let f = 0; f < frames; f++) {
    let sum = 0
    let n = 0
    for (let i = Math.floor(f * per); i < Math.min(samples.length, Math.floor((f + 1) * per)); i++) {
      sum += samples[i] * samples[i]
      n++
    }
    rms.push(Math.sqrt(sum / Math.max(1, n)))
  }
  const peak = Math.max(...rms, 1e-6)
  const levels = rms.map((v) => Math.round(Math.min(1, Math.sqrt(v / peak)) * 100) / 100)
  // Where she is actually making sound, and the pauses between her phrases.
  const loud = levels.map((v) => v > 0.2)
  const first = loud.indexOf(true)
  const last = loud.lastIndexOf(true)
  const pauses = []
  let quiet = -1
  for (let f = first; f <= last; f++) {
    if (!loud[f] && quiet < 0) quiet = f
    if (loud[f] && quiet >= 0) {
      if (f - quiet >= 5) pauses.push([+(quiet / FPS).toFixed(2), +(f / FPS).toFixed(2)])
      quiet = -1
    }
  }
  // How loud the line is while there is sound in it, and the gain that brings every line to the
  // same level (so one line never jumps out against the next), kept clear of clipping.
  const voiced = rms.filter((v) => v > 0.0056)
  const power = voiced.reduce((sum, v) => sum + v * v, 0) / Math.max(1, voiced.length)
  const db = 10 * Math.log10(power + 1e-12)
  const top = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6)
  const gain = +Math.min(1.4, Math.max(0.7, 10 ** ((EVEN - db) / 20)), 0.89 / top).toFixed(2)
  const id = file.replace(/^voice-|\.wav$/g, '')
  result[id] = { seconds: +(samples.length / rate).toFixed(2), from: +(first / FPS).toFixed(2), to: +((last + 1) / FPS).toFixed(2), pauses, gain, levels }
  console.log(`${id.padEnd(8)} ${result[id].seconds} s   sound ${result[id].from}–${result[id].to} s   ${db.toFixed(1)} dB, gain ${gain}   pauses ${JSON.stringify(pauses)}`)
}
if (!Object.keys(result).length) {
  console.error('No voice-*.wav in public/audio: record them first (scripts/record-voice.mjs).')
  process.exit(1)
}
writeFileSync(join(here, '..', 'src', 'film', 'voice.json'), JSON.stringify(result) + '\n')
console.log('Saved src/film/voice.json')
