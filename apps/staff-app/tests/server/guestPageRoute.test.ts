// The page of a visitor's own form must be served at the URL the form panel asks for (24 Nov 2026).
//
// Seen on /try: four pages sketched under the conversation, "loading" for ever. The panel asks for
// /api/demo/forms/:id/pages/:n (the URL a published form's pages use), but the visitor's own form was
// only served at /api/demo/form/:id/pages/:n — one "s" apart. The 404 went into an <img>, which never
// fires onLoad, so nothing ever reported the failure.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore } from '../../server/formStore.ts'
import { resetGuestForms } from '../../server/guestForms.ts'
import { memoryCounters } from '../../server/counters.ts'

const realFetch = globalThis.fetch
let base = ''
const servers: Server[] = []

async function start() {
  const handle = apiHandler({
    ...keysFromEnv({ VOICE_MOCK: '1' }),
    requestStore: memoryRequestStore(),
    formStore: memoryFormStore(),
    counters: memoryCounters(),
  })
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  servers.push(server)
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

beforeAll(() => {
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => (String(url).startsWith(base) ? realFetch(url, init) : Promise.reject(new Error('No calls outside the test'))))
})
afterAll(() => {
  vi.unstubAllGlobals()
  for (const s of servers) s.close()
})
afterEach(() => resetGuestForms())

/** One page of a photo form: a phone photo of a page the reader can keep. */
const photo = () => ({
  name: 'page-1.jpg',
  type: 'image/jpeg',
  // A real JPEG header and enough bytes: the reader sniffs what a file is, and refuses a stub.
  data: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]).toString('base64'),
  w: 900,
  h: 1200,
})

async function upload(ip: string) {
  const res = await fetch(`${base}/api/demo/form/read`, {
    method: 'POST',
    headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': ip, 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: [photo()] }),
  })
  return { status: res.status, body: (await res.json()) as { form?: { id: string; pages?: unknown[] } } }
}

describe('a visitor’s own form at the URL the panel asks for', () => {
  it('serves each page from /api/demo/forms/:id/pages/:n — the URL a published form uses', async () => {
    await start()
    const got = await upload('10.1.0.1')
    expect(got.status).toBe(201)
    const id = got.body.form!.id
    const res = await fetch(`${base}/api/demo/forms/${encodeURIComponent(id)}/pages/1`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.1.0.1' } })
    // This is the bug: it used to be a 404 here, silently, inside an <img>.
    expect(res.status).toBe(200)
    // In practice mode the reader returns the synthetic form, on its own pages: what matters is
    // that a page is served at all, where it used to be a silent 404.
    expect(res.headers.get('content-type')).toMatch(/^image\//)
    expect(res.headers.get('cache-control')).toContain('no-store')
  })

  it('still serves it at the old path, so nothing that already points there breaks', async () => {
    await start()
    const got = await upload('10.1.0.2')
    const id = got.body.form!.id
    const res = await fetch(`${base}/api/demo/form/${encodeURIComponent(id)}/pages/1`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.1.0.2' } })
    expect(res.status).toBe(200)
  })

  it('is never another visitor’s page, at either URL', async () => {
    await start()
    const got = await upload('10.1.1.1')
    const id = got.body.form!.id
    for (const path of [`/api/demo/forms/${encodeURIComponent(id)}/pages/1`, `/api/demo/form/${encodeURIComponent(id)}/pages/1`]) {
      const res = await fetch(`${base}${path}`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.1.1.2' } })
      expect(res.status, path).toBe(404)
    }
  })

  it('a page that does not exist is a 404, not a hang', async () => {
    await start()
    const got = await upload('10.1.2.1')
    const id = got.body.form!.id
    const res = await fetch(`${base}/api/demo/forms/${encodeURIComponent(id)}/pages/9`, { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '10.1.2.1' } })
    expect(res.status).toBe(404)
  })
})
