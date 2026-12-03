// Assisa's casework on the server (server/cases.ts): looking into a saved complaint, approving or
// declining what she prepared, maker-checker, and one-tap links. Everything runs in memory with the
// pretend bank; nothing is sent anywhere but this test's own server. All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'
import { memoryRequestStore, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { handleCases, type CaseDeps } from '../../server/cases.ts'
import { linkKeyFrom, memoryUsedLinks, signLink } from '../../server/caseLinks.ts'
import { memoryCounters } from '../../server/counters.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import type { AuditEvent, CaseFile } from '../../src/types.ts'
import type { BankSystem } from '../../src/features/bank/bankSystem.ts'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'

const LINK_SECRET = 'test-only-link-secret-not-real-0123456789'
const realFetch = globalThis.fetch

/** Only this test's own server is ever called: anything else (OpenAI, Resend, Upstash) fails. */
function onlyHere(base: string) {
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith(base)) throw new Error(`No network in tests: ${url}`)
    return realFetch(input, init)
  })
}

async function listen(handle: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void) {
  const server: Server = createServer(handle)
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

/** The bank in most of these tests lets a staff member approve up to this (the refunds here are
 *  ₦250,000); the limit itself has its own tests at the end, with the product's own default. */
const HIGH_LIMIT = 1_000_000

/** A local copy of the API, on a free port. */
async function serve(keys: Partial<VoiceKeys> = {}) {
  const store = memoryRequestStore()
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store, linkSecret: LINK_SECRET, usedLinks: memoryUsedLinks(), approvalLimit: HIGH_LIMIT, ...keys })
  const api = await listen((req, res) => handle(req, res, () => {
    res.statusCode = 404
    res.end()
  }))
  return { ...api, store }
}

const iso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const YESTERDAY = iso(Date.now() - 86_400_000)

let n = 0
/** A transfer that didn't arrive, confirmed by the customer: Assisa prepares a refund. */
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now()
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-CS${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'pending',
    phase: 'confirmed',
    asking: null,
    chat: [{ id: 1, from: 'assistant', text: 'Thank you for confirming.', at }],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: {
      customerName: v('Kehinde Synthetic-Ogundeyi'),
      complaintType: v('Transfer not received'),
      amount: v('250000'),
      txnDate: v(YESTERDAY),
      txnType: v('Transfer'),
      channel: v('Mobile app'),
      resolution: v('Refund or reverse it'),
      accountNumber: v('0123456789'),
    },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `cases-key-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}

type Steps = { steps: CaseFile[] }
type Decided = { ok: boolean; refusal?: string; caseFile?: CaseFile; audit?: AuditEvent }
type Saved = { request: SavedRequest & { caseFile?: CaseFile; audit: AuditEvent[] } }

const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // A. Johnson, Ikoyi Branch
const TB = { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' } // T. Bello, Yaba Branch
const FO = { 'X-Assisa-Staff-Id': 'fo', 'Content-Type': 'application/json' } // F. Okafor, a manager
const GUEST = { 'X-Assisa-Guest': '1', 'Content-Type': 'application/json' }

describe('casework with the demo sign-in', () => {
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    api = await serve()
    onlyHere(api.base)
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    api.server.close()
  })
  const call = (path: string, init: RequestInit & { as?: Record<string, string> } = {}) => fetch(`${api.base}${path}`, { ...init, headers: init.as ?? AJ })
  const post = (path: string, body: unknown, as: Record<string, string> = AJ) => call(path, { method: 'POST', body: JSON.stringify(body), as })
  const saved = async (id: string) => ((await (await call(`/api/requests/${id}`)).json()) as Saved).request
  /** Saved, then looked into: waiting for approval. */
  async function waiting(over: Record<string, unknown> = {}) {
    const r = complaint(over)
    expect((await post('/api/requests', { request: r })).status).toBe(201)
    const res = await post('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })
    expect(res.status).toBe(200)
    const { steps } = (await res.json()) as Steps
    expect(steps.at(-1)?.state).toBe('approval')
    return { r, steps }
  }

  it('looks into the saved request, saves the case file once, and answers every step', async () => {
    const { r, steps } = await waiting()
    expect(steps.length).toBeGreaterThan(4)
    expect(steps[0]).toMatchObject({ state: 'checking' })
    expect(steps.at(-1)).toMatchObject({ outcome: 'refund-ready', action: { kind: 'refund', amount: 250000, byAssisa: false } })
    expect((await saved(r.id)).caseFile).toEqual(steps.at(-1))
    const history = (await api.store.history(r.id)).filter((e) => e.fields?.includes('caseFile'))
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({ action: 'changed', actor: { id: 'aj' } })
    // Nothing secret in the case file: the account by its last 4 digits only.
    expect(JSON.stringify(steps)).not.toMatch(/0123456789/)
  })

  it('never looks into one twice, nor one that isn’t saved', async () => {
    const { r } = await waiting()
    expect((await post('/api/cases/investigate', { request: { id: r.id } })).status).toBe(409)
    expect((await post('/api/cases/investigate', { request: { id: 'AR-NOTSAVED' } })).status).toBe(404)
    // Only the saved copy counts: a case file in the body changes nothing.
    const other = complaint({ confirmedVersion: null })
    await post('/api/requests', { request: other })
    expect((await post('/api/cases/investigate', { request: { ...other, confirmedVersion: other.version } })).status).toBe(409)
  })

  it('the guest demo: looks into the request it sends, and stores nothing', async () => {
    const r = complaint({ branch: 'Demo', staffName: 'Guest demo' })
    const res = await post('/api/cases/investigate', { request: r, demo: 'failed' }, GUEST)
    expect(res.status).toBe(200)
    const { steps } = (await res.json()) as Steps
    const c = steps.at(-1)!
    expect(c.state).toBe('approval')
    expect(await api.store.get(r.id)).toBeUndefined()
    // Approved as "You, at the desk (demo)", and still nothing stored.
    const decided = (await (await post(`/api/cases/${r.id}/approve`, { channel: 'console', request: { ...r, caseFile: c } }, GUEST)).json()) as Decided
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded', action: { approvedBy: 'You, at the desk (demo)' } }, audit: { actor: 'You, at the desk (demo)', action: 'Approved the refund' } })
    expect(await api.store.get(r.id)).toBeUndefined()
    // A guest never reads a saved case.
    expect((await call(`/api/cases/${r.id}`, { as: GUEST })).status).toBe(403)
  })

  it('the kiosk demo: no refund until the visitor, as the staff member, checks the ID; then approved, and nothing stored', async () => {
    const r = complaint({ branch: 'Demo', staffName: 'Guest demo', channel: 'kiosk', handoff: 'print', status: 'draft', identity: { state: 'not-checked' } })
    const { steps } = (await (await post('/api/cases/investigate', { request: r }, GUEST)).json()) as Steps
    const c = steps.at(-1)!
    expect(c).toMatchObject({ state: 'approval', outcome: 'refund-ready' })
    expect((await (await post(`/api/cases/${r.id}/approve`, { channel: 'console', request: { ...r, caseFile: c } }, GUEST)).json()) as Decided).toMatchObject({ ok: false, refusal: 'id-not-checked' })
    // "Verified (example)" on the bank's side: the ID check travels in the request, like the rest.
    const checked = { ...r, caseFile: c, identity: { state: 'verified', ref: 'IDV-mock-demo' } }
    const decided = (await (await post(`/api/cases/${r.id}/approve`, { channel: 'console', request: checked }, GUEST)).json()) as Decided
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded', action: { approvedBy: 'You, at the desk (demo)' } } })
    expect(await api.store.get(r.id)).toBeUndefined()
    expect((await api.store.list({ limit: 500 })).requests.some((x) => x.id === r.id)).toBe(false)
  })

  it('approve: the money is paid back, the case file is saved, and one audit line is added', async () => {
    const { r } = await waiting()
    const res = await post(`/api/cases/${r.id}/approve`, { channel: 'console', demo: 'failed' })
    expect(res.status).toBe(200)
    const decided = (await res.json()) as Decided
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded', action: { approvedBy: 'A. Johnson' } } })
    // A. Johnson started it too: allowed with the demo sign-in, and noted.
    expect(decided.audit).toMatchObject({ actor: 'A. Johnson', action: 'Approved the refund' })
    expect(decided.audit?.detail).toMatch(/^₦250,000 · RFD-SBX-\d{6} · from the console · same person \(demo sign-in\)$/)
    const now = await saved(r.id)
    expect(now.caseFile).toEqual(decided.caseFile)
    expect(now.audit.filter((a) => a.action === 'Approved the refund')).toEqual([decided.audit])
    // Who approved comes from the sign-in, never the body.
    const second = await waiting()
    const named = (await (await post(`/api/cases/${second.r.id}/approve`, { channel: 'console', approvedBy: 'Someone Else' })).json()) as Decided
    expect(named.caseFile?.action?.approvedBy).toBe('A. Johnson')
  })

  it('already decided: refused, with the case as it is now', async () => {
    const { r } = await waiting()
    await post(`/api/cases/${r.id}/approve`, { channel: 'console' })
    const again = (await (await post(`/api/cases/${r.id}/decline`, { channel: 'console' })).json()) as Decided
    expect(again).toMatchObject({ ok: false, refusal: 'already-decided', caseFile: { state: 'done' } })
  })

  it('decline: nothing is paid and the case is the staff member’s', async () => {
    const { r } = await waiting()
    const decided = (await (await post(`/api/cases/${r.id}/decline`, { channel: 'console' })).json()) as Decided
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'staff', outcome: 'with-staff', action: { declinedBy: 'A. Johnson' } }, audit: { actor: 'A. Johnson', action: 'Chose to handle it' } })
    expect((await saved(r.id)).caseFile?.state).toBe('staff')
  })

  it('at the kiosk: no refund until the desk has checked the ID; whoever checked it is the one who helped', async () => {
    const { r } = await waiting({ channel: 'kiosk', handoff: 'print', identity: { state: 'not-checked' } })
    expect((await (await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).json()) as Decided).toMatchObject({ ok: false, refusal: 'id-not-checked' })
    // A save that says "verified" verifies nobody: the ID check is recorded by its own step.
    await call(`/api/requests/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { identity: { state: 'verified' } } }), as: AJ })
    expect((await (await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).json()) as Decided).toMatchObject({ ok: false, refusal: 'id-not-checked' })
    // Checked at the desk by A. Johnson, who then approves: with the demo sign-in one person demos
    // everything, so it goes through, and the record says it was the same person.
    expect((await post(`/api/requests/${r.id}/identity`, { state: 'verified' })).status).toBe(200)
    const decided = (await (await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).json()) as Decided
    expect(decided.ok).toBe(true)
    expect(decided.audit?.detail).toMatch(/same person \(demo sign-in\)/)
  })

  it('another branch’s case is not found', async () => {
    const { r } = await waiting()
    expect((await call(`/api/cases/${r.id}`, { as: TB })).status).toBe(404)
    expect((await post(`/api/cases/${r.id}/approve`, { channel: 'console' }, TB)).status).toBe(404)
    expect((await post('/api/cases/investigate', { request: { id: r.id } }, TB)).status).toBe(404)
    const mine = (await (await call(`/api/cases/${r.id}`)).json()) as { caseFile: CaseFile; audit: AuditEvent[] }
    expect(mine.caseFile.state).toBe('approval')
    expect(mine.audit.length).toBeGreaterThan(0)
  })

  it('a save never changes the case file', async () => {
    const { r, steps } = await waiting()
    const res = await call(`/api/requests/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { caseFile: { ...steps.at(-1)!, state: 'done', outcome: 'refunded' } } }), as: AJ })
    expect(res.status).toBe(200)
    expect((await saved(r.id)).caseFile).toEqual(steps.at(-1))
  })

  it('a new request can’t arrive with a case file already in it: there is nothing to approve', async () => {
    // A forged "refund prepared", as a signed-in person could send it; marked as a kiosk form with
    // the ID checked, so neither the second-person rule nor the ID check would stand in the way.
    const { steps } = await waiting()
    const forged = { ...steps.at(-1)!, ticket: 'CMP-SBX-000001', action: { kind: 'refund', amount: 9_000_000, byAssisa: false } }
    const r = complaint({ channel: 'kiosk', identity: { state: 'verified', ref: 'IDV-forged' }, caseFile: forged })
    const created = await post('/api/requests', { request: r })
    expect(created.status).toBe(201)
    // Saved, without it; and what the server answers doesn't carry it either.
    expect(((await created.json()) as Saved).request.caseFile).toBeUndefined()
    expect((await saved(r.id)).caseFile).toBeUndefined()
    expect((await api.store.get(r.id))?.caseFile).toBeUndefined()
    // So there is nothing to approve, from the console or anywhere else.
    const refused = await post(`/api/cases/${r.id}/approve`, { channel: 'console' })
    expect(refused.ok).toBe(false)
    expect(await refused.json()).toEqual({ error: 'No case for this request' })
    expect((await post(`/api/cases/${r.id}/link`, {})).ok).toBe(false)
    // The only way to a case is the server looking into it itself, at the bank.
    const res = await post('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })
    const looked = ((await res.json()) as Steps).steps.at(-1)
    expect(looked).toMatchObject({ state: 'approval', action: { kind: 'refund', amount: 250000 } })
    expect(looked?.ticket).not.toBe('CMP-SBX-000001')
  })

  it('a save from a screen that hadn’t seen the decision keeps the server’s audit line', async () => {
    const { r } = await waiting()
    const before = (await saved(r.id)).audit
    const decided = (await (await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).json()) as Decided
    const stale = [...before, { at: Date.now() + 5, actor: 'A. Johnson', action: 'Printed the form' }]
    expect((await call(`/api/requests/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { audit: stale } }), as: AJ })).status).toBe(200)
    const audit = (await saved(r.id)).audit
    expect(audit).toContainEqual(decided.audit)
    expect(audit.map((a) => a.action)).toContain('Printed the form')
    expect(audit.filter((a) => a.action === 'Approved the refund')).toHaveLength(1)
    expect(audit.map((a) => a.at)).toEqual([...audit.map((a) => a.at)].sort((x, y) => x - y))
  })

  describe('one-tap links', () => {
    const tokenOf = (url: string) => url.replace(/^\/approve\//, '')
    async function linked() {
      const w = await waiting()
      const res = await post(`/api/cases/${w.r.id}/link`, {})
      expect(res.status).toBe(200)
      const made = (await res.json()) as { url: string; expiresAt: number }
      expect(made.url).toMatch(/^\/approve\/[\w-]+\.[\w-]+$/)
      expect(made.expiresAt - Date.now()).toBeGreaterThan(23 * 3_600_000)
      return { ...w, token: tokenOf(made.url) }
    }

    it('shows what it is for, with nothing personal beyond the first name', async () => {
      const { r, token } = await linked()
      const res = await call(`/api/cases/link/${token}`)
      const summary = (await res.json()) as { requestId: string; customer: string; branch: string; caseFile: CaseFile; expiresIn: number; ticket?: string }
      expect(summary).toMatchObject({ requestId: r.id, customer: 'Kehinde', branch: 'Ikoyi Branch', caseFile: { state: 'approval' } })
      expect(summary.ticket).toMatch(/^CMP-SBX-/)
      expect(summary.expiresIn).toBeGreaterThan(86_000)
      expect(JSON.stringify(summary)).not.toMatch(/Ogundeyi|0123456789/)
      // Staff only: a guest, or another branch, learns nothing.
      expect((await call(`/api/cases/link/${token}`, { as: GUEST })).status).toBe(403)
      expect(await (await call(`/api/cases/link/${token}`, { as: TB })).json()).toEqual({ refusal: 'link-not-valid' })
    })

    it('decides once; a second use is refused', async () => {
      const { r, token } = await linked()
      const decided = (await (await post(`/api/cases/link/${token}`, { decision: 'approve' })).json()) as Decided
      expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded' } })
      expect(decided.audit?.detail).toMatch(/from a one-tap link/)
      expect((await saved(r.id)).caseFile?.state).toBe('done')
      expect(await (await post(`/api/cases/link/${token}`, { decision: 'approve' })).json()).toEqual({ ok: false, refusal: 'link-not-valid' })
      expect(await (await call(`/api/cases/link/${token}`)).json()).toEqual({ refusal: 'link-not-valid' })
    })

    it('refuses one that ran out, was changed, or no longer matches the amount', async () => {
      const { r, token } = await linked()
      const key = linkKeyFrom(LINK_SECRET)
      const old = signLink(key, { id: r.id, kind: 'refund', amount: 250000 }, Date.now() - 25 * 3_600_000).token
      expect(await (await post(`/api/cases/link/${old}`, { decision: 'approve' })).json()).toEqual({ ok: false, refusal: 'link-not-valid' })
      // A changed note (a bigger amount) fails its signature.
      const [, signature] = token.split('.')
      const body = Buffer.from(JSON.stringify({ id: r.id, kind: 'refund', amount: 9_000_000, nonce: 'x', exp: Date.now() + 3_600_000 })).toString('base64url')
      expect(await (await post(`/api/cases/link/${body}.${signature}`, { decision: 'approve' })).json()).toEqual({ ok: false, refusal: 'link-not-valid' })
      // The case now asks for a different amount: the old link no longer matches.
      const stored = (await api.store.get(r.id))!
      const c = stored.caseFile as CaseFile
      await api.store.put({ ...stored, caseFile: { ...c, action: { ...c.action!, amount: 200000 } } }, { at: Date.now(), requestId: r.id, branch: stored.branch, actor: { id: 'test', name: 'Test' }, action: 'changed', fields: ['caseFile'] })
      expect(await (await post(`/api/cases/link/${token}`, { decision: 'approve' })).json()).toEqual({ ok: false, refusal: 'link-not-valid' })
      expect((await saved(r.id)).caseFile?.state).toBe('approval')
    })

    it('only for a case waiting for approval', async () => {
      const { r } = await waiting()
      await post(`/api/cases/${r.id}/decline`, { channel: 'console' })
      expect((await post(`/api/cases/${r.id}/link`, {})).status).toBe(409)
    })
  })
})

describe('maker-checker with staff accounts', () => {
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
    // With real accounts a screen's "demo" answer is refused (cases.ts): the bank answers. This one says "failed".
    api = await serve({ staff, bank: (r) => createPretendBank({ story: storyOf(r), demo: 'failed' }) })
    onlyHere(api.base)
    for (const [who, email, password] of [['staff', 'a.johnson@examplebank.com', 'synthetic-pass-ikoyi-1'], ['manager', 'h.office@examplebank.com', 'synthetic-pass-head-2']]) {
      const res = await fetch(`${api.base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      expect(res.status).toBe(200)
      cookies[who] = String(res.headers.get('set-cookie')).split(';')[0]
    }
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    api.server.close()
  })
  const post = async (who: string, path: string, body: unknown) =>
    (await fetch(`${api.base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies[who] }, body: JSON.stringify(body) })).json() as Promise<Decided>

  it('the staff member who helped the customer can’t approve it; another can', async () => {
    const r = complaint()
    await post('staff', '/api/requests', { request: r })
    await post('staff', '/api/cases/investigate', { request: { id: r.id } })
    expect(await post('staff', `/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: false, refusal: 'same-person', caseFile: { state: 'approval' } })
    // Nor by a link they made themselves.
    const { url } = (await post('staff', `/api/cases/${r.id}/link`, {})) as unknown as { url: string }
    expect(await post('staff', `/api/cases/link/${url.slice('/approve/'.length)}`, { decision: 'approve' })).toMatchObject({ ok: false, refusal: 'same-person' })
    // Declining ("I'll handle it") is theirs to do; approving is someone else's.
    const decided = await post('manager', `/api/cases/link/${url.slice('/approve/'.length)}`, { decision: 'approve' })
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', action: { approvedBy: 'H. Office' } } })
    expect(decided.audit?.detail).not.toMatch(/same person/)
  })

  it('a request marked "from the kiosk" by a staff member is still theirs: they can’t approve it; another can', async () => {
    // A staff member's own session can't start a kiosk form (only the kiosk's tablet can: see
    // makerChecker.test.ts and kioskSession.test.ts): the mark is dropped, and they are its maker.
    const r = complaint({ channel: 'kiosk', handoff: 'print', identity: { state: 'not-checked' } })
    expect(((await post('staff', '/api/requests', { request: r })) as unknown as Saved).request.channel).toBeUndefined()
    await post('staff', '/api/cases/investigate', { request: { id: r.id } })
    const checked = await fetch(`${api.base}/api/requests/${r.id}/identity`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookies.staff }, body: JSON.stringify({ state: 'verified' }) })
    expect(checked.status).toBe(200)
    // Marking a form "from the kiosk" is no way round the second person.
    expect(await post('staff', `/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: false, refusal: 'same-person', caseFile: { state: 'approval' } })
    const decided = await post('manager', `/api/cases/${r.id}/approve`, { channel: 'console' })
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', action: { approvedBy: 'H. Office' } } })
    expect(decided.audit?.detail).not.toMatch(/same person/)
  })
})

describe('when the bank doesn’t answer', () => {
  it('nothing is decided, a link stays usable, and trying again works', async () => {
    const store: RequestStore = memoryRequestStore()
    let down = true
    const bank = (r: Parameters<NonNullable<CaseDeps['bank']>>[0]): BankSystem => {
      const real = createPretendBank({ story: storyOf(r), demo: 'failed' })
      return { ...real, refund: (...args) => (down ? Promise.reject(new Error('timeout')) : real.refund(...args)) }
    }
    const usedLinks = memoryUsedLinks()
    const deps: CaseDeps = { store, counters: memoryCounters(), accounts: false, staffLimit: HIGH_LIMIT, linkKey: linkKeyFrom(LINK_SECRET), usedLinks, bank }
    const access = { guest: false, allowed: true, actor: { id: 'aj', name: 'A. Johnson', branch: 'Ikoyi Branch', access: 'staff' as const } }
    const api = await listen((req, res) => void handleCases(deps, access, req, res, (req.url ?? '').split('?')[0]))
    onlyHere(api.base)
    try {
      const r = complaint()
      await store.put(r as unknown as SavedRequest, { at: Date.now(), requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
      const post = async (path: string, body: unknown) => (await fetch(`${api.base}${path}`, { method: 'POST', body: JSON.stringify(body) })).json() as Promise<Decided & { url?: string }>
      await post('/api/cases/investigate', { request: { id: r.id } })
      const { url } = await post(`/api/cases/${r.id}/link`, {})
      const token = url!.slice('/approve/'.length)
      expect(await post(`/api/cases/link/${token}`, { decision: 'approve' })).toMatchObject({ ok: false, refusal: 'bank-down', caseFile: { state: 'approval' } })
      expect(((await store.get(r.id))!.caseFile as CaseFile).state).toBe('approval')
      down = false
      expect(await post(`/api/cases/link/${token}`, { decision: 'approve' })).toMatchObject({ ok: true, caseFile: { state: 'done' } })
    } finally {
      vi.unstubAllGlobals()
      api.server.close()
    }
  })
})

describe('the bank’s limit: a staff member approves up to it, a manager above it', () => {
  let api: Awaited<ReturnType<typeof serve>>
  beforeAll(async () => {
    // The product's own default: ₦100,000 for a staff member.
    api = await serve({ approvalLimit: undefined })
    onlyHere(api.base)
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    api.server.close()
  })
  const post = async (path: string, body: unknown, as: Record<string, string> = AJ) =>
    (await fetch(`${api.base}${path}`, { method: 'POST', body: JSON.stringify(body), headers: as })).json() as Promise<Decided & { url?: string }>
  const saved = async (id: string) => ((await (await fetch(`${api.base}/api/requests/${id}`, { headers: AJ })).json()) as Saved).request
  /** Saved and looked into: a refund of `amount` waits for approval. */
  async function waiting(amount: number) {
    const r = complaint()
    r.values.amount.value = String(amount)
    await post('/api/requests', { request: r })
    await post('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })
    expect((await saved(r.id)).caseFile).toMatchObject({ state: 'approval', action: { amount } })
    return r
  }

  it('the screens are told the limit with "who am I"', async () => {
    expect(await (await fetch(`${api.base}/api/staff/me`)).json()).toEqual({ mode: 'demo', approvalLimit: 100_000 })
  })

  it('a staff member approves a refund up to the limit', async () => {
    const r = await waiting(100_000)
    expect(await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded' } })
  })

  it('above it they are refused, nothing is paid, and the case still waits', async () => {
    const r = await waiting(100_001)
    expect(await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: false, refusal: 'over-limit', caseFile: { state: 'approval' } })
    const after = await saved(r.id)
    expect(after.caseFile).toMatchObject({ state: 'approval' })
    expect(after.audit.some((a) => /Approved/.test(a.action))).toBe(false)
  })

  it('a manager approves it, and the record says it was above the staff limit', async () => {
    const r = await waiting(250_000)
    expect(await post(`/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: false, refusal: 'over-limit' })
    const decided = await post(`/api/cases/${r.id}/approve`, { channel: 'console' }, FO)
    expect(decided).toMatchObject({ ok: true, caseFile: { state: 'done', outcome: 'refunded' } })
    expect(decided.audit).toMatchObject({ actor: 'F. Okafor', action: 'Approved the refund' })
    expect(decided.audit?.detail).toMatch(/^₦250,000 · RFD-SBX-\d{6} · from the console · above the staff limit of ₦100,000, approved by a manager$/)
  })

  it('a manager’s approval under the limit says nothing about it', async () => {
    const r = await waiting(40_000)
    const decided = await post(`/api/cases/${r.id}/approve`, { channel: 'console' }, FO)
    expect(decided.audit?.detail).toMatch(/^₦40,000 · RFD-SBX-\d{6} · from the console$/)
  })

  it('"I’ll handle it" pays nothing, so a staff member may take any case over', async () => {
    const r = await waiting(250_000)
    expect(await post(`/api/cases/${r.id}/decline`, { channel: 'console' })).toMatchObject({ ok: true, caseFile: { state: 'staff', outcome: 'with-staff' } })
  })

  it('a one-tap link doesn’t get round it: the staff member is refused, the link stays good, and the manager uses it', async () => {
    const r = await waiting(250_000)
    const { url } = await post(`/api/cases/${r.id}/link`, {})
    const token = url!.slice('/approve/'.length)
    expect(await post(`/api/cases/link/${token}`, { decision: 'approve' })).toMatchObject({ ok: false, refusal: 'over-limit', caseFile: { state: 'approval' } })
    expect(await post(`/api/cases/link/${token}`, { decision: 'approve' }, FO)).toMatchObject({ ok: true, caseFile: { state: 'done' } })
  })

  it('the bank sets its own limit (APPROVAL_LIMIT_STAFF)', async () => {
    const own = await serve({ approvalLimit: keysFromEnv({ VOICE_MOCK: '1', APPROVAL_LIMIT_STAFF: '500,000' }).approvalLimit })
    onlyHere(own.base)
    try {
      const call = async (path: string, body: unknown) => (await fetch(`${own.base}${path}`, { method: 'POST', body: JSON.stringify(body), headers: AJ })).json() as Promise<Decided>
      const r = complaint()
      await call('/api/requests', { request: r })
      await call('/api/cases/investigate', { request: { id: r.id }, demo: 'failed' })
      expect(await call(`/api/cases/${r.id}/approve`, { channel: 'console' })).toMatchObject({ ok: true, caseFile: { state: 'done' } })
    } finally {
      own.server.close()
      onlyHere(api.base)
    }
  })

  it('the demo (guests) plays both sides, so the limit isn’t theirs', async () => {
    const r = complaint()
    const steps = ((await post('/api/cases/investigate', { request: r, demo: 'failed' }, GUEST)) as unknown as Steps).steps
    const waitingCase = { ...r, caseFile: steps.at(-1) }
    expect(await post(`/api/cases/${r.id}/approve`, { request: waitingCase, channel: 'console', demo: 'failed' }, GUEST)).toMatchObject({ ok: true, caseFile: { state: 'done' } })
  })
})
