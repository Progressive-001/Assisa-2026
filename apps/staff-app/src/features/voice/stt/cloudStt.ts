import { guestHeaders } from '../../guest/guest'
import { refusalOf, type Refusal } from '../refusal'
import { encodeFloat } from '../codecs'
import { lineIsSlow } from '../tts/cloudTts'
// Listening with OpenAI's transcription model (gpt-transcribe), through the app's own /api/stt
// endpoint. The recording (16 kHz mono, from micRecorder) is sent as a small WAV file; the server adds
// hints for local words (naira, POS, BVN, Ikoyi…) so they come through correctly.

/** Float samples (−1…1) → a 16-bit PCM WAV file. */
export function toWav(samples: Float32Array, rate = 16000): Blob {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  data.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  data.setUint32(16, 16, true) // fmt chunk size
  data.setUint16(20, 1, true) // PCM
  data.setUint16(22, 1, true) // mono
  data.setUint32(24, rate, true)
  data.setUint32(28, rate * 2, true) // byte rate
  data.setUint16(32, 2, true) // block align
  data.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  data.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    data.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([data.buffer], { type: 'audio/wav' })
}

/** OpenAI listening refused (`why`) or isn't set up. */
export class ListeningUnavailable extends Error {
  readonly why: Refusal | 'not-set-up'
  constructor(why: Refusal | 'not-set-up') {
    super(why)
    this.why = why
  }
}

/** Turn one recorded answer into text. Throws ListeningUnavailable if the service refuses (e.g. no credit).
 *  `signal`: stops a request that was given up on (it took too long: askTwice.ts). */
export async function transcribeCloud(samples: Float32Array, hint?: { expect: string; names: string[]; topic?: string }, signal?: AbortSignal): Promise<string> {
  // Tell the service what is coming ("an email address", "a phone number") and the customer's name.
  const q = new URLSearchParams({ expect: hint?.expect ?? 'general' })
  if (hint?.names.length) q.set('names', hint.names.join(',').slice(0, 120))
  if (hint?.topic === 'form') q.set('topic', 'form')
  // On a slow line the answer goes up as μ-law: half the size, and it sounds the same, so names are
  // heard just as well. (Never smaller: getting the customer's words right matters most.)
  const body = lineIsSlow() ? new Blob([encodeFloat(samples, 'mulaw') as Uint8Array<ArrayBuffer>], { type: 'audio/x-mulaw' }) : toWav(samples)
  const res = await fetch(`/api/stt?${q}`, { method: 'POST', headers: { 'Content-Type': body.type, ...guestHeaders() }, body, signal })
  if (!res.ok) {
    // 429: no credit left or rate-limited; 503: not set up, except the server saying it could not check
    // the sign-in just now: that one is only a temporary error (no long rest, no "not set up").
    if (res.status === 503) {
      const why = (await res.json().catch(() => ({}))) as { code?: string }
      if (why.code === 'session-check-unavailable') throw new Error(`listening service ${res.status}`)
      throw new ListeningUnavailable('not-set-up')
    }
    if (res.status === 429) {
      const why = (await res.json().catch(() => ({}))) as { detail?: string; error?: string }
      throw new ListeningUnavailable(refusalOf(`${why.error ?? ''} ${why.detail ?? ''}`))
    }
    throw new Error(`listening service ${res.status}`)
  }
  const data = (await res.json()) as { text?: string }
  return (data.text ?? '').trim()
}
