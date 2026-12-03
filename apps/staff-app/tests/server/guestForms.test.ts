// A visitor's own form in "Try the demo": they upload a blank form, Assisa reads it, and they fill it
// in by talking. What matters here is not that reading works (forms.test.ts covers that) but that a
// public upload box is safe: one read a visitor a day, a day's cap for everyone, only their own form
// served back, and never mixed into the institution's forms. Practice mode only: nothing paid.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore } from '../../server/formStore.ts'
import { blankReading, resetGuestForms } from '../../server/guestForms.ts'
import { memoryCounters } from '../../server/counters.ts'

const realFetch = globalThis.fetch
let base = ''
const outside: string[] = []
const servers: Server[] = []

/** A demo server of its own, with its own counts: each test is a fresh day for a fresh visitor. */
async function start(dailyLimit = 25) {
  const handle = apiHandler({
    ...keysFromEnv({ VOICE_MOCK: '1' }),
    requestStore: memoryRequestStore(),
    formStore: memoryFormStore(),
    counters: memoryCounters(),
    guestDailyLimit: dailyLimit,
  })
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  servers.push(server)
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  return base
}

beforeAll(() => {
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith(base)) return realFetch(url, init)
    outside.push(String(url))
    return Promise.reject(new Error('No calls outside the test'))
  })
})
afterAll(() => {
  vi.unstubAllGlobals()
  for (const s of servers) s.close()
  expect(outside).toEqual([])
})
afterEach(() => {
  resetGuestForms()
})

const pdf = () => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n${'%'.repeat(120)}`, 'latin1')
const file = (name: string, type: string, data: Buffer) => ({ name, type, data: data.toString('base64') })
const body = () => JSON.stringify({ files: [file('my-form.pdf', 'application/pdf', pdf())] })

/** A visitor, by their forwarded address. */
const post = (ip: string, payload = body(), path = '/api/demo/form/read') =>
  fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': ip, 'Content-Type': 'application/json' },
    body: payload,
  })
const get = (ip: string, path: string) => fetch(`${base}${path}`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': ip } })

describe('a visitor’s own form', () => {
  it('is read, and comes back with its questions and what was left out', async () => {
    await start()
    const res = await post('10.0.0.1')
    expect(res.status).toBe(201)
    const got = (await res.json()) as { form: { id: string; fields: unknown[] }; left: unknown[] }
    expect(got.form.fields.length).toBeGreaterThan(0)
    expect(Array.isArray(got.left)).toBe(true)
    // The owner code is never handed to the browser.
    expect(JSON.stringify(got)).not.toContain('owner')
  })

  it('comes with the blank reading and the page sizes, so the browser can place each answer', async () => {
    await start()
    const got = (await (await post('10.0.0.9')).json()) as { raw: { sections: { fields: { label: string; box: unknown }[] }[] }; pages: { w: number; h: number }[]; practice: boolean }
    expect(got.practice).toBe(true)
    expect(got.pages.length).toBeGreaterThan(0)
    expect(got.pages[0]).toEqual({ w: expect.any(Number), h: expect.any(Number) })
    expect(got.raw.sections.flatMap((s) => s.fields).length).toBeGreaterThan(0)
  })

  it('only the printed words, questions and places of the blank form go back, nothing else', () => {
    const kept = blankReading({
      form_name: 'Card', summary: 'x', identity_reason: 'secret reason', secret: 'x',
      sections: [{ title: 'Details', extra: 1, fields: [{ label: 'BVN', kind: 'text', sensitive: 'national_id', value: '22212345678', answer: '0803', page: 1, box: { x: 0.1, y: 0.1, w: 0.2, h: 0.02 } }] }],
    })
    const text = JSON.stringify(kept)
    expect(text).not.toMatch(/22212345678|0803|secret|extra/)
    expect(text).toContain('BVN')
    expect(blankReading('nothing')).toBeNull()
  })

  it('can be filled in: its questions are set up for the conversation', async () => {
    await start()
    const res = await post('10.0.0.2')
    const got = (await res.json()) as { form: { id: string } }
    // The page the visitor gave is served back to them, so their form shows beside the conversation.
    const page = await get('10.0.0.2', `/api/demo/form/${got.form.id}/pages/1`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('svg')
    // A public screen's page is never cached by a proxy.
    expect(page.headers.get('cache-control')).toContain('no-store')
  })

  it('is read once a day for each visitor: reading is paid', async () => {
    await start()
    expect((await post('10.0.0.3')).status).toBe(201)
    const again = await post('10.0.0.3')
    expect(again.status).toBe(429)
    const got = (await again.json()) as { error: string; limit: string }
    expect(got.limit).toBe('visitor')
    // Says what to do next, rather than just refusing.
    expect(got.error).toMatch(/tomorrow|example/i)
    // Another visitor is unaffected.
    expect((await post('10.0.0.4')).status).toBe(201)
  })

  it('is capped for all visitors together, a day', async () => {
    // The day's cap is 2 here (guestDailyLimit).
    await start(2)
    expect((await post('10.0.1.1')).status).toBe(201)
    expect((await post('10.0.1.2')).status).toBe(201)
    const over = await post('10.0.1.3')
    expect(over.status).toBe(429)
    const got = (await over.json()) as { limit: string }
    expect(got.limit).toBe('day')
  })

  it('is never another visitor’s: a form id from someone else is simply not found', async () => {
    await start()
    const mine = (await (await post('10.0.2.1')).json()) as { form: { id: string } }
    // The other visitor's page, requested by this one.
    const page = await get('10.0.2.2', `/api/demo/form/${mine.form.id}/pages/1`)
    expect(page.status).toBe(404)
    expect(((await page.json()) as { error: string }).error).toBe('No such page')
  })

  it('is never added to the institution’s forms', async () => {
    const store = memoryFormStore()
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), formStore: store })
    const local = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => local.listen(0, done))
    const address = local.address()
    const at = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    try {
      const res = await realFetch(`${at}/api/demo/form/read`, {
        method: 'POST',
        headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.0.3.1', 'Content-Type': 'application/json' },
        body: body(),
      })
      expect(res.status).toBe(201)
      // The shared store is untouched: a visitor's document is not the bank's form.
      expect(await store.list()).toEqual([])
    } finally {
      local.close()
    }
  })

  it('refuses a file that is not a form: PDF, Word or a photo', async () => {
    await start()
    const res = await post('10.0.4.1', JSON.stringify({ files: [file('notes.txt', 'text/plain', Buffer.from('hello'))] }))
    // Not a file type the reader takes: refused, and told what to upload instead.
    expect(res.status).toBe(415)
    expect(((await res.json()) as { error: string }).error).toMatch(/PDF|photo/i)
  })

  it('refuses a form that is too large, before reading it', async () => {
    await start()
    const res = await post('10.0.5.1', JSON.stringify({ files: [file('big.pdf', 'application/pdf', Buffer.alloc(4_500_000))] }))
    expect(res.status).toBe(413)
  })

  it('needs a POST to read, and a GET for a page', async () => {
    await start()
    const read = await fetch(`${base}/api/demo/form/read`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.0.6.1' } })
    expect(read.status).toBe(405)
  })
})
