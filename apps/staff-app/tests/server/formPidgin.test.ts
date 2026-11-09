// Writing an uploaded form's questions in Pidgin (POST /api/forms/:id/pidgin): staff only, a draft
// only, counted with the form readings. In practice mode nothing is called; the one test of a real
// reply uses a made-up reply from a stubbed fetch, so nothing paid is ever called.
import { createServer } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore, type FormRecord, type FormStore } from '../../server/formStore.ts'
import { formUsageReport, memoryFormUsage } from '../../server/formUsage.ts'
import { formsSection } from '../../server/formUsagePage.ts'
import { PIDGIN_SCHEMA, pidginAsk, writePidgin } from '../../server/formPidgin.ts'
import { OPENAI_RESPONSES } from '../../server/understand.ts'
import { SAMPLE_FORM, SAMPLE_PIDGIN } from '../../src/data/sampleForm.ts'
import { PIDGIN_NAME } from '../../src/features/forms/normalise.ts'

const realFetch = globalThis.fetch
const STAFF = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' }
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n${'%'.repeat(120)}`, 'latin1')

/** A server of its own, with its own stores; every call it makes outside itself goes to `outside`. */
async function serve(env: Record<string, string>, outside: (url: string, init?: RequestInit) => Promise<Response>) {
  const store = memoryFormStore()
  const usage = memoryFormUsage()
  const handle = apiHandler({ ...keysFromEnv(env), requestStore: memoryRequestStore(), formStore: store, formUsage: usage })
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) => (String(url).startsWith(base) ? realFetch(url, init) : outside(String(url), init)))
  const send = (path: string, body: unknown = {}, method = 'POST', headers: Record<string, string> = STAFF) => realFetch(`${base}${path}`, { method, headers, body: JSON.stringify(body) })
  return { store, usage, server, send }
}

/** A draft as a reading left it: the sample form, with no Pidgin yet. */
async function draft(store: FormStore, id = 'form-pidgin1'): Promise<FormRecord> {
  const record: FormRecord = { form: { ...SAMPLE_FORM, id }, status: 'draft', left: [], notes: [], uploadedAt: 1, uploadedBy: { id: 'aj', name: 'A. Johnson' }, reading: { model: 'gpt-5.4-mini', practice: false }, files: [] }
  await store.put(record)
  return record
}

describe('in practice mode', () => {
  const outside: string[] = []
  let s: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    s = await serve({ VOICE_MOCK: '1' }, (url) => {
      outside.push(url)
      return Promise.reject(new Error('No calls outside the test'))
    })
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    s.server.close()
  })

  it('a form just read gets its questions in Pidgin, with no call to anywhere; counted as practice', async () => {
    const read = await s.send('/api/forms/read', { files: [{ name: 'account-opening.pdf', type: 'application/pdf', data: pdf.toString('base64') }] })
    expect(read.status).toBe(201)
    const { form } = ((await read.json()) as { form: FormRecord })
    expect(form.form.fields.some((f) => f.pcm)).toBe(false) // reading the form doesn't wait for the Pidgin

    const res = await s.send(`/api/forms/${form.form.id}/pidgin`)
    expect(res.status).toBe(200)
    const got = (await res.json()) as { form: FormRecord; added: number }
    expect(got.added).toBeGreaterThan(20)
    expect(got.form.pidgin).toMatchObject({ practice: true, model: 'gpt-5.4-mini' })
    const by = (k: string) => got.form.form.fields.find((f) => f.key === k)!
    expect(by('customerName').pcm).toEqual(PIDGIN_NAME)
    expect(by('occupation').pcm?.question).toBe(SAMPLE_PIDGIN.occupation.question)
    expect(by('email').pcm?.askFor).toBe(SAMPLE_PIDGIN.email.ask_for)
    expect(by('accountOfficer').pcm).toBeUndefined()
    // Kept with the form.
    const kept = await s.store.get(form.form.id)
    expect(kept?.form.fields.find((f) => f.key === 'occupation')?.pcm?.question).toBe(SAMPLE_PIDGIN.occupation.question)

    const { recent, totals } = await s.usage.summary('demo-local')
    expect(recent[0]).toMatchObject({ step: 'pidgin', ok: true, practice: true, pages: 0, name: 'Account opening' })
    expect(recent[0].textIn).toBeGreaterThan(0)
    expect(totals.readings).toBe(0)

    // Nothing missing: nothing to write, and nothing counted.
    const again = (await (await s.send(`/api/forms/${form.form.id}/pidgin`)).json()) as { added: number }
    expect(again.added).toBe(0)
    expect((await s.usage.summary('demo-local')).recent).toHaveLength(recent.length)
    expect(outside).toEqual([])
  })

  it('staff can change the Pidgin with the wording; a line about a secret is refused', async () => {
    const { form } = await draft(s.store, 'form-pidgin2')
    expect((await s.send(`/api/forms/${form.id}`, { edit: { key: 'occupation', pcm: { question: 'Wetin be your work?' } } }, 'PATCH')).status).toBe(200)
    expect((await s.send(`/api/forms/${form.id}`, { edit: { key: 'occupation', pcm: { question: 'Wetin be your PIN?' } } }, 'PATCH')).status).toBe(400)
    // Writing the rest keeps theirs.
    const got = (await (await s.send(`/api/forms/${form.id}/pidgin`)).json()) as { form: FormRecord }
    expect(got.form.form.fields.find((f) => f.key === 'occupation')?.pcm).toEqual({ question: 'Wetin be your work?', simpler: SAMPLE_PIDGIN.occupation.simpler })
  })

  it('a published form never changes; demo guests and anyone not signed in are refused', async () => {
    const { form } = await draft(s.store, 'form-pidgin3')
    expect((await s.send(`/api/forms/${form.id}/pidgin`, {}, 'POST', { 'X-Assisa-Guest': '1' })).status).toBe(403)
    expect((await s.send(`/api/forms/${form.id}/pidgin`, {}, 'POST', {})).status).toBe(401)
    expect((await s.send(`/api/forms/${form.id}/pidgin`, {}, 'PUT')).status).toBe(405)
    await s.send(`/api/forms/${form.id}/publish`)
    expect((await s.send(`/api/forms/${form.id}/pidgin`)).status).toBe(409)
    expect((await s.send(`/api/forms/${form.id}`, { edit: { key: 'occupation', pcm: { question: 'Wetin be your work?' } } }, 'PATCH')).status).toBe(409)
    expect((await s.send('/api/forms/no-such-form/pidgin')).status).toBe(404)
  })
})

describe('a real reply (made up here: fetch is stubbed)', () => {
  const reply = (questions: unknown[]) =>
    new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify({ questions }), usage: { input_tokens: 2400, output_tokens: 1800, input_tokens_details: { cached_tokens: 0 } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })

  it('one short call, the same model, a strict schema, not stored; each line checked, unsafe ones dropped', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = []
    const s = await serve({ OPENAI_API_KEY: 'test-key' }, async (url, init) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) as Record<string, unknown> })
      return reply([
        { key: 'occupation', question: 'Wetin you dey do for work?', simpler: 'Which work you dey do?', ask_for: null },
        { key: 'stateOfOrigin', question: 'Wetin be your BVN?', simpler: 'Which state you come from?', ask_for: null },
        { key: 'phone', question: 'Oya, wetin be your phone number?', simpler: 'Visit www.bank.com?', ask_for: null },
        { key: 'gender', question: 'You be male or female', simpler: 'Na male or female?', ask_for: null },
        { key: 'notOnTheForm', question: 'Wetin be this?', simpler: 'Wetin?', ask_for: null },
      ])
    })
    try {
      const { form } = await draft(s.store)
      const res = await s.send(`/api/forms/${form.id}/pidgin`)
      expect(res.status).toBe(200)
      const got = ((await res.json()) as { form: FormRecord }).form
      expect(calls).toHaveLength(1)
      expect(calls[0].url).toBe(OPENAI_RESPONSES)
      expect(calls[0].body).toMatchObject({ model: 'gpt-5.4-mini', store: false, text: { format: { type: 'json_schema', strict: true, schema: PIDGIN_SCHEMA } } })
      // The English questions only (the name is never sent: it has its own Pidgin).
      const sent = String((calls[0].body.input as { content: { text: string }[] }[])[0].content[0].text)
      expect(sent).toContain('What work do you do?')
      expect(sent).not.toContain('customerName')
      const by = (k: string) => got.form.fields.find((f) => f.key === k)!
      expect(by('occupation').pcm).toEqual({ question: 'Wetin you dey do for work?', simpler: 'Which work you dey do?' })
      expect(by('stateOfOrigin').pcm).toEqual({ simpler: 'Which state you come from?' })
      expect(by('phone').pcm).toBeUndefined()
      expect(by('gender').pcm).toEqual({ simpler: 'Na male or female?' })
      expect(got.form.fields.some((f) => f.key === 'notOnTheForm')).toBe(false)
      expect(got.pidgin).toMatchObject({ practice: false })
      expect(got.pidgin?.dollars).toBeGreaterThan(0)
      // Its tokens and dollars count with the readings, not as another form.
      const { recent, totals } = await s.usage.summary('demo-local')
      expect(recent[0]).toMatchObject({ step: 'pidgin', ok: true, practice: false, textIn: 2400, textOut: 1800 })
      expect(totals).toMatchObject({ readings: 0, ok: 0, pages: 0, tokens: 4200 })
      expect(totals.micro).toBeGreaterThan(0)
    } finally {
      vi.unstubAllGlobals()
      s.server.close()
    }
  })

  it('no reply: a plain error, the form as it was, and the try counted', async () => {
    const s = await serve({ OPENAI_API_KEY: 'test-key' }, async () => new Response('busy', { status: 500 }))
    try {
      const { form } = await draft(s.store)
      const res = await s.send(`/api/forms/${form.id}/pidgin`)
      expect(res.status).toBe(502)
      expect(((await res.json()) as { error: string }).error).toMatch(/couldn’t be written in Pidgin/)
      expect((await s.store.get(form.id))?.form.fields.some((f) => f.pcm)).toBe(false)
      expect((await s.usage.summary('demo-local')).recent[0]).toMatchObject({ step: 'pidgin', ok: false })
    } finally {
      vi.unstubAllGlobals()
      s.server.close()
    }
  })

  it('practice mode never calls, even with a key', async () => {
    const stub = vi.fn(() => Promise.reject(new Error('No calls outside the test')))
    vi.stubGlobal('fetch', stub)
    try {
      const got = await writePidgin({ key: 'test-key', model: 'gpt-5.4-mini', mock: true, asks: SAMPLE_FORM.fields.filter((f) => f.question).map(pidginAsk) })
      expect(got.ok).toBe(true)
      expect(stub).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('on the demo dashboard', () => {
  it('the Pidgin is in the tokens and cost, but isn’t another form uploaded', () => {
    const at = Date.now()
    const base = { at, name: 'Account opening', by: 'A. Johnson', model: 'gpt-5.4-mini', cachedIn: 0, seconds: 20, practice: false }
    const report = formUsageReport(
      {
        recent: [
          { ...base, ok: true, step: 'pidgin', pages: 0, textIn: 2000, textOut: 1500, dollars: 0.01, questions: 16 },
          { ...base, ok: true, pages: 2, textIn: 9000, textOut: 7000, dollars: 0.04, questions: 17, perPage: [12, 5] },
          { ...base, ok: true, step: 'pidgin', pages: 0, textIn: 900, textOut: 700, practice: true },
        ],
        totals: { readings: 1, ok: 1, pages: 2, tokens: 19500, micro: 50000 },
      },
      14,
      at,
    )
    expect(report.period).toMatchObject({ readings: 1, ok: 1, failed: 0, pages: 2, textIn: 11000, textOut: 8500 })
    expect(report.period.dollars).toBeCloseTo(0.05)
    expect(report.period.perForm).toBeCloseTo(0.05)
    expect(report.practice).toBe(0)
    const html = formsSection(report)
    expect(html).toContain('Pidgin written')
    expect(html).toContain('Questions written in Pidgin')
  })
})
