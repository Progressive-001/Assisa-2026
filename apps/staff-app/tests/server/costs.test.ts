// What one "Try the demo" conversation costs: the price table, the sums, how conversations are
// added up, and the dashboard section. OpenAI and Upstash are never called: stand-ins play their
// parts (a local WebSocket server for the realtime voice, a stubbed fetch for the rest), so no
// credit is spent.
import { createServer } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { WebSocketServer } from 'ws'
import {
  costOf,
  costReport,
  memoryCostStore,
  median,
  practiceListening,
  practiceSpeaking,
  practiceUnderstanding,
  SAMPLE,
  upstashCostStore,
  usageFromRealtime,
  usageFromResponses,
  usageFromSpeechAudio,
  usageFromTranscription,
  type CostSummary,
} from '../../server/costs.ts'
import { costSection, usd } from '../../server/costPage.ts'
import { PRICES, PRICES_CHECKED, PRICES_SOURCE, priceOf } from '../../server/prices.ts'
import { OPENAI_REALTIME_MODEL } from '../../server/realtimeSpeech.ts'
import { DEFAULT_UNDERSTAND_MODEL } from '../../server/understand.ts'
import { OPENAI_TTS_MODEL } from '../../server/voiceProfile.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryCounters } from '../../server/counters.ts'
import { demoStats } from '../../server/demoStats.ts'
import { statsPage, viewOf } from '../../server/statsPage.ts'

const close = (a: number | undefined, b: number) => expect(a).toBeCloseTo(b, 10)

describe('the price table', () => {
  it('has a price for every model the demo uses', () => {
    for (const model of ['gpt-transcribe', DEFAULT_UNDERSTAND_MODEL, OPENAI_REALTIME_MODEL, OPENAI_TTS_MODEL]) expect(priceOf(model), model).toBeDefined()
  })

  it('says when it was checked and where the prices come from', () => {
    expect(PRICES_CHECKED).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(Number.isNaN(Date.parse(PRICES_CHECKED))).toBe(false)
    expect(PRICES_SOURCE).toMatch(/^https:\/\/developers\.openai\.com\//)
  })

  it('every rate is a plain positive number', () => {
    for (const [model, price] of Object.entries(PRICES)) {
      for (const [k, v] of Object.entries(price)) if (k !== 'note') expect(typeof v === 'number' && v > 0, `${model} ${k}`).toBe(true)
    }
  })

  it('knows nothing it wasn’t told (no prototype keys)', () => {
    expect(priceOf('toString')).toBeUndefined()
    expect(priceOf('gpt-unknown')).toBeUndefined()
  })
})

describe('the sums', () => {
  it('listening is billed by the minute of audio', () => {
    close(costOf({ model: 'gpt-transcribe', seconds: 60 }), 0.0045)
    close(costOf({ model: 'gpt-transcribe', seconds: 4 }), 0.0003)
  })

  it('understanding: text in (cached input cheaper) and out, per million tokens', () => {
    close(costOf({ model: 'gpt-5.4-mini', textIn: 1_000_000 }), 0.75)
    close(costOf({ model: 'gpt-5.4-mini', textIn: 3000, textCachedIn: 1000, textOut: 200 }), (3000 * 0.75 + 1000 * 0.075 + 200 * 4.5) / 1e6)
  })

  it('speaking: the realtime voice’s text and audio tokens each at their own rate', () => {
    close(costOf({ model: 'gpt-realtime-2.1-mini', textIn: 600, textOut: 10, audioOut: 100 }), (600 * 0.6 + 10 * 2.4 + 100 * 20) / 1e6)
  })

  it('the old speech model is estimated from the audio’s length', () => {
    const u = usageFromSpeechAudio('gpt-4o-mini-tts', 48_000 * 60, 'x'.repeat(40)) // a minute of 24 kHz 16-bit audio
    expect(u).toEqual({ model: 'gpt-4o-mini-tts', seconds: 60, textIn: 10 })
    close(costOf(u), 0.015 + (10 * 0.6) / 1e6)
  })

  it('unknown is never counted as free: no price for the model, or for a kind of token', () => {
    expect(costOf({ model: 'gpt-unknown', textIn: 10 })).toBeUndefined()
    expect(costOf({ model: 'gpt-5.4-mini', audioIn: 10 })).toBeUndefined()
    expect(costOf({ model: 'gpt-5.4-mini', seconds: 3 })).toBeUndefined()
    expect(costOf({ model: 'gpt-5.4-mini' })).toBe(0) // nothing used
  })
})

describe('reading OpenAI’s usage', () => {
  it('listening: OpenAI’s seconds, else the length of the audio sent', () => {
    expect(usageFromTranscription('gpt-transcribe', { type: 'duration', seconds: 3.2 }, 3)).toEqual({ model: 'gpt-transcribe', seconds: 3.2 })
    expect(usageFromTranscription('gpt-transcribe', undefined, 2.5)).toEqual({ model: 'gpt-transcribe', seconds: 2.5 })
    // A per-minute model is priced by the minute even if tokens are reported.
    expect(usageFromTranscription('gpt-transcribe', { type: 'tokens', input_tokens: 50, output_tokens: 9 }, 2)).toEqual({ model: 'gpt-transcribe', seconds: 2 })
    // A model priced by the token (not in the table here) keeps its tokens.
    expect(usageFromTranscription('other-transcribe', { type: 'tokens', input_tokens: 50, input_token_details: { audio_tokens: 40, text_tokens: 10 }, output_tokens: 9 }, 2)).toEqual({
      model: 'other-transcribe',
      audioIn: 40,
      textIn: 10,
      textOut: 9,
    })
  })

  it('understanding: cached tokens are part of the input, priced apart', () => {
    expect(usageFromResponses('gpt-5.4-mini', { input_tokens: 3000, input_tokens_details: { cached_tokens: 1024 }, output_tokens: 180 })).toEqual({ model: 'gpt-5.4-mini', textIn: 1976, textCachedIn: 1024, textOut: 180 })
    expect(usageFromResponses('gpt-5.4-mini', undefined)).toBeUndefined()
  })

  it('speaking: text and audio, in and out, cached apart', () => {
    const usage = {
      total_tokens: 900,
      input_tokens: 700,
      output_tokens: 200,
      input_token_details: { text_tokens: 700, audio_tokens: 0, cached_tokens: 512, cached_tokens_details: { text_tokens: 512, audio_tokens: 0 } },
      output_token_details: { text_tokens: 30, audio_tokens: 170 },
    }
    expect(usageFromRealtime('gpt-realtime-2.1-mini', usage)).toEqual({ model: 'gpt-realtime-2.1-mini', textIn: 188, textCachedIn: 512, audioIn: 0, audioCachedIn: 0, textOut: 30, audioOut: 170 })
    expect(usageFromRealtime('gpt-realtime-2.1-mini', undefined)).toBeUndefined()
  })

  it('practice mode makes up usage of a plausible size', () => {
    const listening = costOf(practiceListening('gpt-transcribe', 4))!
    const understanding = costOf(practiceUnderstanding('gpt-5.4-mini', 12_000))!
    const speaking = costOf(practiceSpeaking('gpt-realtime-2.1-mini', 'May I know your name, please?', 2400))!
    for (const d of [listening, understanding, speaking]) {
      expect(d).toBeGreaterThan(0)
      expect(d).toBeLessThan(0.01) // well under a cent a call
    }
  })
})

describe('adding up conversations', () => {
  const t0 = Date.parse('2026-11-07T10:00:00Z')

  it('each demo’s calls add up to its total; totals and calls per service are kept', async () => {
    const store = memoryCostStore()
    await store.add('demo', false, 'demo-aaaaaaaa', 'listening', 0.0003, t0)
    await store.add('demo', false, 'demo-aaaaaaaa', 'understanding', 0.003, t0 + 1)
    await store.add('demo', false, 'demo-aaaaaaaa', 'speaking', 0.002, t0 + 2)
    await store.add('demo', false, 'demo-aaaaaaaa', 'speaking', 0.002, t0 + 3)
    await store.add('demo', false, 'demo-aaaaaaaa', 'speaking', undefined, t0 + 4) // no usage report
    await store.finished('demo', false, 'demo-aaaaaaaa')
    await store.add('demo', false, 'demo-bbbbbbbb', 'speaking', 0.001, t0 + 5)
    const s = await store.summary('demo', false)
    expect(s.totals).toEqual({ conversations: 2, micro: { listening: 300, understanding: 3000, speaking: 5000 }, calls: { listening: 1, understanding: 1, speaking: 4 }, unpriced: 1 })
    expect(s.recent).toEqual([
      { at: t0 + 5, micro: { listening: 0, understanding: 0, speaking: 1000 }, calls: { listening: 0, understanding: 0, speaking: 1 }, unpriced: 0, done: false },
      { at: t0, micro: { listening: 300, understanding: 3000, speaking: 4000 }, calls: { listening: 1, understanding: 1, speaking: 3 }, unpriced: 1, done: true },
    ])
  })

  it('practice numbers, this machine’s and the live site’s are kept apart', async () => {
    const store = memoryCostStore()
    await store.add('demo', true, 'demo-aaaaaaaa', 'speaking', 0.002, t0)
    await store.add('demo-local', false, 'demo-aaaaaaaa', 'speaking', 0.002, t0)
    expect((await store.summary('demo', false)).totals.conversations).toBe(0)
    expect((await store.summary('demo', true)).totals.conversations).toBe(1)
    expect((await store.summary('demo-local', false)).totals.conversations).toBe(1)
  })

  it('keeps only the latest conversations for the average, median and highest', async () => {
    const store = memoryCostStore()
    for (let i = 0; i < SAMPLE + 5; i++) await store.add('demo', false, `demo-${String(i).padStart(8, '0')}`, 'speaking', 0.001, t0 + i)
    const s = await store.summary('demo', false)
    expect(s.recent).toHaveLength(SAMPLE)
    expect(s.recent[0].at).toBe(t0 + SAMPLE + 4)
    expect(s.totals.conversations).toBe(SAMPLE + 5) // the totals keep counting
  })

  it('accepts only a demo’s random id, never anything else', async () => {
    const store = memoryCostStore()
    await store.add('demo', false, 'ada@example.com', 'speaking', 0.002, t0)
    await store.add('demo', false, 'short', 'speaking', 0.002, t0)
    expect((await store.summary('demo', false)).totals.conversations).toBe(0)
  })

  it('the median of an even and an odd number of conversations', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBe(0)
  })
})

const conv = (l: number, u: number, s: number, done: boolean, at = 0, calls = { listening: 5, understanding: 10, speaking: 30 }) => ({
  at,
  micro: { listening: l, understanding: u, speaking: s },
  calls,
  unpriced: 0,
  done,
})

describe('the report', () => {
  const summary: CostSummary = {
    practice: false,
    totals: { conversations: 4, micro: { listening: 4000, understanding: 90000, speaking: 200000 }, calls: { listening: 20, understanding: 40, speaking: 100 }, unpriced: 2 },
    recent: [conv(1000, 30000, 60000, true, 4), conv(1000, 20000, 40000, true, 3), conv(1000, 40000, 100000, true, 2), conv(1000, 0, 0, false, 1)],
  }

  it('average, median and highest are of full demos; the split adds up to the average', () => {
    const r = costReport(summary, 500)
    expect(r.basis).toBe('full')
    expect(r).toMatchObject({ measured: 3, full: 3, early: 1 })
    close(r.average, (0.091 + 0.061 + 0.141) / 3)
    close(r.median, 0.091)
    close(r.highest, 0.141)
    close(r.split.listening + r.split.understanding + r.split.speaking, r.average)
    close(r.earlyAverage, 0.001)
    expect(r.unpriced).toBe(2)
  })

  it('the most today’s cap could cost: every capped call priced like the costliest kind', () => {
    const r = costReport(summary, 500)
    expect(r.cap.costliest).toBe('understanding') // $0.09 / 40 calls = $0.00225 a call
    close(r.cap.most, 500 * (0.09 / 40))
    close(r.cap.asMeasured, (500 * 0.294) / 160)
    expect(r.cap.demosPerDay).toBe(11) // 500 calls / 45 calls a demo
    expect(costReport(summary, undefined).cap).toMatchObject({ limit: undefined, most: undefined })
  })

  it('without a full demo yet, it is of every conversation, and says so', () => {
    const r = costReport({ ...summary, recent: [conv(1000, 0, 2000, false)] }, 500)
    expect(r.basis).toBe('all')
    close(r.average, 0.003)
    expect(costSection(r)).toMatch(/No full demo yet: of every conversation so far \(1\)/)
  })

  it('nothing measured yet', () => {
    const r = costReport({ practice: false, totals: { conversations: 0, micro: { listening: 0, understanding: 0, speaking: 0 }, calls: { listening: 0, understanding: 0, speaking: 0 }, unpriced: 0 }, recent: [] }, 500)
    expect(r.basis).toBe('none')
    expect(costSection(r)).toMatch(/No conversations measured yet/)
  })

  it('the section: the numbers, the split, the cap, and an honest label', () => {
    const html = costSection(costReport(summary, 500))
    expect(html).toMatch(/<h2>Cost per conversation<\/h2>/)
    expect(html).toMatch(/class="tile-l">Average<\/span><b class="tile-v">\$0\.098<\/b>/)
    expect(html).toMatch(/class="tile-l">Median<\/span><b class="tile-v">\$0\.091<\/b>/)
    expect(html).toMatch(/class="tile-l">Highest<\/span><b class="tile-v">\$0\.141<\/b>/)
    expect(html).toMatch(/Listening[\s\S]*Understanding[\s\S]*Speaking/)
    expect(html).toMatch(/Of the last 3 full demos \(reached Done\)/)
    expect(html).toMatch(/The cap is 500 paid calls a day/)
    expect(html).toMatch(/Estimated from OpenAI’s usage numbers and published prices, checked 7 November 2026/)
    expect(html).toMatch(/2 calls had no usage report/)
    expect(html).toMatch(/aria-label="Cost of the latest conversations"/)
    expect(html).not.toMatch(/Practice data/)
    expect(html).not.toMatch(/\bAI\b/)
    expect(costSection(costReport({ ...summary, practice: true }, 500))).toMatch(/<b>Practice data\.<\/b>/)
    expect(costSection(costReport(summary, undefined))).toMatch(/Guest caps are off/)
  })

  it('dollars, with the decimals a small amount needs', () => {
    expect(usd(0)).toBe('$0')
    expect(usd(0.00213)).toBe('$0.0021')
    expect(usd(0.0912)).toBe('$0.091')
    expect(usd(12.4)).toBe('$12.40')
  })
})

describe('in Upstash: only numbers and the demo’s random id', () => {
  const realFetch = globalThis.fetch
  let sent: string[][][] = []
  beforeAll(() => {
    vi.stubGlobal('fetch', async (_url: string | URL, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body)) as string[][]
      sent.push(commands)
      return new Response(JSON.stringify(commands.map((c) => ({ result: c[0] === 'HINCRBY' ? 1 : c[0] === 'ZRANGE' || c[0] === 'HGETALL' ? [] : 'OK' }))), { status: 200 })
    })
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    globalThis.fetch = realFetch
  })
  afterEach(() => {
    sent = []
  })

  it('a call adds its millionths of a dollar and its count; the first one counts the conversation', async () => {
    const store = upstashCostStore('https://stand-in.upstash.example', 'token')
    await store.add('demo', false, 'demo-aaaaaaaa', 'speaking', 0.00215, 1000)
    const all = sent.flat()
    expect(all).toContainEqual(['HINCRBY', 'assisa:demo:cost:demo:demo-aaaaaaaa', 'speaking', '2150'])
    expect(all).toContainEqual(['HINCRBY', 'assisa:demo:cost:all', 'n:speaking', '1'])
    expect(all).toContainEqual(['ZADD', 'assisa:demo:cost:recent', 'NX', '1000', 'demo-aaaaaaaa'])
    expect(all).toContainEqual(['HINCRBY', 'assisa:demo:cost:all', 'conversations', '1'])
    // Nothing but keys, numbers and the random id.
    for (const command of all) for (const part of command.slice(1)) expect(part).toMatch(/^(assisa:demo:cost(:[a-z]+(:demo-aaaaaaaa)?)?|[a-z:]+|-?\d+|NX|demo-aaaaaaaa)$/)
  })
})

// The whole path through the voice server: a guest's demo, its paid calls, then the dashboard.
describe('through the voice server', () => {
  const outside = { 'X-Forwarded-For': '203.0.113.9' }
  const wav = (seconds: number) => {
    const pcm = Buffer.alloc(32000 * seconds)
    const head = Buffer.alloc(44)
    head.write('RIFF', 0)
    head.write('WAVE', 8)
    return Buffer.concat([head, pcm])
  }
  const context = { phase: 'name', assistant: ['May I know your name?'], known: {}, story: '', fields: [{ key: 'customerName', label: 'Name', kind: 'text', required: true }] }
  const serve = async (env: Record<string, string>) => {
    const handle = apiHandler(keysFromEnv({ STATS_KEY: 'owner-key', ...env }))
    const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    return { server, base: `http://127.0.0.1:${(server.address() as { port: number }).port}` }
  }
  const demoCalls = async (base: string, send: typeof fetch, demo: string) => {
    const guest = { ...outside, 'X-Assisa-Guest': '1', 'X-Assisa-Demo': demo }
    expect((await send(`${base}/api/stt?expect=name`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...guest }, body: wav(3) })).status).toBe(200)
    expect((await send(`${base}/api/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...guest }, body: JSON.stringify({ context, text: 'My name is Ada Obi' }) })).status).toBe(200)
    const spoke = await send(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...guest }, body: JSON.stringify({ provider: 'openai', text: 'Thank you, Ada. May I have your phone number?' }) })
    expect(spoke.status).toBe(200)
    await spoke.arrayBuffer()
    await send(`${base}/api/demo/step`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside }, body: JSON.stringify({ demo, step: 'done' }) })
  }
  type Costs = { costs: { practice: boolean; measured: number; full: number; split: Record<string, number>; unpriced: number; allTime: { conversations: number } } }
  const stats = async (base: string, send: typeof fetch) => (await (await send(`${base}/api/demo/stats?key=owner-key`, { headers: outside })).json()) as Costs & Record<string, unknown>

  beforeAll(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })
  afterAll(() => {
    vi.restoreAllMocks()
  })

  it('practice mode: the stand-ins report made-up usage, and the dashboard says it is practice data', async () => {
    const { server, base } = await serve({ VOICE_MOCK: '1' })
    try {
      await demoCalls(base, fetch, 'demo-practice1')
      const json = await stats(base, fetch)
      expect(json.costs).toMatchObject({ practice: true, measured: 1, full: 1, unpriced: 0 })
      for (const s of ['listening', 'understanding', 'speaking']) expect(json.costs.split[s]).toBeGreaterThan(0)
      // Nothing said in the demo is kept with the costs.
      expect(JSON.stringify(json.costs)).not.toMatch(/Ada|Obi|phone number/)
      const page = await (await fetch(`${base}/api/demo/stats?key=owner-key&static=1`, { headers: { ...outside, Accept: 'text/html' } })).text()
      expect(page).toMatch(/Cost per conversation/)
      expect(page).toMatch(/<b>Practice data\.<\/b>/)
      expect(page).toMatch(/href="#costs"/)
    } finally {
      server.close()
    }
  })

  it('the staff console’s calls, and a guest without a demo id, aren’t counted', async () => {
    const { server, base } = await serve({ VOICE_MOCK: '1' })
    try {
      await fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })
      await fetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, 'X-Assisa-Guest': '1' }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })
      expect((await stats(base, fetch)).costs.allTime.conversations).toBe(0)
    } finally {
      server.close()
    }
  })

  it('with OpenAI (played by stand-ins): each response’s own usage is priced', async () => {
    // The realtime voice: a local WebSocket server that answers with audio and a usage report.
    const fake = new WebSocketServer({ port: 0 })
    await new Promise<void>((done) => fake.on('listening', done))
    fake.on('connection', (socket) => {
      const reply = (event: object) => socket.send(JSON.stringify(event))
      reply({ type: 'session.created' })
      socket.on('message', (data) => {
        const event = JSON.parse(String(data)) as { type: string; item?: { content: { text: string }[] } }
        if (event.type === 'session.update') reply({ type: 'session.updated' })
        // It says the line it was given: sound without its words is never passed on.
        if (event.type === 'conversation.item.create') reply({ type: 'response.output_audio_transcript.delta', delta: /<line>(.*)<\/line>/s.exec(event.item?.content[0]?.text ?? '')?.[1] ?? '' })
        if (event.type === 'response.create') {
          reply({ type: 'response.output_audio.delta', delta: Buffer.from([1, 2, 3, 4]).toString('base64') })
          reply({ type: 'response.done', response: { status: 'completed', usage: { input_tokens: 600, output_tokens: 100, input_token_details: { text_tokens: 600, audio_tokens: 0 }, output_token_details: { text_tokens: 0, audio_tokens: 100 } } } })
        }
      })
    })
    // Listening and understanding: a stubbed fetch answers in OpenAI's shape.
    const realFetch = globalThis.fetch
    const stand = vi.fn(async (target: string | URL, init?: RequestInit) => {
      const url = String(target)
      if (url === 'https://api.openai.com/v1/audio/transcriptions') return Response.json({ text: 'My name is Ada Obi', usage: { type: 'duration', seconds: 60 } })
      if (url === 'https://api.openai.com/v1/responses') return Response.json({ output_text: 'null', usage: { input_tokens: 1_000_000, output_tokens: 0 } })
      if (url.startsWith('https://api.openai.com')) throw new Error(`unexpected call to ${url}`)
      return realFetch(target, init)
    })
    vi.stubGlobal('fetch', stand)
    const { server, base } = await serve({ OPENAI_API_KEY: 'stand-in', OPENAI_REALTIME_URL: `ws://127.0.0.1:${(fake.address() as { port: number }).port}` })
    try {
      await demoCalls(base, realFetch, 'demo-openai01')
      const json = await stats(base, realFetch)
      expect(json.costs).toMatchObject({ practice: false, measured: 1, full: 1 })
      close(json.costs.split.listening, 0.0045) // a minute at $0.0045
      close(json.costs.split.understanding, 0.75) // a million tokens in at $0.75
      close(json.costs.split.speaking, (600 * 0.6 + 100 * 20) / 1e6)
    } finally {
      vi.unstubAllGlobals()
      server.close()
      fake.close()
    }
  })
})

describe('the dashboard page', () => {
  it('has the section, and its place in the sidebar', async () => {
    const t0 = Date.parse('2026-11-07T10:00:00Z')
    const store = memoryCostStore()
    await store.add('demo', false, 'demo-aaaaaaaa', 'speaking', 0.002, t0)
    const page = statsPage(await demoStats(memoryCounters(), 'demo', t0, 28), [], viewOf(new URLSearchParams(''), 'demo'), 'n', t0, costReport(await store.summary('demo', false), 500))
    expect(page).toMatch(/id="costs"/)
    expect(page).toMatch(/<a href="#costs">.*Cost<\/a>/)
    expect(page).toMatch(/--cs-speaking: #199e70;/) // its styles, one property per line
  })
})
