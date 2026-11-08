// What reading uploaded forms uses, on the demo dashboard: how many forms, their pages and what was
// found on each, and the tokens and dollars. Practice mode only; nothing paid is called.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore } from '../../server/formStore.ts'
import { formUsageReport, memoryFormUsage, type FormReading } from '../../server/formUsage.ts'
import { formsSection } from '../../server/formUsagePage.ts'

const realFetch = globalThis.fetch
let server: Server
let base = ''
const usage = memoryFormUsage()

beforeAll(async () => {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), formStore: memoryFormStore(), formUsage: usage })
  server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => (String(url).startsWith(base) ? realFetch(url, init) : Promise.reject(new Error('No calls outside the test'))))
})
afterAll(() => {
  vi.unstubAllGlobals()
  server.close()
})

const pdf = Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n${'%'.repeat(120)}`, 'latin1')

const reading = (more: Partial<FormReading>): FormReading => ({ at: Date.now(), ok: true, name: 'Debit Card Application Form', by: 'T. Bello', pages: 2, model: 'gpt-5.4-mini', textIn: 9000, cachedIn: 1000, textOut: 7000, dollars: 0.04, seconds: 31, practice: false, questions: 24, perPage: [20, 4], ...more })

describe('each upload is counted', () => {
  it('a practice upload: counted apart, with what was found on each page, nothing spent', async () => {
    const res = await fetch(`${base}/api/forms/read`, { method: 'POST', headers: { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' }, body: JSON.stringify({ files: [{ name: 'account-opening.pdf', type: 'application/pdf', data: pdf.toString('base64') }] }) })
    expect(res.status).toBe(201)
    const { recent, totals } = await usage.summary('demo-local')
    expect(recent).toHaveLength(1)
    expect(recent[0]).toMatchObject({ ok: true, practice: true, pages: 2 })
    expect(recent[0].perPage).toHaveLength(2)
    expect(recent[0].questions).toBeGreaterThan(0)
    expect(totals.readings).toBe(0) // practice spends nothing
  })
})

describe('the dashboard', () => {
  it('adds up this period: forms, pages, tokens and dollars; a failed reading is counted, with its cost', () => {
    const now = Date.now()
    const report = formUsageReport(
      {
        recent: [
          reading({}),
          reading({ ok: false, why: 'Cut short: too long to finish', questions: undefined, perPage: undefined, textOut: 24000, dollars: 0.1 }),
          reading({ practice: true, dollars: undefined }),
          reading({ at: now - 40 * 86_400_000 }),
        ],
        totals: { readings: 3, ok: 2, pages: 4, tokens: 51000, micro: 140000 },
      },
      14,
      now,
    )
    expect(report.period).toMatchObject({ readings: 2, ok: 1, failed: 1, pages: 2, textIn: 18000, cachedIn: 2000, textOut: 31000 })
    expect(report.period.dollars).toBeCloseTo(0.14)
    expect(report.period.perForm).toBeCloseTo(0.14) // everything spent, over the forms that came of it
    expect(report.practice).toBe(1)
    expect(report.allTime.dollars).toBeCloseTo(0.14)
  })

  it('shows each upload with its pages and what was found on each; a page with nothing is flagged', () => {
    const html = formsSection(formUsageReport({ recent: [reading({ perPage: [20, 0], name: '<b>Debit</b> form' })], totals: { readings: 1, ok: 1, pages: 2, tokens: 17000, micro: 40000 } }, 14))
    expect(html).toContain('id="forms"')
    expect(html).toContain('Forms uploaded')
    expect(html).toContain('p1 20')
    expect(html).toContain('Nothing found on page 2')
    expect(html).toContain('&lt;b&gt;Debit&lt;/b&gt; form') // escaped, never run
    expect(html).not.toContain('<b>Debit</b>')
  })

  it('the page has a Forms section, in the menu and in order', async () => {
    const res = await fetch(`${base}/api/demo/stats?static=1`, { headers: { Accept: 'text/html' } })
    const html = await res.text()
    expect(html).toContain('href="#forms"')
    expect(html).toContain('id="forms"')
  })
})
