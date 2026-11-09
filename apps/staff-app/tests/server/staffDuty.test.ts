// "On duty": the branch kiosk offers its customers only the staff who signed in at that branch today
// and haven't switched themselves to "On a break". Names only, that branch only, never for demo
// guests; kept per staff member per day, in memory when Upstash isn't there or can't be reached.
// Practice mode: no provider is called, and Upstash is never reached (a stand-in answers). All
// accounts, passwords and secrets here are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { dutyDay, dutyStoreFromEnv, memoryDutyStore, upstashDutyStore } from '../../server/staffDuty.ts'
import { memoryRequestStore } from '../../server/requestStore.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

async function serve(keys: Partial<VoiceKeys> = {}) {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), dutyStore: memoryDutyStore(), ...keys })
  const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}
type Api = Awaited<ReturnType<typeof serve>>

const json = { 'Content-Type': 'application/json' }
const names = async (res: Response) => ((await res.json()) as { staff: { name: string }[] }).staff.map((s) => s.name)

describe('with staff accounts', () => {
  const SECRET = 'test-only-secret-not-real-0123456789abcdef'
  const PASSWORD = 'synthetic-pass-yaba-1'
  const ACCOUNTS = [
    ['t.bello@examplebank.com', 'T. Bello', 'Yaba Branch'],
    ['c.okafor@examplebank.com', 'C. Okafor', 'Yaba Branch'],
    ['n.musa@examplebank.com', 'N. Musa', 'Yaba Branch'],
    ['a.johnson@examplebank.com', 'A. Johnson', 'Ikoyi Branch'],
  ]
  let api: Api
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const password = await hashPassword(PASSWORD)
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify(ACCOUNTS.map(([email, name, branch]) => ({ email, name, branch, role: 'staff', password }))),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: SECRET,
      },
      () => {},
    )
    api = await serve({ staff })
  })
  afterAll(() => api.server.close())

  const signIn = async (email: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: json, body: JSON.stringify({ email, password: PASSWORD, ...extra }) })
    expect(res.status).toBe(200)
    return String(res.headers.get('set-cookie')).split(';')[0]
  }
  const branch = (cookie: string) => fetch(`${api.base}/api/staff/branch`, { headers: { Cookie: cookie } })
  const duty = (cookie: string, body: unknown) => fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: { ...json, Cookie: cookie }, body: JSON.stringify(body) })

  it('signing in counts as on duty; the kiosk’s own sign-in doesn’t; only that branch, names only', async () => {
    const bello = await signIn('t.bello@examplebank.com')
    // On the kiosk's tablet: signed in, but not at the desk.
    const tablet = await signIn('n.musa@examplebank.com', { kiosk: true })
    await signIn('a.johnson@examplebank.com') // another branch
    const res = await branch(tablet)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body).toEqual({ staff: [{ name: 'T. Bello' }] })
    // C. Okafor hasn't signed in today; nothing about anyone but names, nor another branch.
    expect(JSON.stringify(body)).not.toMatch(/@|scrypt|Ikoyi|Johnson|Okafor/)
    expect(await names(await branch(bello))).toEqual(['T. Bello'])
  })

  it('"On a break" takes them off the kiosk’s list; "On duty" puts them back; "I’m here" keeps the break', async () => {
    const bello = await signIn('t.bello@examplebank.com')
    const okafor = await signIn('c.okafor@examplebank.com')
    expect(await names(await branch(bello))).toEqual(['T. Bello', 'C. Okafor'])

    expect(await (await duty(okafor, { on: false })).json()).toEqual({ on: false })
    expect(await names(await branch(bello))).toEqual(['T. Bello'])
    // A reload asks without changing it.
    expect(await (await duty(okafor, {})).json()).toEqual({ on: false })
    expect(await names(await branch(bello))).toEqual(['T. Bello'])

    expect(await (await duty(okafor, { on: true })).json()).toEqual({ on: true })
    expect(await names(await branch(bello))).toEqual(['T. Bello', 'C. Okafor'])

    // Signing in again after a break counts as being back.
    await duty(okafor, { on: false })
    await signIn('c.okafor@examplebank.com')
    expect(await names(await branch(bello))).toEqual(['T. Bello', 'C. Okafor'])
  })

  it('needs a staff session; never for demo guests; only JSON, true or false', async () => {
    expect((await fetch(`${api.base}/api/staff/branch`)).status).toBe(401)
    expect((await fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: json, body: '{"on":false}' })).status).toBe(401)
    // A demo staff ID changes nothing: the session says who it is.
    expect((await fetch(`${api.base}/api/staff/branch`, { headers: { 'X-Assisa-Staff-Id': 'tb' } })).status).toBe(401)
    const bello = await signIn('t.bello@examplebank.com')
    expect((await fetch(`${api.base}/api/staff/branch`, { headers: { Cookie: bello, 'X-Assisa-Guest': '1' } })).status).toBe(403)
    expect((await fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: { Cookie: bello, 'Content-Type': 'text/plain' }, body: '{"on":false}' })).status).toBe(415)
    expect((await duty(bello, { on: 'no' })).status).toBe(400)
    expect((await fetch(`${api.base}/api/staff/duty`, { headers: { Cookie: bello } })).status).toBe(405)
    expect((await fetch(`${api.base}/api/staff/branch`, { method: 'POST', headers: { Cookie: bello } })).status).toBe(405)
  })
})

describe('with the demo sign-in (no staff accounts)', () => {
  it('the console says it signed in; the switch and the list work by the demo staff’s id, at their branch', async () => {
    const api = await serve()
    try {
      const as = (id: string) => ({ ...json, 'X-Assisa-Staff-Id': id })
      const list = () => fetch(`${api.base}/api/staff/branch`, { headers: as('tb') }).then(names)
      expect(await list()).toEqual([])
      expect(await (await fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: as('tb'), body: '{"on":true}' })).json()).toEqual({ on: true })
      await fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: as('aj'), body: '{"on":true}' }) // Ikoyi Branch
      expect(await list()).toEqual(['T. Bello'])
      await fetch(`${api.base}/api/staff/duty`, { method: 'POST', headers: as('tb'), body: '{"on":false}' })
      expect(await list()).toEqual([])
      // Unknown demo staff, or a guest: refused.
      expect((await fetch(`${api.base}/api/staff/branch`, { headers: as('nobody') })).status).toBe(401)
      expect((await fetch(`${api.base}/api/staff/branch`, { headers: { ...as('tb'), 'X-Assisa-Guest': '1' } })).status).toBe(403)
      // From outside this machine, with no passcode set: as for saved requests, refused.
      expect((await fetch(`${api.base}/api/staff/branch`, { headers: { ...as('tb'), 'X-Forwarded-For': '203.0.113.9' } })).status).toBe(401)
    } finally {
      api.server.close()
    }
  })
})

describe('where the switches are kept', () => {
  it('per staff member per day: a new day starts with nobody on duty', async () => {
    let now = Date.parse('2026-11-09T10:00:00Z')
    const store = memoryDutyStore(() => now)
    await store.write(dutyDay(now), 'tb', true)
    expect(await store.read(dutyDay(now), ['tb', 'aj'])).toEqual([true, undefined])
    now += 24 * 60 * 60 * 1000
    expect(await store.read(dutyDay(now), ['tb'])).toEqual([undefined])
  })

  it('the day is Lagos’s: just after midnight in Nigeria is the next day', () => {
    expect(dutyDay(Date.parse('2026-11-09T22:59:00Z'))).toBe('2026-11-09')
    expect(dutyDay(Date.parse('2026-11-09T23:01:00Z'))).toBe('2026-11-10')
  })

  it('in memory with no Upstash; in Upstash when connected', () => {
    expect(dutyStoreFromEnv({}).kind).toBe('memory')
    expect(dutyStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://example.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('shared')
  })

  it('in Upstash: one key per staff member per day, a one-way code (never the email), forgotten after two days', async () => {
    const strings = new Map<string, string>()
    const sent: string[][] = []
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      if (!String(url).startsWith('https://example.upstash.io')) return realFetch(url, init)
      const commands = JSON.parse(String(init?.body)) as string[][]
      sent.push(...commands)
      return new Response(JSON.stringify(commands.map(([cmd, key, ...args]) => {
        if (cmd === 'SET') return { result: strings.set(key, args[0]) && 'OK' }
        if (cmd === 'MGET') return { result: [key, ...args].map((k) => strings.get(k) ?? null) }
        return { error: `no ${cmd}` }
      })))
    })
    const store = upstashDutyStore('https://example.upstash.io/', 't')
    await store.write('2026-11-09', 't.bello@examplebank.com', false)
    expect(await store.read('2026-11-09', ['t.bello@examplebank.com', 'c.okafor@examplebank.com'])).toEqual([false, undefined])
    const set = sent.find((c) => c[0] === 'SET')!
    expect(set[1]).toMatch(/^assisa:staff:duty:2026-11-09:[0-9a-f]{16}$/)
    expect(set.slice(2)).toEqual(['0', 'EX', String(2 * 24 * 60 * 60)])
    expect(JSON.stringify(sent)).not.toMatch(/bello|@/)
  })

  it('when Upstash can’t be reached, in memory instead: the kiosk still has its list', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => (String(url).startsWith('https://example.upstash.io') ? new Response('down', { status: 503 }) : realFetch(url, init)))
    const store = upstashDutyStore('https://example.upstash.io', 't')
    await store.write('2026-11-09', 'tb', true)
    expect(await store.read('2026-11-09', ['tb'])).toEqual([true])
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
})
