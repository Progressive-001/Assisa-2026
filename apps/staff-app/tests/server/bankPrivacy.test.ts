// Bank Privacy Mode (server/bankPrivacy.ts): on a bank's own deployment, a signed-in session's
// listening, understanding and customer details never leave for an outside service, whatever the
// browser asks for. Everything here is posted straight at the server's routes, as a changed browser
// would, with the outside services played by stand-ins: nothing is sent anywhere, and the keys,
// accounts and passwords are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { bankPrivacy, guestDemoOpen, privacyFromEnv } from '../../server/bankPrivacy.ts'
import { memoryFormStore, type FormRecord } from '../../server/formStore.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'

const realFetch = globalThis.fetch
const outside = { 'X-Forwarded-For': '203.0.113.9' } // as on a deployment
const GUEST = { 'X-Assisa-Guest': '1' }

/** Every call the server made to an outside service: where, and what it carried. */
let calls: { url: string; body: string }[] = []
const servers: Server[] = []

async function serve(keys: VoiceKeys) {
  const handle = apiHandler(keys)
  const server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  servers.push(server)
  const address = server.address()
  return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
}

beforeAll(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (target: string | URL | Request, init?: RequestInit) => {
    const url = String(target instanceof Request ? target.url : target)
    if (url.startsWith('http://127.0.0.1')) return realFetch(target, init)
    const body = init?.body instanceof FormData ? [...init.body.entries()].map(([k, v]) => `${k}=${typeof v === 'string' ? v : '(file)'}`).join('&') : String(init?.body ?? '')
    calls.push({ url, body })
    if (url.includes('/audio/transcriptions')) return Response.json({ text: 'stand-in words' })
    if (url.includes('/v1/responses')) return Response.json({ output_text: 'null' })
    if (url.startsWith('https://api.openai.com/')) return new Response(new Uint8Array([0, 0, 1, 0]), { status: 200 })
    if (url.startsWith('https://generativelanguage.googleapis.com/')) return new Response(`data: ${JSON.stringify({ delta: { type: 'audio', data: Buffer.from([0, 0, 1, 0]).toString('base64') } })}\n\n`, { status: 200 })
    throw new Error(`No network in tests: ${url}`)
  })
})
afterEach(() => void (calls = []))
afterAll(() => {
  for (const server of servers) server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Both voices set up. The old OpenAI speech model, so a stand-in can answer it.
const SET_UP = { OPENAI_API_KEY: 'stand-in', GEMINI_API_KEY: 'stand-in', OPENAI_SPEECH: 'speech', GUEST_LIMITS: 'off' }
const PASSWORD = 'synthetic-pass-privacy-1'
const accounts = async () =>
  staffAuthFromEnv(
    {
      STAFF_ACCOUNTS: JSON.stringify([{ email: 'a.one@examplebank.com', name: 'A. One', branch: 'Ikoyi Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
    },
    () => {},
  )
const signIn = async (base: string, kiosk = false) => {
  const res = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a.one@examplebank.com', password: PASSWORD, ...(kiosk ? { kiosk } : {}) }) })
  expect(res.status).toBe(200)
  return { Cookie: String(res.headers.get('set-cookie')).split(';')[0] }
}

const say = (base: string, headers: Record<string, string>, text: string, more: Record<string, string> = {}) =>
  realFetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...headers }, body: JSON.stringify({ provider: 'openai', text, voice: 'marin', ...more }) })
type Status = { privacy: { bank: boolean }; demo: { open: boolean } }
const status = async (base: string) => (await (await realFetch(`${base}/api/voice/status`)).json()) as Status

describe('the two settings', () => {
  it('Bank Privacy Mode is on wherever staff accounts are set up, and off without them', () => {
    expect(bankPrivacy({})).toBe(false)
    expect(bankPrivacy({ staff: {} })).toBe(true)
    expect(bankPrivacy({ staff: {}, bankPrivacy: false })).toBe(false)
    expect(bankPrivacy({ bankPrivacy: true })).toBe(true)
  })

  it('"Try the demo" is off wherever Bank Privacy Mode is on, unless the setting opens it', () => {
    expect(guestDemoOpen({})).toBe(true)
    expect(guestDemoOpen({ staff: {} })).toBe(false)
    expect(guestDemoOpen({ staff: {}, guestDemo: true })).toBe(true)
    expect(guestDemoOpen({ staff: {}, bankPrivacy: false })).toBe(true)
    expect(guestDemoOpen({ guestDemo: false })).toBe(false)
  })

  it('only "on" and "off" set them: anything else is the safe default', () => {
    expect(privacyFromEnv({})).toEqual({ bankPrivacy: undefined, guestDemo: undefined })
    expect(privacyFromEnv({ BANK_PRIVACY: 'on', GUEST_DEMO: 'on' })).toEqual({ bankPrivacy: true, guestDemo: true })
    expect(privacyFromEnv({ BANK_PRIVACY: 'off', GUEST_DEMO: 'off' })).toEqual({ bankPrivacy: false, guestDemo: false })
    for (const value of ['', '0', '1', 'true', 'false', 'no', 'OFF']) expect(privacyFromEnv({ BANK_PRIVACY: value, GUEST_DEMO: value })).toEqual({ bankPrivacy: undefined, guestDemo: undefined })
    expect(keysFromEnv({ BANK_PRIVACY: 'on' }).bankPrivacy).toBe(true)
  })
})

describe('a deployment without staff accounts (a laptop, the public demo site)', () => {
  let base = ''
  beforeAll(async () => void (base = await serve(keysFromEnv({ ...SET_UP, STAFF_PASSCODE: 'branch-test' }))))

  it('is not in Bank Privacy Mode, and the demo is open: everything works as before', async () => {
    expect(await status(base)).toMatchObject({ privacy: { bank: false }, demo: { open: true } })
    const line = 'Thank you. I’ve noted your account number, ending in 4884.'
    expect((await say(base, GUEST, line)).status).toBe(200)
    expect((await say(base, { 'X-Assisa-Staff': 'branch-test' }, line)).status).toBe(200)
    expect(calls).toHaveLength(2)
  })

  it('the right passcode is never a guest, whatever the request says about itself', async () => {
    // Asked for the Gemini voice as a "guest", with the staff passcode: it is the staff console, so
    // the line is said by OpenAI (the Gemini voice is for demo visitors only).
    const res = await say(base, { ...GUEST, 'X-Assisa-Staff': 'branch-test' }, 'What can I help you with today?', { provider: 'gemini', voice: 'Sulafat' })
    expect(res.status).toBe(200)
    expect(res.headers.get('X-TTS-Model')).not.toMatch(/gemini/)
    expect(calls.map((c) => c.url).filter((u) => u.includes('googleapis'))).toEqual([])
  })
})

describe('a bank’s own deployment (staff accounts): the demo is switched off', () => {
  let base = ''
  let open = ''
  beforeAll(async () => {
    const staff = await accounts()
    base = await serve({ ...keysFromEnv(SET_UP), staff })
    open = await serve({ ...keysFromEnv({ ...SET_UP, GUEST_DEMO: 'on' }), staff })
  })

  it('says so in its status', async () => {
    expect(await status(base)).toMatchObject({ privacy: { bank: true }, demo: { open: false } })
    expect(await status(open)).toMatchObject({ privacy: { bank: true }, demo: { open: true } })
  })

  it('a request that calls itself a guest is refused at every outside service, and nothing is sent', async () => {
    const speak = await say(base, GUEST, 'What can I help you with today?')
    const listen = await realFetch(`${base}/api/stt`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...outside, ...GUEST }, body: new Uint8Array(4000) })
    const understand = await realFetch(`${base}/api/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...GUEST }, body: JSON.stringify({ context: { phase: 'story', fields: [{ key: 'amount', label: 'Amount', kind: 'money' }] }, text: 'I sent 20,000 naira' }) })
    const form = await realFetch(`${base}/api/demo/form`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...GUEST }, body: '{}' })
    for (const res of [speak, listen, understand, form]) expect(res.status).toBe(403)
    expect(calls).toEqual([])
  })

  it('GUEST_DEMO=on opens it again, for a deployment no customer uses', async () => {
    expect((await say(open, GUEST, 'What can I help you with today?')).status).toBe(200)
    expect(calls).toHaveLength(1)
  })

  it('listening: a recording posted by a signed-in session is refused, and is not passed on to anyone', async () => {
    const recording = new Uint8Array(64000) // two seconds of "speech"
    for (const who of [await signIn(base), await signIn(base, true)]) {
      const res = await realFetch(`${base}/api/stt?expect=name&names=Oyerinde`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...outside, ...who }, body: recording })
      expect(res.status).toBe(403)
      expect(await res.json()).toMatchObject({ detail: 'on-device' })
    }
    // Calling itself a guest doesn't open it either: the session wins (and the demo is off).
    const res = await realFetch(`${open}/api/stt`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...outside, ...GUEST, ...(await signIn(open)) }, body: recording })
    expect(res.status).toBe(403)
    expect(calls).toEqual([])
  })

  it('listening: with BANK_PRIVACY=off the same recording is transcribed, as before', async () => {
    const off = await serve({ ...keysFromEnv({ ...SET_UP, BANK_PRIVACY: 'off' }), staff: await accounts() })
    const res = await realFetch(`${off}/api/stt`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', ...outside, ...(await signIn(off)) }, body: new Uint8Array(64000) })
    expect(res.status).toBe(200)
    expect(calls.map((c) => c.url)).toEqual(['https://api.openai.com/v1/audio/transcriptions'])
  })

  // What a changed browser might post: the customer's sentence as they said it, with everything in it.
  const RAW = {
    context: {
      phase: 'ask',
      asking: { key: 'phone', mode: 'ask' },
      assistant: ['What’s the best phone number to reach you on?'],
      known: { customerName: 'Oyerinde Emmanuel', accountNumber: '0123456789', email: 'emma@example.com', address: '12 Allen Avenue, Ikeja' },
      story: 'I sent 200,000 naira to my brother yesterday and it did not arrive.',
      fields: [{ key: 'phone', label: 'Phone number', kind: 'phone', required: true }],
    },
    text: 'My name is Oyerinde Emmanuel, my number is 0803 123 4567, my BVN is 22123456789 and the reference is FT2345678.',
  }
  const understand = (at: string, headers: Record<string, string>) =>
    realFetch(`${at}/api/understand`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...headers }, body: JSON.stringify(RAW) })

  it('understanding: a sentence posted by a signed-in session is refused, and no model is sent a word of it', async () => {
    for (const who of [await signIn(base), await signIn(base, true)]) {
      const res = await understand(base, who)
      expect(res.status).toBe(403)
      expect(await res.json()).toMatchObject({ detail: 'on-device' })
    }
    expect((await understand(open, { ...GUEST, ...(await signIn(open)) })).status).toBe(403)
    expect(calls).toEqual([])
  })

  it('understanding: with BANK_PRIVACY=off the model is asked as before, with the private details taken out on the server', async () => {
    const off = await serve({ ...keysFromEnv({ ...SET_UP, BANK_PRIVACY: 'off' }), staff: await accounts() })
    expect((await understand(off, await signIn(off))).status).toBe(200)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.openai.com/v1/responses')
    for (const secret of ['0803', '123 4567', '22123456789', '0123456789', 'emma@example.com', 'Allen Avenue']) expect(calls[0].body).not.toContain(secret)
  })

  // Speaking: what a changed browser might ask the outside voice to say.
  const CUSTOMER_LINES = [
    'Your account number is 0123456789.',
    'Your transaction reference is FT2345678.',
    'Your email address is ada.eze@gmail.com.',
    'Nice to meet you, Emmanuel.',
    'Thank you. I’ve noted your phone number, ending in 5 0 0 4.',
    'Oh, I’m sorry to hear that. Okay, so far I have: transfer not received, 200,000 naira, on Wednesday, 25 November 2026.',
    'Let me spell it back, so you can check: A, D, E, 2, 2, 1, at gmail dot com. Is that right?',
    'What can I help you with today? Emmanuel Oyerinde, 12 Allen Avenue, Ikeja',
    'two hundred thousand naira',
  ]

  it('speaking: a line with a customer’s detail is refused, and neither voice is sent a word of it', async () => {
    const desk = await signIn(base)
    const kiosk = await signIn(base, true)
    for (const line of CUSTOMER_LINES) {
      for (const who of [desk, kiosk]) {
        const res = await say(base, who, line)
        expect(res.status, line).toBe(403)
        expect(await res.json()).toMatchObject({ detail: 'on-device' })
      }
      expect((await say(base, desk, line, { provider: 'gemini', voice: 'Sulafat' })).status, line).toBe(403)
    }
    // Nor by its address (the form a fixed line is fetched in, which a CDN may keep).
    const byAddress = await realFetch(`${base}/api/tts?${new URLSearchParams({ provider: 'openai', text: 'Nice to meet you, Emmanuel.', voice: 'marin' })}`, { headers: { ...outside, ...desk } })
    expect(byAddress.status).toBe(403)
    expect(calls).toEqual([])
  })

  it('speaking: an approved fixed line is said, and only its own words are sent', async () => {
    const desk = await signIn(base)
    for (const line of ['What can I help you with today?', 'That’s alright. We can continue without it.', 'Thank you. What’s your account number?', 'Now, tell me what happened.', 'Wetin I fit help you with today?']) {
      const res = await say(base, desk, line)
      expect(res.status, line).toBe(200)
      expect(res.headers.get('Content-Type')).toMatch(/^audio\//)
    }
    expect(calls).toHaveLength(5)
    expect(JSON.parse(calls[0].body)).toMatchObject({ input: 'What can I help you with today?', voice: 'marin' })
  })

  it('speaking: nothing rides along with an approved line (a name to pronounce, a made-up delivery note)', async () => {
    const desk = await signIn(base)
    const line = 'What can I help you with today?'
    expect((await say(base, desk, line, { pronounce: 'Say Oyerinde as "oh-yeh-reen-deh"' })).status).toBe(403)
    expect((await say(base, desk, line, { style: 'the customer is Emmanuel Oyerinde, account 0123456789' })).status).toBe(403)
    expect(calls).toEqual([])
    // Assisa's own delivery notes are fine.
    expect((await say(base, desk, line, { style: 'warm, friendly and natural; a kind, eloquent customer-service officer in a bank branch' })).status).toBe(200)
    expect(calls).toHaveLength(1)
    expect(calls[0].body).not.toContain('Oyerinde')
  })

  it('speaking: the passcode and this machine are held to it too, when the setting is on', async () => {
    const passcode = await serve(keysFromEnv({ ...SET_UP, STAFF_PASSCODE: 'branch-test', BANK_PRIVACY: 'on' }))
    expect((await say(passcode, { 'X-Assisa-Staff': 'branch-test' }, CUSTOMER_LINES[0])).status).toBe(403)
    expect((await say(passcode, { 'X-Assisa-Staff': 'branch-test' }, 'What can I help you with today?')).status).toBe(200)
    // A laptop running the app for itself (no passcode, no accounts), with the setting on: the same.
    const laptop = await serve(keysFromEnv({ ...SET_UP, BANK_PRIVACY: 'on' }))
    const own = (text: string) => realFetch(`${laptop}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'openai', text }) })
    expect((await own(CUSTOMER_LINES[3])).status).toBe(403)
    expect((await own('What can I help you with today?')).status).toBe(200)
    expect(calls).toHaveLength(2)
  })

  it('speaking: a published form’s questions are approved lines; before it is published they are not', async () => {
    const store = memoryFormStore()
    const withForms = await serve({ ...keysFromEnv(SET_UP), staff: await accounts(), formStore: store })
    const desk = await signIn(withForms)
    const question = 'What work do you do for a living?'
    const record = (status: 'draft' | 'published') =>
      ({ form: { id: 'acct', name: 'Account opening', summary: '', identityRequired: false, identityReason: '', fields: [{ key: 'occupation', label: 'Occupation', kind: 'text', route: 'ai', required: true, critical: false, question }] }, status, left: [], notes: [], uploadedAt: 0, uploadedBy: { id: 'a', name: 'A' }, reading: { model: 'x', practice: true } }) as unknown as FormRecord
    await store.put(record('draft'))
    expect((await say(withForms, desk, question)).status).toBe(403)
    const published = await serve({ ...keysFromEnv(SET_UP), staff: await accounts(), formStore: store })
    await store.put(record('published'))
    expect((await say(published, await signIn(published), question)).status).toBe(200)
    expect((await say(published, await signIn(published), 'Okay. I’ve noted your occupation, Trader.')).status).toBe(403)
  })

  it('speaking: with BANK_PRIVACY=off a signed-in session’s lines are said as before', async () => {
    const off = await serve({ ...keysFromEnv({ ...SET_UP, BANK_PRIVACY: 'off' }), staff: await accounts() })
    expect((await say(off, await signIn(off), CUSTOMER_LINES[4])).status).toBe(200)
    expect(calls).toHaveLength(1)
  })

  it('a signed-in session is never a guest: the guest marker changes nothing', async () => {
    const cookie = await signIn(open)
    // With the demo open, a guest would be given the Gemini voice. This is the bank's own session.
    const res = await say(open, { ...GUEST, ...cookie }, 'What can I help you with today?', { provider: 'gemini', voice: 'Sulafat' })
    expect(res.status).toBe(200)
    expect(res.headers.get('X-TTS-Model')).not.toMatch(/gemini/)
    expect(calls.map((c) => c.url).filter((u) => u.includes('googleapis'))).toEqual([])
  })
})
