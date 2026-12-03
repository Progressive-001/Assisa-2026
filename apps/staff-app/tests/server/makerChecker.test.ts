// Maker-checker (server/cases.ts, server/requests.ts): nobody who made or prepared a request approves
// its refund. The server decides who the makers are: whoever started it, whoever recorded its ID
// check, and whoever changed its details. "From the kiosk" and "ID verified" are only ever set by
// the server, so a request posted already marked that way is no way round the second person.
// Practice mode: the pretend bank only; nothing is sent anywhere but this test's own server. All
// accounts, passwords, secrets and customer details here are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'
import type { CaseDeps } from '../../server/cases.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { makersOf } from '../../server/cases.ts'
import { preparing, withMaker } from '../../server/requests.ts'
import { memoryUsedLinks } from '../../server/caseLinks.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import type { AuditEvent, CaseFile } from '../../src/types.ts'

/** With real staff accounts a screen's "demo" answer is refused (server/cases.ts): the bank answers. This one says "failed". */
const failedBank: NonNullable<CaseDeps['bank']> = (r) => createPretendBank({ story: storyOf(r), demo: 'failed' })

const SECRET = 'test-only-secret-not-real-0123456789abcdef'
const PASSWORD = 'synthetic-pass-maker-1'
const realFetch = globalThis.fetch

const iso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let n = 0
/** A transfer of ₦250,000 that didn't arrive, confirmed by the customer: Assisa prepares a refund. */
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now() - 1000
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-MC${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. One',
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
    idempotencyKey: `maker-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. One', action: 'Request started' }],
    ...over,
  }
}

type Saved = SavedRequest & { channel?: string; identity: { state: string; ref?: string; by?: string }; makers?: string[]; caseFile?: CaseFile; audit: AuditEvent[] }
type Decided = { ok: boolean; refusal?: string; caseFile?: CaseFile; audit?: AuditEvent }

describe('maker-checker, with staff accounts', () => {
  const store = memoryRequestStore()
  let server: Server
  let base = ''
  const cookies: Record<string, string> = {}
  const EMAIL: Record<string, string> = { one: 'a.one@examplebank.com', two: 'b.two@examplebank.com', three: 'c.three@examplebank.com', tablet: 'k.tablet@examplebank.com', manager: 'h.office@examplebank.com' }

  const call = (who: string, method: string, path: string, body?: unknown) =>
    fetch(`${base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookies[who] }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const requestOf = async (res: Response) => ((await res.json()) as { request: Saved }).request
  const saved = async (id: string) => (await store.get(id)) as Saved
  const approve = async (who: string, id: string) => (await (await call(who, 'POST', `/cases/${id}/approve`, { channel: 'console' })).json()) as Decided
  /** Saved by `who` and looked into: a refund of ₦250,000 waits for approval. */
  async function waiting(who: string, over: Record<string, unknown> = {}) {
    const r = complaint(over)
    const made = await call(who, 'POST', '/requests', { request: r })
    expect(made.status).toBe(201)
    expect((await call(who, 'POST', '/cases/investigate', { request: { id: r.id } })).status).toBe(200)
    expect((await saved(r.id)).caseFile).toMatchObject({ state: 'approval', action: { kind: 'refund', amount: 250000 } })
    return { r, made: await requestOf(made) }
  }
  const checkId = (who: string, id: string, state = 'verified') => call(who, 'POST', `/requests/${id}/identity`, { state })

  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const password = await hashPassword(PASSWORD)
    const account = (email: string, name: string, role = 'staff', branch = 'Ikoyi Branch') => ({ email, name, branch, role, password })
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([
          account(EMAIL.one, 'A. One'),
          account(EMAIL.two, 'B. Two'),
          account(EMAIL.three, 'C. Three'),
          account(EMAIL.tablet, 'K. Tablet'),
          account(EMAIL.manager, 'H. Office', 'manager', 'Head Office'),
        ]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: SECRET,
      },
      () => {},
    )
    // Staff may approve up to ₦1,000,000 here, so only maker-checker stands between a person and a refund.
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), bank: failedBank, requestStore: store, linkSecret: 'test-only-link-secret-not-real-0123456789', usedLinks: memoryUsedLinks(), approvalLimit: 1_000_000, staff })
    server = createServer((req, res) => handle(req, res, () => {
      res.statusCode = 404
      res.end()
    }))
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (!url.startsWith(base)) throw new Error(`No network in tests: ${url}`)
      return realFetch(input, init)
    })
    const signIn = async (email: string, kiosk = false) => {
      const res = await fetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, ...(kiosk ? { kiosk } : {}) }) })
      expect(res.status).toBe(200)
      return String(res.headers.get('set-cookie')).split(';')[0]
    }
    for (const who of ['one', 'two', 'three', 'manager']) cookies[who] = await signIn(EMAIL[who])
    cookies.kiosk = await signIn(EMAIL.tablet, true) // the tablet on the wall, started by K. Tablet
    cookies.tablet = await signIn(EMAIL.tablet) // K. Tablet, back at a desk
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    server.close()
  })

  describe('the way round it that used to work', () => {
    it('one person posts a request already marked "kiosk" and "ID verified": they still can’t approve their own ₦250,000 refund', async () => {
      const { r, made } = await waiting('one', { channel: 'kiosk', handoff: 'print', identity: { state: 'verified', ref: 'IDV-mock-forged' }, makers: [] })
      // Neither mark was taken from what was posted: it is their own request, and nobody's ID is checked.
      expect(made.channel).toBeUndefined()
      expect(made.identity).toEqual({ state: 'not-checked' })
      expect(made.makers).toEqual([EMAIL.one])
      // So the person who made it is refused, from the console…
      expect(await approve('one', r.id)).toMatchObject({ ok: false, refusal: 'same-person', caseFile: { state: 'approval' } })
      // …by a one-tap link they make for themselves…
      const { url } = (await (await call('one', 'POST', `/cases/${r.id}/link`, {})).json()) as { url: string }
      expect(await (await call('one', 'POST', `/cases/link/${url.slice('/approve/'.length)}`, { decision: 'approve' })).json()).toMatchObject({ ok: false, refusal: 'same-person' })
      // …and after "verifying" the customer through a save, or recording the ID check themselves.
      await call('one', 'PATCH', `/requests/${r.id}`, { change: { identity: { state: 'verified', ref: 'IDV-mock-forged' } } })
      expect(await approve('one', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      expect((await checkId('one', r.id)).status).toBe(200)
      expect(await approve('one', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      // Nothing was paid, and nothing in the record says it was.
      const now = await saved(r.id)
      expect(now.caseFile?.state).toBe('approval')
      expect(now.audit.some((a) => a.action === 'Approved the refund')).toBe(false)
      // A second person can approve it.
      const decided = await approve('two', r.id)
      expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded', action: { approvedBy: 'B. Two' } } })
      expect(decided.audit?.detail).not.toMatch(/same person/)
    })

    it('a screen can’t name the makers, shorten the list or clear it', async () => {
      const { r } = await waiting('one', { makers: [EMAIL.two] })
      expect((await saved(r.id)).makers).toEqual([EMAIL.one])
      for (const makers of [[], [EMAIL.two], [EMAIL.one, EMAIL.two]]) {
        expect((await call('one', 'PATCH', `/requests/${r.id}`, { change: { makers, narrative: `try ${makers.length}` } })).status).toBe(200)
        expect((await saved(r.id)).makers).toEqual([EMAIL.one])
      }
      expect(await approve('one', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
    })
  })

  describe('who the makers are', () => {
    it('at the console: the one who started it and the one who checked the ID are both makers; a third person approves', async () => {
      const { r } = await waiting('one')
      expect((await checkId('two', r.id)).status).toBe(200)
      expect((await saved(r.id)).makers).toEqual([EMAIL.one, EMAIL.two])
      expect(await approve('one', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      expect(await approve('two', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      expect(await approve('three', r.id)).toMatchObject({ ok: true, caseFile: { state: 'done', action: { approvedBy: 'C. Three' } } })
    })

    it('recording "not verified" counts too: whoever checked the ID, whatever the result', async () => {
      const { r } = await waiting('one')
      await checkId('two', r.id, 'not-verified')
      expect(await approve('two', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
    })

    it('a real kiosk form: no refund before the ID check; then neither whoever checked it nor the account the tablet was started with approves', async () => {
      const { r, made } = await waiting('kiosk', { handoff: 'print', status: 'draft' })
      expect(made.channel).toBe('kiosk')
      // Nobody approves before the desk has checked the customer's ID, not even a manager.
      expect(await approve('manager', r.id)).toMatchObject({ ok: false, refusal: 'id-not-checked' })
      expect(await approve('two', r.id)).toMatchObject({ ok: false, refusal: 'id-not-checked' })
      // B. Two checks it at the desk.
      const checked = await requestOf(await checkId('two', r.id))
      expect(checked.identity).toMatchObject({ state: 'verified', by: 'B. Two' })
      expect(checked.makers).toEqual([EMAIL.tablet, EMAIL.two])
      expect(await approve('two', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      // The tablet was signed in by K. Tablet: forms started on it are not theirs to approve either.
      expect(await approve('tablet', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      const decided = await approve('one', r.id)
      expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', action: { approvedBy: 'A. One' } } })
      expect(decided.audit?.detail).not.toMatch(/same person/)
    })

    it('changing the form’s details is preparing it; a change to anything else is not', async () => {
      const { r, made } = await waiting('one')
      await checkId('one', r.id)
      // C. Three corrects the customer's phone number: now one of its makers.
      const values = { ...(made.values as Record<string, unknown>), phone: { value: '0800 555 0199', source: 'staff', at: Date.now() } }
      expect((await call('three', 'PATCH', `/requests/${r.id}`, { change: { values, version: 4 } })).status).toBe(200)
      expect((await saved(r.id)).makers).toEqual([EMAIL.one, EMAIL.three])
      expect(await approve('three', r.id)).toMatchObject({ ok: false, refusal: 'same-person' })
      // B. Two only adds a line to the conversation and prints a copy: still free to approve.
      const chat = [...(made.chat as unknown[]), { id: 2, from: 'assistant', text: 'One moment, please.', at: Date.now() }]
      expect((await call('two', 'PATCH', `/requests/${r.id}`, { change: { chat, audit: [{ at: Date.now(), actor: 'B. Two', action: 'Reprinted the form' }] } })).status).toBe(200)
      expect((await saved(r.id)).makers).toEqual([EMAIL.one, EMAIL.three])
      expect(await approve('two', r.id)).toMatchObject({ ok: true, caseFile: { state: 'done' } })
    })

    it('"I’ll handle it" pays nothing, so a maker may still take their own case over', async () => {
      const { r } = await waiting('one')
      expect((await (await call('one', 'POST', `/cases/${r.id}/decline`, { channel: 'console' })).json()) as Decided).toMatchObject({ ok: true, caseFile: { state: 'staff' } })
    })
  })

  describe('the rule itself', () => {
    const entry = (id: string, who: string, action: 'created' | 'changed' | 'id-checked', fields?: string[]) => ({ at: 1, requestId: id, branch: 'Ikoyi Branch', actor: { id: who, name: who }, action, ...(fields ? { fields } : {}) })

    it('the makers come from the server’s own list and from the request’s history, together', async () => {
      const s = memoryRequestStore()
      const r = { id: 'AR-RULE01', branch: 'Ikoyi Branch', createdAt: 1, status: 'pending', makers: ['listed'] } as SavedRequest
      await s.put(r, entry(r.id, 'starter', 'created'))
      await s.put(r, entry(r.id, 'talker', 'changed', ['chat', 'phase']))
      await s.put(r, entry(r.id, 'editor', 'changed', ['values.amount']))
      await s.put(r, entry(r.id, 'checker', 'id-checked', ['identity']))
      await s.put(r, entry(r.id, 'looker', 'changed', ['caseFile']))
      expect([...(await makersOf(s, r))].sort()).toEqual(['checker', 'editor', 'listed', 'starter'])
    })

    it('a request saved before the list was kept: whoever started it, and whoever’s save recorded the ID check', async () => {
      const s = memoryRequestStore()
      const old = { id: 'AR-RULE02', branch: 'Ikoyi Branch', createdAt: 1, status: 'pending', channel: 'kiosk' } as SavedRequest
      await s.put(old, entry(old.id, 'tablet', 'created'))
      await s.put(old, entry(old.id, 'desk', 'changed', ['identity', 'audit']))
      expect([...(await makersOf(s, old))].sort()).toEqual(['desk', 'tablet'])
    })

    it('a long history hides nobody: the list in the request still names them', async () => {
      const s = memoryRequestStore()
      const r = { id: 'AR-RULE03', branch: 'Ikoyi Branch', createdAt: 1, status: 'pending', makers: ['starter', 'checker'] } as SavedRequest
      await s.put(r, entry(r.id, 'starter', 'created'))
      // More saves than the history reads back at once (2,000), then the ID check.
      for (let i = 0; i < 2005; i++) await s.put(r, entry(r.id, 'starter', 'changed', ['narrative']))
      await s.put(r, entry(r.id, 'checker', 'id-checked', ['identity']))
      expect((await s.history(r.id)).some((e) => e.action === 'id-checked')).toBe(false)
      expect((await makersOf(s, r)).has('checker')).toBe(true)
    })

    it('what counts as preparing, and a maker is listed once', () => {
      expect(preparing(['values.amount'])).toBe(true)
      expect(preparing(['identity'])).toBe(true)
      expect(preparing(['chat', 'phase', 'caseFile', 'assignedTo', 'reference'])).toBe(false)
      expect(preparing()).toBe(false)
      const r = { makers: ['a'] }
      expect(withMaker(r, 'a')).toBe(r)
      expect(withMaker(r, 'b')).toEqual({ makers: ['a', 'b'] })
      expect(withMaker({ makers: 'not a list' }, 'b')).toEqual({ makers: ['b'] })
    })
  })
})
