// A long form, read one page to a call (all at once), then joined into one reading. Fetch is stubbed:
// nothing paid is ever called, and every form here is synthetic.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deflateRawSync } from 'node:zlib'
import { createServer } from 'node:http'
import { readForm, type Upload } from '../../server/formReader.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'
import { memoryFormStore } from '../../server/formStore.ts'
import { memoryFormUsage } from '../../server/formUsage.ts'

const realFetch = globalThis.fetch

const image = (n: number): Upload => ({ name: `page-${n}.png`, kind: 'image', type: 'image/png', data: Buffer.from([0x89, 0x50, 0x4e, 0x47, n, ...Array(200).fill(n)]), size: { w: 1000, h: 1414 } })
const pdf: Upload = { name: 'form.pdf', kind: 'pdf', type: 'application/pdf', data: Buffer.from(`%PDF-1.4\n${'%'.repeat(150)}`, 'latin1') }

/** A box on the form, as the reader describes it. */
const field = (label: string, more: Record<string, unknown> = {}) => ({
  label, printed_text: label, kind: 'text', who_fills: 'customer', sensitive: 'none', required: true, options: [], question: `What is the ${label.toLowerCase()}?`, simpler: '', ask_for: null, only_if: null, page: 1, box: null, option_boxes: [], ...more,
})
/** What the reader says about one page. */
const page = (sections: { title: string; fields: ReturnType<typeof field>[] }[], more: Record<string, unknown> = {}) => ({
  form_name: 'Account Form', institution: 'Test Bank', summary: 'Opens an account.', readable: true, problems: [], identity_needed: false, identity_reason: null, sections, ...more,
})

const usage = (input: number, output: number) => ({ input_tokens: input, output_tokens: output })
const answer = (body: unknown, u = usage(1000, 500)) => new Response(JSON.stringify({ status: 'completed', output_text: JSON.stringify(body), usage: u }), { status: 200 })

type Sent = { body: { input: { content: { type: string; text?: string }[] }[]; max_output_tokens: number; prompt_cache_key?: string }; page: number }
const sent: Sent[] = []
/** Stubs fetch: `reply(page)` answers the call for that page (page 0 when the call is not for one page). */
function stub(reply: (page: number, n: number) => Response | null | Promise<Response | null>) {
  const calls: Record<number, number> = {}
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    // Only the reader is stubbed; a call to the test's own server (if any) goes through.
    if (!String(url).startsWith('https://api.openai.com/')) return realFetch(url, init)
    const body = JSON.parse(String(init.body))
    const text = String(body.input[0].content.at(-1).text)
    const at = Number(/boxes on page (\d+) of/.exec(text)?.[1] ?? 0)
    sent.push({ body, page: at })
    calls[at] = (calls[at] ?? 0) + 1
    return Promise.resolve(reply(at, calls[at])).then((r) => (r ? r : Promise.reject(new Error('no reply'))))
  })
}

const read = (files: Upload[]) => readForm({ key: 'test-key', model: 'test-model', mock: false, files, id: 'f1' })
const used = (r: Awaited<ReturnType<typeof read>>) => r.usage

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  sent.length = 0
})

describe('page photos read one page to a call', () => {
  it('three pages: three calls, each shown every page and asked for one; boxes come back with their own page, sections in order', async () => {
    stub((p) => answer(page([{ title: `Part ${p}`, fields: [field(`Box ${p}`, { page: 1 })] }])))
    const r = await read([image(1), image(2), image(3)])
    expect(sent).toHaveLength(3)
    for (const s of sent) {
      expect(s.body.input[0].content.filter((c) => c.type === 'input_image')).toHaveLength(3)
      expect(s.body.input[0].content.at(-1)?.text).toContain(`Describe only the boxes on page ${s.page} of 3`)
      expect(s.body.max_output_tokens).toBe(12000)
    }
    expect(sent.map((s) => s.page).sort()).toEqual([1, 2, 3])
    expect(r.ok && r.reading.ok).toBe(true)
    if (!r.ok || !r.reading.ok) return
    expect(r.reading.form.fields.map((f) => f.label).filter((l) => l.startsWith('Box'))).toEqual(['Box 1', 'Box 2', 'Box 3'])
    expect(r.reading.form.sections?.map((s) => s.title)).toEqual(['Part 1', 'Part 2', 'Part 3'])
    const joined = r.raw as { sections: { fields: { page: number }[] }[] }
    expect(joined.sections.map((s) => s.fields[0].page)).toEqual([1, 2, 3])
  })

  it('a box the reader put on page 0 still gets its page', async () => {
    stub((p) => answer(page([{ title: `Part ${p}`, fields: [field(`Box ${p}`, { page: 0 })] }])))
    const r = await read([image(1), image(2)])
    expect((r as { raw: { sections: { fields: { page: number }[] }[] } }).raw.sections.map((s) => s.fields[0].page)).toEqual([1, 2])
  })

  it('every page call carries the same cache key, one for the read', async () => {
    stub((p) => answer(page([{ title: `Part ${p}`, fields: [field(`Box ${p}`)] }])))
    await read([image(1), image(2)])
    expect(new Set(sent.map((s) => s.body.prompt_cache_key))).toEqual(new Set(['form-f1']))
  })

  it('the form’s name, institution and summary are page 1’s; identity too (a later page’s guess is ignored)', async () => {
    stub((p) =>
      answer(
        p === 1
          ? page([{ title: 'A', fields: [field('One')] }], { form_name: 'Real Name', institution: 'First Bank', summary: 'From page one.', identity_needed: false, identity_reason: null })
          : page([{ title: 'B', fields: [field('Two')] }], { form_name: 'Other', institution: null, summary: 'From page two.', identity_needed: true, identity_reason: 'Existing account.' }),
      ),
    )
    const r = await read([image(1), image(2)])
    const raw = (r as { raw: Record<string, unknown> }).raw
    expect(raw).toMatchObject({ form_name: 'Real Name', institution: 'First Bank', summary: 'From page one.', identity_needed: false, identity_reason: null })
  })

  it('readable is false when any page says so, with that page’s problems added to page 1’s', async () => {
    stub((p) => answer(p === 2 ? page([], { readable: false, problems: ['Page 2 is blurred.'] }) : page([{ title: 'A', fields: [field('One')] }], { problems: ['Small print.'] })))
    const r = await read([image(1), image(2)])
    const raw = (r as { raw: { readable: boolean; problems: string[] } }).raw
    expect(raw.readable).toBe(false)
    expect(raw.problems).toEqual(['Small print.', 'Page 2 is blurred.'])
  })

  it('a readable page 2 adds no problems of its own', async () => {
    stub((p) => answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }], { problems: p === 1 ? ['Note one.'] : ['Note two.'] })))
    const r = await read([image(1), image(2)])
    expect((r as { raw: { readable: boolean; problems: string[] } }).raw).toMatchObject({ readable: true, problems: ['Note one.'] })
  })

  it('what every call used is added up', async () => {
    stub((p) => answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]), { input_tokens: 1000 * p, output_tokens: 100 * p, input_tokens_details: { cached_tokens: 200 } } as never))
    const r = await read([image(1), image(2), image(3)])
    expect(used(r)).toEqual({ model: 'test-model', textIn: 800 + 1800 + 2800, textCachedIn: 600, textOut: 600 })
  })

  it('all calls start before any answers (not one after another)', async () => {
    const release: (() => void)[] = []
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const p = Number(/boxes on page (\d+) of/.exec(String(JSON.parse(String(init.body)).input[0].content.at(-1).text))?.[1])
      return new Promise<Response>((done) => release.push(() => done(answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }])))))
    })
    const reading = read([image(1), image(2), image(3)])
    await vi.waitFor(() => expect(release).toHaveLength(3))
    release.forEach((go) => go())
    expect((await reading).ok).toBe(true)
  })
})

describe('a page that fails fails the whole read, and what was spent is kept', () => {
  it('a 502 on one page: the plain message, and the other pages’ usage', async () => {
    stub((p) => (p === 2 ? new Response('upstream broke', { status: 502 }) : answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]), usage(1000, 400))))
    const r = await read([image(1), image(2), image(3)])
    expect(r).toMatchObject({ ok: false, status: 502, error: 'The form couldn’t be read just now. Please try again.', usage: { textIn: 2000, textOut: 800 } })
    expect((r as { detail: string }).detail).toContain('page 2 of 3')
  })

  it('a page that gets no reply in time: 502, the others’ usage kept', async () => {
    stub((p) => (p === 3 ? null : answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]), usage(500, 100))))
    const r = await read([image(1), image(2), image(3)])
    expect(r).toMatchObject({ ok: false, status: 502, usage: { textIn: 1000, textOut: 200 } })
  })

  it('a page cut short (incomplete) fails the read with the long-form message, its usage counted', async () => {
    stub((p) => (p === 1 ? new Response(JSON.stringify({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [], usage: usage(900, 12000) }), { status: 200 }) : answer(page([{ title: 'S2', fields: [field('B2')] }]), usage(900, 300))))
    const r = await read([image(1), image(2)])
    expect(r).toMatchObject({ ok: false, status: 502, error: 'This form is long, and Assisa couldn’t finish reading it. Please try again.', usage: { textIn: 1800, textOut: 12300 } })
  })

  it('a page with no form in its reply fails the read', async () => {
    stub((p) => (p === 2 ? new Response(JSON.stringify({ status: 'completed', output_text: 'null' }), { status: 200 }) : answer(page([{ title: 'S1', fields: [field('B1')] }]))))
    expect(await read([image(1), image(2)])).toMatchObject({ ok: false, status: 502 })
  })
})

describe('a busy reader (429)', () => {
  it('a page told 429 is asked once more after a short wait, and the read goes on', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    stub((p, n) => (p === 2 && n === 1 ? new Response('busy', { status: 429 }) : answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]))))
    const reading = read([image(1), image(2)])
    await vi.advanceTimersByTimeAsync(2000)
    const r = await reading
    expect(r.ok).toBe(true)
    expect(sent.filter((s) => s.page === 2)).toHaveLength(2)
    expect(sent.filter((s) => s.page === 1)).toHaveLength(1)
  })

  it('a page still busy on its second ask is not asked a third time: the read says 429, the others’ usage kept', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    stub((p) => (p === 2 ? new Response('busy', { status: 429 }) : answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]), usage(700, 200))))
    const reading = read([image(1), image(2)])
    await vi.advanceTimersByTimeAsync(2000)
    const r = await reading
    expect(r).toMatchObject({ ok: false, status: 429, usage: { textIn: 700, textOut: 200 } })
    expect(sent.filter((s) => s.page === 2)).toHaveLength(2)
  })
})

describe('joining the pages', () => {
  it('a section that runs over the page break (same title) is one section', async () => {
    stub((p) => answer(page([{ title: p === 1 ? 'Personal details' : ' personal DETAILS ', fields: [field(`Box ${p}`)] }, ...(p === 2 ? [{ title: 'Terms', fields: [field('Signature')] }] : [])])))
    const r = await read([image(1), image(2)])
    if (!r.ok || !r.reading.ok) throw new Error('not read')
    const joined = r.raw as { sections: { title: string; fields: { label: string; page: number }[] }[] }
    expect(joined.sections.map((s) => [s.title, s.fields.map((f) => [f.label, f.page])])).toEqual([
      ['Personal details', [['Box 1', 1], ['Box 2', 2]]],
      ['Terms', [['Signature', 2]]],
    ])
  })

  it('a next page that starts with no title carries on the last section', async () => {
    stub((p) => answer(page([{ title: p === 1 ? 'Next of kin' : '', fields: [field(`Box ${p}`)] }])))
    const r = await read([image(1), image(2)])
    expect((r as { raw: { sections: { title: string; fields: unknown[] }[] } }).raw.sections.map((s) => [s.title, s.fields.length])).toEqual([['Next of kin', 2]])
  })

  it('a different title on the next page is a new section, and only the first section of a page can join', async () => {
    stub((p) => answer(page([{ title: 'A', fields: [field(`Top ${p}`)] }, { title: 'A', fields: [field(`Again ${p}`)] }])))
    const r = await read([image(1), image(2)])
    expect((r as { raw: { sections: unknown[] } }).raw.sections).toHaveLength(3)
  })

  it('a box on page 2 that only applies after an answer on page 1 is still linked to it', async () => {
    stub((p) =>
      answer(
        p === 1
          ? page([{ title: 'Accounts', fields: [field('Dollar account', { kind: 'yes_no', question: 'Do you want a dollar account?' })] }])
          : page([{ title: 'Dollar details', fields: [field('Dollar account number', { only_if: { box: 'Dollar account', answer: 'Yes' } })] }]),
      ),
    )
    const r = await read([image(1), image(2)])
    if (!r.ok || !r.reading.ok) throw new Error('not read')
    const fields = r.reading.form.fields
    const dollar = fields.find((f) => f.label === 'Dollar account')!
    const number = fields.find((f) => f.label === 'Dollar account number')!
    expect(number.when).toEqual({ key: dollar.key, is: 'Yes' })
  })
})

describe('everything else is read in one call, as ever', () => {
  const one = () => answer(page([{ title: 'S', fields: [field('Only box')] }]), usage(1200, 300))

  it('one photo: one call, the whole form asked for, no cache key', async () => {
    stub(one)
    const r = await read([image(1)])
    expect(sent).toHaveLength(1)
    expect(sent[0].body.input[0].content[0].text).toBe('Read this blank form, every page, front to back.')
    expect(sent[0].body.max_output_tokens).toBe(24000)
    expect(sent[0].body.prompt_cache_key).toBeUndefined()
    expect(r).toMatchObject({ ok: true, usage: { textIn: 1200, textOut: 300 } })
  })

  it('a PDF sent whole: one call', async () => {
    stub(one)
    expect((await read([pdf])).ok).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0].body.input[0].content.map((c) => c.type)).toEqual(['input_text', 'input_file'])
    expect(sent[0].body.max_output_tokens).toBe(24000)
  })

  it('a Word file: one call', async () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>Full name</w:t></w:r></w:p></w:body></w:document>'
    const data = deflateRawSync(Buffer.from(xml, 'utf8'))
    const name = Buffer.from('word/document.xml')
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt16LE(name.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt16LE(name.length, 28)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(1, 10)
    const centralAt = local.length + name.length + data.length
    end.writeUInt32LE(centralAt, 16)
    const docx = Buffer.concat([local, name, data, central, name, end])
    stub(one)
    const word: Upload = { name: 'form.docx', kind: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', data: docx }
    expect((await read([word])).ok).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0].body.input[0].content[1].text).toContain('Full name')
  })

  it('a single call that fails still reports the plain failure with its usage', async () => {
    stub(() => new Response('nope', { status: 500 }))
    expect(await read([image(1)])).toMatchObject({ ok: false, status: 502, error: 'The form couldn’t be read just now. Please try again.' })
  })

  it('practice mode sends nothing', async () => {
    const fetched = vi.fn()
    vi.stubGlobal('fetch', fetched)
    const r = await readForm({ key: undefined, model: 'test-model', mock: true, files: [image(1), image(2)], id: 'f1' })
    expect(r.ok).toBe(true)
    expect(fetched).not.toHaveBeenCalled()
  })
})

describe('the request is built so its shared start can be cached', () => {
  it('the page-specific words come last, after every page image, and the earlier part is the same in every call', async () => {
    stub((p) => answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }])))
    await read([image(1), image(2), image(3)])
    const bodies = sent.map((s) => s.body.input[0].content)
    for (const content of bodies) {
      expect(content.slice(0, -1).map((c) => c.type)).toEqual(['input_text', 'input_image', 'input_image', 'input_image'])
      expect(content.at(-1)?.type).toBe('input_text')
    }
    expect(new Set(bodies.map((c) => JSON.stringify(c.slice(0, -1)))).size).toBe(1)
    expect(new Set(bodies.map((c) => c.at(-1)?.text)).size).toBe(3)
  })

  it('each call is told to name an earlier box on another page by its printed words', async () => {
    stub((p) => answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }])))
    await read([image(1), image(2)])
    for (const s of sent) expect(s.body.input[0].content.at(-1)?.text).toMatch(/only_if by its words as printed/)
  })
})

describe('a box one call puts on another page', () => {
  const flat = (r: unknown) => (r as { raw: { sections: { fields: { label: string; page: number }[] }[] } }).raw.sections.flatMap((s) => s.fields.map((f) => [f.label, f.page]))

  it('is dropped when that page’s own reading has the same box (by label, or by printed words)', async () => {
    stub((p) =>
      answer(
        p === 1
          ? page([{ title: 'Details', fields: [field('Full name', { page: 1 }), field('Phone number', { printed_text: 'Tel. No.', page: 1 })] }])
          : page([{ title: 'More', fields: [field('Full name', { page: 1 }), field('Telephone', { printed_text: 'TEL NO', page: 1 }), field('Signature', { page: 2 })] }]),
      ),
    )
    expect(flat(await read([image(1), image(2)]))).toEqual([['Full name', 1], ['Phone number', 1], ['Signature', 2]])
  })

  it('is kept, on its own call’s page, when the page it names has no such box (a call may call its own page 1 by mistake)', async () => {
    stub((p) => answer(p === 1 ? page([{ title: 'Details', fields: [field('Full name', { page: 1 })] }]) : page([{ title: 'Terms', fields: [field('Witness name', { page: 1 }), field('Date', { page: 2 })] }])))
    expect(flat(await read([image(1), image(2)]))).toEqual([['Full name', 1], ['Witness name', 2], ['Date', 2]])
  })

  it('is never lost when two calls each put the same box on the other’s page', async () => {
    stub((p) => answer(page([{ title: `S${p}`, fields: [field('Date', { page: p === 1 ? 2 : 1 })] }])))
    expect(flat(await read([image(1), image(2)])).length).toBeGreaterThanOrEqual(1)
  })

  it('a section whose boxes were all repeats is left out, not kept empty', async () => {
    stub((p) => answer(p === 1 ? page([{ title: 'Details', fields: [field('Full name', { page: 1 })] }]) : page([{ title: 'Again', fields: [field('Full name', { page: 1 })] }, { title: 'Terms', fields: [field('Signature', { page: 2 })] }])))
    const r = await read([image(1), image(2)])
    expect((r as { raw: { sections: { title: string }[] } }).raw.sections.map((s) => s.title)).toEqual(['Details', 'Terms'])
  })
})

describe('a link to a box on an earlier page, named by its printed words', () => {
  it('a box on page 2 that names the page 1 box by its printed words is still linked to it', async () => {
    stub((p) =>
      answer(
        p === 1
          ? page([{ title: 'Accounts', fields: [field('Dollar account', { printed_text: 'US Dollar Domiciliary Account', kind: 'yes_no', question: 'Do you want a dollar account?' })] }])
          : page([{ title: 'Dollar details', fields: [field('Dollar account number', { only_if: { box: 'US Dollar Domiciliary Account', answer: 'Yes' } })] }]),
      ),
    )
    const r = await read([image(1), image(2)])
    if (!r.ok || !r.reading.ok) throw new Error('not read')
    const dollar = r.reading.form.fields.find((f) => f.label === 'Dollar account')!
    const number = r.reading.form.fields.find((f) => f.label === 'Dollar account number')!
    expect(number.when).toEqual({ key: dollar.key, is: 'Yes' })
  })
})

describe('the 50 seconds are shared by a call’s retries', () => {
  /** What each fetch was given as its time limit (the real timer still runs, so nothing is held up). */
  const limits = () => {
    const seen: number[] = []
    const real = AbortSignal.timeout.bind(AbortSignal)
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      seen.push(ms)
      return real(ms)
    })
    return seen
  }

  it('the asking again after a 429 gets what is left of the 50 seconds, not a fresh 50', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const seen = limits()
    stub((p, n) => (p === 1 && n === 1 ? new Response('busy', { status: 429 }) : answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]))))
    const reading = read([image(1), image(2)])
    await vi.advanceTimersByTimeAsync(2000)
    expect((await reading).ok).toBe(true)
    expect(seen).toHaveLength(3)
    expect(seen.filter((ms) => ms === 50_000)).toHaveLength(2) // the two first asks
    expect(seen.filter((ms) => ms < 50_000)).toEqual([48_000]) // the ask again, after the 2 second wait
  })

  it('the try without reasoning, after a 400 about it, gets what is left too', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] })
    const seen = limits()
    let first = true
    vi.stubGlobal('fetch', () => {
      if (first) {
        first = false
        vi.setSystemTime(Date.now() + 12_000) // the first answer took 12 seconds
        return Promise.resolve(new Response('Unsupported parameter: reasoning.effort', { status: 400 }))
      }
      return Promise.resolve(answer(page([{ title: 'S', fields: [field('B')] }])))
    })
    expect((await read([image(1)])).ok).toBe(true)
    expect(seen).toEqual([50_000, 38_000])
  })
})

describe('why a failed reading failed, as the usage dashboard records it (through forms.ts)', () => {
  const failing = async (reply: (p: number) => Response | null) => {
    stub((p) => reply(p))
    const usageStore = memoryFormUsage()
    const handle = apiHandler({ ...keysFromEnv({ OPENAI_API_KEY: 'test-key' }), requestStore: memoryRequestStore(), formStore: memoryFormStore(), formUsage: usageStore })
    const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    try {
      const address = server.address()
      const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
      const png = (n: number) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, n)]).toString('base64')
      const files = [1, 2, 3].map((n) => ({ name: `form page ${n}.png`, type: 'image/png', data: png(n), w: 1000, h: 1414 }))
      const res = await fetch(`${base}/api/forms/read`, { method: 'POST', headers: { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' }, body: JSON.stringify({ files }) })
      const { recent } = await usageStore.summary('demo-local')
      return { status: res.status, why: recent[0]?.why }
    } finally {
      server.close()
    }
  }
  const ok = (p: number) => answer(page([{ title: `S${p}`, fields: [field(`B${p}`)] }]), usage(500, 100))

  it('a page cut short is “Cut short”, though the detail now starts with the page', async () => {
    const out = await failing((p) => (p === 2 ? new Response(JSON.stringify({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [], usage: usage(500, 12000) }), { status: 200 }) : ok(p)))
    expect(out).toEqual({ status: 502, why: 'Cut short: too long to finish' })
  })

  it('a page with no reply in time is “No reply in time”, even when the other pages were paid for', async () => {
    expect(await failing((p) => (p === 3 ? null : ok(p)))).toEqual({ status: 502, why: 'No reply in time' })
  })

  it('a page whose reply has no form is “No form in the reply”', async () => {
    const out = await failing((p) => (p === 1 ? new Response(JSON.stringify({ status: 'completed', output_text: 'null', usage: usage(500, 10) }), { status: 200 }) : ok(p)))
    expect(out).toEqual({ status: 502, why: 'No form in the reply' })
  })
})
