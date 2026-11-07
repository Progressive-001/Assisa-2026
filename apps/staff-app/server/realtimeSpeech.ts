// Speaking with OpenAI's realtime model, gpt-realtime-2.1-mini. It replaces gpt-4o-mini-tts, which
// OpenAI shuts down on 6 January 2027, and it only works over the Realtime API (a WebSocket), not
// the plain speech endpoint.
//
// The realtime model is made for conversation, so it is told it isn't holding one: every message is
// a line to read aloud, word for word. Its own transcript of what it said is compared with the line,
// and the logs note (without any words) when they differ, so we can see if it ever drifts.
//
// One short session per line: connect, set the voice and the audio format, send the line, stream the
// audio back as it arrives (24 kHz, 16-bit mono PCM), close.

import WebSocket from 'ws'

export const OPENAI_REALTIME_MODEL = 'gpt-realtime-2.1-mini'
const REALTIME_URL = 'wss://api.openai.com/v1/realtime'

/** Voices the realtime model offers (OpenAI recommends marin and cedar). */
export const REALTIME_VOICES = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse']

/** What the model is: a reader, not a conversation partner. Put before Assisa's voice profile. */
export const READ_ALOUD =
  'You are not having a conversation. Every message you receive is a line for you to read aloud, nothing else. Read it exactly as written, word for word, from the first word to the last. Never answer it, greet, add, drop, reorder or change any word, number or name, and never comment on it. How to sound:'

export type RealtimeLine = {
  key: string
  text: string
  voice: string
  /** Assisa's voice profile, this line's feeling and how to say its names (voiceProfile.ts). */
  instructions: string
  /** For tests: a stand-in for OpenAI. */
  url?: string
  /** Give up if no audio has come by then (default 10 s). */
  firstAudioMs?: number
}

export type Spoken = {
  /** All of the line was said (false: it stopped part way). */
  complete: boolean
  /** The model's transcript has the line's words (undefined: no transcript came). */
  sameWords: boolean | undefined
  /** What OpenAI says the line used (`response.usage` in `response.done`: text and audio tokens,
   *  in and out), for the cost per conversation (costs.ts). Undefined if it stopped before then. */
  usage?: unknown
}

/** Why the realtime voice failed; `status` is 429 for no credit or too many requests. */
export class RealtimeError extends Error {
  readonly status: number
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

/** Words of three letters or more, lower case: enough to tell whether the same line was said. */
const wordsOf = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z]{3,}/g) ?? []

/** The model said the line's words (9 in 10 of them, so "₦12,500" read as "twelve thousand five
 *  hundred naira" doesn't count as a change). */
export function sameWords(line: string, said: string): boolean {
  const want = wordsOf(line)
  if (!want.length) return true
  const got = new Set(wordsOf(said))
  return want.filter((w) => got.has(w)).length / want.length >= 0.9
}

type ServerEvent = { type?: string; delta?: string; response?: { status?: string; usage?: unknown }; error?: { message?: string; code?: string } }

/**
 * Say one line. Each piece of audio goes to `onAudio` as it arrives. Rejects (with a RealtimeError)
 * only if no audio came at all, so the caller can still try another voice; once audio has started,
 * it resolves, with `complete: false` if the line was cut short.
 */
export function speakRealtime(line: RealtimeLine, onAudio: (pcm: Buffer) => void, signal?: AbortSignal): Promise<Spoken> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${line.url ?? REALTIME_URL}?model=${OPENAI_REALTIME_MODEL}`, { headers: { Authorization: `Bearer ${line.key}` } })
    let audio = 0
    let transcript = ''
    let asked = false
    let settled = false
    let usage: unknown

    const finish = (failure?: RealtimeError) => {
      if (settled) return
      settled = true
      clearTimeout(waiting)
      ws.removeAllListeners()
      ws.on('error', () => {}) // a late socket error after closing is of no interest
      ws.terminate()
      if (failure && audio === 0) return reject(failure)
      resolve({ complete: !failure, sameWords: transcript ? sameWords(line.text, transcript) : undefined, usage })
    }
    const waiting = setTimeout(() => finish(new RealtimeError('no audio in time')), line.firstAudioMs ?? 10_000)
    signal?.addEventListener('abort', () => finish(new RealtimeError('cancelled')))
    const send = (event: object) => ws.send(JSON.stringify(event))

    ws.on('message', (data) => {
      let event: ServerEvent
      try {
        event = JSON.parse(String(data)) as ServerEvent
      } catch {
        return
      }
      switch (event.type) {
        case 'session.created':
          // The voice and format can only be set before the first audio: set everything now.
          return send({
            type: 'session.update',
            session: {
              type: 'realtime',
              output_modalities: ['audio'],
              instructions: `${READ_ALOUD} ${line.instructions}`,
              audio: {
                input: { turn_detection: null },
                output: { format: { type: 'audio/pcm', rate: 24000 }, voice: line.voice },
              },
            },
          })
        case 'session.updated':
          if (asked) return
          asked = true
          send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: line.text }] } })
          return send({ type: 'response.create', response: { output_modalities: ['audio'] } })
        case 'response.output_audio.delta':
        case 'response.audio.delta': {
          const pcm = Buffer.from(event.delta ?? '', 'base64')
          if (!pcm.length) return
          if (audio === 0) clearTimeout(waiting)
          audio += pcm.length
          return onAudio(pcm)
        }
        case 'response.output_audio_transcript.delta':
        case 'response.audio_transcript.delta':
          transcript += event.delta ?? ''
          return
        case 'response.done': {
          const status = event.response?.status
          usage = event.response?.usage
          return finish(status && status !== 'completed' ? new RealtimeError(`response ${status}`) : undefined)
        }
        case 'error': {
          const code = event.error?.code ?? ''
          return finish(new RealtimeError(event.error?.message ?? 'realtime error', /quota|rate_limit/.test(code) ? 429 : 502))
        }
      }
    })
    // Refused before the session starts (bad key 401, no credit or too many requests 429…).
    ws.on('unexpected-response', (_req, res) => finish(new RealtimeError(`refused (${res.statusCode})`, res.statusCode === 429 ? 429 : 502)))
    ws.on('error', (e) => finish(new RealtimeError(e.message)))
    ws.on('close', () => finish(new RealtimeError('closed early')))
  })
}
