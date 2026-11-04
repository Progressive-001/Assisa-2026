// Slow connections: the voice can be sent smaller, fixed lines can be cached near the customer, and
// answers can be sent up smaller. Practice mode: no provider is called, nothing is spent.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { apiHandler, fixedLine, keysFromEnv } from '../../server/voiceProxy.ts'
import { encodeFloat } from '../../src/features/voice/codecs.ts'

let server: Server
let base = ''
beforeAll(async () => {
  const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', GUEST_LIMITS: 'off' }))
  server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
})
afterAll(() => server.close())

const guest = { 'X-Assisa-Guest': '1' }
const speak = (codec?: string) =>
  fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...guest }, body: JSON.stringify({ provider: 'openai', text: 'May I know your name, please?', codec }) })

describe('the voice on a slow line', () => {
  it('is sent at half or a quarter of the size when asked', async () => {
    const pcm = await speak()
    const mulaw = await speak('mulaw')
    const adpcm = await speak('adpcm')
    expect(pcm.headers.get('X-Audio-Codec')).toBe('pcm')
    expect(mulaw.headers.get('X-Audio-Codec')).toBe('mulaw')
    expect(adpcm.headers.get('X-Audio-Codec')).toBe('adpcm')
    const size = async (r: Response) => (await r.arrayBuffer()).byteLength
    const [a, b, c] = [await size(pcm), await size(mulaw), await size(adpcm)]
    expect(b).toBe(a / 2)
    expect(c).toBe(a / 4)
  })

  it('an unknown form falls back to plain audio', async () => {
    expect((await speak('mp9')).headers.get('X-Audio-Codec')).toBe('pcm')
  })
})

describe('fixed lines can be cached by the CDN', () => {
  const get = (text: string) => fetch(`${base}/api/tts?${new URLSearchParams({ provider: 'openai', text, voice: 'marin', codec: 'pcm', v: 'test' })}`, { headers: guest })

  it('a line with nothing personal comes with a long cache time', async () => {
    const res = await get('May I know your name, please?')
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toMatch(/public.*s-maxage=31536000/)
  })

  it('anything with digits or an email is refused this way (it must not sit in a cache or a log)', async () => {
    expect((await get('Your account ends in 6789.')).status).toBe(400)
    expect((await get('Is it ada@example.com?')).status).toBe(400)
    expect(fixedLine('Thank you, Nwaeze.', 'Say Nwaeze as "nwah-eh-zeh".')).toBe(false)
  })

  it('a line sent the usual way (POST) is never cached', async () => {
    expect((await speak()).headers.get('Cache-Control')).toBe('no-store')
  })
})

describe('answers on a slow line', () => {
  it('are accepted as μ-law (half the size)', async () => {
    const tone = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 10) * 0.3)
    const res = await fetch(`${base}/api/stt?expect=name`, { method: 'POST', headers: { 'Content-Type': 'audio/x-mulaw', ...guest }, body: encodeFloat(tone, 'mulaw') })
    expect(res.status).toBe(200)
    expect(await res.json()).toHaveProperty('text')
  })
})
