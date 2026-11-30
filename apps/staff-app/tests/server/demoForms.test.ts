// The public demo must expose only its synthetic example, never institution forms or another
// visitor's upload. Practice mode only: any call to anywhere but this test's own server fails.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { EXAMPLE_FORM } from '../../server/demoForms.ts'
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

describe('the forms the public demo offers', () => {
  it('lists only the synthetic account-opening form and makes its blank data cacheable', async () => {
    const base = await serve(await storeWith(
      record('form-published', 'Owner-only application', 'published', 5),
      record('form-draft', 'A draft', 'draft', 6),
      record('form-retired', 'A retired form', 'retired', 7),
    ))
    const response = await fetch(`${base}/api/demo/forms`)
    const got = await response.json() as { forms: { id: string; name: string }[]; example: boolean }
    expect(got).toMatchObject({ example: true })
    expect(got.forms.map((f) => f.id)).toEqual([EXAMPLE_FORM.id])
    expect(got.forms[0].name).toBe('Account opening')
    expect(response.headers.get('cache-control')).toContain('public')
    expect(EXAMPLE_FORM.fields.find((f) => f.key === 'phone')?.pcm?.question).toBeTruthy()

    const page = await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/pages/1`)
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toBe('image/svg+xml')
    expect(page.headers.get('cache-control')).toContain('public')
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect((await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/pages/9`)).status).toBe(404)
  })

  it('never lists or serves owner-published, draft, retired, or former Meridian forms to a new visitor', async () => {
    const base = await serve(await storeWith(
      record('form-published', 'Owner-only application', 'published', 5),
      record('form-draft', 'A draft', 'draft', 6),
      record('form-retired', 'A retired form', 'retired', 7),
    ), { DEMO_FORMS: 'published' })
    const got = await list(base)
    expect(got.forms.map((f) => f.id)).toEqual([EXAMPLE_FORM.id])

    const guest = { headers: { 'X-Assisa-Guest': '1', 'X-Forwarded-For': '198.51.100.23' } }
    for (const id of ['form-published', 'form-draft', 'form-retired', 'meridian-personal-ao-01']) {
      expect((await fetch(`${base}/api/demo/forms/${id}/pages/1`, guest)).status).toBe(404)
      expect((await fetch(`${base}/api/demo/forms/${id}/form-first`, guest)).status).toBe(404)
    }
  })

  it('prefetches the public example form definition with a shared cache policy', async () => {
    const base = await serve(await storeWith())
    const response = await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/form-first`)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('public')
    const definition = await response.json() as { id: string }
    expect(definition.id).toBe(EXAMPLE_FORM.id)
  })

  it('keeps institution forms on staff-only endpoints', async () => {
    const base = await serve(await storeWith(record('form-published', 'Owner-only application', 'published', 5)))
    expect((await fetch(`${base}/api/forms`, { headers: { 'X-Assisa-Guest': '1' } })).status).toBe(403)
    expect((await fetch(`${base}/api/forms/form-published/pages/1`, { headers: { 'X-Assisa-Guest': '1' } })).status).toBe(403)
  })

  it('public list and page endpoints remain read-only', async () => {
    const base = await serve(await storeWith())
    expect((await fetch(`${base}/api/demo/forms`, { method: 'POST', body: '{}' })).status).toBe(405)
    expect((await fetch(`${base}/api/demo/forms/${EXAMPLE_FORM.id}/pages/1`, { method: 'DELETE' })).status).toBe(405)
  })
})
