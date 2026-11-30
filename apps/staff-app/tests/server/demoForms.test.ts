// The forms "Try the demo" offers: the published ones (never a draft or a retired form), or the
// example form when there are none, or on a bank's own deployment. Public and read-only. Practice
// mode only: any call to anywhere but this test's own server fails the test.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_FORMS_MAX, EXAMPLE_FORM, EXAMPLE_FORMS, MERIDIAN_EXAMPLE } from '../../server/demoForms.ts'
import { memoryFormStore, type FormRecord, type FormStore } from '../../server/formStore.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const realFetch = globalThis.fetch
const servers: Server[] = []
const outside: string[] = []

async function serve(store: FormStore, env: Record<string, string> = {}): Promise<string> {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1', ...env }), requestStore: memoryRequestStore(), formStore: store })
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  servers.push(server)
  const address = server.address()
  return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

beforeAll(() => {
  // Only this test's own servers may be called.
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith('http://127.0.0.1:')) return realFetch(url, init)
    outside.push(String(url))
    return Promise.reject(new Error('No calls outside the test'))
  })
})
afterAll(() => {
  vi.unstubAllGlobals()
  servers.forEach((s) => s.close())
  expect(outside).toEqual([])
})

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)])
const record = (id: string, name: string, status: FormRecord['status'], at: number): FormRecord => ({
  form: { ...EXAMPLE_FORM, id, name, pages: [{ w: 1240, h: 1754 }] },
  status,
  left: [],
  notes: [],
  uploadedAt: at,
  uploadedBy: { id: 'aj', name: 'Aisha' },
  publishedAt: status === 'draft' ? undefined : at,
  reading: { model: 'practice', practice: true },
  files: [{ name: `${name}.pdf`, bytes: 100 }],
})
async function storeWith(...records: FormRecord[]): Promise<FormStore> {
  const store = memoryFormStore()
  for (const r of records) {
    await store.put(r)
    await store.putPages(r.form.id, [{ type: 'image/png', data: PNG }])
  }
  return store
}
const list = async (base: string) => (await (await fetch(`${base}/api/demo/forms`)).json()) as { forms: { id: string; name: string }[]; example: boolean }

describe('the forms the demo offers', () => {
  it('nothing published: the example form, with its pages, and its questions in Pidgin too', async () => {
    const base = await serve(await storeWith(record('form-draft', 'A draft', 'draft', 5)))
    const got = await list(base)
    expect(got.example).toBe(true)
    // The A4 form first, then the plainer drawn one.
    expect(got.forms.map((f) => f.id)).toEqual([MERIDIAN_EXAMPLE.id, EXAMPLE_FORM.id])
    expect(EXAMPLE_FORMS).toHaveLength(2)
    expect(EXAMPLE_FORM.fields.find((f) => f.key === 'phone')?.pcm?.question).toBeTruthy()
    // The A4 form's questions are in Pidgin too, in the demo (no service is called for it).
    expect(MERIDIAN_EXAMPLE.fields.find((f) => f.key === 'phone')?.pcm?.question).toBeTruthy()
    const meridian = await fetch(`${base}/api/demo/forms/${MERIDIAN_EXAMPLE.id}/pages/2`)
    expect(meridian.status).toBe(200)
    expect(meridian.headers.get('content-type')).toBe('image/svg+xml')
    expect((await fetch(`${base}/api/demo/forms/${MERIDIAN_EXAMPLE.id}/pages/3`)).status).toBe(404)
    const page = await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/pages/1`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('image/svg+xml')
    // A drawn page may never run anything.
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect((await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/pages/9`)).status).toBe(404)
  })

  it('published forms: the newest few, never a draft or a retired one; no sign-in needed', async () => {
    const base = await serve(
      await storeWith(
        record('form-1', 'Card request', 'published', 1),
        record('form-2', 'Statement request', 'published', 2),
        record('form-3', 'Account update', 'published', 3),
        record('form-4', 'Loan enquiry', 'published', 4),
        record('form-d', 'A draft', 'draft', 9),
        record('form-r', 'A retired form', 'retired', 8),
      ),
    )
    const got = await list(base)
    expect(got.example).toBe(false)
    expect(got.forms.map((f) => f.name)).toEqual(['Loan enquiry', 'Account update', 'Statement request'])
    expect(got.forms).toHaveLength(DEMO_FORMS_MAX)
    // Its page, for a visitor with no sign-in (the guest header changes nothing).
    const page = await fetch(`${base}/api/demo/forms/form-4/pages/1`, { headers: { 'X-Assisa-Guest': '1' } })
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('image/png')
    // A draft's, a retired form's, and one not among the few offered: never.
    for (const id of ['form-d', 'form-r', 'form-1', 'nope']) expect((await fetch(`${base}/api/demo/forms/${id}/pages/1`)).status).toBe(404)
    expect((await fetch(`${base}/api/demo/forms/form-4/pages/2`)).status).toBe(404)
  })

  it('a form published again under the same name is offered once: its newest', async () => {
    const base = await serve(await storeWith(record('form-old', 'Debit card application', 'published', 1), record('form-new', 'Debit Card Application', 'published', 2), record('form-other', 'Statement request', 'published', 3)))
    const got = await list(base)
    expect(got.forms.map((f) => f.id)).toEqual(['form-other', 'form-new'])
    expect((await fetch(`${base}/api/demo/forms/form-old/pages/1`)).status).toBe(404)
  })

  it('read-only, and the staff console’s own forms stay closed to guests', async () => {
    const base = await serve(await storeWith(record('form-1', 'Card request', 'published', 1)))
    expect((await fetch(`${base}/api/demo/forms`, { method: 'POST', body: '{}' })).status).toBe(405)
    expect((await fetch(`${base}/api/demo/forms/form-1/pages/1`, { method: 'DELETE' })).status).toBe(405)
    expect((await fetch(`${base}/api/forms`, { headers: { 'X-Assisa-Guest': '1' } })).status).toBe(403)
    expect((await fetch(`${base}/api/forms/form-1/pages/1`, { headers: { 'X-Assisa-Guest': '1' } })).status).toBe(403)
  })

  it('DEMO_FORMS=example: only the example, whatever is published', async () => {
    const base = await serve(await storeWith(record('form-1', 'Card request', 'published', 1)), { DEMO_FORMS: 'example' })
    const got = await list(base)
    expect(got).toMatchObject({ example: true })
    expect(got.forms.map((f) => f.id)).toEqual([MERIDIAN_EXAMPLE.id, EXAMPLE_FORM.id])
    expect((await fetch(`${base}/api/demo/forms/form-1/pages/1`)).status).toBe(404)
  })

  it('a bank’s own deployment (real staff accounts): only the example, unless it says DEMO_FORMS=published', async () => {
    const accounts = {
      STAFF_ACCOUNTS: JSON.stringify([{ email: 'ada@examplebank.com', name: 'Ada Obi', role: 'Supervisor', branch: 'Ikeja', password: 'a-long-practice-password' }]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'a-practice-secret-of-thirty-two-chars!!',
    }
    const store = await storeWith(record('form-1', 'Card request', 'published', 1))
    expect((await list(await serve(store, accounts))).example).toBe(true)
    expect((await list(await serve(store, { ...accounts, DEMO_FORMS: 'published' }))).forms.map((f) => f.name)).toEqual(['Card request'])
  })
})
