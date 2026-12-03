// Three things from the security review (PR 1):
//   (a) with real staff accounts, a "demo" answer is refused (server/cases.ts);
//   (b) when the shared counters can't be reached, sign-in fails CLOSED and sign-out still clears the
//       cookie (server/staffAuth.ts, counters.ts);
//   (c) STATS_KEY travels in a header or a form, not the address (server/statsKey.ts), and is never logged.
// Nothing is sent anywhere but this test's own server. All accounts, passwords and keys are made up.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { memoryUsedLinks, linkKeyFrom } from '../../server/caseLinks.ts'
import { handleCases, NO_DEMO_ANSWERS, type CaseDeps } from '../../server/cases.ts'
import { memoryCounters, type Counters } from '../../server/counters.ts'
import { memoryRequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { CANT_CHECK, SESSION_CHECK_CODE, SIGN_OUT_PARTLY, staffAuthFromEnv, TRY_SHORTLY } from '../../server/staffAuth.ts'
import { forgetUrlKeyWarning, STATS_COOKIE, STATS_COOKIE_MS, ownerByCookie, statsAccess, statsCodeValid, statsCookie, URL_KEY_WARNING, WRONG_KEY } from '../../server/statsKey.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function listen(handle: (req: IncomingMessage, res: ServerResponse) => void) {
  const server: Server = createServer(handle)
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

// ── (a) demo answers with real staff accounts ──

describe('a "demo" answer while real staff accounts are on', () => {
  const iso = (ms: number) => {
    const d = new Date(ms)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  function complaint(id: string) {
    const at = Date.now() - 1000
    const v = (value: string) => ({ value, source: 'customer', at })
    return {
      id, workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: at, status: 'pending', phase: 'confirmed', asking: null, chat: [], notice: { choice: 'voice-or-text', at },
      identity: { state: 'not-checked' }, narrative: '', quarantined: 0,
      values: { customerName: v('Kehinde Synthetic-Ogundeyi'), complaintType: v('Transfer not received'), amount: v('250000'), txnDate: v(iso(Date.now() - 86_400_000)), txnType: v('Transfer'), channel: v('Mobile app'), resolution: v('Refund or reverse it'), accountNumber: v('0123456789') },
      version: 3, confirmedVersion: 3, handoff: 'sandbox', idempotencyKey: `hardening-${id}`, audit: [],
    }
  }
  async function serve(accounts: boolean) {
    const store = memoryRequestStore()
    const deps: CaseDeps = { store, counters: memoryCounters(), accounts, practice: true, staffLimit: 1_000_000, linkKey: linkKeyFrom('test-only-link-secret-not-real-0123456789'), usedLinks: memoryUsedLinks() }
    const access = { guest: false, allowed: true, actor: { id: 'aj', name: 'A. Johnson', branch: 'Ikoyi Branch', access: 'staff' as const } }
    const api = await listen((req, res) => void handleCases(deps, access, req, res, (req.url ?? '').split('?')[0]))
    const r = complaint(`AR-HD${accounts ? 'A' : 'B'}0001`)
    await store.put(r as unknown as SavedRequest, { at: Date.now(), requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
    const post = async (path: string, body: unknown) => {
      const res = await realFetch(`${api.base}${path}`, { method: 'POST', body: JSON.stringify(body) })
      return { status: res.status, body: (await res.json()) as Record<string, unknown> }
    }
    return { api, r, post, store }
  }

  it('is refused, not ignored, when looking into a request and when approving or declining', async () => {
    const { api, r, post, store } = await serve(true)
    try {
      expect(await post('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })).toEqual({ status: 400, body: { error: NO_DEMO_ANSWERS } })
      // Nothing was looked into.
      expect((await store.get(r.id))?.caseFile).toBeUndefined()
      // Without one, the request is looked into as usual.
      expect((await post('/api/cases/investigate', { request: { id: r.id } })).status).toBe(200)
      for (const act of ['approve', 'decline']) expect(await post(`/api/cases/${r.id}/${act}`, { channel: 'console', demo: 'credited' })).toEqual({ status: 400, body: { error: NO_DEMO_ANSWERS } })
    } finally {
      api.server.close()
    }
  })

  it('is still taken without staff accounts (practice mode, the laptop)', async () => {
    const { api, r, post } = await serve(false)
    try {
      expect((await post('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })).status).toBe(200)
    } finally {
      api.server.close()
    }
  })
})

// ── (b) the counters can't be reached ──

describe('when the shared counters can’t be reached', () => {
  const PASSWORD = 'synthetic-pass-hardening-1'
  const EMAIL = 'a.johnson@examplebank.com'

  /** Counters that can be taken down: the "sure" calls throw, the ordinary ones carry on in memory. */
  function flaky() {
    const shared = memoryCounters()
    const local = memoryCounters()
    let down = false
    const counters: Counters = {
      kind: 'shared',
      keys: (prefix) => shared.keys(prefix),
      async addSure(key, ttl, by) {
        if (down) throw new Error('Upstash is down')
        return shared.add(key, ttl, by)
      },
      async readSure(keys) {
        if (down) throw new Error('Upstash is down')
        return shared.read(keys)
      },
      add: (key, ttl, by) => (down ? local : shared).add(key, ttl, by),
      read: (keys) => (down ? local : shared).read(keys),
    }
    return { counters, take: (value: boolean) => void (down = value) }
  }

  async function serve() {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([{ email: EMAIL, name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password: await hashPassword(PASSWORD) }]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
      },
      () => {},
    )
    const f = flaky()
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), staff, counters: f.counters })
    const api = await listen((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    let from = 0
    const signIn = (password = PASSWORD) =>
      realFetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `198.51.100.${(from += 1)}` }, body: JSON.stringify({ email: EMAIL, password }) })
    return { ...api, ...f, signIn }
  }

  it('sign-in is refused with a clear "try again shortly", right password or wrong, and no session is made', async () => {
    const s = await serve()
    try {
      s.take(true)
      for (const password of [PASSWORD, 'not-the-password-1']) {
        const res = await s.signIn(password)
        expect(res.status).toBe(503)
        expect(await res.json()).toEqual({ error: TRY_SHORTLY })
        expect(res.headers.get('retry-after')).toBe('30')
        expect(res.headers.getSetCookie()).toEqual([])
      }
      // Back up: the same sign-in works.
      s.take(false)
      expect((await s.signIn()).status).toBe(200)
    } finally {
      s.server.close()
    }
  })

  it('"can’t check" is not "signed out": the session checks answer 503 "can’t check right now", never 401, and the session lives on', async () => {
    const s = await serve()
    try {
      const cookie = ((await s.signIn()).headers.getSetCookie()[0] ?? '').split(';')[0]
      const me = () => realFetch(`${s.base}/api/staff/me`, { headers: { Cookie: cookie } })
      expect((await me()).status).toBe(200)
      s.take(true)
      const down = await me()
      expect(down.status).toBe(503)
      expect(down.headers.get('retry-after')).toBe('5')
      expect(await down.json()).toMatchObject({ unavailable: true, error: CANT_CHECK })
      // The other session checks say the same: the saved requests and the staff check.
      for (const path of ['/api/requests', '/api/staff/check']) {
        const other = await realFetch(`${s.base}${path}`, { headers: { Cookie: cookie } })
        expect(other.status, path).toBe(503)
        const body = (await other.json()) as { error: string; code?: string }
        expect(body.error).toBe(CANT_CHECK)
        // Marked, so a listening screen can tell it from "not set up" (cloudStt.ts).
        expect(body.code).toBe(SESSION_CHECK_CODE)
      }
      // The kiosk's visit counts say the same (503, not 400).
      const event = await realFetch(`${s.base}/api/kiosk/event`, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'start', visit: 'visit-0001', design: 'B' }) })
      expect(event.status).toBe(503)
      expect(((await event.json()) as { code?: string }).code).toBe(SESSION_CHECK_CODE)
      // Without any session it is still a plain 401 (nobody is signed in).
      s.take(false)
      const none = await realFetch(`${s.base}/api/staff/me`)
      expect(none.status).toBe(401)
      // Back up: the same cookie works, nothing was lost.
      expect((await me()).status).toBe(200)
    } finally {
      s.server.close()
    }
  })

  it('the shared passcode (no staff accounts) stays stateless: counters down changes nothing', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const f = flaky()
    f.take(true)
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1', STAFF_PASSCODE: 'synthetic-passcode-1' }), counters: f.counters })
    const api = await listen((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    try {
      const ok = await realFetch(`${api.base}/api/staff/check`, { headers: { 'X-Assisa-Staff': 'synthetic-passcode-1' } })
      expect(ok.status).toBe(200)
      expect(await ok.json()).toMatchObject({ ok: true })
    } finally {
      api.server.close()
    }
  })

  it('a sign-out that could not be recorded says so honestly, and still clears the cookie', async () => {
    const s = await serve()
    try {
      const cookie = ((await s.signIn()).headers.getSetCookie()[0] ?? '').split(';')[0]
      s.take(true)
      const down = await realFetch(`${s.base}/api/staff/sign-out`, { method: 'POST', headers: { Cookie: cookie } })
      expect(down.status).toBe(200)
      expect(down.headers.getSetCookie()[0]).toMatch(/^assisa_staff=; Path=\/; HttpOnly; SameSite=Lax; Max-Age=0$/)
      expect(await down.json()).toEqual({ ok: true, everywhere: false, message: SIGN_OUT_PARTLY })
      // Honest: it does not ask for a second sign-out here (that would record nothing: the cookie is already cleared).
      expect(SIGN_OUT_PARTLY).not.toMatch(/sign out again/i)
      expect(SIGN_OUT_PARTLY).toContain('change the passcode or tell your manager')
      // Nothing was recorded, so the copied cookie is not ended: that is exactly what the message tells the person.
      s.take(false)
      expect((await realFetch(`${s.base}/api/staff/me`, { headers: { Cookie: cookie } })).status).toBe(200)
    } finally {
      s.server.close()
    }
  })

  it('a sign-out that is recorded ends the old cookie once the store is back (a short blip is retried)', async () => {
    const s = await serve()
    try {
      const cookie = ((await s.signIn()).headers.getSetCookie()[0] ?? '').split(';')[0]
      // Up: recorded at once.
      const up = await realFetch(`${s.base}/api/staff/sign-out`, { method: 'POST', headers: { Cookie: cookie } })
      expect(await up.json()).toEqual({ ok: true })
      expect((await realFetch(`${s.base}/api/staff/me`, { headers: { Cookie: cookie } })).status).toBe(401)

      // Down at first, back before the retries run out: recorded, with no warning.
      const second = ((await s.signIn()).headers.getSetCookie()[0] ?? '').split(';')[0]
      s.take(true)
      setTimeout(() => s.take(false), 60)
      const blip = await realFetch(`${s.base}/api/staff/sign-out`, { method: 'POST', headers: { Cookie: second } })
      expect(blip.headers.getSetCookie()[0]).toContain('Max-Age=0')
      expect(await blip.json()).toEqual({ ok: true })
      expect((await realFetch(`${s.base}/api/staff/me`, { headers: { Cookie: second } })).status).toBe(401)
    } finally {
      s.server.close()
    }
  })
})

// ── (c) STATS_KEY ──

describe('STATS_KEY', () => {
  const KEY = 'owner-key-synthetic-0123456789'
  const outside = { 'X-Forwarded-For': '203.0.113.9' } // not this machine

  async function serve() {
    forgetUrlKeyWarning()
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', STATS_KEY: KEY }))
    const api = await listen((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    return { ...api, warn, log }
  }
  const get = (base: string, path: string, headers: Record<string, string> = {}) => realFetch(`${base}${path}`, { headers: { ...outside, ...headers } })

  it('opens with the X-Stats-Key header, or a bearer token, with nothing in the address', async () => {
    const s = await serve()
    try {
      expect((await get(s.base, '/api/demo/stats', { 'X-Stats-Key': KEY })).status).toBe(200)
      expect((await get(s.base, '/api/demo/stats', { Authorization: `Bearer ${KEY}` })).status).toBe(200)
      expect((await get(s.base, '/api/demo/feedback.csv', { 'X-Stats-Key': KEY })).status).toBe(200)
      // A wrong key gets a clear 401 and says why; no key at all is told nothing.
      const wrong = await get(s.base, '/api/demo/stats', { 'X-Stats-Key': 'wrong' })
      expect(wrong.status).toBe(401)
      expect(await wrong.json()).toEqual({ error: WRONG_KEY })
      expect((await get(s.base, '/api/demo/stats', { Authorization: 'Bearer wrong' })).status).toBe(401)
      expect((await get(s.base, '/api/demo/stats')).status).toBe(404)
      expect(s.warn).not.toHaveBeenCalled()
    } finally {
      s.server.close()
    }
  })

  it('opens with the key in a POST body (JSON), and the sign-in form leaves a cookie, never the key, and a page with no key in its links', async () => {
    const s = await serve()
    try {
      const json = await realFetch(`${s.base}/api/demo/stats`, { method: 'POST', headers: { ...outside, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: KEY }) })
      expect(json.status).toBe(200)
      expect(await realFetch(`${s.base}/api/demo/stats`, { method: 'POST', headers: { ...outside, 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'wrong' }) }).then((r) => r.status)).toBe(401)
      // A browser that types a wrong key is shown the form again, with the reason, and a 401.
      const again = await realFetch(`${s.base}/api/demo/stats`, { method: 'POST', headers: { ...outside, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/html' }, body: new URLSearchParams({ key: 'wrong' }).toString() })
      expect(again.status).toBe(401)
      const againHtml = await again.text()
      expect(againHtml).toContain('<form method="post" action="/api/demo/stats">')
      expect(againHtml).toContain('That key isn’t right')

      // A browser with no key is offered the form; it is not a page of numbers.
      const form = await get(s.base, '/api/demo/stats', { Accept: 'text/html' })
      expect(form.status).toBe(200)
      expect(await form.text()).toContain('<form method="post" action="/api/demo/stats">')
      // …and a script with no key is told nothing.
      expect((await get(s.base, '/api/demo/stats', { Accept: 'application/json' })).status).toBe(404)

      const signed = await realFetch(`${s.base}/api/demo/stats`, { method: 'POST', redirect: 'manual', headers: { ...outside, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ key: KEY }).toString() })
      expect(signed.status).toBe(303)
      expect(signed.headers.get('location')).toBe('/api/demo/stats')
      const cookie = signed.headers.getSetCookie()[0]
      expect(cookie).toMatch(new RegExp(`^${STATS_COOKIE}=\\d+\\.[0-9a-f]{64}; Path=/api/demo; HttpOnly; SameSite=Strict; `))
      expect(cookie).toContain('Max-Age=43200')
      expect(cookie).not.toContain(KEY)
      const page = await get(s.base, '/api/demo/stats', { Accept: 'text/html', Cookie: cookie.split(';')[0] })
      expect(page.status).toBe(200)
      const html = await page.text()
      expect(html).not.toContain(KEY)
      expect(html).not.toContain('key=')
      // The page's own numbers and the export open with the cookie too.
      expect((await get(s.base, '/api/demo/stats?parts=1', { Accept: 'application/json', Cookie: cookie.split(';')[0] })).status).toBe(200)
      expect((await get(s.base, '/api/demo/feedback.csv', { Cookie: cookie.split(';')[0] })).status).toBe(200)
      // A forged cookie is refused with a clear 401, not a 404.
      expect((await get(s.base, '/api/demo/stats', { Cookie: `${STATS_COOKIE}=${Date.now() + 3_600_000}.${'0'.repeat(64)}` })).status).toBe(401)
      expect((await get(s.base, '/api/demo/stats', { Cookie: `${STATS_COOKIE}=${'0'.repeat(64)}` })).status).toBe(401)
    } finally {
      s.server.close()
    }
  })

  it('still opens with the key in the address for now, with a warning in the log that never holds the key', async () => {
    const s = await serve()
    try {
      expect((await get(s.base, `/api/demo/stats?key=${KEY}`)).status).toBe(200)
      expect((await get(s.base, `/api/demo/stats?key=${KEY}&days=7`)).status).toBe(200)
      expect((await get(s.base, '/api/demo/stats?key=wrong')).status).toBe(401)
      const said = s.warn.mock.calls.map((c) => c.join(' ')).join('\n')
      expect(said).toContain(URL_KEY_WARNING)
      // Once, however often it is used; and the key is nowhere in anything logged.
      expect(s.warn).toHaveBeenCalledTimes(1)
      for (const spy of [s.warn, s.log, console.info as unknown as typeof s.log]) expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY)
    } finally {
      s.server.close()
    }
  })

  it('the page itself warns in the browser console when it was opened with the key in the address', async () => {
    const s = await serve()
    try {
      const html = await (await get(s.base, `/api/demo/stats?key=${KEY}&static=1`, { Accept: 'text/html' })).text()
      expect(html).toContain('console.warn(')
      expect(html).toContain(JSON.stringify(URL_KEY_WARNING))
    } finally {
      s.server.close()
    }
  })
})

describe('the stats cookie (an HMAC over an expiry time)', () => {
  const KEY = 'owner-key-synthetic-0123456789'
  const req = (cookie?: string) => ({ headers: { host: 'example.com', ...(cookie ? { cookie } : {}) }, method: 'GET', socket: {} }) as unknown as IncomingMessage
  const valueOf = (setCookie: string) => setCookie.split(';')[0].slice(STATS_COOKIE.length + 1)
  const T = Date.parse('2026-12-03T08:00:00Z')

  it('ownerByCookie accepts only a genuine, unexpired cookie, and never reads a body', () => {
    const value = valueOf(statsCookie(req(), KEY, T))
    const withCookie = (v: string) => req(`${STATS_COOKIE}=${v}`)
    expect(ownerByCookie(withCookie(value), KEY, T)).toBe(true)
    expect(ownerByCookie(withCookie(value), KEY, T + STATS_COOKIE_MS)).toBe(false)
    expect(ownerByCookie(withCookie(value), 'a-different-key-0123456789', T)).toBe(false)
    expect(ownerByCookie(withCookie(`${T + 1000}.${'a'.repeat(64)}`), KEY, T)).toBe(false)
    expect(ownerByCookie(req(), KEY, T)).toBe(false)
    expect(ownerByCookie(withCookie(value), undefined, T)).toBe(false)
  })

  it('holds an expiry and a code made from it with the key, never the key', () => {
    const value = valueOf(statsCookie(req(), KEY, T))
    expect(value).toMatch(/^\d+\.[0-9a-f]{64}$/)
    expect(value).not.toContain(KEY)
    expect(Number(value.split('.')[0])).toBe(T + STATS_COOKIE_MS)
    expect(STATS_COOKIE_MS).toBe(12 * 60 * 60_000)
    // Another key makes another code.
    expect(valueOf(statsCookie(req(), 'a-different-key-0123456789', T))).not.toBe(value)
  })

  it('is accepted for 12 hours and refused after, with a clear "refused" (not just "no")', async () => {
    const value = valueOf(statsCookie(req(), KEY, T))
    expect(statsCodeValid(value, KEY, T + STATS_COOKIE_MS - 1)).toBe(true)
    expect(statsCodeValid(value, KEY, T + STATS_COOKIE_MS)).toBe(false)
    const query = new URLSearchParams()
    expect(await statsAccess(req(`${STATS_COOKIE}=${value}`), query, KEY, T + 1000)).toMatchObject({ ok: true, via: 'cookie' })
    expect(await statsAccess(req(`${STATS_COOKIE}=${value}`), query, KEY, T + STATS_COOKIE_MS + 1)).toEqual({ ok: false, refused: true })
    expect(await statsAccess(req(), query, KEY, T)).toEqual({ ok: false })
  })

  it('cannot be forged, stretched or used with another key', () => {
    const [expires, code] = valueOf(statsCookie(req(), KEY, T)).split('.')
    // A later expiry with the old code, a made-up code, the wrong key, junk.
    expect(statsCodeValid(`${Number(expires) + 86_400_000}.${code}`, KEY, T)).toBe(false)
    expect(statsCodeValid(`${expires}.${'a'.repeat(64)}`, KEY, T)).toBe(false)
    expect(statsCodeValid(`${expires}.${code}`, 'a-different-key-0123456789', T)).toBe(false)
    for (const junk of ['', 'x', '1.2', `${expires}.`, `.${code}`, `${expires}.${code}0`, code]) expect(statsCodeValid(junk, KEY, T), junk).toBe(false)
  })

  it('an expired cookie gets the clear 401 over HTTP', async () => {
    forgetUrlKeyWarning()
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const handle = apiHandler(keysFromEnv({ VOICE_MOCK: '1', STATS_KEY: KEY }))
    const api = await listen((request, res) => handle(request, res, () => { res.statusCode = 404; res.end() }))
    try {
      const run = valueOf(statsCookie(req(), KEY, Date.now() - STATS_COOKIE_MS - 60_000))
      const res = await realFetch(`${api.base}/api/demo/stats`, { headers: { 'X-Forwarded-For': '203.0.113.9', Cookie: `${STATS_COOKIE}=${run}` } })
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: WRONG_KEY })
    } finally {
      api.server.close()
    }
  })
})
