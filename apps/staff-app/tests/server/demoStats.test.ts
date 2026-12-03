import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { memoryCounters, type Counters } from '../../server/counters.ts'
import { demoStats, noteFeedback, noteStep } from '../../server/demoStats.ts'
import { memoryFeedbackStore } from '../../server/feedbackStore.ts'
import { feedbackCsv, statsPage, viewOf } from '../../server/statsPage.ts'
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

  it('days roll over at midnight in Lagos', async () => {
    await noteStep(counters, 'demo', 'demo-latenight', 'hello', '10.0.0.1', Date.parse('2026-11-04T23:30:00Z')) // 00:30 on 5 Nov in Lagos
    expect((await demoStats(counters, 'demo', Date.parse('2026-11-05T09:00:00Z'))).days[0]).toMatchObject({ date: '2026-11-05', started: 1 })
  })
})

const sample = (worked: 'yes' | 'partly' | 'no', note: string, extra = {}) => ({
  worked,
  note,
  email: '',
  demo: { ended: 'finished' as const, details: 7, messages: 9, seconds: 192, situation: 'My transfer didn’t arrive', device: 'phone' as const },
  ...extra,
})

describe('the dashboard', () => {
  const t0 = Date.parse('2026-11-04T10:00:00Z')
  const view = viewOf(new URLSearchParams('key=k1'), 'demo')

  it('shows the numbers, the charts and what people wrote', async () => {
    const counters = memoryCounters()
    const store = memoryFeedbackStore()
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'hello', '10.0.0.1', t0)
    await noteStep(counters, 'demo', 'demo-aaaaaaaa', 'done', '10.0.0.1', t0)
    await noteFeedback(counters, 'demo', { worked: 'partly', helps: 'yes' }, t0)
    await store.add('demo', sample('partly', 'It asked my name twice.', { helps: 'yes', who: 'bank-staff', email: 'ada@example.com' }), t0)
    const page = statsPage(await demoStats(counters, 'demo', t0, 28), await store.list('demo', 500, t0), view, 'n0nce', t0)
    expect(page).toMatch(/<title>Demo insights · Assisa<\/title>/)
    expect(page).toMatch(/<span class="tile-l">People<\/span><b class="tile-v">1<\/b>/)
    expect(page).toMatch(/<span class="tile-l">Finished the form<\/span><b class="tile-v">100%<\/b>/)
    expect(page).toMatch(/class="delta up" title="vs previous 14 days">.*\+1/) // nobody the 14 days before
    expect(page).toMatch(/aria-label="People per day"/)
    expect(page).toMatch(/Finished the form<\/b><small>Confirmed it was right/) // the journey
    expect(page).toMatch(/Net −?\+?\d+/) // the answers, centred on the middle one
    expect(page).toMatch(/It asked my name twice\./)
    expect(page).toMatch(/Worked: Partly[\s\S]*Would help: Yes/)
    expect(page).toMatch(/Works at a bank/)
    expect(page).toMatch(/href="mailto:ada@example\.com\?subject=Your%20feedback%20on%20the%20Assisa%20demo"/)
    // Links keep the key, so the filters and the export work on the live site.
    expect(page).toMatch(/href="\/api\/demo\/feedback\.csv\?key=k1&amp;days=14"/)
    expect(page).toMatch(/href="\/api\/demo\/stats\?key=k1&amp;worked=no#inbox"/)
    expect(page).toMatch(/<script nonce="n0nce">/)
  })

  it('what people wrote can never become part of the page', () => {
    const page = statsPage(
      { space: 'demo', allTime: { people: 0, started: 0, explained: 0, checked: 0, finished: 0, feedback: 0, worked: { yes: 0, partly: 0, no: 0 }, helps: { yes: 0, maybe: 0, no: 0 } }, days: [] },
      [{ ...sample('no', '<script>alert(1)</script> & "quotes"', { email: 'a"onmouseover="x@example.com' }), id: 'x', at: t0 }],
      view,
      'n0nce',
      t0,
    )
    expect(page).not.toMatch(/<script>/)
    expect(page).toMatch(/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;quotes&quot;/)
    expect(page).not.toMatch(/a"onmouseover/)
    // The hover script puts its text in with textContent, never as markup.
    expect(page).toMatch(/textContent=s\[0\]/)
    expect(page).not.toMatch(/innerHTML/)
  })

  it('the period, and the inbox filters', async () => {
    const store = memoryFeedbackStore()
    await store.add('demo', sample('yes', 'Loved it'), t0)
    await store.add('demo', sample('no', 'Did not hear me'), t0 + 1)
    await store.add('demo', sample('no', 'Long ago'), t0 - 20 * 86_400_000)
    const stats = await demoStats(memoryCounters(), 'demo', t0, 28)
    const onlyNo = statsPage(stats, await store.list('demo', 500, t0 + 2), viewOf(new URLSearchParams('worked=no'), 'demo'), 'n', t0 + 2)
    expect(onlyNo).toMatch(/Did not hear me/)
    expect(onlyNo).not.toMatch(/Loved it/)
    expect(onlyNo).not.toMatch(/Long ago/) // before the last 14 days
    const withEmail = statsPage(stats, await store.list('demo', 500, t0 + 2), viewOf(new URLSearchParams('only=email'), 'demo'), 'n', t0 + 2)
    expect(withEmail).toMatch(/No feedback here yet/)
  })

  it('on this machine it can switch to the live site’s counts; on the live site it can’t', () => {
    const empty = { space: 'demo-local' as const, allTime: { people: 0, started: 0, explained: 0, checked: 0, finished: 0, feedback: 0, worked: { yes: 0, partly: 0, no: 0 }, helps: { yes: 0, maybe: 0, no: 0 } }, days: [] }
    expect(statsPage(empty, [], viewOf(new URLSearchParams(''), 'demo-local', true), 'n', t0)).toMatch(/href="\/api\/demo\/stats\?live=1">Live site/)
    expect(statsPage({ ...empty, space: 'demo' }, [], viewOf(new URLSearchParams('key=k'), 'demo', false), 'n', t0)).not.toMatch(/live=1/)
  })

  it('the spreadsheet: one row each, quoted, and nothing a spreadsheet would run', () => {
    const csv = feedbackCsv([{ ...sample('partly', '=HYPERLINK("http://evil")', { helps: 'maybe', email: 'ada@example.com' }), id: 'x', at: t0 }])
    const [head, row] = csv.replace(/^\uFEFF/, '').trim().split('\r\n')
    expect(head).toMatch(/^"Date \(Lagos\)","Worked","Would help","Who","What they wrote","Email"/)
    expect(row).toMatch(/"Partly","Maybe","","'=HYPERLINK\(""http:\/\/evil""\)","ada@example.com","Finished the form","7","9","3:12","My transfer didn’t arrive","phone"/)
    expect(csv.startsWith('\uFEFF')).toBe(true)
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
    const policy = page.headers.get('content-security-policy') ?? ''
    expect(policy).toMatch(/default-src 'none'/)
    const nonce = policy.match(/'nonce-([^']+)'/)?.[1]
    const html = await page.text()
    expect(html).toMatch(/Demo insights/)
    expect(html).toContain(`<script nonce="${nonce}">`) // only the page's own script may run
  })

  it('feedback is kept and shown (practice mode: not emailed), and downloads as a spreadsheet', async () => {
    const r = await fetch(`${base}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...outside },
      body: JSON.stringify({ worked: 'no', note: 'It stopped hearing me', demo: { ended: 'time' }, took: 5000 }),
    })
    expect(r.status).toBe(200)
    const json = (await (await fetch(`${base}/api/demo/stats?key=owner-key`, { headers: outside })).json()) as { feedback: { note: string }[]; allTime: { feedback: number } }
    expect(json.feedback.map((f) => f.note)).toContain('It stopped hearing me')
    expect(json.allTime.feedback).toBe(1)
    const csv = await fetch(`${base}/api/demo/feedback.csv?key=owner-key`, { headers: outside })
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/)
    expect(csv.headers.get('content-disposition')).toMatch(/attachment; filename="assisa-demo-feedback-/)
    expect(await csv.text()).toMatch(/It stopped hearing me/)
  })

  it('in the browser it opens at once with a skeleton of each section, then loads them in order', async () => {
    const page = await fetch(`${base}/api/demo/stats?key=owner-key`, { headers: { ...outside, Accept: 'text/html' } })
    const html = await page.text()
    // The six sections, in the order they appear, each a skeleton until its numbers arrive.
    expect([...html.matchAll(/data-part="(\w+)" aria-busy="true"/g)].map((m) => m[1])).toEqual(['tiles', 'charts', 'feedback', 'costs', 'forms', 'inbox'])
    expect(html).toMatch(/class="sk sk-col"/) // the chart's skeleton is columns, like the chart
    expect(html).toMatch(/Open it without scripts/)
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,') // its tab icon, built in
    expect(page.headers.get('content-security-policy')).toMatch(/connect-src 'self'/) // it may ask only this server
    // What it asks for: the six sections and the small texts, drawn on the server.
    const parts = (await (await fetch(`${base}/api/demo/stats?key=owner-key&parts=1`, { headers: { ...outside, Accept: 'application/json' } })).json()) as {
      slots: Record<string, string>
      parts: Record<string, string>
    }
    expect(Object.keys(parts.parts)).toEqual(['tiles', 'charts', 'feedback', 'costs', 'forms', 'inbox'])
    expect(parts.parts.tiles).toMatch(/class="tile-l">People</)
    expect(parts.parts.inbox).toMatch(/id="inbox"/)
    expect(parts.slots.updated).toMatch(/^Last 14 days · updated/)
    // Without scripts: the whole page, drawn on the server.
    const whole = await (await fetch(`${base}/api/demo/stats?key=owner-key&static=1`, { headers: { ...outside, Accept: 'text/html' } })).text()
    expect(whole).not.toMatch(/data-part=/)
    expect(whole).toMatch(/class="tile-l">People</)
  })

  it('without the key, neither the page nor the spreadsheet is there', async () => {
    // A wrong key is told so (a clear 401); no key at all is told nothing.
    expect((await fetch(`${base}/api/demo/stats?key=wrong`, { headers: outside })).status).toBe(401)
    expect((await fetch(`${base}/api/demo/stats`, { headers: outside })).status).toBe(404)
    expect((await fetch(`${base}/api/demo/feedback.csv`, { headers: outside })).status).toBe(404)
  })

  it('on this machine, the counts are this machine’s own; ?live=1 shows the live site’s', async () => {
    const local = (await (await fetch(`${base}/api/demo/stats`)).json()) as { space: string }
    expect(local.space).toBe('demo-local')
    const live = (await (await fetch(`${base}/api/demo/stats?live=1`)).json()) as { space: string; allTime: { started: number } }
    expect(live).toMatchObject({ space: 'demo', allTime: { started: 1 } })
  })
})
