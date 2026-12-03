// The record can't be rewritten from a screen (server/requests.ts): a status only moves forward, a
// request that was sent can't be set back to a draft and discarded, audit lines are saved under the
// signed-in person's name (never a name the screen sends) and never changed or dropped afterwards,
// and the ID check is recorded only by its own step, with who did it.
// Practice mode: nothing is sent anywhere but this test's own server. All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'
import type { CaseDeps } from '../../server/cases.ts'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { memoryRequestStore, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { addAuditLines, ID_CHECK_ACTION, mayMove, NEXT_STATUS } from '../../server/requests.ts'
import { memoryUsedLinks } from '../../server/caseLinks.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import type { AuditEvent, CaseFile } from '../../src/types.ts'

/** With real staff accounts a screen's "demo" answer is refused (server/cases.ts): the bank answers. This one says "failed". */
const failedBank: NonNullable<CaseDeps['bank']> = (r) => createPretendBank({ story: storyOf(r), demo: 'failed' })

const realFetch = globalThis.fetch

async function serve(keys: Partial<VoiceKeys> = {}) {
  const store: RequestStore = memoryRequestStore()
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), bank: failedBank, requestStore: store, linkSecret: 'test-only-link-secret-not-real-0123456789', usedLinks: memoryUsedLinks(), approvalLimit: 1_000_000, ...keys })
  const server: Server = createServer((req, res) => handle(req, res, () => {
    res.statusCode = 404
    res.end()
  }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  return { server, store, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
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
    id: `AR-RR${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'draft',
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
    idempotencyKey: `record-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}

type Identity = { state: string; ref?: string; at?: number; by?: string; bankName?: string; disputedName?: string }
type Saved = SavedRequest & { audit: AuditEvent[]; identity: Identity; staffName: string; caseFile?: CaseFile }
const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // A. Johnson, Ikoyi Branch
const TB = { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' } // T. Bello, Yaba Branch

describe('with the demo sign-in (practice mode)', () => {
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    api = await serve()
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (!url.startsWith(api.base)) throw new Error(`No network in tests: ${url}`)
      return realFetch(input, init)
    })
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    api.server.close()
  })
  const call = (method: string, path: string, body?: unknown, as: Record<string, string> = AJ) => fetch(`${api.base}/api${path}`, { method, headers: as, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const requestOf = async (res: Response) => ((await res.json()) as { request: Saved }).request
  const saved = async (id: string) => requestOf(await call('GET', `/requests/${id}`))
  const create = async (over: Record<string, unknown> = {}) => {
    const r = complaint(over)
    const res = await call('POST', '/requests', { request: r })
    expect(res.status).toBe(201)
    return { r, made: await requestOf(res) }
  }
  const change = (id: string, patch: Record<string, unknown>, as = AJ) => call('PATCH', `/requests/${id}`, { change: patch }, as)

  describe('a status only moves forward', () => {
    it('a submitted request can’t be set back to a draft, so it can’t be discarded', async () => {
      const { r } = await create({ status: 'submitted' })
      expect((await call('DELETE', `/requests/${r.id}`)).status).toBe(409)
      const back = await change(r.id, { status: 'draft' })
      expect(back.status).toBe(409)
      expect(await back.json()).toEqual({ error: 'A request that is submitted can’t be set to a draft' })
      expect((await call('DELETE', `/requests/${r.id}`)).status).toBe(409)
      const now = await saved(r.id)
      expect(now.status).toBe('submitted')
      // Nothing of the refused save was written, and the history has no trace of a status change.
      expect((await api.store.history(r.id)).map((e) => e.action)).toEqual(['created'])
    })

    it('nor is anything else saved along with a status that goes backwards', async () => {
      const { r } = await create({ status: 'printed' })
      expect((await change(r.id, { status: 'draft', reason: 'slipped in' })).status).toBe(409)
      const now = await saved(r.id)
      expect(now.status).toBe('printed')
      expect(now.reason).toBeUndefined()
    })

    it('the steps staff really take are all allowed', async () => {
      // Sent, then acknowledged.
      const sent = (await create()).r
      expect((await change(sent.id, { status: 'pending' })).status).toBe(200)
      expect((await change(sent.id, { status: 'pending' })).status).toBe(200)
      expect((await change(sent.id, { status: 'submitted', reference: 'SBX-1', referenceSource: 'sandbox' })).status).toBe(200)
      // Both steps in one save (the screen saves a moment after the last change).
      const quick = (await create()).r
      expect((await change(quick.id, { status: 'rejected', reason: 'Declined by the bank' })).status).toBe(200)
      // Not sent, then tried again; or printed instead, and the bank's reference recorded.
      const retried = (await create()).r
      expect((await change(retried.id, { status: 'failed' })).status).toBe(200)
      expect((await change(retried.id, { status: 'pending' })).status).toBe(200)
      const paper = (await create()).r
      expect((await change(paper.id, { status: 'printed' })).status).toBe(200)
      expect((await change(paper.id, { status: 'printed' })).status).toBe(200)
      expect((await change(paper.id, { status: 'submitted', reference: 'PAPER-1', referenceSource: 'staff' })).status).toBe(200)
    })

    it('what is final stays final, and nothing ever returns to a draft', async () => {
      for (const status of ['submitted', 'rejected']) {
        const { r } = await create({ status })
        for (const to of ['draft', 'pending', 'printed', 'failed', status === 'submitted' ? 'rejected' : 'submitted']) expect((await change(r.id, { status: to })).status).toBe(409)
      }
      for (const status of ['pending', 'failed', 'printed']) {
        const { r } = await create({ status })
        expect((await change(r.id, { status: 'draft' })).status).toBe(409)
      }
      const printed = (await create({ status: 'printed' })).r
      expect((await change(printed.id, { status: 'pending' })).status).toBe(409)
      // The rule itself: no status leads back to "draft", and a move to the same status changes nothing.
      expect(Object.values(NEXT_STATUS).flat()).not.toContain('draft')
      expect(mayMove('submitted', 'submitted')).toBe(true)
      expect(mayMove('draft', 'submitted')).toBe(true)
      expect(mayMove('submitted', 'draft')).toBe(false)
      expect(mayMove('unknown', 'draft')).toBe(false)
    })

    it('a complaint Assisa has looked into can’t be discarded, even while it is still a draft', async () => {
      const { r } = await create()
      expect((await call('POST', '/cases/investigate', { request: { id: r.id } })).status).toBe(200)
      const refused = await call('DELETE', `/requests/${r.id}`)
      expect(refused.status).toBe(409)
      expect((await saved(r.id)).caseFile?.state).toBe('approval')
    })
  })

  describe('the audit trail: written by the server, and it only grows', () => {
    it('a line naming someone else is saved under the name of whoever is signed in, with when the server received it', async () => {
      const { r, made } = await create()
      const forged = { at: Date.now(), actor: 'H. Office', action: 'Printed the form', detail: 'forged' }
      const before = Date.now()
      const now = await requestOf(await change(r.id, { audit: [...made.audit, forged] }))
      const line = now.audit.find((a) => a.action === 'Printed the form')!
      // A line from a screen keeps who, what and when: never its detail (that is where free text went).
      expect(line).toMatchObject({ at: forged.at, actor: 'A. Johnson', by: 'A. Johnson' })
      expect(line.detail).toBeUndefined()
      expect(line.saved).toBeGreaterThanOrEqual(before)
      expect(JSON.stringify(now.audit)).not.toContain('H. Office')
      // Whatever `by` and `saved` a screen sends are ignored too.
      const lying = { at: Date.now() + 1, actor: 'A. Johnson', action: 'Reprinted the form', by: 'H. Office', saved: 1 }
      const again = await requestOf(await change(r.id, { audit: [...now.audit, lying] }))
      expect(again.audit.find((a) => a.action === 'Reprinted the form')).toMatchObject({ by: 'A. Johnson' })
      expect(again.audit.find((a) => a.action === 'Reprinted the form')?.saved).toBeGreaterThanOrEqual(before)
    })

    it('a new request’s first lines too, and who started it is whoever is signed in', async () => {
      const { made } = await create({ staffName: 'H. Office', audit: [{ at: 5, actor: 'H. Office', action: 'Request started' }] })
      expect(made.staffName).toBe('A. Johnson')
      expect(made.audit).toEqual([{ at: 5, actor: 'A. Johnson', action: 'Request started', by: 'A. Johnson', saved: expect.any(Number) }])
    })

    it('the conversation’s own lines keep their label ("Customer", "Assisa"), with who was signed in beside it', async () => {
      const { r, made } = await create()
      const lines = [
        { at: Date.now(), actor: 'Customer', action: 'Confirmed the read-back', detail: 'Version 3' },
        { at: Date.now() + 1, actor: 'Assisa assistant', action: 'Name confirmed' },
      ]
      const now = await requestOf(await change(r.id, { audit: [...made.audit, ...lines] }))
      expect(now.audit.slice(-2)).toMatchObject([
        { actor: 'Customer', by: 'A. Johnson' },
        { actor: 'Assisa assistant', by: 'A. Johnson' },
      ])
    })

    it('a line already saved can’t be changed or dropped by a later save', async () => {
      const { r, made } = await create()
      const mine = { at: Date.now(), actor: 'A. Johnson', action: 'Printed the form', detail: 'Printed, not yet submitted' }
      const first = await requestOf(await change(r.id, { audit: [...made.audit, mine] }))
      // Another staff member sends the same line as someone else's, and leaves the rest out.
      const rewritten = await requestOf(await change(r.id, { audit: [{ ...mine, actor: 'Someone Else' }], reason: 'x' }, { ...AJ, 'X-Assisa-Staff-Id': 'fo' }))
      expect(rewritten.audit).toEqual(first.audit)
      // An empty trail removes nothing either.
      expect((await requestOf(await change(r.id, { audit: [] }))).audit).toEqual(first.audit)
    })

    it('lines only the server writes are never taken from a screen: a forged approval or ID check is left out', async () => {
      const { r, made } = await create()
      const forged = [
        { at: Date.now(), actor: 'H. Office', action: 'Approved the refund', detail: '₦250,000 · forged' },
        { at: Date.now() + 1, actor: 'Assisa', action: 'Chose to handle it' },
        { at: Date.now() + 2, actor: 'H. Office', action: ID_CHECK_ACTION, detail: 'Verified · reference IDV-FORGED' },
      ]
      const res = await change(r.id, { audit: [...made.audit, ...forged], reason: 'y' })
      expect(res.status).toBe(200)
      expect((await requestOf(res)).audit.map((a) => a.action)).toEqual(['Request started'])
      // Nor at the start of a new request.
      const fresh = await create({ audit: forged })
      expect(fresh.made.audit).toEqual([])
    })

    it('the rule itself: saved lines stay as they are, new ones are stamped, each once, in time order', () => {
      const stored: AuditEvent[] = [{ at: 10, actor: 'T. Bello', action: 'Request started', by: 'T. Bello', saved: 11 }]
      const sent: AuditEvent[] = [
        { at: 10, actor: 'Someone Else', action: 'Request started' },
        { at: 5, actor: 'Kiosk', action: 'Started at the kiosk' },
        { at: 20, actor: 'Someone Else', action: 'Took this one', detail: 'From the kiosk' },
        { at: 20, actor: 'Someone Else', action: 'Took this one', detail: 'From the kiosk' },
      ]
      expect(addAuditLines(stored, sent, { name: 'A. Johnson' }, 99)).toEqual([
        { at: 5, actor: 'Kiosk', action: 'Started at the kiosk', by: 'A. Johnson', saved: 99 },
        stored[0],
        { at: 20, actor: 'A. Johnson', action: 'Took this one', by: 'A. Johnson', saved: 99 },
      ])
      // Nothing new: the very same list.
      expect(addAuditLines(stored, [stored[0]], { name: 'A. Johnson' }, 99)).toBe(stored)
      // From the kiosk's tablet a line never carries a staff member's name.
      expect(addAuditLines([], [{ at: 1, actor: 'N. Musa', action: 'Asked for help' }], { name: 'N. Musa', kiosk: true }, 99)).toEqual([{ at: 1, actor: 'Kiosk', action: 'Updated the request', by: 'Kiosk', saved: 99 }])
    })
  })

  describe('the ID check: recorded by its own step, with who did it', () => {
    it('a save can’t mark anyone verified, and a new request never arrives verified', async () => {
      const { r, made } = await create({ identity: { state: 'verified', ref: 'IDV-mock-browser', at: 1 } })
      expect(made.identity).toEqual({ state: 'not-checked' })
      for (const state of ['verified', 'needs-review', 'not-verified', 'unavailable']) {
        const res = await change(r.id, { identity: { state, ref: 'IDV-mock-browser', at: 2, by: 'H. Office' } })
        expect(res.status).toBe(200)
        expect((await requestOf(res)).identity).toEqual({ state: 'not-checked' })
      }
      // And such a save leaves no "identity" in the history: nobody checked anything.
      expect((await api.store.history(r.id)).some((e) => e.fields?.includes('identity'))).toBe(false)
    })

    it('the check is recorded by the signed-in staff member: the server writes the result, a reference, who and when', async () => {
      const { r } = await create()
      const before = Date.now()
      const res = await call('POST', `/requests/${r.id}/identity`, { state: 'verified', ref: 'IDV-mock-browser', by: 'H. Office' })
      expect(res.status).toBe(200)
      const now = await requestOf(res)
      expect(now.identity).toEqual({ state: 'verified', ref: expect.stringMatching(/^IDV-[0-9A-F]{10}$/), at: expect.any(Number), by: 'A. Johnson' })
      expect(now.identity.at).toBeGreaterThanOrEqual(before)
      // In the audit trail, under their name…
      expect(now.audit.at(-1)).toEqual({ at: now.identity.at, actor: 'A. Johnson', action: ID_CHECK_ACTION, detail: `Verified · reference ${now.identity.ref}` })
      // …and in the request's history, as its own kind of entry.
      expect((await api.store.history(r.id)).at(-1)).toMatchObject({ action: 'id-checked', actor: { id: 'aj', name: 'A. Johnson' }, fields: ['identity'] })
    })

    it('"not verified" and "check unavailable" are recorded the same way, with no reference', async () => {
      const { r } = await create()
      const failed = await requestOf(await call('POST', `/requests/${r.id}/identity`, { state: 'not-verified' }))
      expect(failed.identity).toEqual({ state: 'not-verified', at: expect.any(Number), by: 'A. Johnson' })
      expect(failed.audit.at(-1)).toMatchObject({ action: ID_CHECK_ACTION, detail: 'Not verified' })
      const again = await requestOf(await call('POST', `/requests/${r.id}/identity`, { state: 'unavailable' }))
      expect(again.identity.state).toBe('unavailable')
      // Only a result of the check can be recorded.
      for (const state of ['needs-review', 'not-checked', 'yes', undefined]) expect((await call('POST', `/requests/${r.id}/identity`, { state })).status).toBe(400)
      expect((await call('GET', `/requests/${r.id}/identity`)).status).toBe(405)
    })

    it('once recorded, a save can’t change the result, its reference, or who did it', async () => {
      const { r } = await create()
      const checked = (await requestOf(await call('POST', `/requests/${r.id}/identity`, { state: 'verified' }))).identity
      const res = await change(r.id, { identity: { state: 'verified', ref: 'IDV-mock-browser', at: 1, by: 'H. Office' } })
      expect((await requestOf(res)).identity).toEqual(checked)
      // Nor undo it: only a new check does that.
      expect((await requestOf(await change(r.id, { identity: { state: 'not-checked' } }))).identity).toEqual(checked)
    })

    it('a dispute about the name is noted on a check that passed, and cleared when staff have reviewed it', async () => {
      const { r } = await create()
      const checked = (await requestOf(await call('POST', `/requests/${r.id}/identity`, { state: 'verified' }))).identity
      const disputed = await requestOf(await change(r.id, { identity: { state: 'needs-review', bankName: 'Kehinde S. Ogundeyi', disputedName: 'Kenny Ogundeyi', disputes: 1 } }))
      expect(disputed.identity).toEqual({ ...checked, state: 'needs-review', bankName: 'Kehinde S. Ogundeyi', disputedName: 'Kenny Ogundeyi', disputes: 1 })
      const reviewed = await requestOf(await change(r.id, { identity: { state: 'verified', bankName: 'Kehinde S. Ogundeyi' } }))
      expect(reviewed.identity).toEqual({ ...checked, bankName: 'Kehinde S. Ogundeyi' })
    })

    it('another branch can’t record a check, nor on a request that isn’t there', async () => {
      const { r } = await create()
      expect((await call('POST', `/requests/${r.id}/identity`, { state: 'verified' }, TB)).status).toBe(404)
      expect((await call('POST', '/requests/AR-NOTTHERE/identity', { state: 'verified' })).status).toBe(404)
      expect((await saved(r.id)).identity).toEqual({ state: 'not-checked' })
    })
  })
})

describe('with staff accounts', () => {
  const SECRET = 'test-only-secret-not-real-0123456789abcdef'
  const PASSWORD = 'synthetic-pass-record-1'
  let api: Awaited<ReturnType<typeof serve>>
  const cookies: Record<string, string> = {}
  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const password = await hashPassword(PASSWORD)
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([
          { email: 'a.one@examplebank.com', name: 'A. One', branch: 'Ikoyi Branch', role: 'staff', password },
          { email: 'b.two@examplebank.com', name: 'B. Two', branch: 'Ikoyi Branch', role: 'staff', password },
        ]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: SECRET,
      },
      () => {},
    )
    api = await serve({ staff })
    for (const [who, email, kiosk] of [['one', 'a.one@examplebank.com', false], ['two', 'b.two@examplebank.com', false], ['kiosk', 'a.one@examplebank.com', true]] as const) {
      const res = await realFetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, kiosk }) })
      expect(res.status).toBe(200)
      cookies[who] = String(res.headers.get('set-cookie')).split(';')[0]
    }
  })
  afterAll(() => {
    vi.restoreAllMocks()
    api.server.close()
  })
  const call = (who: string, method: string, path: string, body?: unknown) =>
    realFetch(`${api.base}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Cookie: cookies[who] }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const requestOf = async (res: Response) => ((await res.json()) as { request: Saved }).request

  it('the name on every line is the account that is signed in, whoever the screen names', async () => {
    const r = complaint({ staffName: 'B. Two', audit: [{ at: 5, actor: 'B. Two', action: 'Request started' }] })
    const made = await requestOf(await call('one', 'POST', '/requests', { request: r }))
    expect(made.staffName).toBe('A. One')
    expect(made.audit[0]).toMatchObject({ actor: 'A. One', by: 'A. One' })
    // B. Two works on it: their lines are theirs, even if the screen still says "A. One".
    const now = await requestOf(await call('two', 'PATCH', `/requests/${r.id}`, { change: { audit: [...made.audit, { at: Date.now(), actor: 'A. One', action: 'Printed the form' }] } }))
    expect(now.audit.at(-1)).toMatchObject({ actor: 'B. Two', by: 'B. Two', action: 'Printed the form' })
  })

  it('the ID check carries the account that recorded it; the kiosk’s tablet can’t record one', async () => {
    const r = complaint()
    await call('one', 'POST', '/requests', { request: r })
    const checked = await requestOf(await call('two', 'POST', `/requests/${r.id}/identity`, { state: 'verified' }))
    expect(checked.identity.by).toBe('B. Two')
    expect((await api.store.history(r.id)).at(-1)).toMatchObject({ action: 'id-checked', actor: { id: 'b.two@examplebank.com', name: 'B. Two' } })
    // A form the kiosk started itself: it still can't say whose ID was checked.
    const own = complaint({ handoff: 'print' })
    expect((await call('kiosk', 'POST', '/requests', { request: own })).status).toBe(201)
    expect((await call('kiosk', 'POST', `/requests/${own.id}/identity`, { state: 'verified' })).status).toBe(403)
    const saved = await requestOf(await call('kiosk', 'PATCH', `/requests/${own.id}`, { change: { identity: { state: 'verified' }, reason: 'z' } }))
    expect(saved.identity).toEqual({ state: 'not-checked' })
  })

  it('the kiosk’s tablet marks its own complaint as logged once Assisa has its ticket, and sets no other status', async () => {
    const own = complaint({ handoff: 'print' })
    await call('kiosk', 'POST', '/requests', { request: own })
    for (const status of ['submitted', 'printed', 'pending']) expect((await call('kiosk', 'PATCH', `/requests/${own.id}`, { change: { status } })).status).toBe(403)
    expect((await call('kiosk', 'POST', '/cases/investigate', { request: { id: own.id } })).status).toBe(200)
    expect((await call('kiosk', 'PATCH', `/requests/${own.id}`, { change: { status: 'printed' } })).status).toBe(403)
    const logged = await call('kiosk', 'PATCH', `/requests/${own.id}`, { change: { status: 'submitted' } })
    expect(logged.status).toBe(200)
    // Lines from the tablet never carry a staff member's name.
    const now = await requestOf(await call('kiosk', 'PATCH', `/requests/${own.id}`, { change: { audit: [{ at: Date.now(), actor: 'A. One', action: 'Showed the reference' }] } }))
    expect(now.audit.at(-1)).toMatchObject({ actor: 'Kiosk', by: 'Kiosk' })
  })
})
