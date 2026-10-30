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
const MODEL = 'gemini-3.8-flash-tts' // expressive; "gemini-3.8-flash-lite-tts" is cheaper, same request shape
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

  const upstream = await fetch(API, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: style ? [{ type: 'speech_metadata', style }] : [] }] }],
      response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
      generation_config: { speech_config: [{ voice }] },
    }),
  }).catch(() => null)

  if (!upstream || !upstream.ok || !upstream.body) {
    const detail = upstream ? (await upstream.text().catch(() => '')).slice(0, 300) : 'network error'
    // 429 = the free allowance is used up for now; the browser voice takes over.
    return json(res, upstream?.status === 429 ? 429 : 502, { error: 'Voice service unavailable', status: upstream?.status ?? 0, detail })
  }

  res.statusCode = 200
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
    if (url === '/api/tts/status') return json(res, 200, { configured: !!apiKey, model: MODEL })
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
