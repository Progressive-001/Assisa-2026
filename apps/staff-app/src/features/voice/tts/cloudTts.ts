import { refusalOf, type Refusal } from '../refusal'
import { createStore } from '../modelStatus'
import { playChunk, queuedSeconds, soundRunning } from './player'
import { decoderFor, type Codec } from '../codecs'
import { guestHeaders } from '../../guest/guest'
import { clipId, VOICE_VERSION, voiceVersion } from './clipId'
import { shippedClip } from './shipped'
import { bankFromStatus, setBankConnected } from '../../bank/connected'
import { privacyFromStatus, setServerPrivacy } from '../../privacy/bankMode'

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
      // The same answer says whether a real bank's systems are connected (none is unless it says so).
      setBankConnected(bankFromStatus(d))
      // And whether this deployment is in Bank Privacy Mode (features/privacy/bankMode.ts).
      setServerPrivacy(privacyFromStatus(d))
      // The server could not be asked: the next ask tries again (the privacy mode stays not known until it answers).
      if (!d) probe = null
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

/** `voiceUsed`: the voice that actually spoke (OpenAI may refuse one, and the default voice says it instead).
 *  `played`: seconds of the line handed to the speaker so far (to pick it up there if the connection drops). */
export type Clip = { chunks: Float32Array[]; done: boolean; failed: boolean; wake: Set<() => void>; voiceUsed?: string; played?: number }
const clips = new Map<string, Clip>()

// Lines saved on this device are kept under the voice's version (clipId.ts): when the voice's
// direction changes, the older ones are deleted, so they aren't played beside freshly made ones.
// "checked": from December 2026 the server passes on only sound that is the line (readsTheLine.ts).
// Lines saved before that may be the model's own words, so they are dropped, here and (by the
// address) at the CDN. The recordings that ship with the app are not affected.
const CHECKED = 'checked'
const CACHE = `${VOICE_VERSION}-${CHECKED}`
try {
  void caches.keys().then((names) => names.filter((n) => n.startsWith('assisa-voice-') && n !== CACHE).forEach((n) => void caches.delete(n)))
} catch {
  // No cache storage here: nothing to clear.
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

// ── How much the connection can carry ──
//
// Plain audio needs 384 kbit/s, steadily. On a slow or busy line the voice is sent smaller instead
// (codecs.ts): half the size, sounding the same, then a quarter of the size. It starts from what the
// browser knows about the connection (Android Chrome does; iPhones don't say), and steps down for
// the rest of the visit whenever the voice runs dry while playing.

const LEVELS: readonly Codec[] = ['pcm', 'mulaw', 'adpcm']
type Connection = { effectiveType?: string; downlink?: number; saveData?: boolean }

function startLevel(): number {
  try {
    const c = (navigator as Navigator & { connection?: Connection }).connection
    if (!c) return 0
    if (c.effectiveType === 'slow-2g' || c.effectiveType === '2g') return 2
    if (c.effectiveType === '3g' || c.saveData || (c.downlink !== undefined && c.downlink > 0 && c.downlink < 1.5)) return 1
  } catch {
    // Not available: start with the best sound.
  }
  return 0
}
let level = typeof navigator === 'undefined' ? 0 : startLevel()

/** The audio form to ask for now. Also used for the customer's answers (never smaller than μ-law). */
export const voiceCodec = (): Codec => LEVELS[level]
/** The line is slow: smaller audio from now on. */
export const lineIsSlow = () => level > 0
function ranDry() {
  if (level < LEVELS.length - 1) level++
}
/** How fast a message's audio arrived, in seconds of voice per second. Clearly slower than the
 *  voice itself: a smaller form next time (half the size first; a quarter only if even that lags).
 *  The margins are wide because the measure is rough (the page's own work slows it a little). */
function notePace(pace: number, sent: Codec) {
  if (sent === 'pcm' && pace < 0.7) level = Math.max(level, 1)
  else if (sent === 'mulaw' && pace < 0.9) level = Math.max(level, 2)
}

// ── Fetching one message's audio ──

async function fill(clip: Clip, id: string, provider: Provider, text: string, style: string, voice: string, keep: boolean, pronounce: string, language: string, generated: readonly { text: string; token: string }[] = []) {
  const wake = () => clip.wake.forEach((w) => w())
  try {
    if (keep) {
      const saved = await fromCache(id)
      if (saved) {
        clip.chunks.push(saved)
        clip.done = true
        return wake()
      }
      // A line that ships as a recording (the welcome): played from its file, never asked of the
      // voice service, so it costs nothing however often it is heard (shipped.ts).
      const recorded = await shippedClip(id, voiceCodec())
      if (recorded) {
        clip.chunks.push(recorded)
        clip.done = true
        void toCache(id, recorded)
        return wake()
      }
    }
    const codec = voiceCodec()
    // A line with nothing personal in it is fetched by its address, so the CDN nearest the customer
    // can keep it: the next visitor gets it at once, and it costs nothing again.
    const res =
      keep && !generated.length && !pronounce && !/[\d@]/.test(text)
        ? await fetch(`/api/tts?${new URLSearchParams({ provider, text, style, voice, codec, v: `${voiceVersion(language)}-${CHECKED}`, ...(language ? { language } : {}) })}`, { headers: guestHeaders() })
        : await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...guestHeaders() }, body: JSON.stringify({ provider, text, style, voice, pronounce, codec, ...(language ? { language } : {}), ...(generated.length ? { generated } : {}) }) })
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
    const sent = res.headers.get('X-Audio-Codec') as Codec | null
    const decode = decoderFor(sent && LEVELS.includes(sent) ? sent : 'pcm')
    const reader = res.body.getReader()
    let firstAt = 0
    let samplesIn = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const samples = decode.push(value)
      if (samples.length) {
        firstAt ||= performance.now()
        samplesIn += samples.length
        clip.chunks.push(samples)
        wake()
      }
    }
    clip.done = true
    wake()
    const took = (performance.now() - firstAt) / 1000
    if (firstAt && samplesIn / RATE >= 0.25 && took > 0.05) notePace(samplesIn / RATE / took, sent && LEVELS.includes(sent) ? sent : 'pcm')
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
 *  `pronounce`: how to say the names in it (Nigerian names, see language/nigerian.ts).
 *  `language`: 'pcm' for a line in Nigerian Pidgin (said with a Pidgin accent); empty for English. */
/** `generated`: signed replies in the line (Bank Privacy Mode's conversation path), sent for the
 *  server to check; such a line is never kept. */
export function prepareSpeech(provider: Provider, text: string, style: string, voice: string, keep: boolean, pronounce = '', language = '', generated: readonly { text: string; token: string }[] = []): Clip {
  const id = clipId(provider, voice, style, pronounce, language, text)
  let clip = clips.get(id)
  if (!clip) {
    clip = { chunks: [], done: false, failed: false, wake: new Set() }
    clips.set(id, clip)
    void fill(clip, id, provider, text, style, voice, keep && !generated.length, pronounce, language, generated)
  }
  return clip
}

// ── Playing it ──

/** 'cut': it began, then the connection dropped before the end. 'held': the browser is holding the
 *  page's sound (nothing was played). */
export type PlayResult = 'done' | 'stopped' | 'failed' | 'slow' | 'cut' | 'held'

/** How long to wait for the browser to let sound out before giving the line to another voice. */
const HELD_WAIT_MS = 12000

/** Seconds of voice held before starting, on a good line (a breath; nobody notices). */
const START_LEAD = 0.3
/** After running dry: seconds held before carrying on, so it doesn't stop and start word by word. */
const REFILL = 0.8
/** Never hold more than this before speaking. */
const MAX_LEAD = 5

const secondsIn = (chunks: Float32Array[], from = 0) => {
  let n = 0
  for (let i = from; i < chunks.length; i++) n += chunks[i].length
  return n / RATE
}

/** Wait for more audio, or a tick. */
const more = (clip: Clip, ms: number) =>
  new Promise<void>((resolve) => {
    const wake = () => {
      clip.wake.delete(wake)
      window.clearTimeout(timer)
      resolve()
    }
    const timer = window.setTimeout(wake, ms)
    clip.wake.add(wake)
  })

/**
 * Play a clip as it streams in, smoothly. Like a video player, it holds a little audio before it
 * starts, and when the line is slower than the voice, it holds enough that the rest arrives before
 * it runs out, so the voice doesn't stop and start mid-sentence. `expectSeconds`: about how long the
 * message takes to say. Gives up ('slow') if nothing arrives within `waitMs`.
 * `owner`: who is speaking (player.ts), so only they can stop it. `from`: seconds of the line already
 * said (it was cut by a dropped connection): this copy is played from there on.
 */
export async function playSpeech(clip: Clip, isCurrent: () => boolean, onStart: () => void, waitMs: number, expectSeconds = 3, { owner = 0, from = 0 }: { owner?: number; from?: number } = {}): Promise<PlayResult> {
  const t0 = performance.now()
  // Samples of this copy to pass over before playing (the part already said).
  let skip = Math.round(from * RATE)
  clip.played = from
  let next = 0
  let started = false
  let firstAt = 0
  let dried = false
  let last: Promise<void> = Promise.resolve()
  for (;;) {
    if (!isCurrent()) return 'stopped'
    const waiting = secondsIn(clip.chunks, next)
    if (waiting > 0) {
      firstAt ||= performance.now()
      const empty = !started || queuedSeconds() < 0.03
      if (empty && !clip.done) {
        if (started && !dried) {
          dried = true
          ranDry()
        }
        // How fast the voice is arriving, in seconds of voice per second.
        const arrived = secondsIn(clip.chunks)
        const elapsed = (performance.now() - firstAt) / 1000
        const pace = elapsed > 0.3 ? arrived / elapsed : 2
        const left = Math.max(0, expectSeconds - arrived)
        const hold = Math.min(MAX_LEAD, Math.max(started ? REFILL : START_LEAD, pace < 1 ? left * (1 - pace) : 0))
        const tooLong = performance.now() - t0 > waitMs
        if (waiting < hold && !tooLong) {
          await more(clip, 100)
          continue
        }
      }
      let samples = join(clip.chunks.slice(next))
      next = clip.chunks.length
      if (skip > 0) {
        const over = Math.min(skip, samples.length)
        skip -= over
        samples = samples.subarray(over)
        if (!samples.length) continue
      }
      const first = !started
      if (first) {
        // Never counted as said while the browser is holding the page's sound: wait for it to be
        // let out (the customer's next tap does it), or say so.
        if (!(await soundRunning(isCurrent, HELD_WAIT_MS))) return isCurrent() ? 'held' : 'stopped'
        started = true
        patch({ lastStartMs: Math.round(performance.now() - t0) })
        onStart()
      }
      // The first piece starts after a natural breath; later pieces join on without a gap.
      last = playChunk(samples, RATE, first ? 0.12 : 0, owner)
      clip.played = (clip.played ?? 0) + samples.length / RATE
      continue
    }
    if (clip.done) {
      if (!started) return clip.failed ? 'failed' : 'done'
      await last
      if (!isCurrent()) return 'stopped'
      // It began, and the connection dropped before the end: the caller picks it up from here.
      return clip.failed ? 'cut' : 'done'
    }
    if (!started && performance.now() - t0 > waitMs) return 'slow'
    await more(clip, 250)
  }
}
