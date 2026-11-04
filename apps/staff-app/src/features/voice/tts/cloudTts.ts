import { refusalOf, type Refusal } from '../refusal'
import { createStore } from '../modelStatus'
import { playChunk } from './player'
import { guestHeaders } from '../../guest/guest'

// Assisa's voice, from a cloud speech service, through the app's own /api/tts endpoint (the API keys
// never reach the browser). Two providers:
// - OpenAI (recommended): an expressive voice that follows instructions on tone, accent and pace.
// - Google Gemini: warm and expressive, but its free tier allows only a few requests a day.
// Audio streams in as it is generated, so a message starts playing quickly and then flows smoothly.
// Upcoming messages are prepared in advance, and lines with no personal details are kept on this
// laptop so they play instantly next time (and don't cost anything again).

export type Provider = 'openai' | 'gemini'

export const VOICES: Record<Provider, { id: string; name: string; about: string }[]> = {
  openai: [
    { id: 'marin', name: 'Marin', about: 'Natural, best quality (recommended)' },
    { id: 'cedar', name: 'Cedar', about: 'Natural, best quality' },
    { id: 'coral', name: 'Coral', about: 'Warm' },
    { id: 'sage', name: 'Sage', about: 'Calm' },
    { id: 'ballad', name: 'Ballad', about: 'Expressive' },
    { id: 'shimmer', name: 'Shimmer', about: 'Bright' },
    { id: 'ash', name: 'Ash', about: 'Steady' },
    { id: 'verse', name: 'Verse', about: 'Lively' },
    { id: 'gleam', name: 'Gleam', about: 'Natural' },
  ],
  gemini: [
    { id: 'Sulafat', name: 'Sulafat', about: 'Warm · female (recommended)' },
    { id: 'Vindemiatrix', name: 'Vindemiatrix', about: 'Gentle · female' },
    { id: 'Achernar', name: 'Achernar', about: 'Soft, soothing · female' },
    { id: 'Callirrhoe', name: 'Callirrhoe', about: 'Easy-going · female' },
    { id: 'Achird', name: 'Achird', about: 'Friendly, warm · male' },
    { id: 'Algieba', name: 'Algieba', about: 'Smooth, trustworthy · male' },
  ],
}

export const PROVIDER_NAMES: Record<Provider, string> = { openai: 'OpenAI', gemini: 'Google Gemini' }

const RATE = 24000
/** After a refusal (no credit left, rate limit, free allowance used up), try again after this long. */
const REST_MS = 5 * 60_000

export type VoiceServiceState = {
  /** null until the server has been asked. */
  configured: Record<Provider, boolean> | null
  /** Practice mode: no real service is called (automated tests). */
  mock: boolean
  /** When each provider last refused for lack of credit or allowance (0 = not resting). */
  restingAt: Record<Provider, number>
  /** Why it refused: the demo's hourly limit, no credit, or too many requests at once. */
  refusal: Refusal
  /** The last attempt failed for another reason (e.g. offline): that message was shown as text. */
  lastFailed: boolean
  /** How long the last message took to start speaking. */
  lastStartMs: number | null
}

export const voiceState = createStore<VoiceServiceState>({
  configured: null,
  mock: false,
  restingAt: { openai: 0, gemini: 0 },
  refusal: 'busy',
  lastFailed: false,
  lastStartMs: null,
})

const patch = (change: Partial<VoiceServiceState>) => voiceState.set({ ...voiceState.get(), ...change })

/** The provider refused recently, so it isn't asked again for a few minutes. */
export function isResting(p: Provider) {
  const at = voiceState.get().restingAt[p]
  return at > 0 && Date.now() - at < REST_MS
}

/** The provider can speak right now. */
export const canUse = (p: Provider) => !!voiceState.get().configured?.[p] && !isResting(p)

let probe: Promise<void> | null = null
/** Ask the server which providers are set up (API keys present). */
export function probeVoice(): Promise<void> {
  probe ??= fetch('/api/voice/status')
    .then((r) => (r.ok ? r.json() : null) as Promise<{ mock?: boolean; openai?: { configured?: boolean }; gemini?: { configured?: boolean; available?: number } } | null>)
    .catch(() => null)
    .then((d) => {
      const gemini = !!d?.gemini?.configured
      patch({
        configured: { openai: !!d?.openai?.configured, gemini },
        mock: !!d?.mock,
        // Every Gemini model's free allowance is used up for now.
        restingAt: { ...voiceState.get().restingAt, gemini: gemini && d?.gemini?.available === 0 ? Date.now() : 0 },
      })
    })
  return probe
}

// ── Clips: one message's audio, filling in as it streams ──

/** `voiceUsed`: the voice that actually spoke (OpenAI may refuse one, and the default voice says it instead). */
export type Clip = { chunks: Float32Array[]; done: boolean; failed: boolean; wake: Set<() => void>; voiceUsed?: string }
const clips = new Map<string, Clip>()

// Bump the version whenever the voice's direction changes (server/voiceProfile.ts), so lines saved
// earlier aren't played beside freshly made ones in a different style. Older versions are deleted.
const CACHE = 'assisa-voice-v4'
try {
  void caches.keys().then((names) => names.filter((n) => n.startsWith('assisa-voice-') && n !== CACHE).forEach((n) => void caches.delete(n)))
} catch {
  // No cache storage here: nothing to clear.
}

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

async function fill(clip: Clip, id: string, provider: Provider, text: string, style: string, voice: string, keep: boolean, pronounce: string) {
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
    const res = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...guestHeaders() }, body: JSON.stringify({ provider, text, style, voice, pronounce }) })
    if (!res.ok || !res.body) {
      if (res.status === 429) {
        const why = (await res.json().catch(() => ({}))) as { detail?: string; error?: string }
        patch({ restingAt: { ...voiceState.get().restingAt, [provider]: Date.now() }, refusal: refusalOf(`${why.error ?? ''} ${why.detail ?? ''}`) })
      }
      throw new Error(`voice service ${res.status}`)
    }
    const s = voiceState.get()
    if (s.restingAt[provider] || s.lastFailed) patch({ restingAt: { ...s.restingAt, [provider]: 0 }, lastFailed: false })
    clip.voiceUsed = res.headers.get('X-TTS-Voice') ?? voice
    // Said in another voice: don't keep it under this voice's name, so the chosen voice is tried again later.
    if (clip.voiceUsed !== voice) keep = false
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
    if (!isResting(provider)) patch({ lastFailed: true })
    wake()
  }
}

/** Start getting a message's audio (safe to call again: it is shared). `keep`: no personal details, may be saved.
 *  `pronounce`: how to say the names in it (Nigerian names, see language/nigerian.ts). */
export function prepareSpeech(provider: Provider, text: string, style: string, voice: string, keep: boolean, pronounce = ''): Clip {
  const id = hash(`${provider}|${voice}|${style}|${pronounce}|${text}`)
  let clip = clips.get(id)
  if (!clip) {
    clip = { chunks: [], done: false, failed: false, wake: new Set() }
    clips.set(id, clip)
    void fill(clip, id, provider, text, style, voice, keep, pronounce)
  }
  return clip
}

export type PlayResult = 'done' | 'stopped' | 'failed' | 'slow'

/** Play a clip as it streams in. Gives up ('slow') if nothing arrives within `waitMs`. */
export async function playSpeech(clip: Clip, isCurrent: () => boolean, onStart: () => void, waitMs: number): Promise<PlayResult> {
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
        patch({ lastStartMs: Math.round(performance.now() - t0) })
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
