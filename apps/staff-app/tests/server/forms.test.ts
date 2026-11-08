// The institution's forms: upload a blank form, Assisa reads it, staff publish it, requests use it.
// Practice mode only: any call to anywhere but this test's own server fails the test, so nothing
// paid is ever called. All forms here are synthetic.
import { deflateRawSync } from 'node:zlib'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore } from '../../server/formStore.ts'
import { docxText, uploadsFrom, wordText } from '../../server/formReader.ts'
import { normalise } from '../../src/features/forms/normalise.ts'
import type { FormRecord } from '../../server/formStore.ts'

const realFetch = globalThis.fetch
let server: Server
let base = ''
const outside: string[] = []

beforeAll(async () => {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), formStore: memoryFormStore() })
  server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  // Only this server may be called.
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith(base)) return realFetch(url, init)
    outside.push(String(url))
    return Promise.reject(new Error('No calls outside the test'))
  })
})
afterAll(() => {
  vi.unstubAllGlobals()
  server.close()
  expect(outside).toEqual([])
})

const STAFF = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' }
const call = (path: string, init: RequestInit = {}) => fetch(`${base}${path}`, { ...init, headers: { ...STAFF, ...(init.headers ?? {}) } })
const send = (path: string, body: unknown, method = 'POST') => call(path, { method, body: JSON.stringify(body) })

const pdf = (pages = 1) => Buffer.from(`%PDF-1.4\n${Array.from({ length: pages }, (_, i) => `${i + 1} 0 obj << /Type /Page >> endobj\n`).join('')}${'%'.repeat(120)}`, 'latin1')
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)])
const file = (name: string, type: string, data: Buffer) => ({ name, type, data: data.toString('base64') })
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** A one-file zip, the way Word writes a .docx. */
function zip(name: string, content: string): Buffer {
  const data = deflateRawSync(Buffer.from(content, 'utf8'))
  const nameBytes = Buffer.from(name)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(8, 8)
  local.writeUInt32LE(data.length, 18)
  local.writeUInt16LE(nameBytes.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(8, 10)
  central.writeUInt32LE(data.length, 20)
  central.writeUInt16LE(nameBytes.length, 28)
  central.writeUInt32LE(0, 42)
  const centralAt = local.length + nameBytes.length + data.length
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + nameBytes.length, 12)
  end.writeUInt32LE(centralAt, 16)
  return Buffer.concat([local, nameBytes, data, central, nameBytes, end])
}
const WORD_XML =
  '<w:document><w:body><w:p><w:r><w:t>Account Opening Form</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Surname</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t xml:space="preserve"> </w:t></w:r></w:p></w:tc></w:tr>' +
  '<w:tr><w:tc><w:p><w:r><w:t>Account type</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:sym w:font="Wingdings" w:char="F06F"/><w:t xml:space="preserve"> Savings &amp; Current</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'

async function readOne(): Promise<FormRecord> {
  const res = await send('/api/forms/read', { files: [file('account-opening.pdf', 'application/pdf', pdf(2))] })
  expect(res.status).toBe(201)
  return ((await res.json()) as { form: FormRecord }).form
}

describe('reading an uploaded blank form (practice mode)', () => {
  it('sets up a draft: secrets left for the counter, private details masked', async () => {
    const record = await readOne()
    expect(record.status).toBe('draft')
    expect(record.form.id).toMatch(/^form-[0-9a-f]{10}$/)
    expect(record.form.handwritten).toContain('BVN')
    expect(record.form.fields.some((f) => /bvn|pin/i.test(f.label))).toBe(false)
    expect(record.form.fields.find((f) => f.key === 'phone')).toMatchObject({ spoken: 'masked', shown: 'masked' })
    expect(record.left.length).toBeGreaterThan(0)
    expect(record.reading).toMatchObject({ practice: true, model: 'gpt-5.4-mini' })
    expect(record.files).toEqual([{ name: 'account-opening.pdf', bytes: pdf(2).length }])
  })

  it('photos of the pages work too', async () => {
    const res = await send('/api/forms/read', { files: [file('page1.png', 'image/png', png()), file('page2.png', 'image/png', png())] })
    expect(res.status).toBe(201)
  })

  it('is for staff only, never the demo', async () => {
    const res = await send('/api/forms/read', { files: [file('f.pdf', 'application/pdf', pdf())] }).then(() =>
      fetch(`${base}/api/forms`, { headers: { 'X-Assisa-Guest': '1' } }),
    )
    expect(res.status).toBe(403)
  })
})

describe('what may be uploaded', () => {
  it('an older Word file, or anything else, is refused kindly', () => {
    expect(uploadsFrom({ files: [file('form.doc', 'application/msword', pdf())] })).toMatchObject({ ok: false, status: 415, error: expect.stringMatching(/save it as \.docx or PDF/) })
    expect(uploadsFrom({ files: [file('form.txt', 'text/plain', pdf())] })).toMatchObject({ ok: false, status: 415 })
    expect(uploadsFrom({ files: [] })).toMatchObject({ ok: false, status: 400 })
  })

  it('a file must be what it says it is', () => {
    expect(uploadsFrom({ files: [file('form.pdf', 'application/pdf', png())] })).toMatchObject({ ok: false, status: 415 })
  })

  it('too large, too many pages, or a document mixed with photos', () => {
    expect(uploadsFrom({ files: [file('big.pdf', 'application/pdf', Buffer.concat([pdf(), Buffer.alloc(3_300_000)]))] })).toMatchObject({ ok: false, status: 413 })
    expect(uploadsFrom({ files: [file('long.pdf', 'application/pdf', pdf(11))] })).toMatchObject({ ok: false, status: 413 })
    expect(uploadsFrom({ files: [file('a.pdf', 'application/pdf', pdf()), file('b.png', 'image/png', png())] })).toMatchObject({ ok: false, status: 400 })
  })

  it('the API answers 413 for a body over the limit, before reading it', async () => {
    const res = await call('/api/forms/read', { method: 'POST', body: JSON.stringify({ files: [file('big.pdf', 'application/pdf', Buffer.alloc(3_400_000))] }) })
    expect(res.status).toBe(413)
  })
})

describe('Word documents', () => {
  it('are read in order: paragraphs, table cells, tick boxes', () => {
    expect(wordText(WORD_XML)).toBe('Account Opening Form\nSurname | |\nAccount type | ☐ Savings & Current |')
    expect(docxText(zip('word/document.xml', WORD_XML))).toContain('Surname')
    expect(docxText(zip('other.xml', WORD_XML))).toBeUndefined()
  })

  it('a .docx upload is accepted', () => {
    expect(uploadsFrom({ files: [file('form.docx', DOCX, zip('word/document.xml', WORD_XML))] })).toMatchObject({ ok: true })
  })
})

describe('the real form’s pages', () => {
  it('are kept, and every question has its place on them', async () => {
    const record = await readOne()
    expect(record.form.pages).toEqual([{ w: 1240, h: 1754 }, { w: 1240, h: 1754 }])
    expect(record.form.fields.every((f) => f.place)).toBe(true)
  })

  it('are served to staff as images that can never run anything', async () => {
    const { form } = await readOne()
    const res = await call(`/api/forms/${form.id}/pages/1`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/svg+xml')
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(await res.text()).toContain('SANDBOX BANK PLC')
    expect((await call(`/api/forms/${form.id}/pages/3`)).status).toBe(404)
    expect((await fetch(`${base}/api/forms/${form.id}/pages/1`, { headers: { 'X-Assisa-Guest': '1' } })).status).toBe(403)
  })

  it('a photo’s size comes with it; without one, the form is shown in Assisa’s layout', () => {
    const sized = uploadsFrom({ files: [{ ...file('p.png', 'image/png', png()), w: 1200, h: 1700 }] })
    expect(sized.ok && sized.files[0].size).toEqual({ w: 1200, h: 1700 })
    const unsized = uploadsFrom({ files: [file('p.png', 'image/png', png())] })
    expect(unsized.ok && unsized.files[0].size).toBeUndefined()
  })

  it('a page’s layout (where to write, where each word is) comes with it, checked', () => {
    const layout = { spots: [{ kind: 'line', box: { x: 0.1, y: 0.1, w: 0.3, h: 0.02 } }, { kind: 'evil', box: { x: 0.1, y: 0.1, w: 0.3, h: 0.02 } }], words: [{ text: 'Branch', box: { x: 0.05, y: 0.1, w: 0.04, h: 0.01 } }] }
    const sized = uploadsFrom({ files: [{ ...file('p.png', 'image/png', png()), w: 1200, h: 1700, layout }] })
    expect(sized.ok && sized.files[0].layout).toEqual({ spots: [layout.spots[0]], words: layout.words })
    // Only a page kept as an image has one.
    const unsized = uploadsFrom({ files: [{ ...file('p.png', 'image/png', png()), layout }] })
    expect(unsized.ok && unsized.files[0].layout).toBeUndefined()
  })
})

describe('publishing, and requests on the form', () => {
  const request = (workflowId: string, values: Record<string, unknown>) => ({
    id: `AR-F${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    workflowId, branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: Date.now(), status: 'draft', phase: 'ask', asking: null, chat: [],
    notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values, version: 1, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: `k-${Math.random()}`, audit: [],
  })
  const v = (value: string) => ({ value, source: 'customer', at: 1 })

  it('a draft can be reworded, then published; a published form never changes', async () => {
    const { form } = await readOne()
    expect((await send(`/api/forms/${form.id}`, { edit: { key: 'occupation', question: 'What do you do for a living?' } }, 'PATCH')).status).toBe(200)
    expect((await send(`/api/forms/${form.id}`, { edit: { key: 'occupation', question: 'What is your PIN?' } }, 'PATCH')).status).toBe(400)
    // Not published yet: no requests on it.
    expect((await send('/api/requests', { request: request(form.id, { customerName: v('Ada Eze') }) })).status).toBe(400)
    const published = (await (await send(`/api/forms/${form.id}/publish`, {})).json()) as { form: FormRecord }
    expect(published.form).toMatchObject({ status: 'published', publishedBy: { name: 'A. Johnson' } })
    expect(published.form.form.fields.find((f) => f.key === 'occupation')?.question).toBe('What do you do for a living?')
    expect((await send(`/api/forms/${form.id}`, { edit: { key: 'occupation', required: false } }, 'PATCH')).status).toBe(409)
    expect((await call(`/api/forms/${form.id}`, { method: 'DELETE' })).status).toBe(409)
  })

  it('requests are checked against their own form’s details', async () => {
    const { form } = await readOne()
    await send(`/api/forms/${form.id}/publish`, {})
    const ok = request(form.id, { customerName: v('Ada Eze'), occupation: v('Trader') })
    expect((await send('/api/requests', { request: ok })).status).toBe(201)
    // A complaint detail is not on this form.
    expect((await send('/api/requests', { request: request(form.id, { amount: v('5000') }) })).status).toBe(400)
    expect((await send(`/api/requests/${ok.id}`, { change: { values: { amount: v('5000') } } }, 'PATCH')).status).toBe(400)
    expect((await send(`/api/requests/${ok.id}`, { change: { values: { occupation: v('Teacher') } } }, 'PATCH')).status).toBe(200)
    // The complaint form is as before.
    expect((await send('/api/requests', { request: request('txn-complaint', { amount: v('5000') }) })).status).toBe(201)

    // Retired: no new requests, but the ones already on it carry on.
    expect((await send(`/api/forms/${form.id}/retire`, {})).status).toBe(200)
    expect((await send('/api/requests', { request: request(form.id, { customerName: v('Ada Eze') }) })).status).toBe(400)
    expect((await send(`/api/requests/${ok.id}`, { change: { values: { occupation: v('Tailor') } } }, 'PATCH')).status).toBe(200)
  })

  it('a draft can be removed; the list shows every form', async () => {
    const { form } = await readOne()
    expect((await call(`/api/forms/${form.id}`, { method: 'DELETE' })).status).toBe(200)
    expect((await call(`/api/forms/${form.id}`)).status).toBe(404)
    const list = (await (await call('/api/forms')).json()) as { forms: FormRecord[]; storage: string }
    expect(list.storage).toBe('memory')
    expect(list.forms.length).toBeGreaterThan(0)
    expect(list.forms.every((r) => r.form.id !== form.id)).toBe(true)
  })
})

describe('each answer put in its box, once the page’s layout comes', () => {
  it('practice mode keeps the sample form’s places; a layout for each page is needed', async () => {
    const { form } = await readOne()
    expect((await send(`/api/forms/${form.id}/layout`, { layouts: [] })).status).toBe(400)
    const res = await send(`/api/forms/${form.id}/layout`, { layouts: form.pages!.map(() => null) })
    expect(res.status).toBe(200)
    const placed = ((await res.json()) as { form: FormRecord }).form
    expect(placed.form.fields.map((f) => f.place)).toEqual(form.fields.map((f) => f.place))
  })

  it('a real reading: each box moves to where its label says, and only a draft', async () => {
    // A store holding a form as a real reading left it (no network: the reading is already done).
    const store = memoryFormStore()
    const raw = {
      form_name: 'Debit card', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null,
      sections: [{ title: 'Details', fields: [{ label: 'Mobile number', printed_text: 'Mobile Number', kind: 'phone', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: 'Your mobile number?', simpler: 'Your phone?', ask_for: null, page: 1, box: { x: 0.5, y: 0.6, w: 0.3, h: 0.03 }, option_boxes: [] }] }],
    }
    const read = normalise(raw, 'form-real', [{ w: 1000, h: 1400 }])
    if (!read.ok) throw new Error(read.problems.join())
    const record: FormRecord = { form: read.form, status: 'draft', left: [], notes: [], uploadedAt: 1, uploadedBy: { id: 'aj', name: 'AJ' }, reading: { model: 'test', practice: false }, files: [] }
    await store.put(record)
    await store.putReading('form-real', { raw, pages: [{ w: 1000, h: 1400 }] })
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), formStore: store })
    const own = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => own.listen(0, done))
    const address = own.address()
    const at = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => (String(url).startsWith(at) || String(url).startsWith(base) ? realFetch(url, init) : Promise.reject(new Error('No calls outside the test'))))
    try {
      const layout = { words: [{ text: 'Mobile Number', box: { x: 0.55, y: 0.28, w: 0.12, h: 0.012 } }], spots: [{ kind: 'comb', box: { x: 0.55, y: 0.3, w: 0.3, h: 0.02 }, cells: Array.from({ length: 11 }, (_, i) => ({ x: 0.55 + i * 0.027, y: 0.3, w: 0.027, h: 0.02 })) }] }
      const res = await fetch(`${at}/api/forms/form-real/layout`, { method: 'POST', headers: STAFF, body: JSON.stringify({ layouts: [layout] }) })
      expect(res.status).toBe(200)
      const fields = ((await res.json()) as { form: FormRecord }).form.form.fields
      const place = fields.find((f) => f.key === 'phone')?.place
      expect(place?.box).toEqual({ x: 0.55, y: 0.3, w: 0.3, h: 0.02 })
      expect(place?.cells).toHaveLength(11)
      await store.put({ ...(await store.get('form-real'))!, status: 'published' })
      expect((await fetch(`${at}/api/forms/form-real/layout`, { method: 'POST', headers: STAFF, body: JSON.stringify({ layouts: [layout] }) })).status).toBe(409)
    } finally {
      own.close()
    }
  })
})
