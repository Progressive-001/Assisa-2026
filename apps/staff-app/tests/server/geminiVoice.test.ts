// The second voice (Google Gemini) runs on a free allowance whose data terms aren't confirmed. A
// signed-in session's lines are never sent to it, unless GEMINI_STAFF_VOICE=on says the bank agreed;
// "Try the demo" visitors get it as before. Both voice services are played by stand-ins here:
// nothing is sent anywhere, and the keys, accounts and passwords are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv, mayUseGemini, type VoiceKeys } from '../../server/voiceProxy.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'

const realFetch = globalThis.fetch
const OPENAI = 'https://api.openai.com/'
const GOOGLE = 'https://generativelanguage.googleapis.com/'
const LINE = 'Thank you. I’ve noted your account number, ending in 4884.'
const outside = { 'X-Forwarded-For': '203.0.113.9' } // as on a deployment

/** Every call the server made to a voice service: where, and what it carried. */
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
    calls.push({ url, body: String(init?.body ?? '') })
    if (url.startsWith(OPENAI)) return new Response(new Uint8Array([0, 0, 1, 0]), { status: 200 })
    if (url.startsWith(GOOGLE)) return new Response(`data: ${JSON.stringify({ delta: { type: 'audio', data: Buffer.from([0, 0, 1, 0]).toString('base64') } })}\n\n`, { status: 200 })
    throw new Error(`No network in tests: ${url}`)
  })
})
afterEach(() => void (calls = []))
afterAll(() => {
  for (const server of servers) server.close()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const speak = (base: string, headers: Record<string, string>, provider = 'gemini', text = LINE) =>
  realFetch(`${base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...outside, ...headers }, body: JSON.stringify({ provider, text, voice: 'Sulafat' }) })
/** One of Assisa's own fixed lines: all the outside voice says for a signed-in session in Bank
 *  Privacy Mode (a bank's own deployment has it on; tests/server/bankPrivacy.test.ts). */
const FIXED = 'What can I help you with today?'
const toGoogle = () => calls.filter((c) => c.url.startsWith(GOOGLE))
const toOpenAI = () => calls.filter((c) => c.url.startsWith(OPENAI))

// Both voices set up, as on the live site. The old OpenAI speech model, so a stand-in can answer it.
const BOTH = { OPENAI_API_KEY: 'stand-in', GEMINI_API_KEY: 'stand-in', OPENAI_SPEECH: 'speech', GUEST_LIMITS: 'off' }

describe('the Gemini voice, behind the staff passcode', () => {
  let base = ''
  beforeAll(async () => void (base = await serve(keysFromEnv({ ...BOTH, STAFF_PASSCODE: 'branch-test' }))))

  it('the staff console’s line is never sent to Gemini: OpenAI says it instead', async () => {
    const res = await speak(base, { 'X-Assisa-Staff': 'branch-test' })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toMatch(/^audio\//)
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(0)
    expect(toGoogle()).toEqual([])
    expect(toOpenAI()).toHaveLength(1)
    expect(toOpenAI()[0].body).toContain('ending in 4884')
    // Said in OpenAI's own voice, and the answer says so (the browser doesn't keep it as Gemini's).
    expect(res.headers.get('X-TTS-Model')).not.toMatch(/gemini/)
    expect(res.headers.get('X-TTS-Voice')).toBe('marin')
  })

  it('a "Try the demo" visitor gets the Gemini voice, as before', async () => {
    const res = await speak(base, { 'X-Assisa-Guest': '1' })
    expect(res.status).toBe(200)
    expect(res.headers.get('X-TTS-Model')).toMatch(/^gemini/)
    expect(toGoogle()).toHaveLength(1)
    expect(toOpenAI()).toEqual([])
  })

  it('and the OpenAI voice is unchanged for both', async () => {
    expect((await speak(base, { 'X-Assisa-Staff': 'branch-test' }, 'openai')).status).toBe(200)
    expect((await speak(base, { 'X-Assisa-Guest': '1' }, 'openai')).status).toBe(200)
    expect(toGoogle()).toEqual([])
    expect(toOpenAI()).toHaveLength(2)
  })
})

describe('the Gemini voice, with GEMINI_STAFF_VOICE=on', () => {
  it('signed-in sessions may use it too', async () => {
    const base = await serve(keysFromEnv({ ...BOTH, STAFF_PASSCODE: 'branch-test', GEMINI_STAFF_VOICE: 'on' }))
    const res = await speak(base, { 'X-Assisa-Staff': 'branch-test' })
    expect(res.headers.get('X-TTS-Model')).toMatch(/^gemini/)
    expect(toGoogle()).toHaveLength(1)
    expect(toOpenAI()).toEqual([])
  })

  it('only "on" turns it on', () => {
    expect(keysFromEnv({}).geminiForStaff).toBe(false)
    for (const value of ['', '0', 'off', 'true', 'yes']) expect(keysFromEnv({ GEMINI_STAFF_VOICE: value }).geminiForStaff).toBe(false)
    expect(keysFromEnv({ GEMINI_STAFF_VOICE: 'on' }).geminiForStaff).toBe(true)
    expect(mayUseGemini({}, false)).toBe(false)
    expect(mayUseGemini({}, true)).toBe(true)
    expect(mayUseGemini({ geminiForStaff: true }, false)).toBe(true)
  })
})

describe('the Gemini voice, with staff accounts (a bank’s own deployment)', () => {
  const PASSWORD = 'synthetic-pass-voice-1'
  let base = ''
  let allowed = ''
  const cookies: Record<string, string> = {}
  type Status = { gemini: { configured: boolean; available: number }; openai: { configured: boolean } }
  const status = async (at: string, headers: Record<string, string> = {}) => (await (await realFetch(`${at}/api/voice/status`, { headers })).json()) as Status

  beforeAll(async () => {
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([{ email: 'a.one@examplebank.com', name: 'A. One', branch: 'Ikoyi Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
      },
      () => {},
    )
    base = await serve({ ...keysFromEnv(BOTH), staff })
    allowed = await serve({ ...keysFromEnv({ ...BOTH, GEMINI_STAFF_VOICE: 'on' }), staff })
    const signIn = async (kiosk: boolean) => {
      const res = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a.one@examplebank.com', password: PASSWORD, ...(kiosk ? { kiosk } : {}) }) })
      expect(res.status).toBe(200)
      return String(res.headers.get('set-cookie')).split(';')[0]
    }
    cookies.desk = await signIn(false)
    cookies.kiosk = await signIn(true)
  })

  it('a staff member’s line, and the branch kiosk’s, never goes to Gemini', async () => {
    for (const who of ['desk', 'kiosk']) {
      const res = await speak(base, { Cookie: cookies[who] }, 'gemini', FIXED)
      expect(res.status).toBe(200)
      expect(res.headers.get('X-TTS-Model')).not.toMatch(/gemini/)
    }
    expect(toGoogle()).toEqual([])
    expect(toOpenAI()).toHaveLength(2)
  })

  it('and a line with a customer’s detail in it goes to neither voice (Bank Privacy Mode)', async () => {
    for (const who of ['desk', 'kiosk']) expect((await speak(base, { Cookie: cookies[who] })).status).toBe(403)
    expect((await speak(allowed, { Cookie: cookies.desk })).status).toBe(403)
    expect(toGoogle()).toEqual([])
    expect(toOpenAI()).toEqual([])
  })

  it('signed-in staff aren’t offered the Gemini voice; a visitor to the demo still is', async () => {
    expect((await status(base, { Cookie: cookies.desk })).gemini).toEqual({ configured: false, available: 0 })
    expect((await status(base, { Cookie: cookies.kiosk })).gemini).toEqual({ configured: false, available: 0 })
    expect((await status(base)).gemini.configured).toBe(true)
    expect((await status(base, { Cookie: cookies.desk })).openai.configured).toBe(true)
  })

  it('with the setting on, staff are offered it and get it', async () => {
    expect((await status(allowed, { Cookie: cookies.desk })).gemini.configured).toBe(true)
    expect((await speak(allowed, { Cookie: cookies.desk }, 'gemini', FIXED)).headers.get('X-TTS-Model')).toMatch(/^gemini/)
    expect(toGoogle()).toHaveLength(1)
    expect(toGoogle()[0].body).toContain(FIXED)
  })
})

describe('the Gemini voice, in practice mode', () => {
  it('nothing is sent anywhere, whoever asks, and it is offered as before', async () => {
    const base = await serve(keysFromEnv({ VOICE_MOCK: '1', STAFF_PASSCODE: 'branch-test' }))
    const callers: Record<string, string>[] = [{ 'X-Assisa-Staff': 'branch-test' }, { 'X-Assisa-Guest': '1' }]
    for (const headers of callers) {
      const res = await speak(base, headers)
      expect(res.status).toBe(200)
      expect(res.headers.get('X-TTS-Model')).toBe('practice-mode')
    }
    expect(calls).toEqual([])
    const told = (await (await realFetch(`${base}/api/voice/status`)).json()) as { gemini: { configured: boolean; available: number } }
    expect(told.gemini.configured).toBe(true)
    expect(told.gemini.available).toBeGreaterThan(0)
  })
})
