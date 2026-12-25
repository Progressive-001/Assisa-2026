// Staff sign-in for a pilot: accounts with hashed passwords, the bank's email domains only, a signed
// session cookie that times out, limited tries, one answer for every refusal, and the staff console's
// paid services closed without a session. Practice mode: no provider is called. All accounts,
// passwords and secrets here are made up.
import type { IncomingMessage } from 'node:http'
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { IDLE_MS, MAX_SESSION_MS } from '../../src/features/staff/access.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { domainAllowed, generatePassword, hashPassword, parseAccounts, parseDomains, removeAccount, upsertAccount, verifyPassword, type StaffAccount } from '../../server/staffAccounts.ts'
import { MAX_FAILS, MISMATCH, TOO_MANY, staffAuthFromEnv } from '../../server/staffAuth.ts'
import { clearedCookie, cookieSeconds, newSession, readSession, sessionCookie, signSession, touched } from '../../server/staffSession.ts'

const SECRET = 'test-only-secret-not-real-0123456789abcdef'
const OLD_SECRET = 'test-only-old-secret-not-real-0123456789ab'
const PASSWORD = 'synthetic-pass-ikoyi-1'
const MANAGER_PASSWORD = 'synthetic-pass-head-office-2'

const fakeReq = (host: string) => ({ headers: { host } }) as unknown as IncomingMessage

describe('passwords', () => {
  it('are kept only as a salted scrypt hash, and checked against it', async () => {
    const hash = await hashPassword(PASSWORD)
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/)
    expect(hash).not.toContain(PASSWORD)
    expect(await verifyPassword(PASSWORD, hash)).toBe(true)
    expect(await verifyPassword('synthetic-pass-ikoyi-2', hash)).toBe(false)
    expect(await verifyPassword('', hash)).toBe(false)
  })
  it('get a salt of their own: the same password hashes differently each time', async () => {
    const [a, b] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)])
    expect(a).not.toBe(b)
    expect(await verifyPassword(PASSWORD, b)).toBe(true)
  })
  it('a damaged or hostile stored hash never matches (and never runs up memory)', async () => {
    expect(await verifyPassword(PASSWORD, '')).toBe(false)
    expect(await verifyPassword(PASSWORD, PASSWORD)).toBe(false)
    expect(await verifyPassword(PASSWORD, 'scrypt$1073741824$8$1$c2FsdHNhbHQ=$a2V5a2V5a2V5a2V5a2V5')).toBe(false)
  })
  it('a made-up password is long, varied and easy to read out', () => {
    const p = generatePassword()
    expect(p).toMatch(/^[a-zA-Z2-9]{5}(-[a-zA-Z2-9]{5}){3}$/)
    expect(p).not.toMatch(/[01lIO]/)
    expect(generatePassword()).not.toBe(p)
  })
})

describe('the bank’s email domains', () => {
  const domains = parseDomains('ExampleBank.com, @staff.examplebank.com')
  it('are read from ALLOWED_STAFF_DOMAINS, in any case', () => {
    expect(domains).toEqual(['examplebank.com', 'staff.examplebank.com'])
  })
  it('only exact matches may sign in, never lookalikes', () => {
    expect(domainAllowed('A.Johnson@ExampleBank.com', domains)).toBe(true)
    expect(domainAllowed('t.bello@staff.examplebank.com', domains)).toBe(true)
    expect(domainAllowed('a.johnson@examplebank.com.evil.example', domains)).toBe(false)
    expect(domainAllowed('a.johnson@notexamplebank.com', domains)).toBe(false)
    expect(domainAllowed('a.johnson@mail.examplebank.com', domains)).toBe(false)
    expect(domainAllowed('examplebank.com', domains)).toBe(false)
    expect(domainAllowed('a.johnson@examplebank.com', [])).toBe(false)
  })
  it('accounts outside them, or incomplete, are left out of STAFF_ACCOUNTS (and reported)', async () => {
    const password = await hashPassword(PASSWORD)
    const value = JSON.stringify([
      { email: 'A.Johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password },
      { email: 'someone@freemail.example', name: 'Someone', branch: 'Ikoyi Branch', role: 'staff', password },
      { email: 't.bello@examplebank.com', name: 'T. Bello', branch: 'Yaba Branch', role: 'owner', password },
      { email: 'k.musa@examplebank.com', name: 'K. Musa', branch: 'Ikoyi Branch', role: 'staff', password: PASSWORD },
    ])
    const { accounts, problems } = parseAccounts(value, domains)
    expect(accounts.map((a) => a.email)).toEqual(['a.johnson@examplebank.com'])
    expect(problems).toHaveLength(3)
    expect(problems.join(' ')).not.toContain(PASSWORD)
    expect(parseAccounts('not json', domains).problems).toEqual(['STAFF_ACCOUNTS is not valid JSON'])
  })
  it('adding the same email again replaces that account; removing takes it out', () => {
    const a: StaffAccount = { email: 'a.johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password: 'x' }
    const moved = upsertAccount([a], { ...a, email: 'A.JOHNSON@examplebank.com', branch: 'Yaba Branch' })
    expect(moved).toEqual([{ ...a, branch: 'Yaba Branch' }])
    expect(removeAccount(moved, 'a.johnson@EXAMPLEBANK.com')).toEqual([])
  })
})

describe('the session cookie', () => {
  const now = Date.parse('2026-11-07T09:00:00Z')
  const note = newSession('a.johnson@examplebank.com', 'scrypt$hash', now)

  it('is signed: a genuine one reads back', () => {
    const check = readSession(signSession(note, SECRET), [SECRET], now + 1000)
    expect(check).toEqual({ ok: true, note })
  })
  it('a changed note, signature or secret is refused', () => {
    const token = signSession(note, SECRET)
    const [body, sig] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...note, e: 'k.adeyemi@examplebank.com' })).toString('base64url')
    expect(readSession(`${forged}.${sig}`, [SECRET], now)).toEqual({ ok: false, reason: 'tampered' })
    expect(readSession(`${body}.${sig.slice(0, -2)}xx`, [SECRET], now)).toEqual({ ok: false, reason: 'tampered' })
    expect(readSession(`${body}`, [SECRET], now)).toEqual({ ok: false, reason: 'tampered' })
    expect(readSession(token, ['another-test-secret-0123456789abcdef'], now)).toEqual({ ok: false, reason: 'tampered' })
    expect(readSession(undefined, [SECRET], now)).toEqual({ ok: false, reason: 'missing' })
  })
  it('while the secret is rotated, sessions signed with the previous one still read', () => {
    expect(readSession(signSession(note, OLD_SECRET), [SECRET, OLD_SECRET], now).ok).toBe(true)
    expect(readSession(signSession(note, OLD_SECRET), [SECRET], now).ok).toBe(false)
  })
  it('ends after the console’s inactivity timeout, and activity starts the clock again', () => {
    const token = signSession(note, SECRET)
    expect(readSession(token, [SECRET], now + IDLE_MS - 1000).ok).toBe(true)
    expect(readSession(token, [SECRET], now + IDLE_MS + 1000)).toEqual({ ok: false, reason: 'idle' })
    const later = touched(note, now + IDLE_MS - 1000)
    expect(readSession(signSession(later, SECRET), [SECRET], now + IDLE_MS + 1000).ok).toBe(true)
  })
  it('ends after a working day, however active', () => {
    const active = touched(note, now + MAX_SESSION_MS + 500)
    expect(readSession(signSession(active, SECRET), [SECRET], now + MAX_SESSION_MS + 1000)).toEqual({ ok: false, reason: 'expired' })
    expect(cookieSeconds(note, now)).toBe(IDLE_MS / 1000)
    expect(cookieSeconds(note, now + MAX_SESSION_MS - 30_000)).toBe(30)
  })
  it('is httpOnly, SameSite=Lax and Secure (except on localhost), with an expiry', () => {
    const live = sessionCookie(fakeReq('assisa-staff.vercel.app'), 'v', 600)
    expect(live).toBe('assisa_staff=v; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=600')
    expect(sessionCookie(fakeReq('localhost:5174'), 'v', 600)).toBe('assisa_staff=v; Path=/; HttpOnly; SameSite=Lax; Max-Age=600')
    expect(sessionCookie(fakeReq('127.0.0.1:5213'), 'v', 600)).not.toContain('Secure')
    expect(sessionCookie(fakeReq('localhost.evil.example'), 'v', 600)).toContain('Secure')
    expect(clearedCookie(fakeReq('assisa-staff.vercel.app'))).toBe('assisa_staff=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0')
  })
})

describe('staff sign-in settings', () => {
  it('without STAFF_ACCOUNTS: not used (the demo sign-in, and the passcode if set)', () => {
    expect(staffAuthFromEnv({})).toBeUndefined()
    expect(staffAuthFromEnv({ STAFF_ACCOUNTS: '  ' })).toBeUndefined()
  })
  it('with accounts but no domains or a short secret: nobody can sign in (fails closed)', async () => {
    const warn = vi.fn()
    const value = JSON.stringify([{ email: 'a.johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password: await hashPassword(PASSWORD) }])
    expect(staffAuthFromEnv({ STAFF_ACCOUNTS: value, STAFF_SESSION_SECRET: SECRET }, warn)?.ready).toBe(false)
    expect(staffAuthFromEnv({ STAFF_ACCOUNTS: value, ALLOWED_STAFF_DOMAINS: 'examplebank.com', STAFF_SESSION_SECRET: 'short' }, warn)?.ready).toBe(false)
    expect(staffAuthFromEnv({ STAFF_ACCOUNTS: value, ALLOWED_STAFF_DOMAINS: 'examplebank.com', STAFF_SESSION_SECRET: SECRET }, warn)?.ready).toBe(true)
    expect(warn.mock.calls.join(' ')).not.toContain(SECRET)
  })
})

// ── Through the real API, as the browser uses it ──

type Api = { base: string; server: Server }
async function startApi(env: Record<string, string>): Promise<Api> {
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', ...env }))
  const server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 404
      res.end()
    }),
  )
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

let api: Api
let accounts: StaffAccount[]
beforeAll(async () => {
  accounts = [
    { email: 'a.johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password: await hashPassword(PASSWORD) },
    { email: 'k.adeyemi@examplebank.com', name: 'K. Adeyemi', branch: 'Head Office', role: 'manager', password: await hashPassword(MANAGER_PASSWORD) },
  ]
  api = await startApi({
    STAFF_ACCOUNTS: JSON.stringify(accounts),
    ALLOWED_STAFF_DOMAINS: 'examplebank.com',
    STAFF_SESSION_SECRET: SECRET,
    // Set too, to show it no longer opens anything once staff accounts are set up.
    STAFF_PASSCODE: 'branch-test',
  })
})
afterAll(() => api.server.close())

let address = 10
/** Each test from its own address, so the tries counted in one don't affect another. */
const newAddress = () => `198.51.100.${address++}`

const signIn = (email: string, password: string, from: string, extra: Record<string, string> = {}) =>
  fetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': from, ...extra }, body: JSON.stringify({ email, password }) })

const cookieFrom = (res: Response) => (res.headers.getSetCookie()[0] ?? '').split(';')[0]

// One of Assisa's own fixed lines: with staff accounts the deployment is in Bank Privacy Mode, where
// the voice says nothing else for a signed-in session (tests/server/bankPrivacy.test.ts).
const speak = (headers: Record<string, string> = {}) =>
  fetch(`${api.base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ provider: 'openai', text: 'What can I help you with today?' }) })

describe('signing in', () => {
  it('the right email and password: a session cookie, and who is signed in (never the hash)', async () => {
    const res = await signIn('  A.Johnson@ExampleBank.com ', PASSWORD, newAddress())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ staff: { email: 'a.johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff' }, idleMs: IDLE_MS })
    expect(JSON.stringify(body)).not.toContain('scrypt')
    expect(res.headers.getSetCookie()[0]).toMatch(/^assisa_staff=[\w-]+\.[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600$/)
    expect(res.headers.get('cache-control')).toBe('no-store')

    const me = await fetch(`${api.base}/api/staff/me`, { headers: { Cookie: cookieFrom(res) } })
    expect(me.status).toBe(200)
    expect(await me.json()).toMatchObject({ mode: 'accounts', signedIn: true, staff: { name: 'A. Johnson', role: 'staff' } })
    // Activity: a fresh cookie, so the idle clock starts again.
    expect(me.headers.getSetCookie()[0]).toMatch(/^assisa_staff=/)
  })

  it('every refusal says the same thing: wrong password, unknown email, or outside the bank’s domains', async () => {
    const from = newAddress()
    const answers = await Promise.all([
      signIn('a.johnson@examplebank.com', 'not-the-password-1', from),
      signIn('nobody@examplebank.com', PASSWORD, from),
      signIn('a.johnson@freemail.example', PASSWORD, from),
    ])
    for (const res of answers) {
      expect(res.status).toBe(401)
      expect(res.headers.getSetCookie()).toEqual([])
      expect(await res.json()).toEqual({ error: MISMATCH })
    }
  })

  it('a missing email or password is asked for; anything but JSON, or from another site, is refused', async () => {
    expect((await signIn('', '', newAddress())).status).toBe(400)
    const form = await fetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=a&password=b' })
    expect(form.status).toBe(415)
    expect((await signIn('a.johnson@examplebank.com', PASSWORD, newAddress(), { Origin: 'https://evil.example' })).status).toBe(403)
    expect((await fetch(`${api.base}/api/staff/sign-in`)).status).toBe(405)
  })

  it(`after ${MAX_FAILS} wrong tries, that email from that address waits, even with the right password`, async () => {
    const from = newAddress()
    for (let i = 0; i < MAX_FAILS; i++) expect((await signIn('a.johnson@examplebank.com', `wrong-guess-number-${i}`, from)).status).toBe(401)
    const blocked = await signIn('a.johnson@examplebank.com', PASSWORD, from)
    expect(blocked.status).toBe(429)
    expect(await blocked.json()).toEqual({ error: TOO_MANY })
    expect(blocked.headers.get('retry-after')).toBe('900')
    // Someone else at the same branch (same address) can still sign in, and so can this person elsewhere.
    expect((await signIn('k.adeyemi@examplebank.com', MANAGER_PASSWORD, from)).status).toBe(200)
    expect((await signIn('a.johnson@examplebank.com', PASSWORD, newAddress())).status).toBe(200)
  })

  it('the tries for an unknown email are counted the same way (no hint that it doesn’t exist)', async () => {
    const from = newAddress()
    for (let i = 0; i < MAX_FAILS; i++) await signIn('nobody@examplebank.com', `wrong-guess-number-${i}`, from)
    expect((await signIn('nobody@examplebank.com', PASSWORD, from)).status).toBe(429)
  })
})

describe('the staff console’s paid services', () => {
  it('need a staff session: none, a tampered one, or the old passcode is refused', async () => {
    const res = await speak()
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ error: 'Staff sign-in needed' })
    expect((await speak({ 'X-Assisa-Staff': 'branch-test' })).status).toBe(401)
    expect((await speak({ Cookie: 'assisa_staff=e30.AAAA' })).status).toBe(401)
    expect((await fetch(`${api.base}/api/understand`, { method: 'POST', body: '{}' })).status).toBe(401)
    expect((await fetch(`${api.base}/api/stt`, { method: 'POST', body: 'x' })).status).toBe(401)
  })
  it('work with a staff session', async () => {
    const cookie = cookieFrom(await signIn('a.johnson@examplebank.com', PASSWORD, newAddress()))
    expect((await speak({ Cookie: cookie })).status).toBe(200)
    expect(await (await fetch(`${api.base}/api/staff/check`, { headers: { Cookie: cookie } })).json()).toEqual({ required: true, ok: true })
  })
  it('are closed to demo guests on a bank’s own deployment: being a guest is only something a browser says (bankPrivacy.ts)', async () => {
    const res = await speak({ 'X-Assisa-Guest': '1', 'X-Forwarded-For': newAddress() })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: 'The demo is switched off on this deployment' })
  })
  it('GUEST_DEMO=on opens them to demo guests again (they have the guest caps instead)', async () => {
    const open = await startApi({ STAFF_ACCOUNTS: JSON.stringify(accounts), ALLOWED_STAFF_DOMAINS: 'examplebank.com', STAFF_SESSION_SECRET: SECRET, GUEST_DEMO: 'on' })
    try {
      const res = await fetch(`${open.base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1', 'X-Forwarded-For': newAddress() }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })
      expect(res.status).toBe(200)
    } finally {
      open.server.close()
    }
  })
  it('a session that has been idle too long is refused', async () => {
    const old = newSession('a.johnson@examplebank.com', accounts[0].password, Date.now() - IDLE_MS - 5000)
    const cookie = `assisa_staff=${signSession(old, SECRET)}`
    expect((await speak({ Cookie: cookie })).status).toBe(401)
    expect((await fetch(`${api.base}/api/staff/me`, { headers: { Cookie: cookie } })).status).toBe(401)
  })
  it('a session from before a password change is refused', async () => {
    const before = newSession('a.johnson@examplebank.com', 'scrypt$the-old-hash', Date.now())
    expect((await speak({ Cookie: `assisa_staff=${signSession(before, SECRET)}` })).status).toBe(401)
  })
})

describe('signing out', () => {
  it('clears the cookie and ends the session on the server, even if the old cookie is sent again', async () => {
    const cookie = cookieFrom(await signIn('a.johnson@examplebank.com', PASSWORD, newAddress()))
    expect((await speak({ Cookie: cookie })).status).toBe(200)
    const out = await fetch(`${api.base}/api/staff/sign-out`, { method: 'POST', headers: { Cookie: cookie } })
    expect(out.status).toBe(200)
    expect(out.headers.getSetCookie()[0]).toMatch(/^assisa_staff=; .*Max-Age=0$/)
    expect((await speak({ Cookie: cookie })).status).toBe(401)
    expect((await fetch(`${api.base}/api/staff/me`, { headers: { Cookie: cookie } })).status).toBe(401)
  })
})

describe('without staff accounts (a laptop, the current demo deployment)', () => {
  it('the console keeps its demo sign-in, and the passcode still guards the paid services', async () => {
    const demo = await startApi({ STAFF_PASSCODE: 'branch-test' })
    try {
      expect(await (await fetch(`${demo.base}/api/staff/me`)).json()).toEqual({ mode: 'demo', approvalLimit: 100_000 })
      expect((await fetch(`${demo.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status).toBe(404)
      const tts = (h: Record<string, string>) => fetch(`${demo.base}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ provider: 'openai', text: 'Hello' }) })
      expect((await tts({})).status).toBe(401)
      expect((await tts({ 'X-Assisa-Staff': 'branch-test' })).status).toBe(200)
    } finally {
      demo.server.close()
    }
  })
  it('"who am I" never says there is a headset', async () => {
    const demo = await startApi({})
    try {
      const me = (await (await fetch(`${demo.base}/api/staff/me`)).json()) as { headset?: boolean }
      expect(me.headset).toBeUndefined()
    } finally {
      demo.server.close()
    }
  })
  it('with accounts set but no secret, sign-in is closed and says so', async () => {
    const closed = await startApi({ STAFF_ACCOUNTS: JSON.stringify(accounts), ALLOWED_STAFF_DOMAINS: 'examplebank.com' })
    try {
      expect(await (await fetch(`${closed.base}/api/staff/me`)).json()).toEqual({ mode: 'accounts', ready: false, signedIn: false, approvalLimit: 100_000 })
      const res = await fetch(`${closed.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'a.johnson@examplebank.com', password: PASSWORD }) })
      expect(res.status).toBe(503)
      expect((await fetch(`${closed.base}/api/tts`, { method: 'POST', body: '{}' })).status).toBe(401)
    } finally {
      closed.server.close()
    }
  })
})

describe('the kiosk’s staff list', () => {
  it('names the staff at the signed-in staff member’s branch only, and nothing else about them', async () => {
    const res = await signIn('a.johnson@examplebank.com', PASSWORD, newAddress())
    const list = await fetch(`${api.base}/api/staff/branch`, { headers: { Cookie: cookieFrom(res) } })
    expect(list.status).toBe(200)
    const body = await list.json()
    expect(body).toEqual({ staff: [{ name: 'A. Johnson' }] })
    expect(JSON.stringify(body)).not.toMatch(/@|scrypt|Head Office/)
  })
  it('needs a staff sign-in', async () => {
    expect((await fetch(`${api.base}/api/staff/branch`)).status).toBe(401)
  })
})
