// Assisa's new OpenAI voice (gpt-realtime-2.1-mini, over the Realtime API). OpenAI is never called:
// a small local WebSocket server plays its part, so no credit is spent.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketServer } from 'ws'
import { asScript, NotTheLine, READ_ALOUD, RealtimeError, sameWords, speakRealtime } from '../../server/realtimeSpeech.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const AUDIO = [Buffer.from([1, 2, 3, 4]), Buffer.from([5, 6, 7, 8])]
let received: Record<string, unknown>[] = []
let saidInstead = '' // what the stand-in "says" in its transcript, if not the line itself
let wrongTimes = Infinity // how many times it says that before it reads the line as it should
let noTranscript = false

let fake: WebSocketServer
let url = ''
beforeAll(async () => {
  fake = new WebSocketServer({
    port: 0,
    // A bad key is refused before the session starts, as OpenAI does.
    verifyClient: (info, done) => (info.req.headers.authorization === 'Bearer bad' ? done(false, 401) : done(true)),
  })
  await new Promise<void>((done) => fake.on('listening', done))
  url = `ws://127.0.0.1:${(fake.address() as { port: number }).port}`
  fake.on('connection', (socket, req) => {
    const key = String(req.headers.authorization)
    const reply = (event: object) => socket.send(JSON.stringify(event))
    let line = ''
    reply({ type: 'session.created' })
    socket.on('message', (data) => {
      const event = JSON.parse(String(data)) as { type: string; item?: { content: { text: string }[] } }
      received.push(event)
      if (event.type === 'session.update') {
        if (key === 'Bearer quota') return reply({ type: 'error', error: { code: 'insufficient_quota', message: 'You exceeded your current quota.' } })
        return reply({ type: 'session.updated' })
      }
      if (event.type === 'conversation.item.create') line = /<line>(.*)<\/line>/s.exec(event.item?.content[0]?.text ?? '')?.[1] ?? ''
      if (event.type === 'response.create') {
        reply({ type: 'response.output_audio.delta', delta: AUDIO[0].toString('base64') })
        // The words come a few letters at a time, as they do from OpenAI.
        const words = saidInstead && wrongTimes-- > 0 ? saidInstead : line
        if (!noTranscript) for (const delta of words.match(/.{1,5}/gs) ?? []) reply({ type: 'response.output_audio_transcript.delta', delta })
        if (key === 'Bearer cut') return socket.close()
        reply({ type: 'response.output_audio.delta', delta: AUDIO[1].toString('base64') })
        reply({ type: 'response.done', response: { status: 'completed' } })
      }
    })
  })
})
afterAll(() => fake.close())
beforeEach(() => {
  received = []
  saidInstead = ''
  wrongTimes = Infinity
  noTranscript = false
})

const line = (key: string, text = 'May I know your name, please?') => ({ key, text, voice: 'marin', instructions: 'Warm and calm.', url })

describe('the realtime voice', () => {
  it('reads the line aloud: the voice and format are set, the line is sent, the audio streams back', async () => {
    const chunks: Buffer[] = []
    const said = await speakRealtime(line('good'), (pcm) => chunks.push(pcm))
    expect(Buffer.concat(chunks)).toEqual(Buffer.concat(AUDIO))
    expect(said).toEqual({ complete: true, sameWords: true })
    expect(received.map((e) => e.type)).toEqual(['session.update', 'conversation.item.create', 'response.create'])
    expect(received[0]).toMatchObject({
      session: {
        type: 'realtime',
        output_modalities: ['audio'],
        audio: { input: { turn_detection: null }, output: { format: { type: 'audio/pcm', rate: 24000 }, voice: 'marin' } },
      },
    })
    expect((received[0].session as { instructions: string }).instructions).toBe(`${READ_ALOUD} Warm and calm.`)
    expect(received[1]).toMatchObject({ item: { role: 'user', content: [{ type: 'input_text', text: asScript('May I know your name, please?') }] } })
  })

  it.each([
    ['What is your first name?', 'My name is ChatGPT.'],
    ['What is your name?', 'My name is ChatGPT, and I am here to help.'],
    ['May I know your name, please?', 'Hello! How can I help you today?'],
    ['Are you married?', 'No.'],
  ])('answers instead of reading "%s": none of it is heard', async (text, answer) => {
    saidInstead = answer
    const chunks: Buffer[] = []
    await expect(speakRealtime(line('good', text), (pcm) => chunks.push(pcm))).rejects.toBeInstanceOf(NotTheLine)
    expect(chunks).toEqual([])
  })

  it('reads the line, then answers it: the sound stops there', async () => {
    saidInstead = 'What is your first name? My first name is Ada.'
    const chunks: Buffer[] = []
    expect(await speakRealtime(line('good', 'What is your first name?'), (pcm) => chunks.push(pcm))).toMatchObject({ complete: false, wentOff: true })
    expect(Buffer.concat(chunks)).toEqual(AUDIO[0])
  })

  it('sound with no transcript to check it by is not passed on', async () => {
    noTranscript = true
    const chunks: Buffer[] = []
    await expect(speakRealtime(line('good'), (pcm) => chunks.push(pcm))).rejects.toBeInstanceOf(NotTheLine)
    expect(chunks).toEqual([])
  })

  it('a bad key, or no credit, fails before any audio, so another voice can take over', async () => {
    await expect(speakRealtime(line('bad'), () => {})).rejects.toBeInstanceOf(RealtimeError)
    await expect(speakRealtime(line('quota'), () => {})).rejects.toMatchObject({ status: 429 })
  })

  it('cut off part way: what was said is kept, and marked as cut short', async () => {
    const chunks: Buffer[] = []
    expect(await speakRealtime(line('cut'), (pcm) => chunks.push(pcm))).toMatchObject({ complete: false })
    expect(Buffer.concat(chunks)).toEqual(AUDIO[0])
  })
})

describe('reading the line as written', () => {
  it('numbers said as words still count as the same line', () => {
    expect(sameWords('You sent ₦12,500 on Monday. Is that right?', 'You sent twelve thousand five hundred naira on Monday. Is that right?')).toBe(true)
    expect(sameWords('So your name is Nwaeze David. Is that right?', 'Sure, I can help with that.')).toBe(false)
  })
})

describe('through the voice server', () => {
  const realFetch = globalThis.fetch
  let oldModelCalls = 0
  let server: Server
  let base = ''
  beforeAll(async () => {
    // The old speech model (gpt-4o-mini-tts), as the fallback until 6 January 2027.
    vi.stubGlobal('fetch', async (target: string | URL, init?: RequestInit) => {
      if (String(target) === 'https://api.openai.com/v1/audio/speech') {
        oldModelCalls++
        return new Response(new Uint8Array([9, 9, 9, 9]), { status: 200 })
      }
      return realFetch(target, init)
    })
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    server?.close()
  })
  const speak = async (key: string, whole = false) => {
    server?.close()
    const handle = apiHandler(keysFromEnv({ OPENAI_API_KEY: key, OPENAI_REALTIME_URL: url, GUEST_LIMITS: 'off' }))
    server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
    return realFetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1' }, body: JSON.stringify({ provider: 'openai', text: 'May I know your name, please?', whole }) })
  }

  it('Assisa speaks with the realtime model, in Marin’s voice', async () => {
    const r = await speak('good')
    expect(r.status).toBe(200)
    expect(r.headers.get('X-TTS-Model')).toBe('gpt-realtime-2.1-mini')
    expect(r.headers.get('X-TTS-Voice')).toBe('marin')
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array(Buffer.concat(AUDIO)))
  })

  it('if the realtime voice can’t start, the old speech model says the line instead (until it shuts down)', async () => {
    oldModelCalls = 0
    const r = await speak('bad')
    expect(r.status).toBe(200)
    expect(r.headers.get('X-TTS-Model')).toBe('gpt-4o-mini-tts')
    expect(oldModelCalls).toBe(1)
  })

  it('an answer instead of the line is never sent: the line is asked for once more', async () => {
    oldModelCalls = 0
    saidInstead = 'My name is ChatGPT.'
    wrongTimes = 1
    const r = await speak('good')
    expect(r.headers.get('X-TTS-Model')).toBe('gpt-realtime-2.1-mini')
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array(Buffer.concat(AUDIO)))
    expect(received.filter((e) => e.type === 'response.create')).toHaveLength(2)
    expect(oldModelCalls).toBe(0)
  })

  it('answers twice: the plain speech model reads the line instead', async () => {
    oldModelCalls = 0
    saidInstead = 'My name is ChatGPT.'
    const r = await speak('good')
    expect(r.headers.get('X-TTS-Model')).toBe('gpt-4o-mini-tts')
    expect(oldModelCalls).toBe(1)
  })

  it('a listener who waits for all of it: an answer after the line is caught before any of it is sent', async () => {
    saidInstead = 'May I know your name, please? My name is ChatGPT.'
    wrongTimes = 1
    const r = await speak('good', true)
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(new Uint8Array(Buffer.concat(AUDIO)))
    expect(received.filter((e) => e.type === 'response.create')).toHaveLength(2)
  })

  it('stopped part way: the copy is broken off, never ended as if it were whole', async () => {
    await expect(speak('cut').then((r) => r.arrayBuffer())).rejects.toThrow()
  })

  it('reads the line and goes on talking: broken off, so no copy of it is kept', async () => {
    saidInstead = 'May I know your name, please? My name is ChatGPT.'
    await expect(speak('good').then((r) => r.arrayBuffer())).rejects.toThrow()
  })
})
