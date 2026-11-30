// A person's right to their data (server/requests.ts): a manager at the request's own branch can
// take a copy of everything held on a request, and can delete it with every detail of the customer.
// Each leaves a line in the history that names who did it and when, and nothing of the customer.
// Practice mode; Upstash is played by a stand-in. Accounts, passwords and customers are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { auditKey, INDEX_KEY, memoryRequestStore, requestKey, revKey, upstashRequestStore, type AuditEntry, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { MANAGER_ONLY, OWN_BRANCH_ONLY } from '../../server/requests.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
const PASSWORD = 'synthetic-pass-rights-1'
const NAME = 'Adaeze Synthetic-Okafor'
const PHONE = '0800 555 0199'
const ACCOUNT = '0123456789'
const ADDRESS = '4 Made-Up Close, Ikoyi'
const PRIVATE = /Adaeze|Synthetic-Okafor|0800 555 0199|0123456789|Made-Up Close|45,?250/

const EMAIL: Record<string, string> = {
  staff: 'a.one@examplebank.com',
  manager: 'm.ikoyi@examplebank.com',
  elsewhere: 'm.yaba@examplebank.com',
  tablet: 'k.tablet@examplebank.com',
}

let n = 0
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now() - 1000
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-DR${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. One',
    createdAt: at + n,
    status: 'draft',
    phase: 'ask',
    asking: null,
    chat: [{ id: 1, from: 'customer', text: `My name is ${NAME} and 45,250 naira left my account`, at }],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'not-checked' },
    narrative: '45,250 naira left my account',
    quarantined: 0,
    values: { customerName: v(NAME), phone: v(PHONE), accountNumber: v(ACCOUNT), address: v(ADDRESS), amount: v('45250') },
    version: 3,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: `rights-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. One', action: 'Request started' }],
    ...over,
  }
}

type Exported = { about: string; exported: { at: string; by: string }; kept: { days: number; until: string }; request: SavedRequest & { values: Record<string, { value: string }>; chat: { text: string }[] }; history: AuditEntry[] }

/** The API with staff accounts, over `store`: a staff member and a manager at Ikoyi, a manager at
 *  Yaba, and the Ikoyi kiosk's tablet. */
async function serve(store: RequestStore) {
  const password = await hashPassword(PASSWORD)
  const account = (email: string, name: string, role: string, branch: string) => ({ email, name, branch, role, password })
  const staff = staffAuthFromEnv(
    {
      STAFF_ACCOUNTS: JSON.stringify([
        account(EMAIL.staff, 'A. One', 'staff', 'Ikoyi Branch'),
        account(EMAIL.manager, 'M. Ikoyi', 'manager', 'Ikoyi Branch'),
        account(EMAIL.elsewhere, 'M. Yaba', 'manager', 'Yaba Branch'),
        account(EMAIL.tablet, 'K. Tablet', 'staff', 'Ikoyi Branch'),
      ]),
      ALLOWED_STAFF_DOMAINS: 'examplebank.com',
      STAFF_SESSION_SECRET: 'test-only-secret-not-real-0123456789abcdef',
    },
    () => {},
  )
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store, staff })
  const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  const cookies: Record<string, string> = {}
  const signIn = async (email: string, kiosk = false) => {
    const res = await realFetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, ...(kiosk ? { kiosk } : {}) }) })
    expect(res.status).toBe(200)
    return String(res.headers.get('set-cookie')).split(';')[0]
  }
  for (const who of ['staff', 'manager', 'elsewhere']) cookies[who] = await signIn(EMAIL[who])
  cookies.kiosk = await signIn(EMAIL.tablet, true)
  const call = (who: string, method: string, path: string, body?: unknown) =>
    realFetch(`${base}/api/requests${path}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookies[who] }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  /** A request saved by the staff member at Ikoyi. */
  const saved = async (over: Record<string, unknown> = {}) => {
    const r = complaint(over)
    expect((await call('staff', 'POST', '', { request: r })).status).toBe(201)
    return r
  }
  return { server, base, call, saved }
}

describe('a copy of everything held on a request', () => {
  const store = memoryRequestStore()
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    api = await serve(store)
  })
  afterAll(() => {
    api.server.close()
    vi.restoreAllMocks()
  })

  it('a manager at the request’s branch gets one readable document: the request and its history', async () => {
    const r = await api.saved()
    await api.call('staff', 'PATCH', `/${r.id}`, { change: { narrative: 'More of the story' } })
    const res = await api.call('manager', 'GET', `/${r.id}/export`)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toMatch(/^application\/json/)
    expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="assisa-request-${r.id}.json"`)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const text = await res.text()
    // Written out for a person to read, not on one line.
    expect(text.split('\n').length).toBeGreaterThan(30)
    const doc = JSON.parse(text) as Exported
    expect(doc.about).toBe(`Everything Assisa holds on request ${r.id}`)
    expect(doc.exported.by).toBe('M. Ikoyi')
    expect(Date.parse(doc.exported.at)).toBeGreaterThan(Date.now() - 60_000)
    expect(doc.kept.days).toBe(90)
    // Everything: exactly what is stored, with every detail and the conversation.
    expect(doc.request).toEqual(await store.get(r.id))
    expect(doc.request.values).toMatchObject({ customerName: { value: NAME }, phone: { value: PHONE }, accountNumber: { value: ACCOUNT }, address: { value: ADDRESS } })
    // The conversation is not held, so a subject-access document cannot contain it (stored.ts).
    // What the customer said is here instead, as their own account: `narrative`, below.
    expect(doc.request.chat).toBeUndefined()
    expect(doc.request.narrative).toBe('More of the story')
    expect(doc.history.map((e) => e.action)).toEqual(['created', 'changed', 'exported'])
  })

  it('is recorded: who took it and when, and nothing of what was in it', async () => {
    const r = await api.saved()
    const before = Date.now()
    expect((await api.call('manager', 'GET', `/${r.id}/export`)).status).toBe(200)
    const last = (await store.history(r.id)).at(-1)!
    expect(last).toMatchObject({ action: 'exported', requestId: r.id, branch: 'Ikoyi Branch', actor: { id: EMAIL.manager, name: 'M. Ikoyi' } })
    expect(last.at).toBeGreaterThanOrEqual(before)
    expect(Object.keys(last).sort()).toEqual(['action', 'actor', 'at', 'branch', 'requestId'])
    // The request itself is as it was.
    expect((await store.get(r.id))?.rev).toBe(1)
  })

  it('only a manager: a staff member of the same branch is refused, and nothing is recorded', async () => {
    const r = await api.saved()
    const res = await api.call('staff', 'GET', `/${r.id}/export`)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: MANAGER_ONLY })
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created'])
  })

  it('only the request’s own branch: a manager elsewhere may read it, but not take a copy', async () => {
    const r = await api.saved()
    expect((await api.call('elsewhere', 'GET', `/${r.id}`)).status).toBe(200)
    const res = await api.call('elsewhere', 'GET', `/${r.id}/export`)
    expect(res.status).toBe(403)
    const body = await res.text()
    expect(JSON.parse(body)).toEqual({ error: OWN_BRANCH_ONLY })
    expect(body).not.toMatch(PRIVATE)
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created'])
  })

  it('never the kiosk, never without a session, never with the wrong method', async () => {
    const r = await api.saved()
    expect((await api.call('kiosk', 'GET', `/${r.id}/export`)).status).toBe(403)
    expect((await realFetch(`${api.base}/api/requests/${r.id}/export`)).status).toBe(401)
    expect((await api.call('manager', 'POST', `/${r.id}/export`)).status).toBe(405)
    expect((await api.call('manager', 'GET', '/AR-NONE99/export')).status).toBe(404)
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created'])
  })
})

describe('deleting a customer’s details on request', () => {
  const store = memoryRequestStore()
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    api = await serve(store)
  })
  afterAll(() => {
    api.server.close()
    vi.restoreAllMocks()
  })

  it('a manager at the request’s branch deletes it: gone from the list, and not found after', async () => {
    const r = await api.saved({ status: 'pending' })
    const res = await api.call('manager', 'POST', `/${r.id}/erase`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(await store.get(r.id)).toBeUndefined()
    expect((await api.call('manager', 'GET', `/${r.id}`)).status).toBe(404)
    const listed = (await (await api.call('manager', 'GET', '')).json()) as { requests: { id: string }[] }
    expect(listed.requests.some((x) => x.id === r.id)).toBe(false)
    // Asked again: there is nothing left to delete.
    expect((await api.call('manager', 'POST', `/${r.id}/erase`)).status).toBe(404)
  })

  it('what is left is the history: who deleted it and when, and none of the customer’s details', async () => {
    const r = await api.saved()
    await api.call('staff', 'PATCH', `/${r.id}`, { change: { values: { ...r.values, phone: { value: '0800 555 0111', source: 'staff', at: Date.now() } } } })
    const before = Date.now()
    expect((await api.call('manager', 'POST', `/${r.id}/erase`)).status).toBe(200)
    const history = await store.history(r.id)
    expect(history.map((e) => e.action)).toEqual(['created', 'changed', 'erased'])
    const last = history.at(-1)!
    expect(last).toMatchObject({ action: 'erased', requestId: r.id, branch: 'Ikoyi Branch', actor: { id: EMAIL.manager, name: 'M. Ikoyi' }, status: { from: 'draft', to: 'erased' } })
    expect(last.at).toBeGreaterThanOrEqual(before)
    expect(JSON.stringify(history)).not.toMatch(PRIVATE)
    expect(JSON.stringify(history)).not.toMatch(/0800 555 0111/)
    // Its branch can still read that history; another branch's staff can't.
    const read = await api.call('staff', 'GET', `/${r.id}/audit`)
    expect(read.status).toBe(200)
    expect(((await read.json()) as { entries: AuditEntry[] }).entries.at(-1)?.action).toBe('erased')
  })

  it('only a manager, and only at the request’s own branch: otherwise nothing is deleted', async () => {
    const r = await api.saved()
    const byStaff = await api.call('staff', 'POST', `/${r.id}/erase`)
    expect(byStaff.status).toBe(403)
    expect(await byStaff.json()).toEqual({ error: MANAGER_ONLY })
    const elsewhere = await api.call('elsewhere', 'POST', `/${r.id}/erase`)
    expect(elsewhere.status).toBe(403)
    expect(await elsewhere.json()).toEqual({ error: OWN_BRANCH_ONLY })
    expect((await api.call('kiosk', 'POST', `/${r.id}/erase`)).status).toBe(403)
    expect((await api.call('manager', 'GET', `/${r.id}/erase`)).status).toBe(405)
    expect((await api.call('manager', 'DELETE', `/${r.id}/erase`)).status).toBe(405)
    expect((await store.get(r.id))?.id).toBe(r.id)
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created'])
  })

  it('a refund waiting for a decision is decided first', async () => {
    const r = await api.saved()
    const stored = (await store.get(r.id))!
    await store.put({ ...stored, caseFile: { state: 'approval', checks: [], startedAt: Date.now(), action: { kind: 'refund', amount: 45250, byAssisa: false } } }, { at: Date.now(), requestId: r.id, branch: stored.branch, actor: { id: 'test', name: 'Test' }, action: 'changed', fields: ['caseFile'] })
    const res = await api.call('manager', 'POST', `/${r.id}/erase`)
    expect(res.status).toBe(409)
    expect((await store.get(r.id))?.id).toBe(r.id)
  })
})

describe('deleting a customer’s details, kept in Upstash', () => {
  it('the request and its revision are really gone from storage and from the index; only the history is left', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const fake = upstashStandIn(realFetch)
    const store = upstashRequestStore(`${UPSTASH_URL}/`, 't')
    const api = await serve(store)
    try {
      const r = await api.saved()
      const other = await api.saved()
      expect(fake.strings.has(requestKey(r.id))).toBe(true)
      expect((await api.call('manager', 'GET', `/${r.id}/export`)).status).toBe(200)
      expect((await api.call('manager', 'POST', `/${r.id}/erase`)).status).toBe(200)

      expect(fake.strings.has(requestKey(r.id))).toBe(false)
      expect(fake.strings.has(revKey(r.id))).toBe(false)
      expect(fake.zsets.get(INDEX_KEY)?.has(r.id)).toBe(false)
      expect([...fake.zsets.values()].some((set) => set.has(r.id))).toBe(false)
      // Nothing of the customer is left anywhere under this request's keys.
      const left = [...fake.strings.entries(), ...[...fake.lists.entries()].map(([k, v]) => [k, v.join('\n')] as const)].filter(([key]) => key.includes(r.id))
      expect(left.map(([key]) => key)).toEqual([auditKey(r.id)])
      expect(left[0][1]).not.toMatch(PRIVATE)
      expect(fake.lists.get(auditKey(r.id))!.map((e) => (JSON.parse(e) as AuditEntry).action)).toEqual(['created', 'exported', 'erased'])
      // That history has its own time to go.
      expect(fake.expires.get(auditKey(r.id))).toBeGreaterThan(Date.now() + 89 * 24 * 60 * 60_000)
      // The other request is untouched.
      expect(fake.strings.has(requestKey(other.id))).toBe(true)
    } finally {
      api.server.close()
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})
