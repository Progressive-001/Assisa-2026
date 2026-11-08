// The staff console's saved requests and their history. Practice mode: no provider is called, and
// Upstash is never reached (its replies come from a stand-in below). All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { auditKey, INDEX_KEY, memoryRequestStore, requestKey, requestStoreFromEnv, upstashRequestStore, type RequestStore } from '../../server/requestStore.ts'
import { changedFields, checkChange, checkNew } from '../../server/requests.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

/** A local copy of the API, on a free port. */
async function serve(keys: Partial<VoiceKeys> = {}) {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: memoryRequestStore(), ...keys })
  const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  return { server, base }
}

// Synthetic details, to check none of them ever reaches the history.
const NAME = 'Adaeze Synthetic-Okafor'
const PHONE = '0800 555 0199'
const ACCOUNT = '0123456789'
const AMOUNT = '45250'

let n = 0
function draft(over: Record<string, unknown> = {}) {
  const at = Date.parse('2026-11-07T09:00:00Z') + n
  n += 1
  const value = (v: string, source = 'customer') => ({ value: v, source, at, by: 'Customer' })
  return {
    id: `AR-T${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'draft',
    phase: 'story',
    asking: null,
    chat: [{ id: 1, from: 'customer', text: `My name is ${NAME}`, at }],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'not-checked' },
    narrative: `${AMOUNT} naira left my account`,
    quarantined: 0,
    values: { customerName: value(NAME), phone: value(PHONE), accountNumber: value(ACCOUNT), amount: value(AMOUNT) },
    version: 4,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: `key-${n}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}

const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // A. Johnson, Ikoyi Branch
const TB = { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' } // T. Bello, Yaba Branch

describe('saved requests (kept in memory)', () => {
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    api = await serve()
  })
  afterAll(() => api.server.close())
  const call = (path: string, init: RequestInit = {}) => fetch(`${api.base}/api/requests${path}`, { ...init, headers: { ...AJ, ...(init.headers as Record<string, string>) } })

  it('a new request is saved, listed for its branch, and read back', async () => {
    const r = draft()
    const created = await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    expect(created.status).toBe(201)
    const listed = (await (await call('')).json()) as { requests: { id: string }[]; storage: string }
    expect(listed.storage).toBe('memory')
    expect(listed.requests.map((x) => x.id)).toContain(r.id)
    expect(((await (await call(`/${r.id}`)).json()) as { request: unknown }).request).toEqual(r)
    expect(created.headers.get('cache-control')).toBe('no-store')
  })

  it('the same ID twice is refused', async () => {
    const r = draft()
    expect((await call('', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(201)
    expect((await call('', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(409)
  })

  it('a change is saved, and the history says who changed what, when', async () => {
    const r = draft()
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    const values = { ...r.values, amount: { value: '46000', source: 'staff', at: 1, by: 'A. Johnson' } }
    const patched = await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { values, status: 'pending', version: 5 } }) })
    expect(patched.status).toBe(200)
    expect(((await patched.json()) as { request: { status: string } }).request.status).toBe('pending')
    const { entries } = (await (await call(`/${r.id}/audit`)).json()) as { entries: Record<string, unknown>[] }
    expect(entries).toHaveLength(2)
    expect(entries[0]).toMatchObject({ requestId: r.id, action: 'created', actor: { id: 'aj', name: 'A. Johnson' }, status: { to: 'draft' } })
    expect(entries[1]).toMatchObject({ action: 'changed', fields: ['values.amount'], status: { from: 'draft', to: 'pending' } })
    expect(typeof entries[1].at).toBe('number')
  })

  it('a change that changes nothing adds nothing to the history', async () => {
    const r = draft()
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { phase: r.phase } }) })
    const { entries } = (await (await call(`/${r.id}/audit`)).json()) as { entries: unknown[] }
    expect(entries).toHaveLength(1)
  })

  it('the history never holds the customer’s details, only the names of what changed', async () => {
    const r = draft()
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    const values = {
      ...r.values,
      customerName: { value: `${NAME} Jr`, source: 'staff', at: 2 },
      phone: { value: '0800 555 0123', source: 'staff', at: 2 },
      accountNumber: { value: '9876543210', source: 'staff', at: 2 },
    }
    const chat = [...r.chat, { id: 2, from: 'customer', text: `It was ${AMOUNT} on my account ${ACCOUNT}`, at: 3 }]
    await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { values, chat, narrative: 'Changed words', reason: 'A reason' } }) })
    const raw = await (await call(`/${r.id}/audit`)).text()
    for (const secret of [NAME, PHONE, ACCOUNT, AMOUNT, '0800 555 0123', '9876543210', 'Changed words', 'A reason', 'My name is']) expect(raw).not.toContain(secret)
    const { entries } = JSON.parse(raw) as { entries: { fields?: string[] }[] }
    expect(entries[1].fields).toEqual(expect.arrayContaining(['values.customerName', 'values.phone', 'values.accountNumber', 'chat', 'narrative', 'reason']))
  })

  it('a draft can be discarded; the record of it stays', async () => {
    const r = draft()
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    expect((await call(`/${r.id}`, { method: 'DELETE' })).status).toBe(200)
    expect((await call(`/${r.id}`)).status).toBe(404)
    const { entries } = (await (await call(`/${r.id}/audit`)).json()) as { entries: { action: string }[] }
    expect(entries.map((e) => e.action)).toEqual(['created', 'discarded'])
  })

  it('a request that was sent can’t be discarded', async () => {
    const r = draft({ status: 'submitted' })
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    expect((await call(`/${r.id}`, { method: 'DELETE' })).status).toBe(409)
  })

  it('another branch’s requests are not listed, read or changed', async () => {
    const r = draft()
    await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
    const asTb = (path: string, init: RequestInit = {}) => fetch(`${api.base}/api/requests${path}`, { ...init, headers: TB })
    const listed = (await (await asTb('')).json()) as { requests: { id: string }[] }
    expect(listed.requests.map((x) => x.id)).not.toContain(r.id)
    expect((await asTb(`/${r.id}`)).status).toBe(404)
    expect((await asTb(`/${r.id}/audit`)).status).toBe(404)
    expect((await asTb(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { phase: 'ask' } }) })).status).toBe(404)
    expect((await asTb('', { method: 'POST', body: JSON.stringify({ request: draft() }) })).status).toBe(403) // an Ikoyi request
  })

  it('without a signed-in staff member, nothing is answered', async () => {
    expect((await fetch(`${api.base}/api/requests`)).status).toBe(401)
    expect((await fetch(`${api.base}/api/requests`, { headers: { 'X-Assisa-Staff-Id': 'nobody' } })).status).toBe(401)
  })
})

describe('what a saved request may hold', () => {
  it('a whole request of the right shape is accepted', () => {
    expect(checkNew(draft()).ok).toBe(true)
  })
  it('keeps how many times a spelled-back email was wrong', () => {
    expect(checkChange({ asking: { key: 'email', mode: 'check', misses: 1, prefill: 'ada@gmail.com' } }).ok).toBe(true)
  })
  it('keeps the conversation’s language: English or Pidgin, nothing else', () => {
    expect(checkNew(draft({ language: 'pcm' })).ok).toBe(true)
    expect(checkChange({ language: 'en' }).ok).toBe(true)
    expect(checkNew(draft({ language: 'yo' })).ok).toBe(false)
  })
  it('unknown fields are refused, at any depth', () => {
    expect(checkNew(draft({ creditScore: 700 }))).toEqual({ ok: false, error: 'Unknown field: request.creditScore' })
    expect(checkNew(draft({ values: { bvn: { value: '1', source: 'customer', at: 1 } } }))).toEqual({ ok: false, error: 'Unknown field: request.values.bvn' })
    expect(checkNew(draft({ identity: { state: 'verified', nin: '1' } }))).toEqual({ ok: false, error: 'Unknown field: request.identity.nin' })
    expect(checkChange({ pending: 'still reading' })).toEqual({ ok: false, error: 'Unknown field: change.pending' })
  })
  it('wrong kinds of value, and missing parts, are refused', () => {
    expect(checkNew(draft({ status: 'approved' })).ok).toBe(false)
    expect(checkNew(draft({ id: 'not an id' })).ok).toBe(false)
    expect(checkNew(draft({ chat: 'hello' })).ok).toBe(false)
    expect(checkNew(draft({ narrative: 'x'.repeat(20001) })).ok).toBe(false)
    const { values: _values, ...noValues } = draft()
    expect(checkNew(noValues)).toEqual({ ok: false, error: 'request.values is missing' })
  })
  it('a change can’t move a request to another branch or rewrite who started it', () => {
    expect(checkChange({ branch: 'Yaba Branch' })).toEqual({ ok: false, error: 'change.branch can’t be changed' })
    expect(checkChange({ id: 'AR-OTHER' }).ok).toBe(false)
    expect(checkChange({ createdAt: 1 }).ok).toBe(false)
    expect(checkChange({})).toEqual({ ok: false, error: 'Nothing to change' })
  })
  it('optional parts can be cleared', () => {
    expect(checkChange({ reason: null }).ok).toBe(true)
    expect(checkChange({ narrative: null }).ok).toBe(false)
  })
  it('the names of what changed, never values', () => {
    const a = draft()
    const b = { ...a, version: 9, audit: [], values: { ...a.values, amount: { value: '1', source: 'staff', at: 1 } }, reference: 'SBX-1' }
    expect(changedFields(a, b)).toEqual(['values.amount', 'reference'])
  })

  it('a body over the size limit is refused', async () => {
    const api = await serve()
    const res = await fetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: JSON.stringify({ request: draft({ narrative: 'x'.repeat(600 * 1024) }) }) })
    expect(res.status).toBe(413)
    api.server.close()
  })
  it('bad JSON is refused', async () => {
    const api = await serve()
    const res = await fetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: '{not json' })
    expect(res.status).toBe(400)
    api.server.close()
  })
})

describe('who may use saved requests', () => {
  it('demo guests can’t read or write them', async () => {
    const api = await serve()
    const guest = { ...AJ, 'X-Assisa-Guest': '1' }
    expect((await fetch(`${api.base}/api/requests`, { headers: guest })).status).toBe(403)
    expect((await fetch(`${api.base}/api/requests`, { method: 'POST', headers: guest, body: JSON.stringify({ request: draft() }) })).status).toBe(403)
    expect((await fetch(`${api.base}/api/requests/AR-1041`, { method: 'PATCH', headers: guest, body: JSON.stringify({ change: { status: 'submitted' } }) })).status).toBe(403)
    api.server.close()
  })
  it('on a deployment, the staff passcode is needed', async () => {
    const api = await serve({ staffPasscode: 'branch-test' })
    const outside = { ...AJ, 'X-Forwarded-For': '203.0.113.9' }
    expect((await fetch(`${api.base}/api/requests`, { headers: outside })).status).toBe(401)
    expect((await fetch(`${api.base}/api/requests`, { headers: { ...outside, 'X-Assisa-Staff': 'wrong' } })).status).toBe(401)
    expect((await fetch(`${api.base}/api/requests`, { headers: { ...outside, 'X-Assisa-Staff': 'branch-test' } })).status).toBe(200)
    api.server.close()
  })
  it('with no passcode set, only this machine is answered', async () => {
    const api = await serve()
    expect((await fetch(`${api.base}/api/requests`, { headers: AJ })).status).toBe(200)
    expect((await fetch(`${api.base}/api/requests`, { headers: { ...AJ, 'X-Forwarded-For': '203.0.113.9' } })).status).toBe(401)
    api.server.close()
  })
})

describe('with staff accounts (email and password sign-in)', () => {
  // Made-up accounts, passwords and secret.
  const SECRET = 'test-only-secret-not-real-0123456789abcdef'
  let api: Awaited<ReturnType<typeof serve>>
  const cookies: Record<string, string> = {}
  beforeAll(async () => {
    const [staffHash, managerHash] = await Promise.all([hashPassword('synthetic-pass-ikoyi-1'), hashPassword('synthetic-pass-head-2')])
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([
          { email: 'a.johnson@examplebank.com', name: 'A. Johnson', branch: 'Ikoyi Branch', role: 'staff', password: staffHash },
          { email: 'h.office@examplebank.com', name: 'H. Office', branch: 'Head Office', role: 'manager', password: managerHash },
        ]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: SECRET,
      },
      () => {},
    )
    api = await serve({ staff })
    for (const [who, email, password] of [['staff', 'a.johnson@examplebank.com', 'synthetic-pass-ikoyi-1'], ['manager', 'h.office@examplebank.com', 'synthetic-pass-head-2']]) {
      const res = await fetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      expect(res.status).toBe(200)
      cookies[who] = String(res.headers.get('set-cookie')).split(';')[0]
    }
  })
  afterAll(() => api.server.close())
  const as = (who: string, path: string, init: RequestInit = {}) =>
    fetch(`${api.base}/api/requests${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(who ? { Cookie: cookies[who] } : {}), ...(init.headers as Record<string, string>) } })

  it('without a session nothing is answered, even from this machine with a demo staff ID', async () => {
    expect((await as('', '', { headers: { 'X-Assisa-Staff-Id': 'aj' } })).status).toBe(401)
  })

  it('staff save and read their own branch’s requests; the history names their account', async () => {
    const r = draft()
    expect((await as('staff', '', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(201)
    const { entries } = (await (await as('staff', `/${r.id}/audit`)).json()) as { entries: { actor: unknown; branch: string }[] }
    expect(entries[0]).toMatchObject({ actor: { id: 'a.johnson@examplebank.com', name: 'A. Johnson' }, branch: 'Ikoyi Branch' })
    // A demo staff ID sent alongside changes nothing: the session says who it is.
    const listed = (await (await as('staff', '', { headers: { 'X-Assisa-Staff-Id': 'tb' } })).json()) as { requests: { id: string }[] }
    expect(listed.requests.map((x) => x.id)).toContain(r.id)
    expect((await as('staff', '', { method: 'POST', body: JSON.stringify({ request: draft({ branch: 'Yaba Branch' }) }) })).status).toBe(403)
  })

  it('a manager sees and can change every branch’s requests', async () => {
    const r = draft()
    await as('staff', '', { method: 'POST', body: JSON.stringify({ request: r }) })
    const listed = (await (await as('manager', '')).json()) as { requests: { id: string }[] }
    expect(listed.requests.map((x) => x.id)).toContain(r.id)
    expect((await as('manager', `/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { status: 'pending' } }) })).status).toBe(200)
    const { entries } = (await (await as('manager', `/${r.id}/audit`)).json()) as { entries: { actor: { name: string } }[] }
    expect(entries.at(-1)?.actor.name).toBe('H. Office')
  })
})

describe('the example requests', () => {
  it('a laptop with no storage starts with the synthetic examples, marked as examples, which stay as they are', async () => {
    const api = await serve({ requestStore: requestStoreFromEnv({}) })
    const { requests } = (await (await fetch(`${api.base}/api/requests`, { headers: AJ })).json()) as { requests: { id: string; example?: boolean; values: { customerName: { value: string } } }[] }
    expect(requests.length).toBeGreaterThan(0)
    expect(requests.every((r) => r.example && r.values.customerName.value.includes('(synthetic)'))).toBe(true)
    const res = await fetch(`${api.base}/api/requests/${requests[0].id}`, { method: 'PATCH', headers: AJ, body: JSON.stringify({ change: { status: 'submitted' } }) })
    expect(res.status).toBe(400)
    api.server.close()
  })
  it('with Upstash connected there are none', () => {
    expect(requestStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://example.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('shared')
  })
})

/** A stand-in for Upstash's REST API: just the commands the store uses, kept in a Map. */
function fakeUpstash() {
  const strings = new Map<string, string>()
  const zsets = new Map<string, Map<string, number>>()
  const lists = new Map<string, string[]>()
  const calls: { path: string; commands: string[][] }[] = []
  const run = ([cmd, key, ...args]: string[]): unknown => {
    switch (cmd) {
      case 'SET':
        strings.set(key, args[0])
        return 'OK'
      case 'GET':
        return strings.get(key) ?? null
      case 'MGET':
        return [key, ...args].map((k) => strings.get(k) ?? null)
      case 'DEL':
        return strings.delete(key) ? 1 : 0
      case 'ZADD':
        zsets.set(key, (zsets.get(key) ?? new Map()).set(args[1], Number(args[0])))
        return 1
      case 'ZREM':
        return zsets.get(key)?.delete(args[0]) ? 1 : 0
      case 'ZRANGE': {
        const sorted = [...(zsets.get(key) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m)
        return sorted.slice(Number(args[0]), Number(args[1]) + 1)
      }
      case 'RPUSH':
        lists.set(key, [...(lists.get(key) ?? []), ...args])
        return lists.get(key)!.length
      case 'LRANGE':
        return (lists.get(key) ?? []).slice(Number(args[0]), Number(args[1]) + 1)
      default:
        throw new Error(`fake Upstash: no ${cmd}`)
    }
  }
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    const u = String(url)
    if (!u.startsWith('https://example.upstash.io')) return realFetch(url, init)
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer t')
    const commands = JSON.parse(String(init?.body)) as string[][]
    calls.push({ path: new URL(u).pathname, commands })
    return new Response(JSON.stringify(commands.map((c) => ({ result: run(c) }))))
  })
  return { strings, zsets, lists, calls }
}

describe('saved requests in Upstash', () => {
  const store = (): RequestStore => upstashRequestStore('https://example.upstash.io/', 't')

  it('a request is kept as JSON, indexed by time, with its history appended, in one transaction', async () => {
    const fake = fakeUpstash()
    const r = draft()
    const entry = { at: 5, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' as const, status: { to: 'draft' } }
    await store().put(r, entry)
    expect(fake.calls[0].path).toBe('/multi-exec')
    expect(fake.calls[0].commands.map((c) => c[0])).toEqual(['SET', 'ZADD', 'RPUSH'])
    expect(JSON.parse(fake.strings.get(requestKey(r.id))!)).toEqual(r)
    expect(fake.zsets.get(INDEX_KEY)?.get(r.id)).toBe(r.createdAt)
    expect(fake.lists.get(auditKey(r.id))?.map((e) => JSON.parse(e))).toEqual([entry])
  })

  it('read back newest first, one by one, and with their history', async () => {
    fakeUpstash()
    const s = store()
    const older = draft()
    const newer = draft()
    const by = { branch: 'Ikoyi Branch', actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' as const }
    await s.put(older, { ...by, at: 1, requestId: older.id })
    await s.put(newer, { ...by, at: 2, requestId: newer.id })
    expect((await s.list(10)).map((r) => r.id)).toEqual([newer.id, older.id])
    expect((await s.get(older.id))?.id).toBe(older.id)
    expect(await s.get('AR-NONE')).toBeUndefined()
    await s.remove(newer.id, { ...by, action: 'discarded', at: 3, requestId: newer.id })
    expect((await s.list(10)).map((r) => r.id)).toEqual([older.id])
    expect((await s.history(newer.id)).map((e) => e.action)).toEqual(['created', 'discarded'])
  })

  it('through the API, the same as in memory', async () => {
    fakeUpstash()
    const api = await serve({ requestStore: store() })
    const r = draft()
    expect((await fetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: JSON.stringify({ request: r }) })).status).toBe(201)
    const listed = (await (await fetch(`${api.base}/api/requests`, { headers: AJ })).json()) as { requests: { id: string }[]; storage: string }
    expect(listed).toMatchObject({ storage: 'shared', requests: [{ id: r.id }] })
    api.server.close()
  })

  it('when Upstash can’t be reached, the console is told (503), never quietly kept in memory', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => (String(url).startsWith('https://example.upstash.io') ? new Response('down', { status: 503 }) : realFetch(url, init)))
    const api = await serve({ requestStore: store() })
    expect((await fetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: JSON.stringify({ request: draft() }) })).status).toBe(503)
    expect((await fetch(`${api.base}/api/requests`, { headers: AJ })).status).toBe(503)
    api.server.close()
  })
})
