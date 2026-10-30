import { createStore } from '../modelStatus'
import { playChunk } from './player'

// The premium voice: Google Gemini text-to-speech, through the app's own /api/tts endpoint (the API
// key never reaches the browser). Audio streams in as it is generated, so a message starts playing
// after the first ~3 s and then flows smoothly. Upcoming messages are prepared in advance, and
// lines with no personal details are kept on this laptop so they play instantly next time.

export const GEMINI_VOICES: { id: string; name: string; about: string }[] = [
  { id: 'Sulafat', name: 'Sulafat', about: 'Warm · female (recommended)' },
  { id: 'Vindemiatrix', name: 'Vindemiatrix', about: 'Gentle · female' },
  { id: 'Achernar', name: 'Achernar', about: 'Soft, soothing · female' },
  { id: 'Callirrhoe', name: 'Callirrhoe', about: 'Easy-going · female' },
  { id: 'Achird', name: 'Achird', about: 'Friendly, warm · male' },
  { id: 'Algieba', name: 'Algieba', about: 'Smooth, trustworthy · male' },
]

const RATE = 24000

export type GeminiState = {
  /** null until the server has been asked. */
  configured: boolean | null
  /** The free allowance ran out (HTTP 429): messages are shown as text until it resets. */
  limited: boolean
  /** When `limited` was last seen, so the voice is tried again after a while. */
  limitedAt: number
  /** The last attempt failed (e.g. offline): that message was shown as text only. */
  lastFailed: boolean
  failures: number
  /** How long the last message took to start speaking. */
  lastStartMs: number | null
}
export const geminiState = createStore<GeminiState>({ configured: null, limited: false, limitedAt: 0, lastFailed: false, failures: 0, lastStartMs: null })

let probe: Promise<boolean> | null = null
/** Ask the server whether the premium voice is set up (an API key is present). */
export function probeGemini(): Promise<boolean> {
  probe ??= fetch('/api/tts/status')
    .then((r) => (r.ok ? (r.json() as Promise<{ configured?: boolean; available?: number }>) : { configured: false }))
    .catch(() => ({ configured: false, available: 0 }))
    .then((d) => {
      const configured = !!d.configured
      // Every voice model's free allowance is used up for now.
      const limited = configured && d.available === 0
      geminiState.set({ ...geminiState.get(), configured, limited, limitedAt: limited ? Date.now() : 0 })
      return configured
    })
  return probe
}

// ── Clips: one message's audio, filling in as it streams ──

type Clip = { chunks: Float32Array[]; done: boolean; failed: boolean; wake: Set<() => void> }
const clips = new Map<string, Clip>()

const CACHE = 'assisa-voice-v1'

/** A short, stable id for a message's text, voice and delivery. */
function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36) + s.length.toString(36)
}

async function fromCache(id: string): Promise<Float32Array | null> {
  try {
    const hit = await (await caches.open(CACHE)).match(`/__voice/${id}`)
    return hit ? new Float32Array(await hit.arrayBuffer()) : null
  } catch {
    return null
  }
}

async function toCache(id: string, samples: Float32Array) {
  try {
    await (await caches.open(CACHE)).put(`/__voice/${id}`, new Response(new Blob([samples as Float32Array<ArrayBuffer>])))
  } catch {
    // Storage blocked or full: just not saved.
  }
}

function join(chunks: Float32Array[]) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

/** 16-bit signed little-endian PCM → float samples. */
function pcm16(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out = new Float32Array(bytes.byteLength / 2)
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768
  return out
}

async function fill(clip: Clip, id: string, text: string, style: string, voice: string, keep: boolean) {
  const wake = () => clip.wake.forEach((w) => w())
  try {
    if (keep) {
      const saved = await fromCache(id)
      if (saved) {
        clip.chunks.push(saved)
        clip.done = true
        return wake()
      }
    }
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, style, voice }) })
    if (!res.ok || !res.body) {
      if (res.status === 429) geminiState.set({ ...geminiState.get(), limited: true, limitedAt: Date.now() })
      throw new Error(`voice service ${res.status}`)
    }
    if (geminiState.get().limited || geminiState.get().lastFailed) geminiState.set({ ...geminiState.get(), limited: false, lastFailed: false })
    const reader = res.body.getReader()
    let carry: Uint8Array | null = null // an odd byte left over between network chunks
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      let bytes = value
      if (carry) {
        bytes = new Uint8Array(carry.length + value.length)
        bytes.set(carry)
        bytes.set(value, carry.length)
        carry = null
      }
      const even = bytes.length - (bytes.length % 2)
      if (even < bytes.length) carry = bytes.slice(even)
      if (even) {
        clip.chunks.push(pcm16(bytes.subarray(0, even)))
        wake()
      }
    }
    clip.done = true
    wake()
    if (keep && clip.chunks.length) void toCache(id, join(clip.chunks))
  } catch {
    clip.failed = true
    clip.done = true
    clips.delete(id) // let a later attempt try again
    geminiState.set({ ...geminiState.get(), lastFailed: true, failures: geminiState.get().failures + 1 })
    wake()
  }
}

/** Start getting a message's audio (safe to call again: it is shared). `keep`: no personal details, may be saved. */
export function prepareGemini(text: string, style: string, voice: string, keep: boolean): Clip {
  const id = hash(`${voice}|${style}|${text}`)
  let clip = clips.get(id)
  if (!clip) {
    clip = { chunks: [], done: false, failed: false, wake: new Set() }
    clips.set(id, clip)
    void fill(clip, id, text, style, voice, keep)
  }
  return clip
}

/** Forget prepared audio of messages that won't be spoken (e.g. the conversation moved on). */
export function forgetPrepared() {
  for (const [id, clip] of clips) if (clip.done) clips.delete(id)
}

export type PlayResult = 'done' | 'stopped' | 'failed' | 'slow'

/** Play a clip as it streams in. Gives up ('slow') if nothing arrives within `waitMs`. */
export async function playGemini(clip: Clip, isCurrent: () => boolean, onStart: () => void, waitMs: number): Promise<PlayResult> {
  const t0 = performance.now()
  let next = 0
  let started = false
  let last: Promise<void> = Promise.resolve()
  for (;;) {
    if (!isCurrent()) return 'stopped'
    if (next < clip.chunks.length) {
      const samples = join(clip.chunks.slice(next))
      next = clip.chunks.length
      const first = !started
      if (first) {
        started = true
        geminiState.set({ ...geminiState.get(), lastStartMs: Math.round(performance.now() - t0) })
        onStart()
      }
      // The first piece starts after a natural breath; later pieces join on without a gap.
      last = playChunk(samples, RATE, first ? 0.12 : 0)
      continue
    }
    if (clip.done) {
      if (!started) return clip.failed ? 'failed' : 'done'
      await last
      return isCurrent() ? 'done' : 'stopped'
    }
    if (!started && performance.now() - t0 > waitMs) return 'slow'
    // Wait for more audio (or a tick, to re-check the time).
    await new Promise<void>((resolve) => {
      const wake = () => {
        clip.wake.delete(wake)
        window.clearTimeout(timer)
        resolve()
      }
      const timer = window.setTimeout(wake, 250)
      clip.wake.add(wake)
    })
  }
}
