// A small bank-hall simulator for the focused-listening tests: speech clips (made with the free
// Windows voices, see fixtures/make-fixtures.ps1) placed near or far, with room echo, fan noise,
// keyboard clicks and chatter. Deterministic: the same "random" noise every run.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FRAME, RATE } from '../../src/features/voice/focus/frames'
import { FocusedTurn, type TurnOptions, type TurnEvent } from '../../src/features/voice/focus/turn'

const DIR = join(__dirname, 'fixtures')

export function clip(name: string): Float32Array {
  const buf = readFileSync(join(DIR, `${name}.wav`))
  let at = 12
  while (at < buf.length - 8) {
    const id = buf.toString('ascii', at, at + 4)
    const size = buf.readUInt32LE(at + 4)
    if (id === 'data') {
      const n = size / 2
      const out = new Float32Array(n)
      for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(at + 8 + i * 2) / 32768
      return out
    }
    at += 8 + size + (size % 2)
  }
  throw new Error(`no audio in ${name}`)
}

let seed = 1
export const resetNoise = (s = 1) => {
  seed = s
}
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296 - 0.5
}

export const seconds = (s: number) => new Float32Array(Math.round(s * RATE))

/** Make a sound `db` louder (or quieter, negative). */
export function gain(x: Float32Array, db: number) {
  const g = 10 ** (db / 20)
  return x.map((v) => v * g)
}

/** Someone farther from the screen: quieter, duller and with the room's echo. */
export function far(x: Float32Array, db = -10) {
  const taps: [number, number][] = [[0, 1]]
  for (let i = 0; i < 40; i++) {
    const delay = Math.round((0.008 + Math.abs(rand()) * 0.32) * RATE)
    taps.push([delay, rand() * 0.9 * Math.exp((-delay / RATE) * 9)])
  }
  const out = new Float32Array(x.length + Math.round(0.35 * RATE))
  for (const [delay, g] of taps) for (let i = 0; i < x.length; i++) out[i + delay] += x[i] * g
  // A little high-frequency loss with distance.
  let prev = 0
  for (let i = 0; i < out.length; i++) {
    prev = prev * 0.35 + out[i] * 0.65
    out[i] = prev
  }
  return gain(out, db)
}

/** Fan / air-conditioning rumble. */
export function fan(len: number, db: number) {
  const out = new Float32Array(len)
  let b = 0
  for (let i = 0; i < len; i++) {
    b = b * 0.98 + rand() * 0.2
    out[i] = b + rand() * 0.05
  }
  return normalise(out, db)
}

/** Someone typing nearby: sharp clicks, several a second. */
export function keyboard(len: number, db: number) {
  const out = new Float32Array(len)
  for (let at = Math.round(0.05 * RATE); at < len; at += Math.round((0.09 + Math.abs(rand()) * 0.2) * RATE)) {
    for (let i = 0; i < 0.012 * RATE && at + i < len; i++) out[at + i] = rand() * Math.exp(-i / (0.002 * RATE))
  }
  return normalise(out, db, true)
}

function normalise(x: Float32Array, db: number, peak = false) {
  let ref = 0
  if (peak) x.forEach((v) => (ref = Math.max(ref, Math.abs(v))))
  else ref = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length)
  return gain(x.map((v) => v / (ref || 1)), db)
}

/** Lay sounds on a timeline: [sound, start in seconds], over the faint hiss every real microphone hears. */
export function mix(len: number, ...parts: [Float32Array, number][]) {
  const out = new Float32Array(Math.round(len * RATE))
  for (let i = 0; i < out.length; i++) out[i] = rand() * 0.0015
  for (const [x, start] of parts) {
    const at = Math.round(start * RATE)
    for (let i = 0; i < x.length && at + i < out.length; i++) out[at + i] += x[i]
  }
  return out
}

export const secondsOf = (x: Float32Array) => x.length / RATE

/** Run a recording through one focused turn, as the microphone would deliver it. */
export function listen(audio: Float32Array, options: TurnOptions & { holdUntil?: number }) {
  let t = 0
  const hold = options.holdUntil !== undefined ? () => t < options.holdUntil! : options.hold
  const turn = new FocusedTurn({ ...options, hold })
  const events: { at: number; e: Exclude<TurnEvent, null> }[] = []
  for (let at = 0; at + FRAME <= audio.length; at += FRAME) {
    t = at / RATE
    const e = turn.push(audio.subarray(at, at + FRAME))
    if (e) events.push({ at: Math.round(t * 100) / 100, e })
    if (e === 'end') break
  }
  // The microphone stays quiet after the recording: let the turn end by itself.
  const quiet = new Float32Array(FRAME)
  for (let i = 0; i < 400 && turn.result === undefined; i++) {
    for (let j = 0; j < FRAME; j++) quiet[j] = rand() * 0.0004
    const e = turn.push(quiet)
    if (e) events.push({ at: -1, e })
  }
  return { result: turn.result ?? null, events }
}
