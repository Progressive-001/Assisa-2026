// Private details are removed on the server before a customer's words reach the understanding
// model, whatever the browser did. Each test posts raw details straight to /api/understand, as a
// changed browser could, and reads what the server then sent to the model (played by a stand-in:
// nothing is sent anywhere).
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { WORKFLOW } from '../../src/data/workflow.ts'
import { OPENAI_RESPONSES } from '../../server/understand.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const realFetch = globalThis.fetch
let server: Server
let base = ''
/** Every request the server made to the model. */
let sent: { url: string; body: string }[] = []

beforeAll(async () => {
  // A key is set (not practice mode), so the model is really asked: by the stand-in below.
  const handle = apiHandler(keysFromEnv({ OPENAI_API_KEY: 'stand-in' }))
  server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
})
afterAll(() => server.close())
afterEach(() => {
  vi.unstubAllGlobals()
  sent = []
})

function standIn() {
  vi.stubGlobal('fetch', async (target: string | URL | Request, init?: RequestInit) => {
    const url = String(target instanceof Request ? target.url : target)
    if (url.startsWith(base)) return realFetch(target, init)
    sent.push({ url, body: String(init?.body) })
    if (url === OPENAI_RESPONSES) return Response.json({ output_text: 'null', usage: { input_tokens: 10, output_tokens: 1 } })
    throw new Error(`unexpected call to ${url}`)
  })
}

const fields = WORKFLOW.fields.map((f) => ({ key: f.key, label: f.label, kind: f.kind, options: f.options, required: f.required }))
const ask = (body: unknown) => realFetch(`${base}/api/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
/** What the model was sent, exactly: the whole outgoing request, as text. */
const outgoing = () => {
  expect(sent).toHaveLength(1)
  expect(sent[0].url).toBe(OPENAI_RESPONSES)
  return sent[0].body
}
type Sent = { context: { known: Record<string, string>; assistant: string[]; story: string; fields: unknown[] } & Record<string, unknown>; message: string }
/** The conversation part of it. */
const input = () => JSON.parse((JSON.parse(outgoing()) as { input: string }).input) as Sent

describe('what the understanding model is sent, when the browser removed nothing', () => {
  it('no BVN, NIN, card number, PIN, OTP or card security code from the message', async () => {
    standIn()
    const text = 'My BVN is 22123456789 and my NIN is 98765432109. The card is 4111 1111 1111 1111, my pin is 4321, the OTP they sent me is 482913 and the CVV is 739. They took 50,000 naira.'
    expect((await ask({ context: { phase: 'story', asking: null, assistant: [], known: {}, story: '', fields }, text })).status).toBe(200)
    const out = outgoing()
    for (const secret of ['22123456789', '98765432109', '4111', '4321', '482913', '739']) expect(out).not.toContain(secret)
    // What the model needs is still there.
    expect(input().message).toContain('50,000 naira')
  })

  it('none of them said as words either', async () => {
    standIn()
    await ask({ context: { phase: 'story', asking: null, assistant: [], known: {}, story: '', fields }, text: 'my nin is one two three four five six seven eight nine zero one and my pin is four three two one' })
    const out = outgoing()
    expect(out).not.toMatch(/12345678901|4321/)
    expect(out).not.toMatch(/one two three four five six seven eight nine/)
    expect(out).not.toMatch(/four three two one/)
  })

  it('no phone number, account number or other long number from the message', async () => {
    standIn()
    await ask({ context: { phase: 'ask', asking: { key: 'phone', mode: 'ask' }, assistant: [], known: {}, story: '', fields }, text: 'Call me on 0803 123 4567 or +234 802 555 0199, the account is 0100984302, oh one oh oh nine eight four three oh two' })
    const out = outgoing()
    expect(out).not.toMatch(/0803|4567|0199|0100984302|984302/)
    expect(input().message).toContain('[number]')
  })

  it('details Assisa already has are sent only as "given": phone, account, email, address, reference', async () => {
    standIn()
    const known = { customerName: 'Ada Obi', amount: '250000', txnDate: '2026-11-20', phone: '0803 123 4567', accountNumber: '0100984302', email: 'ada.obi@example.com', address: '27 Ojodu Bridge, Abeokuta', txnRef: 'FT2345678', complaintType: 'Debited twice' }
    await ask({ context: { phase: 'ask', asking: { key: 'resolution', mode: 'ask' }, assistant: [], known, story: '', fields }, text: 'I want my money back' })
    const out = outgoing()
    for (const detail of ['0803', '4567', '0100984302', 'ada.obi', 'example.com', 'Ojodu', 'Abeokuta', 'FT2345678']) expect(out).not.toContain(detail)
    // The name and the complaint's details are what the model follows the conversation with.
    expect(input().context.known).toEqual({ customerName: 'Ada Obi', amount: '250000', txnDate: '2026-11-20', phone: '(given)', accountNumber: '(given)', email: '(given)', address: '(given)', txnRef: '(given)', complaintType: 'Debited twice' })
  })

  it('on any form, by the kind of detail; and a private number under any other name is not sent', async () => {
    standIn()
    const own = [
      { key: 'customerName', label: 'Full name', kind: 'text', required: true },
      { key: 'kinPhone', label: 'Phone number of next of kin', kind: 'phone' },
      { key: 'kinAddress', label: 'Address of next of kin', kind: 'address' },
      { key: 'occupation', label: 'Occupation', kind: 'text' },
    ]
    const known = { customerName: 'Ada Obi', kinPhone: '0902 044 5004', kinAddress: '4 Allen Avenue, Ikeja', occupation: 'my BVN is 22123456789', skipped: '(not provided)' }
    await ask({ context: { phase: 'ask', asking: null, assistant: [], known, story: '', fields: own, form: 'Account update' }, text: 'I am a trader' })
    expect(outgoing()).not.toMatch(/5004|Allen|Ikeja|22123456789/)
    expect(input().context.known).toEqual({ customerName: 'Ada Obi', kinPhone: '(given)', kinAddress: '(given)', occupation: '(given)', skipped: '(not provided)' })
  })

  it('Assisa’s own lines and the story so far are cleaned too', async () => {
    standIn()
    const assistant = ['Okay, I have noted 0100984302.', 'Your card 5399 8312 3456 7890 will be blocked.', 'Is your number 0803 123 4567?']
    const story = 'They debited me twice. My PIN is 4321 and my NIN is 12345678901, card 4111 1111 1111 1111.'
    await ask({ context: { phase: 'ask', asking: null, assistant, known: {}, story, fields }, text: 'yes' })
    expect(outgoing()).not.toMatch(/0100984302|5399|7890|0803|4567|4321|12345678901|4111/)
    expect(input().context.story).toContain('They debited me twice.')
  })

  it('anything else a browser adds is left out', async () => {
    standIn()
    await ask({ context: { phase: 'ask', asking: null, assistant: [], known: {}, story: '', fields, notes: 'BVN 22123456789', customer: { phone: '0803 123 4567' } }, text: 'yes', bvn: '22123456789' })
    expect(outgoing()).not.toMatch(/22123456789|0803|4567|notes/)
    expect(Object.keys(input().context).sort()).toEqual(['asking', 'assistant', 'fields', 'known', 'phase', 'story'])
  })

  it('a message with nothing to understand is refused before the model is asked', async () => {
    standIn()
    expect((await ask({ context: { fields }, text: '   ' })).status).toBe(400)
    expect((await ask({ context: { fields: [] }, text: 'hello' })).status).toBe(400)
    expect((await ask({ text: 'hello' })).status).toBe(400)
    expect(sent).toHaveLength(0)
  })
})
