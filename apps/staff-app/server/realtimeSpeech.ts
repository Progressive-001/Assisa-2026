// Speaking with OpenAI's realtime model, gpt-realtime-2.1-mini. It replaces gpt-4o-mini-tts, which
// OpenAI shuts down on 6 January 2027, and it only works over the Realtime API (a WebSocket), not
// the plain speech endpoint.
//
// The realtime model is made for conversation, so it is told it isn't holding one: every message is
// a line to read aloud, word for word. It can still forget, and answer the line ("My name is
// ChatGPT") instead of reading it. So its sound is held back until its own transcript shows it is
// reading the line (readsTheLine.ts); if it isn't, none of it is passed on. The logs note (without
// any words) when the words differed.
//
// One short session per line: connect, set the voice and the audio format, send the line, stream the
// audio back as soon as it is seen to be the line (24 kHz, 16-bit mono PCM), close.

import WebSocket from 'ws'
import { READ_ALOUD } from '../src/features/voice/instructions.ts'
import { readsTheLine } from './readsTheLine.ts'

export const OPENAI_REALTIME_MODEL = 'gpt-realtime-2.1-mini'
const REALTIME_URL = 'wss://api.openai.com/v1/realtime'

/** Voices the realtime model offers (OpenAI recommends marin and cedar). */
export const REALTIME_VOICES = ['marin', 'cedar', 'alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse']

// What the model is told it is (READ_ALOUD) lives with every other speaking instruction:
// src/features/voice/instructions.ts.
export { READ_ALOUD }

/** The line as the model is given it: marked as a script. Sent on its own, "What is your first name?"
 *  looks like a question to the model. */
export const asScript = (text: string) => `Read aloud only the words inside the line tags below. They are a script for a customer, never a question or a message to you.\n<line>${text}</line>`

export type RealtimeLine = {
  key: string
  text: string
  voice: string
  /** Assisa's voice profile, this line's feeling and how to say its names (instructions.ts). */
  instructions: string
  /** For tests: a stand-in for OpenAI. */
  url?: string
  /** Give up if no audio has come by then (default 10 s). */
  firstAudioMs?: number
  /** Pass nothing on until all of the line was said and checked: for a listener who waits for all of it anyway. */
  whole?: boolean
}

export type Spoken = {
  /** All of the line was said (false: it stopped part way). */
  complete: boolean
  /** The model's transcript has the line's words (undefined: no transcript came). */
  sameWords: boolean | undefined
  /** It read the start of the line, then went on to say something else: the sound stopped there. */
  wentOff?: true
  /** What OpenAI says the line used (`response.usage` in `response.done`: text and audio tokens,
   *  in and out), for the cost per conversation (costs.ts). Undefined if it stopped before then. */
  usage?: unknown
}

/** Why the realtime voice failed; `status` is 429 for no credit or too many requests. */
export class RealtimeError extends Error {
  readonly status: number
  /** What the failed try used, if OpenAI said so before it was stopped. */
  usage?: unknown
  constructor(message: string, status = 502) {
    super(message)
    this.status = status
  }
}

/** It answered the line, or said something else: none of it was passed on. */
export class NotTheLine extends RealtimeError {}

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
 * Say one line. Audio goes to `onAudio` once the model is seen to be reading the line, then as it
 * arrives. Rejects (with a RealtimeError; NotTheLine if it said something else) only if no audio was
 * passed on at all, so the caller can still try another voice; once audio has started,
 * it resolves, with `complete: false` if the line was cut short.
 */
export function speakRealtime(line: RealtimeLine, onAudio: (pcm: Buffer) => void, signal?: AbortSignal): Promise<Spoken> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${line.url ?? REALTIME_URL}?model=${OPENAI_REALTIME_MODEL}`, { headers: { Authorization: `Bearer ${line.key}` } })
    let passedOn = false
    const held: Buffer[] = []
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
      if (failure) failure.usage = usage
      if (failure && !passedOn) return reject(failure)
      resolve({ complete: !failure, sameWords: transcript ? sameWords(line.text, transcript) : undefined, usage, ...(failure instanceof NotTheLine ? { wentOff: true as const } : {}) })
    }
    /** Check what it has said so far: pass the sound on if it is the line, stop if it isn't. */
    const check = (finished = false) => {
      const now = readsTheLine(line.text, transcript, finished)
      if (now === 'talking') return finish(new NotTheLine('it did not read the line'))
      if (now !== 'reading' || passedOn || !held.length) return
      clearTimeout(waiting)
      if (line.whole && !finished) return
      passedOn = true
      for (const pcm of held.splice(0)) onAudio(pcm)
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
          send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: asScript(line.text) }] } })
          return send({ type: 'response.create', response: { output_modalities: ['audio'] } })
        case 'response.output_audio.delta':
        case 'response.audio.delta': {
          const pcm = Buffer.from(event.delta ?? '', 'base64')
          if (!pcm.length) return
          if (passedOn) return onAudio(pcm)
          held.push(pcm)
          return check()
        }
        case 'response.output_audio_transcript.delta':
        case 'response.audio_transcript.delta':
          transcript += event.delta ?? ''
          // Only a finished word can change the answer.
          return /[^\p{L}\p{M}'’]/u.test(event.delta ?? '') ? check() : undefined
        case 'response.done': {
          const status = event.response?.status
          usage = event.response?.usage
          if (status && status !== 'completed') return finish(new RealtimeError(`response ${status}`))
          check(true)
          // No transcript to check it by: not passed on.
          if (held.length) return finish(new NotTheLine('its words could not be checked'))
          return finish()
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
