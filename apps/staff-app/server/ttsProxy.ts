import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

// A tiny server endpoint for the premium voice (Google Gemini text-to-speech).
// The API key stays here, on the server side: the browser only ever calls /api/tts.
//
//   GET  /api/tts/status  → { configured, model }
//   POST /api/tts         { text, style?, voice? } → raw audio stream (16-bit PCM, 24 kHz, mono)
//
// It runs inside the Vite dev and preview servers, which is enough for the prototype.
// A pilot needs the same endpoint in the real backend (PRD v1.2 §19), and the bank's approval of the
// speech service: on Google's free tier, what is sent may be used to improve Google's products.

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions'

// Gemini voice models, best first. On the free tier each has its own small daily allowance
// (gemini-3.8-flash-tts: 10 requests a day), so when one runs out the next takes over. All use the
// same voices and request shape. With a paid key, the first model simply keeps working.
const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']

/** When each model's allowance comes back (ms since epoch). In memory: a restart simply re-checks. */
const restingUntil = new Map<string, number>()

/** "Please retry in 9h34m6s" → milliseconds (default: one hour). */
function retryAfter(detail: string): number {
  const m = detail.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i)
  if (!m || !(m[1] || m[2] || m[3])) return 3_600_000
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000
}

const available = () => MODELS.filter((m) => (restingUntil.get(m) ?? 0) <= Date.now())
const VOICES = new Set(['Sulafat', 'Vindemiatrix', 'Achernar', 'Callirrhoe', 'Aoede', 'Achird', 'Algieba', 'Sadaltager'])
const MAX_TEXT = 1200

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (c: Buffer) => {
      body += c
      if (body.length > 20_000) reject(new Error('too large'))
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

function json(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

async function speak(apiKey: string, req: IncomingMessage, res: ServerResponse) {
  let input: { text?: unknown; style?: unknown; voice?: unknown }
  try {
    input = JSON.parse(await readBody(req))
  } catch {
    return json(res, 400, { error: 'Bad request' })
  }
  const text = typeof input.text === 'string' ? input.text.trim().slice(0, MAX_TEXT) : ''
  if (!text) return json(res, 400, { error: 'No text' })
  const style = typeof input.style === 'string' ? input.style.slice(0, 200) : ''
  const voice = typeof input.voice === 'string' && VOICES.has(input.voice) ? input.voice : 'Sulafat'

  const ask = (model: string, withStyle: boolean) =>
    fetch(API, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: true,
        input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: withStyle && style ? [{ type: 'speech_metadata', style }] : [] }] }],
        response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
        generation_config: { speech_config: [{ voice }] },
      }),
    }).catch(() => null)

  // Try the models in order, skipping any that are resting.
  let upstream: Response | null = null
  let used = ''
  let lastStatus = 0
  let lastDetail = ''
  for (const model of available()) {
    let attempt = await ask(model, true)
    // An older model that doesn't accept the delivery note: try once without it.
    if (attempt && attempt.status === 400 && style) attempt = await ask(model, false)
    if (attempt?.ok && attempt.body) {
      upstream = attempt
      used = model
      break
    }
    lastStatus = attempt?.status ?? 0
    lastDetail = attempt ? (await attempt.text().catch(() => '')).slice(0, 400) : 'network error'
    if (lastStatus === 429) restingUntil.set(model, Date.now() + retryAfter(lastDetail))
    else break // not a quota problem (e.g. offline): don't burn the other models' allowances
  }

  if (!upstream?.body) {
    // 429 = every model's free allowance is used up for now; the message is shown as text.
    const allResting = available().length === 0
    return json(res, allResting || lastStatus === 429 ? 429 : 502, { error: 'Voice service unavailable', status: lastStatus, detail: lastDetail })
  }

  res.statusCode = 200
  res.setHeader('X-TTS-Model', used)
  res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1')
  res.setHeader('Cache-Control', 'no-store')

  // The upstream sends server-sent events; pass on just the audio bytes, as they arrive.
  const reader = upstream.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  req.on('close', () => void reader.cancel().catch(() => {}))
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let cut
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, cut)
        buffer = buffer.slice(cut + 2)
        const line = event.split('\n').find((l) => l.startsWith('data:'))
        if (!line) continue
        try {
          const data = JSON.parse(line.slice(5).trim()) as { delta?: { type?: string; data?: string } }
          if (data.delta?.type === 'audio' && data.delta.data) res.write(Buffer.from(data.delta.data, 'base64'))
        } catch {
          // a non-JSON keep-alive line: ignore
        }
      }
    }
  } finally {
    res.end()
  }
}

/** Vite plugin: serves /api/tts from the dev and preview servers. */
export function ttsProxy(apiKey: string | undefined): Plugin {
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? ''
    if (url === '/api/tts/status') {
      const ready = available()
      const next = Math.min(...MODELS.map((m) => restingUntil.get(m) ?? Infinity))
      return json(res, 200, { configured: !!apiKey, model: ready[0] ?? null, available: ready.length, resting: MODELS.length - ready.length, nextBackAt: ready.length ? null : next })
    }
    if (url !== '/api/tts') return next()
    if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
    if (!apiKey) return json(res, 503, { error: 'GEMINI_API_KEY is not set in apps/staff-app/.env.local' })
    speak(apiKey, req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: 'Voice service error' })
      else res.end()
    })
  }
  return {
    name: 'assisa-tts-proxy',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  }
}
