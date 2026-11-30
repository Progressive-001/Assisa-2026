// Bank Privacy Mode's conversation path (server/converse.ts): a reply in her words from a
// de-identified sentence. The sentence and the form are de-identified again on the server, whatever
// the browser sent; the model's reply is checked before it goes back, and only a signed, checked
// reply is voiced. The model is a stand-in: nothing is called, and every detail here is made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { apiHandler, keysFromEnv, signingKey, type VoiceKeys } from '../../server/voiceProxy.ts'
import { converseInput, signReply } from '../../server/converse.ts'

const realFetch = globalThis.fetch
/** What the routes answer, as far as these tests read it. */
type Answer = { reply?: string | null; token?: string; privacy?: Record<string, unknown> }
let calls: { url: string; body: string }[] = []
/** What the stand-in model replies next. */
let modelSays: string | null = null
const servers: Server[] = []

const DETAILS = {
  name: 'Adaeze Okonkwo',
  phone: '0803 123 4567',
  email: 'ada.okonkwo@example.com',
  account: '0123456789',
  address: '12 Allen Avenue, Ikeja',
  reference: 'FT2345678901',
  amount: '₦200,000',
  date: '25 November 2026',
  pin: '4321',
}
const ALL = Object.values(DETAILS)
const RAW = `My name is ${DETAILS.name}, my phone is ${DETAILS.phone}, email ${DETAILS.email}, account ${DETAILS.account}. I live at ${DETAILS.address}. The reference is ${DETAILS.reference}. I sent ${DETAILS.amount} on ${DETAILS.date} and my PIN is ${DETAILS.pin}. What happens next?`

beforeAll(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (target: string | URL | Request, init?: RequestInit) => {
    const url = String(target instanceof Request ? target.url : target)
    if (url.startsWith('http://127.0.0.1')) return realFetch(target, init)
    calls.push({ url, body: String(init?.body ?? '') })
    if (url.includes('/v1/responses')) return Response.json({ output_text: JSON.stringify({ reply: modelSays }), usage: { input_tokens: 10, output_tokens: 10 } })
    if (url.startsWith('https://api.openai.com/')) return new Response(new Uint8Array([0, 0, 1, 0]), { status: 200 })
    throw new Error(`No network in tests: ${url}`)
  })
})
afterEach(() => void (calls = []))
afterAll(() => {
  for (const server of servers) server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function serve(keys: VoiceKeys) {
  const handle = apiHandler(keys)
  const server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 404
      res.end()
    }),
  )
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  servers.push(server)
  const address = server.address()
  return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

const SET_UP = { OPENAI_API_KEY: 'stand-in', OPENAI_SPEECH: 'speech', GUEST_LIMITS: 'off' }
const PASSWORD = 'synthetic-pass-converse-1'
const accounts = async () =>
  staffAuthFromEnv(
    {
      STAFF_ACCOUNTS: JSON.stringify([{ email: 'c.three@examplebank.com', name: 'C. Three', branch: 'Yaba Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
    },
    () => {},
  )
const outside = { 'X-Forwarded-For': '203.0.113.9' }
const signIn = async (base: string) => {
  const res = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'c.three@examplebank.com', password: PASSWORD, kiosk: true }) })
  expect(res.status).toBe(200)
  return { Cookie: String(res.headers.get('set-cookie')).split(';')[0] }
}
const post = (base: string, path: string, headers: Record<string, string>, body: unknown) =>
  realFetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...headers }, body: JSON.stringify(body) })

/** The complaint form's state, as a changed browser might send it: values where states belong. */
const complaintForm = {
  name: 'Transaction complaint',
  fields: [
    { label: 'Customer name', question: 'May I know your name, please?', state: 'captured', value: DETAILS.name },
    { label: `Phone number ${DETAILS.phone}`, question: 'What’s the best phone number?', state: 'captured' },
    { label: 'Amount', question: 'How much money was it?', state: DETAILS.amount },
  ],
}

describe('the conversation path, in Bank Privacy Mode', () => {
  let base = ''
  let keys: VoiceKeys
  let who: Record<string, string> = {}
  beforeAll(async () => {
    keys = { ...keysFromEnv(SET_UP), staff: await accounts() }
    base = await serve(keys)
    who = await signIn(base)
  })

  it('says it is on, in the status answer', async () => {
    const status = await (await realFetch(`${base}/api/voice/status`, { headers: { ...outside, ...who } })).json() as Answer
    expect(status.privacy).toMatchObject({ bank: true, replies: true })
  })

  it('an off-topic question gets a sensible reply, and nothing private goes out, whatever the browser sent', async () => {
    modelSays = 'I see. Once the form is complete, you check it on the screen and a member of staff takes it from there. How much money was it?'
    const res = await post(base, '/api/converse', who, { sentence: RAW, form: complaintForm, asking: { label: 'Amount', question: 'How much money was it?' }, language: 'en' })
    expect(res.status).toBe(200)
    const data = await res.json() as Answer
    expect(data.reply).toBe(modelSays)
    expect(typeof data.token).toBe('string')
    expect(calls).toHaveLength(1)
    const sent = JSON.parse(calls[0].body)
    expect(sent.store).toBe(false)
    for (const d of ALL) expect(calls[0].body, `carried ${d}`).not.toContain(d)
    expect(calls[0].body).not.toMatch(/Adaeze|Okonkwo|0803|4321|Allen/)
    const input = JSON.parse(sent.input)
    expect(input.sentence).toContain('What happens next?')
    expect(input.sentence).toMatch(/\[NAME\]/)
    // Only labels, questions and states: no value field, no value where a state belongs.
    expect(input.form.fields.map((f: { state: string }) => f.state)).toEqual(['captured', 'captured', 'missing'])
    expect(Object.keys(input.form.fields[0]).sort()).toEqual(['label', 'question', 'state'])
  })

  it('a reply that tries to carry a value, a placeholder or a promise is replaced by her fixed line (null)', async () => {
    for (const bad of [
      `Thank you ${DETAILS.name}, your number ${DETAILS.phone} is on file.`,
      'Your account [ACCOUNT] is fine.',
      'Don’t worry, you will be refunded within 24 hours.',
      'Your complaint has been resolved.',
      'I’ve noted your amount.',
      'Please email help@examplebank.com.',
    ]) {
      modelSays = bad
      const data = await (await post(base, '/api/converse', who, { sentence: 'Will I get my money back?', form: complaintForm, asking: null, language: 'en' })).json() as Answer
      expect(data, bad).toEqual({ reply: null })
    }
  })

  it('voices a signed, checked reply with her fixed question after it; refuses an unsigned or altered one', async () => {
    const reply = 'That’s a fair question to ask, and a good one. Someone at the desk will go through it with you.'
    const question = 'How much money was involved?'
    const token = signReply(signingKey(keys), reply)
    const tts = (body: Record<string, unknown>) => post(base, '/api/tts', who, { provider: 'openai', voice: 'marin', ...body })
    calls = []
    expect((await tts({ text: `${reply} ${question}`, generated: [{ text: reply, token }] })).status).toBe(200)
    expect(calls).toHaveLength(1)
    // Unsigned, a wrong signature, or a detail slipped in beside it: refused, nothing sent.
    calls = []
    expect((await tts({ text: `${reply} ${question}` })).status).toBe(403)
    expect((await tts({ text: `${reply} ${question}`, generated: [{ text: reply, token: 'forged' }] })).status).toBe(403)
    expect((await tts({ text: `${reply} Your phone is ${DETAILS.phone}.`, generated: [{ text: reply, token }] })).status).toBe(403)
    const sneaky = `You can call ${DETAILS.phone}.`
    expect((await tts({ text: sneaky, generated: [{ text: sneaky, token: signReply(signingKey(keys), sneaky) }] })).status).toBe(403)
    expect(calls).toEqual([])
  })

  it('works from any uploaded form’s own fields, not only the bank’s', async () => {
    modelSays = 'Next of kin is the person the hospital should contact if they can’t reach you, usually a close relative. Who would you like to put down?'
    const clinic = {
      name: 'Lagos Clinic patient registration',
      fields: [
        { label: 'Patient name', question: 'What is the patient’s full name?', state: 'captured' },
        { label: 'Next of kin', question: 'Who is your next of kin?', state: 'missing' },
        { label: 'Blood group', question: 'What is your blood group?', state: 'missing' },
      ],
    }
    const data = await (await post(base, '/api/converse', who, { sentence: 'What does next of kin mean?', form: clinic, asking: { label: 'Next of kin', question: 'Who is your next of kin?' }, language: 'en' })).json() as Answer
    expect(data.reply).toBe(modelSays)
    const sent = JSON.parse(calls[0].body)
    expect(sent.instructions).toMatch(/Never assume it is a bank form/)
    expect(JSON.parse(sent.input).form.name).toBe('Lagos Clinic patient registration')
  })

  it('PRIVATE_REPLIES=off: the path is closed, and nothing is sent', async () => {
    const closed = await serve({ ...keysFromEnv({ ...SET_UP, PRIVATE_REPLIES: 'off' }), staff: await accounts() })
    const me = await signIn(closed)
    const res = await post(closed, '/api/converse', me, { sentence: 'What happens next?', form: complaintForm, asking: null })
    expect(res.status).toBe(403)
    const status = await (await realFetch(`${closed}/api/voice/status`, { headers: { ...outside, ...me } })).json() as Answer
    expect(status.privacy).toMatchObject({ bank: true, replies: false })
    expect(calls).toEqual([])
  })
})

describe('what the model may see, rebuilt on the server', () => {
  it('de-identifies the sentence, labels and questions, and keeps only known states', () => {
    const input = converseInput({ sentence: RAW, form: complaintForm, asking: { label: `Phone ${DETAILS.phone}`, question: 'x' } })!
    const text = JSON.stringify(input)
    for (const d of ALL) expect(text).not.toContain(d)
    expect(input.form.fields[2].state).toBe('missing')
  })

  it('outside Bank Privacy Mode (the public demo), the path is not there', async () => {
    const demo = await serve(keysFromEnv(SET_UP))
    const res = await post(demo, '/api/converse', { 'X-Assisa-Guest': '1' }, { sentence: 'Hello', form: complaintForm, asking: null })
    expect(res.status).toBe(403)
  })
})
