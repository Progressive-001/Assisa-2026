// Raw personal details posted straight at each route, as a changed browser could (the owner's brief,
// §6): listening, understanding and speaking. In Bank Privacy Mode every such request is refused on
// the server and nothing of it goes to an outside service. Her own fixed lines, the new conversational
// ones included, are still said, with only their own words sent. Outside the mode, the public demo
// works as before. The outside services are stand-ins; every detail here is made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { EN } from '../../src/features/language/lines/en.ts'
import { PCM } from '../../src/features/language/lines/pcm.ts'

const realFetch = globalThis.fetch
const outside = { 'X-Forwarded-For': '203.0.113.7' }
const GUEST = { 'X-Assisa-Guest': '1' }
let calls: { url: string; body: string }[] = []
const servers: Server[] = []

/** Every kind of private detail the brief names (all made up). */
const DETAILS = {
  name: 'Adaeze Okonkwo',
  phone: '0803 123 4567',
  email: 'ada.okonkwo@example.com',
  account: '0123456789',
  bvn: '22123456789',
  nin: '12345678901',
  otp: '483920',
  pin: '4321',
  password: 'Sunflower#2026',
  address: '12 Allen Avenue, Ikeja',
  reference: 'FT2345678901',
  amount: '₦200,000',
  date: '25 November 2026',
}
const ALL = Object.values(DETAILS)
const RAW = `My name is ${DETAILS.name}, phone ${DETAILS.phone}, email ${DETAILS.email}, account ${DETAILS.account}, BVN ${DETAILS.bvn}, NIN ${DETAILS.nin}, the OTP is ${DETAILS.otp}, my PIN is ${DETAILS.pin}, password ${DETAILS.password}, I live at ${DETAILS.address}, reference ${DETAILS.reference}, I sent ${DETAILS.amount} on ${DETAILS.date}.`

/** Nothing sent anywhere outside carries any of the details. */
const nothingPrivateWentOut = () => {
  for (const c of calls) for (const d of ALL) expect(c.body, `${c.url} carried ${d}`).not.toContain(d)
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

const SET_UP = { OPENAI_API_KEY: 'stand-in', GEMINI_API_KEY: 'stand-in', OPENAI_SPEECH: 'speech', GUEST_LIMITS: 'off' }
const PASSWORD = 'synthetic-pass-raw-1'
const accounts = async () =>
  staffAuthFromEnv(
    {
      STAFF_ACCOUNTS: JSON.stringify([{ email: 'b.two@examplebank.com', name: 'B. Two', branch: 'Yaba Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'test-only-secret-not-real-fedcba9876543210',
    },
    () => {},
  )
const signIn = async (base: string, kiosk = false) => {
  const res = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'b.two@examplebank.com', password: PASSWORD, ...(kiosk ? { kiosk } : {}) }) })
  expect(res.status).toBe(200)
  return { Cookie: String(res.headers.get('set-cookie')).split(';')[0] }
}
const post = (base: string, path: string, headers: Record<string, string>, body: Uint8Array<ArrayBuffer> | string, type = 'application/json') =>
  realFetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': type, ...outside, ...headers }, body })
const tts = (base: string, headers: Record<string, string>, fields: Record<string, string>) => post(base, '/api/tts', headers, JSON.stringify({ provider: 'openai', voice: 'marin', ...fields }))
const understandBody = (text: string) =>
  JSON.stringify({ context: { phase: 'story', known: { customerName: DETAILS.name, accountNumber: DETAILS.account }, fields: [{ key: 'amount', label: 'Amount', kind: 'money' }] }, text })
/** A "recording" whose bytes are the details, as a changed browser could send them. */
const recording = () => new TextEncoder().encode(`RIFF....WAVE ${RAW} `.repeat(200))

describe('Bank Privacy Mode: raw personal details posted at every route', () => {
  let base = ''
  let sessions: Record<string, string>[] = []
  beforeAll(async () => {
    base = await serve({ ...keysFromEnv(SET_UP), staff: await accounts() })
    sessions = [await signIn(base), await signIn(base, true)]
  })

  it('listening: refused, unread, and passed to no one (the desk and the kiosk)', async () => {
    for (const who of sessions) {
      const res = await post(base, `/api/stt?names=${encodeURIComponent(DETAILS.name)}`, who, recording(), 'audio/wav')
      expect(res.status).toBe(403)
      expect(await res.json()).toMatchObject({ detail: 'on-device' })
    }
    expect(calls).toEqual([])
  })

  it('understanding: refused; no model is sent the sentence, redacted or not', async () => {
    for (const who of sessions) {
      const res = await post(base, '/api/understand', who, understandBody(RAW))
      expect(res.status).toBe(403)
    }
    expect(calls).toEqual([])
  })

  it('speaking: every detail, every way of asking, both voices, both languages: refused, and nothing sent', async () => {
    const lines = [RAW, ...ALL.map((d) => `Thank you. I’ve noted ${d}.`), ...ALL]
    for (const who of sessions) {
      for (const text of lines) {
        const asks: Record<string, string>[] = [{ text }, { text, provider: 'gemini', voice: 'Sulafat' }, { text, language: 'pcm' }]
        for (const fields of asks) {
          const res = await tts(base, who, fields)
          expect(res.status, text).toBe(403)
        }
        const byAddress = await realFetch(`${base}/api/tts?${new URLSearchParams({ provider: 'openai', text, voice: 'marin' })}`, { headers: { ...outside, ...who } })
        expect(byAddress.ok, text).toBe(false)
      }
      // An approved line can't carry a detail out beside it either.
      const fixed = 'What can I help you with today?'
      expect((await tts(base, who, { text: fixed, pronounce: `Say ${DETAILS.name} slowly` })).status).toBe(403)
      expect((await tts(base, who, { text: fixed, style: `warm; account ${DETAILS.account}` })).status).toBe(403)
      expect((await tts(base, who, { text: fixed, voice: DETAILS.email })).status).toBe(200)
    }
    // Only the last request (an approved line, with an unknown voice name that falls back) was said.
    expect(calls).toHaveLength(sessions.length)
    nothingPrivateWentOut()
  })

  it('her new conversational lines and the staff-read line are said, with only their own words sent', async () => {
    const who = sessions[1]
    for (const language of ['en', 'pcm'] as const) {
      const L = language === 'pcm' ? PCM : EN
      const own = [...L.natural.noted, ...L.natural.declined, ...L.natural.empathy, ...L.natural.understood, ...L.natural.clarify, ...L.natural.transition, ...Object.values(L.natural.fillers).flat(), L.staffReadsDetails,
        // One voice (27 Nov 2026): her safe lines in place of a detail, and the name she asks to be spelled.
        ...L.natural.onScreen, ...L.natural.onScreenNoted, ...L.natural.onScreenCheck, ...L.natural.onScreenName, L.nameSpellOrType, L.onScreenNotedYour({ label: 'phone number' }), L.isOnScreenRight({ label: 'account number' })]
      for (const text of own) {
        calls = []
        const res = await tts(base, who, { text, ...(language === 'pcm' ? { language } : {}) })
        expect(res.status, text).toBe(200)
        expect(calls).toHaveLength(1)
        expect(JSON.parse(calls[0].body)).toMatchObject({ input: text })
      }
    }
  })
})

describe('outside Bank Privacy Mode: the public demo works as today', () => {
  let demo = ''
  beforeAll(async () => void (demo = await serve(keysFromEnv(SET_UP))))

  it('a visitor is heard, understood (private details taken out on the server first) and spoken to', async () => {
    const listen = await post(demo, '/api/stt', GUEST, new Uint8Array(64000), 'audio/wav')
    expect(listen.status).toBe(200)
    const understood = await post(demo, '/api/understand', GUEST, understandBody(`I sent 20,000 naira yesterday and my BVN is ${DETAILS.bvn}`))
    expect(understood.status).toBe(200)
    const spoken = await tts(demo, GUEST, { text: 'Thank you, Ada. I’ve noted ₦20,000.' })
    expect(spoken.status).toBe(200)
    expect(calls.map((c) => c.url)).toEqual(['https://api.openai.com/v1/audio/transcriptions', 'https://api.openai.com/v1/responses', 'https://api.openai.com/v1/audio/speech'])
    expect(calls[1].body).not.toContain(DETAILS.bvn)
  })
})
