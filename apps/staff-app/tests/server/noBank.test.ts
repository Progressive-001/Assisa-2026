// With no real bank system connected, a signed-in staff member's request is never looked into or
// approved with the pretend bank (server/cases.ts). The pretend bank stays for the public demo
// (guests, nothing stored) and for practice mode (VOICE_MOCK=1). The status answer says a bank is
// connected only when one is (server/voiceProxy.ts).
// Nothing is sent anywhere but this test's own server, and no paid service is called: the routes
// used here never reach one. All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { memoryRequestStore, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { NO_BANK } from '../../server/cases.ts'
import { memoryUsedLinks } from '../../server/caseLinks.ts'
import { memoryCounters } from '../../server/counters.ts'
import type { AuditEvent, CaseFile } from '../../src/types.ts'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'

const realFetch = globalThis.fetch
const servers: Server[] = []
afterEach(() => {
  vi.unstubAllGlobals()
  for (const s of servers.splice(0)) s.close()
})

/** A local copy of the API. `env`: its settings ({}: a live server with no practice mode). */
async function serve(env: Record<string, string>, keys: Partial<VoiceKeys> = {}) {
  const store: RequestStore = memoryRequestStore()
  const handle = apiHandler({ ...keysFromEnv(env), counters: memoryCounters(), requestStore: store, linkSecret: 'test-only-link-secret-not-real-0123456789', usedLinks: memoryUsedLinks(), approvalLimit: 1_000_000, guestUnlimited: true, ...keys })
  const server: Server = createServer((req, res) => handle(req, res, () => {
    res.statusCode = 404
    res.end()
  }))
  servers.push(server)
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  // Only this test's own server is ever called.
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith(base)) throw new Error(`No network in tests: ${url}`)
    return realFetch(input, init)
  })
  const call = async (as: Record<string, string>, method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}/api${path}`, { method, headers: as, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }
  return { store, call }
}

const iso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
let n = 0
/** A transfer that didn't arrive, confirmed by the customer. */
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now() - 1000
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-NB${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'pending',
    phase: 'confirmed',
    asking: null,
    chat: [{ id: 1, from: 'assistant', text: 'Thank you for confirming.', at }],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {
      customerName: v('Kehinde Synthetic-Ogundeyi'),
      complaintType: v('Transfer not received'),
      amount: v('250000'),
      txnDate: v(iso(Date.now() - 86_400_000)),
      txnType: v('Transfer'),
      channel: v('Mobile app'),
      resolution: v('Refund or reverse it'),
      accountNumber: v('0123456789'),
    },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `no-bank-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}

const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // A. Johnson, signed in at the console
const FO = { 'X-Assisa-Staff-Id': 'fo', 'Content-Type': 'application/json' } // F. Okafor, a manager
const GUEST = { 'X-Assisa-Guest': '1', 'Content-Type': 'application/json' } // "Try the demo"
type Stored = SavedRequest & { caseFile?: CaseFile; audit: AuditEvent[] }
/** A refund waiting for approval, as an earlier look into the request left it. */
const WAITING: CaseFile = { state: 'approval', checks: [], outcome: 'refund-ready', ticket: 'CMP-SBX-000001', action: { kind: 'refund', amount: 250000, byAssisa: false }, startedAt: Date.now() - 500 } as CaseFile

describe('no real bank system connected, and not practice mode', () => {
  it('a signed-in staff member’s request is not looked into with the pretend bank', async () => {
    const api = await serve({})
    const r = complaint()
    expect((await api.call(AJ, 'POST', '/requests', { request: r })).status).toBe(201)
    const looked = await api.call(AJ, 'POST', '/cases/investigate', { request: { id: r.id }, demo: 'failed' })
    expect(looked.status).toBe(409)
    expect(looked.body).toEqual({ error: NO_BANK, bank: 'not-connected' })
    // Nothing was made up: no case file, no ticket, nothing in its history.
    const now = (await api.store.get(r.id)) as Stored
    expect(now.caseFile).toBeUndefined()
    expect((await api.store.history(r.id)).map((e) => e.action)).toEqual(['created'])
  })

  it('nor is a refund approved through it, from the console or by a one-tap link; "I’ll handle it" still works', async () => {
    const api = await serve({})
    const r = complaint()
    await api.store.put({ ...(r as unknown as SavedRequest), caseFile: WAITING, rev: 1 }, { at: 1, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' }, 'new')
    // A manager, who made nothing of it: only the missing bank stands in the way.
    const refused = await api.call(FO, 'POST', `/cases/${r.id}/approve`, { channel: 'console', demo: 'failed' })
    expect(refused.status).toBe(200)
    expect(refused.body).toMatchObject({ ok: false, refusal: 'no-bank', caseFile: { state: 'approval' } })
    const link = await api.call(AJ, 'POST', `/cases/${r.id}/link`, {})
    const token = String(link.body.url).slice('/approve/'.length)
    expect((await api.call(FO, 'POST', `/cases/link/${token}`, { decision: 'approve' })).body).toMatchObject({ ok: false, refusal: 'no-bank' })
    // Nothing was paid, and nothing says it was.
    const now = (await api.store.get(r.id)) as Stored
    expect(now.caseFile).toEqual(WAITING)
    expect(now.audit.some((a) => a.action === 'Approved the refund')).toBe(false)
    // The staff member can still take the case over (that pays nothing).
    expect((await api.call(FO, 'POST', `/cases/${r.id}/decline`, { channel: 'console' })).body).toMatchObject({ ok: true, caseFile: { state: 'staff' } })
  })

  it('the public demo keeps the pretend bank: a guest’s request is looked into and approved, and nothing is stored', async () => {
    const api = await serve({})
    const r = complaint({ branch: 'Demo', staffName: 'Guest demo' })
    const looked = await api.call(GUEST, 'POST', '/cases/investigate', { request: r, demo: 'failed' })
    expect(looked.status).toBe(200)
    const c = looked.body.steps.at(-1) as CaseFile
    expect(c).toMatchObject({ state: 'approval', outcome: 'refund-ready' })
    const decided = await api.call(GUEST, 'POST', `/cases/${r.id}/approve`, { channel: 'console', request: { ...r, caseFile: c } })
    expect(decided.body).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded' } })
    expect(await api.store.get(r.id)).toBeUndefined()
  })

  it('the status answer doesn’t say a bank is connected', async () => {
    const api = await serve({})
    const status = await api.call({}, 'GET', '/voice/status')
    expect(status.status).toBe(200)
    expect(status.body).not.toHaveProperty('bank')
    expect(status.body.mock).toBe(false)
  })
})

describe('practice mode (VOICE_MOCK=1): nothing is real, so the pretend bank stands in for staff too', () => {
  it('a signed-in request is looked into and approved as before; the status still doesn’t claim a bank', async () => {
    const api = await serve({ VOICE_MOCK: '1' })
    const r = complaint()
    await api.call(AJ, 'POST', '/requests', { request: r })
    const looked = await api.call(AJ, 'POST', '/cases/investigate', { request: { id: r.id }, demo: 'failed' })
    expect(looked.status).toBe(200)
    expect(looked.body.steps.at(-1)).toMatchObject({ state: 'approval' })
    expect((await api.call(FO, 'POST', `/cases/${r.id}/approve`, { channel: 'console' })).body).toMatchObject({ ok: true, caseFile: { state: 'done' } })
    const status = (await api.call({}, 'GET', '/voice/status')).body
    expect(status.mock).toBe(true)
    expect(status).not.toHaveProperty('bank')
  })
})

describe('a real bank system connected', () => {
  it('staff’s requests go to it, and the status answer says so', async () => {
    // The bank's own system, stood in for here: asked only through the server's `bank` setting.
    const asked: string[] = []
    const api = await serve({}, {
      bank: (r, demo) => {
        asked.push(r.id)
        return createPretendBank({ story: storyOf(r), demo: demo ?? 'failed' })
      },
    })
    expect((await api.call({}, 'GET', '/voice/status')).body.bank).toEqual({ connected: true })
    const r = complaint()
    await api.call(AJ, 'POST', '/requests', { request: r })
    expect((await api.call(AJ, 'POST', '/cases/investigate', { request: { id: r.id }, demo: 'failed' })).status).toBe(200)
    expect((await api.call(FO, 'POST', `/cases/${r.id}/approve`, { channel: 'console' })).body).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded' } })
    expect(asked).toEqual([r.id, r.id])
  })
})
