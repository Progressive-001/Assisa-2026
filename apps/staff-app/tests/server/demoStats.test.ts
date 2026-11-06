import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryCounters, type Counters } from '../../server/counters.ts'
import { demoStats, noteFeedback, noteStep, statsPage } from '../../server/demoStats.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

// "Try the demo" usage: how many people, how far their demos get, what the feedback says.
// Counts only, no content; kept in the shared counters so restarts don't lose them.
describe('demo usage counts', () => {
  let counters: Counters
  beforeEach(() => {
    counters = memoryCounters()
  })
  const t0 = Date.parse('2026-11-04T10:00:00Z')
  const DAY = 24 * 60 * 60 * 1000

  it('counts each demo once per step, and each person once', async () => {
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'hello', '10.0.0.1', t0)
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'hello', '10.0.0.1', t0) // the same demo again
    await noteStep(counters, 'demo', 'demo-bbbbbbbb', 'hello', '10.0.0.1', t0) // the same person, a second demo
    await noteStep(counters, 'demo', 'demo-cccccccc', 'hello', '10.0.0.2', t0)
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'explain', '10.0.0.1', t0)
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'done', '10.0.0.1', t0)
    const s = await demoStats(counters, 'demo', t0)
    expect(s.days[0]).toEqual({ date: '2026-11-04', people: 2, started: 3, explained: 1, checked: 0, finished: 1, feedback: 0 })
    expect(s.allTime).toMatchObject({ people: 2, started: 3, explained: 1, finished: 1 })
  })

  it('keeps each day, and the all-time totals, across days', async () => {
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'hello', '10.0.0.1', t0)
    await noteStep(counters, 'demo', 'demo-bbbbbbbb', 'hello', '10.0.0.1', t0 + DAY) // the same person, next day
    await noteStep(counters, 'demo', 'demo-cccccccc', 'hello', '10.0.0.3', t0 + DAY)
    const s = await demoStats(counters, 'demo', t0 + DAY)
    expect(s.days.slice(0, 2).map((d) => [d.date, d.people, d.started])).toEqual([['2026-11-05', 2, 2], ['2026-11-04', 1, 1]])
    expect(s.allTime).toMatchObject({ people: 2, started: 3 }) // 2 different people ever
    expect(s.days).toHaveLength(14)
  })

  it('counts the feedback answers (never what they wrote)', async () => {
    await noteFeedback(counters, 'demo', { worked: 'yes', helps: 'yes' }, t0)
    await noteFeedback(counters, 'demo', { worked: 'partly' }, t0)
    const s = await demoStats(counters, 'demo', t0)
    expect(s.allTime.feedback).toBe(2)
    expect(s.allTime.worked).toEqual({ yes: 1, partly: 1, no: 0 })
    expect(s.allTime.helps).toEqual({ yes: 1, maybe: 0, no: 0 })
    expect(s.days[0].feedback).toBe(2)
  })

  it('keeps this machine’s tries apart from the live site’s', async () => {
    await noteStep(counters, 'demo-local', 'demo-aaaaaaaa', 'hello', '127.0.0.1', t0)
    expect((await demoStats(counters, 'demo', t0)).allTime.started).toBe(0)
    expect((await demoStats(counters, 'demo-local', t0)).allTime.started).toBe(1)
  })

  it('accepts only known steps and plain random ids (nothing personal)', async () => {
    expect(await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'paid', '10.0.0.1', t0)).toBe(false)
    expect(await noteStep(counters, 'demo', 'ada@example.com', 'hello', '10.0.0.1', t0)).toBe(false)
    expect(await noteStep(counters, 'demo', 'short', 'hello', '10.0.0.1', t0)).toBe(false)
    expect(await noteStep(counters, 'demo', 42, 'hello', '10.0.0.1', t0)).toBe(false)
    expect((await demoStats(counters, 'demo', t0)).allTime.started).toBe(0)
  })

  it('the page shows the numbers', async () => {
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'hello', '10.0.0.1', t0)
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'done', '10.0.0.1', t0)
    const page = statsPage(await demoStats(counters, 'demo', t0))
    expect(page).toMatch(/<title>Assisa demo: usage<\/title>/)
    expect(page).toMatch(/<b>1<\/b><span>People<\/span>/)
    expect(page).toMatch(/Finished the form<\/span><small>100% of demos/)
    expect(page).toMatch(/<td>2026-11-04<\/td><td>1<\/td><td>1<\/td>/)
  })
})

describe('the endpoints', () => {
  let server: Server
  let base = ''
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', STATS_KEY: 'owner-key' }))
    server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    const address = server.address()
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  })
  afterAll(() => {
    server.close()
    vi.restoreAllMocks()
  })
  const outside = { 'X-Forwarded-For': '203.0.113.9' }
  const step = (demo: string, s: string) =>
    fetch(`${base}/api/demo/step`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside }, body: JSON.stringify({ demo, step: s }) })

  it('a demo from the internet is counted, and the owner reads it as JSON or as a page', async () => {
    expect((await step('demo-endpoint1', 'hello')).status).toBe(200)
    expect((await step('demo-endpoint1', 'nope')).status).toBe(400)
    const json = (await (await fetch(`${base}/api/demo/stats?key=owner-key`, { headers: outside })).json()) as { space: string; allTime: { people: number; started: number } }
    expect(json).toMatchObject({ space: 'demo', allTime: { people: 1, started: 1 } })
    const page = await fetch(`${base}/api/demo/stats?key=owner-key`, { headers: { ...outside, Accept: 'text/html' } })
    expect(page.headers.get('content-type')).toMatch(/text\/html/)
    expect(await page.text()).toMatch(/Who used the demo/)
  })

  it('on this machine, the counts are this machine’s own; ?live=1 shows the live site’s', async () => {
    const local = (await (await fetch(`${base}/api/demo/stats`)).json()) as { space: string }
    expect(local.space).toBe('demo-local')
    const live = (await (await fetch(`${base}/api/demo/stats?live=1`)).json()) as { space: string; allTime: { started: number } }
    expect(live).toMatchObject({ space: 'demo', allTime: { started: 1 } })
  })
})
