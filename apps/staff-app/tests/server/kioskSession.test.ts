// The branch kiosk's tablet holds a limited session (server/staffAuth.ts): it can start a form, and
// read, save and look into only the form it is filling in. It can't list or open the branch's
// requests, approve or decline, publish forms, or use the staff pages, whatever it sends.
// Practice mode: the pretend bank only; nothing is sent anywhere but this test's own server. All
// accounts, passwords, secrets and customer details here are made up.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'
import type { CaseDeps } from '../../server/cases.ts'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { memoryFormStore, type FormRecord } from '../../server/formStore.ts'
import { memoryDutyStore } from '../../server/staffDuty.ts'
import { memoryUsedLinks } from '../../server/caseLinks.ts'
import { hashPassword } from '../../server/staffAccounts.ts'
import { staffAuthFromEnv } from '../../server/staffAuth.ts'
import { kioskKeyOf, newSession, readSession, signSession, touched } from '../../server/staffSession.ts'
import { KIOSK_ONLY, KIOSK_OPEN_MS, mayOpen, openToKiosk } from '../../server/requests.ts'
import type { CaseFile } from '../../src/types.ts'

/** With real staff accounts a screen's "demo" answer is refused (server/cases.ts): the bank answers. This one says "failed". */
const failedBank: NonNullable<CaseDeps['bank']> = (r) => createPretendBank({ story: storyOf(r), demo: 'failed' })

const SECRET = 'test-only-secret-not-real-0123456789abcdef'
const PASSWORD = 'synthetic-pass-kiosk-1'
const realFetch = globalThis.fetch

const iso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let n = 0
/** A transfer that didn't arrive, as the kiosk (or a desk) would save it once the customer confirmed. */
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now()
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-KS${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'N. Musa',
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
    handoff: 'print',
    idempotencyKey: `kiosk-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'Kiosk', action: 'Started at the kiosk' }],
    ...over,
  }
}

type Saved = SavedRequest & { channel?: string; kiosk?: { session: string; at: number }; caseFile?: CaseFile; narrative: string }

describe('the kiosk’s session', () => {
  const store = memoryRequestStore()
  const formStore = memoryFormStore()
  let server: Server
  let base = ''
  let kiosk = '' // the tablet: N. Musa signed in on it, as the kiosk
  let otherKiosk = '' // a second tablet at the same branch
  let desk = '' // A. Johnson, at a desk in the same branch
  let manager = ''

  const signIn = async (email: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch(`${base}/api/staff/sign-in`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD, ...extra }) })
    expect(res.status).toBe(200)
    return { cookie: String(res.headers.get('set-cookie')).split(';')[0], body: (await res.json()) as { kiosk?: boolean; headset?: boolean } }
  }
  const whoAmI = async (cookie: string) => (await (await as(cookie, '/api/staff/me')).json()) as { signedIn: boolean; kiosk?: boolean; headset?: boolean }
  const noteOf = (cookie: string) => {
    const check = readSession(cookie.slice(cookie.indexOf('=') + 1), [SECRET])
    if (!check.ok) throw new Error('The session was not accepted')
    return check.note
  }
  const as = (cookie: string, path: string, init: RequestInit = {}) => fetch(`${base}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Cookie: cookie } })
  const send = (cookie: string, method: string, path: string, body?: unknown) => as(cookie, path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  /** A form the kiosk started, saved by the kiosk. */
  const started = async (cookie = kiosk, over: Record<string, unknown> = {}) => {
    const r = complaint(over)
    const res = await send(cookie, 'POST', '/api/requests', { request: r })
    expect(res.status).toBe(201)
    return { r, saved: ((await res.json()) as { request: Saved }).request }
  }
  /** A request a staff member started at a desk in the same branch. */
  const atTheDesk = async () => {
    const r = complaint({ staffName: 'A. Johnson', handoff: 'sandbox', audit: [] })
    expect((await send(desk, 'POST', '/api/requests', { request: r })).status).toBe(201)
    return r
  }
  const form = (id: string, status: FormRecord['status']): FormRecord =>
    ({ form: { id, name: id, fields: [] }, status, left: [], notes: [], uploadedAt: 1, uploadedBy: { id: 'x', name: 'X' }, reading: { model: 'practice', practice: true }, files: [] }) as unknown as FormRecord

  beforeAll(async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const password = await hashPassword(PASSWORD)
    const account = (email: string, name: string, branch: string, role = 'staff') => ({ email, name, branch, role, password })
    const staff = staffAuthFromEnv(
      {
        STAFF_ACCOUNTS: JSON.stringify([
          account('n.musa@examplebank.com', 'N. Musa', 'Ikoyi Branch'),
          account('a.johnson@examplebank.com', 'A. Johnson', 'Ikoyi Branch'),
          account('h.office@examplebank.com', 'H. Office', 'Head Office', 'manager'),
        ]),
        ALLOWED_STAFF_DOMAINS: 'examplebank.com',
        STAFF_SESSION_SECRET: SECRET,
      },
      () => {},
    )
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), bank: failedBank, requestStore: store, formStore, dutyStore: memoryDutyStore(), linkSecret: 'test-only-link-secret-not-real-0123456789', usedLinks: memoryUsedLinks(), approvalLimit: 1_000_000, staff })
    server = createServer((req, res) => handle(req, res, () => {
      res.statusCode = 404
      res.end()
    }))
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const address = server.address()
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    // Only this test's own server is ever called.
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (!url.startsWith(base)) throw new Error(`No network in tests: ${url}`)
      return realFetch(input, init)
    })
    kiosk = (await signIn('n.musa@examplebank.com', { kiosk: true })).cookie
    otherKiosk = (await signIn('n.musa@examplebank.com', { kiosk: true })).cookie
    desk = (await signIn('a.johnson@examplebank.com')).cookie
    manager = (await signIn('h.office@examplebank.com')).cookie
    await formStore.put(form('account-opening', 'published'))
    await formStore.put(form('loan-form-draft', 'draft'))
    await formStore.put(form('old-form-retired', 'retired'))
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    server.close()
  })

  describe('what the session is', () => {
    it('signing in on the kiosk’s tablet gives a kiosk session, and "who am I" says so', async () => {
      const signed = await signIn('n.musa@examplebank.com', { kiosk: true })
      expect(signed.body.kiosk).toBe(true)
      const me = (await (await as(signed.cookie, '/api/staff/me')).json()) as { signedIn: boolean; kiosk?: boolean }
      expect(me).toMatchObject({ signedIn: true, kiosk: true })
      // An ordinary sign-in is not one.
      expect(((await (await as(desk, '/api/staff/me')).json()) as { kiosk?: boolean }).kiosk).toBeUndefined()
      expect((await signIn('a.johnson@examplebank.com')).body.kiosk).toBeUndefined()
    })

    it('"kiosk" is part of the signed session: the tablet can’t drop it, and keeping it alive never widens it', async () => {
      const note = newSession('n.musa@examplebank.com', 'hash', Date.now(), true)
      expect(note.k).toBe(true)
      expect(touched(note).k).toBe(true)
      // The cookie the server sends back on "who am I" (the kiosk's keep-alive) is still a kiosk's.
      const res = await as(kiosk, '/api/staff/me')
      const renewed = String(res.headers.get('set-cookie')).split(';')[0]
      const check = readSession(renewed.slice(renewed.indexOf('=') + 1), [SECRET])
      expect(check.ok && check.note.k).toBe(true)
      expect((await as(renewed, '/api/requests')).status).toBe(403)
      // The same note without the mark fails its signature.
      const [body, signature] = signSession(note, SECRET).split('.')
      const { k: _k, ...full } = note
      const forged = `${Buffer.from(JSON.stringify(full)).toString('base64url')}.${signature}`
      expect(readSession(forged, [SECRET])).toEqual({ ok: false, reason: 'tampered' })
      expect(readSession(`${body}.${signature}`, [SECRET]).ok).toBe(true)
      // And a mark that isn't exactly "kiosk" is refused, not read as a full session.
      expect(readSession(signSession({ ...note, k: 'no' as unknown as true }, SECRET), [SECRET])).toEqual({ ok: false, reason: 'tampered' })
    })
  })

  describe('the headset flag', () => {
    it('a kiosk sign-in that says a headset is in use is told so, and "who am I" says so too', async () => {
      const signed = await signIn('n.musa@examplebank.com', { kiosk: true, headset: true })
      expect(signed.body).toMatchObject({ kiosk: true, headset: true })
      expect(await whoAmI(signed.cookie)).toMatchObject({ signedIn: true, kiosk: true, headset: true })
      expect(noteOf(signed.cookie)).toMatchObject({ k: true, h: true })
    })

    it('a kiosk sign-in without it has no headset, in either answer', async () => {
      const signed = await signIn('n.musa@examplebank.com', { kiosk: true })
      expect(signed.body.kiosk).toBe(true)
      expect(signed.body.headset).toBeUndefined()
      expect((await whoAmI(signed.cookie)).headset).toBeUndefined()
      expect(noteOf(signed.cookie).h).toBeUndefined()
    })

    it('a console sign-in that sends it gets no headset, and its note has no "h"', async () => {
      const signed = await signIn('a.johnson@examplebank.com', { headset: true })
      expect(signed.body.headset).toBeUndefined()
      expect((await whoAmI(signed.cookie)).headset).toBeUndefined()
      expect(noteOf(signed.cookie).h).toBeUndefined()
    })

    it('only exactly true counts: "true", 1, "yes" and null do not set it', async () => {
      for (const headset of ['true', 1, 'yes', null]) {
        const signed = await signIn('n.musa@examplebank.com', { kiosk: true, headset })
        expect(signed.body.headset).toBeUndefined()
        expect((await whoAmI(signed.cookie)).headset).toBeUndefined()
        expect(noteOf(signed.cookie).h).toBeUndefined()
      }
    })

    it('newSession sets the headset only for a kiosk', () => {
      expect(newSession('n.musa@examplebank.com', 'hash', Date.now(), true, true)).toMatchObject({ k: true, h: true })
      expect(newSession('n.musa@examplebank.com', 'hash', Date.now(), true).h).toBeUndefined()
      expect(newSession('n.musa@examplebank.com', 'hash', Date.now(), false, true).h).toBeUndefined()
      expect(newSession('n.musa@examplebank.com', 'hash', Date.now(), false, true).k).toBeUndefined()
    })

    it('a signed note with "h" but no "k", or an "h" that is not true, is refused', () => {
      const note = newSession('n.musa@examplebank.com', 'hash', Date.now(), true, true)
      expect(readSession(signSession(note, SECRET), [SECRET]).ok).toBe(true)
      const { k: _k, ...noKiosk } = note
      expect(readSession(signSession(noKiosk, SECRET), [SECRET])).toEqual({ ok: false, reason: 'tampered' })
      expect(readSession(signSession({ ...note, h: 'yes' as unknown as true }, SECRET), [SECRET])).toEqual({ ok: false, reason: 'tampered' })
      expect(readSession(signSession({ ...note, h: false as unknown as true }, SECRET), [SECRET])).toEqual({ ok: false, reason: 'tampered' })
    })

    it('a tablet can’t add the headset to its own session: the signature no longer fits', () => {
      const note = newSession('n.musa@examplebank.com', 'hash', Date.now(), true)
      const [body, signature] = signSession(note, SECRET).split('.')
      expect(readSession(`${body}.${signature}`, [SECRET]).ok).toBe(true)
      const forged = `${Buffer.from(JSON.stringify({ ...note, h: true })).toString('base64url')}.${signature}`
      expect(readSession(forged, [SECRET])).toEqual({ ok: false, reason: 'tampered' })
    })

    it('a headset kiosk is still a kiosk: it can’t read the list of requests', async () => {
      const signed = await signIn('n.musa@examplebank.com', { kiosk: true, headset: true })
      expect((await as(signed.cookie, '/api/requests')).status).toBe(403)
    })

    it('keeping the session alive keeps the headset', async () => {
      const note = newSession('n.musa@examplebank.com', 'hash', Date.now(), true, true)
      expect(touched(note).h).toBe(true)
      // The cookie the server sends back on "who am I" still carries it.
      const signed = await signIn('n.musa@examplebank.com', { kiosk: true, headset: true })
      const res = await as(signed.cookie, '/api/staff/me')
      const renewed = String(res.headers.get('set-cookie')).split(';')[0]
      expect(noteOf(renewed)).toMatchObject({ k: true, h: true })
      expect((await whoAmI(renewed)).headset).toBe(true)
    })
  })

  describe('what it may do: the form it is filling in', () => {
    it('starts a form: the server marks it as the kiosk’s, whatever was sent', async () => {
      const { r, saved } = await started(kiosk, { kiosk: { session: 'someone-elses', at: 1 } })
      expect(saved.channel).toBe('kiosk')
      expect(saved.kiosk?.session).not.toBe('someone-elses')
      expect(Math.abs((saved.kiosk?.at ?? 0) - Date.now())).toBeLessThan(5000)
      // In the request's history it is the kiosk's, not a staff member at a desk.
      const history = await store.history(r.id)
      expect(history[0]).toMatchObject({ action: 'created', kiosk: true, actor: { id: 'n.musa@examplebank.com' } })
    })

    it('reads, saves and discards that form', async () => {
      const { r } = await started(kiosk, { phase: 'story', confirmedVersion: null })
      expect((await as(kiosk, `/api/requests/${r.id}`)).status).toBe(200)
      const saved = await send(kiosk, 'PATCH', `/api/requests/${r.id}`, { change: { reason: 'It was a transfer.' } })
      expect(saved.status).toBe(200)
      expect(((await saved.json()) as { request: Saved }).request.reason).toBe('It was a transfer.')
      expect((await store.history(r.id)).at(-1)).toMatchObject({ action: 'changed', kiosk: true })
      // The customer walked away: the half-filled form is removed.
      expect((await send(kiosk, 'DELETE', `/api/requests/${r.id}`)).status).toBe(200)
      expect(await store.get(r.id)).toBeUndefined()
    })

    it('has Assisa look into it, and reads that one case (to tell the customer what was decided)', async () => {
      const { r } = await started()
      const looked = await send(kiosk, 'POST', '/api/cases/investigate', { request: { id: r.id } })
      expect(looked.status).toBe(200)
      const now = (await (await as(kiosk, `/api/cases/${r.id}`)).json()) as { caseFile: CaseFile }
      expect(now.caseFile.state).toBe('approval')
    })

    it('shows who is on duty, counts its visits, and offers the published forms only', async () => {
      expect((await as(kiosk, '/api/staff/branch')).status).toBe(200)
      expect((await send(kiosk, 'POST', '/api/kiosk/event', { kind: 'start', visit: 'visit-0001', design: 'b' })).status).not.toBe(403)
      const { forms } = (await (await as(kiosk, '/api/forms')).json()) as { forms: FormRecord[] }
      expect(forms.map((f) => f.form.id)).toEqual(['account-opening'])
      expect((await as(kiosk, '/api/forms/account-opening')).status).toBe(200)
      // A staff member sees them all.
      const all = (await (await as(desk, '/api/forms')).json()) as { forms: FormRecord[] }
      expect(all.forms).toHaveLength(3)
    })
  })

  describe('what it may not do', () => {
    it('never lists the branch’s requests, nor reads a request’s history', async () => {
      const { r } = await started()
      const listed = await as(kiosk, '/api/requests')
      expect(listed.status).toBe(403)
      expect(await listed.json()).toEqual({ error: KIOSK_ONLY })
      expect((await as(kiosk, `/api/requests/${r.id}/audit`)).status).toBe(403)
      // A staff member at a desk in the same branch still does both.
      expect((await as(desk, '/api/requests')).status).toBe(200)
      expect((await as(desk, `/api/requests/${r.id}/audit`)).status).toBe(200)
    })

    it('never opens, changes, discards or looks into a request it didn’t start', async () => {
      const r = await atTheDesk()
      expect((await as(kiosk, `/api/requests/${r.id}`)).status).toBe(404)
      expect((await send(kiosk, 'PATCH', `/api/requests/${r.id}`, { change: { narrative: 'changed from the kiosk' } })).status).toBe(404)
      expect((await send(kiosk, 'DELETE', `/api/requests/${r.id}`)).status).toBe(404)
      expect((await send(kiosk, 'POST', '/api/cases/investigate', { request: { id: r.id } })).status).toBe(404)
      expect((await as(kiosk, `/api/cases/${r.id}`)).status).toBe(404)
      expect(await store.get(r.id)).toMatchObject({ narrative: '', status: 'draft' })
    })

    it('nor another kiosk’s form, nor its own once it has been with the desk a while', async () => {
      const { r } = await started(kiosk)
      // A second tablet, even signed in by the same staff member.
      expect((await as(otherKiosk, `/api/requests/${r.id}`)).status).toBe(404)
      expect((await send(otherKiosk, 'PATCH', `/api/requests/${r.id}`, { change: { narrative: 'x' } })).status).toBe(404)
      // Long after it was started, the tablet can no longer open it.
      const stored = (await store.get(r.id)) as Saved
      const old = { ...stored, kiosk: { ...stored.kiosk!, at: Date.now() - KIOSK_OPEN_MS - 1000 }, rev: 2 }
      await store.put(old, { at: Date.now(), requestId: r.id, branch: r.branch, actor: { id: 'test', name: 'Test' }, action: 'changed' }, 1)
      expect((await as(kiosk, `/api/requests/${r.id}`)).status).toBe(404)
      expect((await send(kiosk, 'PATCH', `/api/requests/${r.id}`, { change: { narrative: 'late' } })).status).toBe(404)
      expect((await as(kiosk, `/api/cases/${r.id}`)).status).toBe(404)
      // The desk still has it.
      expect((await as(desk, `/api/requests/${r.id}`)).status).toBe(200)
    })

    it('never approves or declines, and never makes or uses a one-tap link (not even for its own form)', async () => {
      const { r } = await started()
      expect((await send(kiosk, 'POST', '/api/cases/investigate', { request: { id: r.id } })).status).toBe(200)
      for (const act of ['approve', 'decline', 'link']) {
        const res = await send(kiosk, 'POST', `/api/cases/${r.id}/${act}`, { channel: 'console' })
        expect(res.status).toBe(403)
        expect(await res.json()).toEqual({ error: KIOSK_ONLY })
      }
      // A link a manager made is no use to the tablet either.
      const { url } = (await (await send(manager, 'POST', `/api/cases/${r.id}/link`, {})).json()) as { url: string }
      const token = url.slice('/approve/'.length)
      expect((await as(kiosk, `/api/cases/link/${token}`)).status).toBe(403)
      expect((await send(kiosk, 'POST', `/api/cases/link/${token}`, { decision: 'approve' })).status).toBe(403)
      expect(((await store.get(r.id)) as Saved).caseFile?.state).toBe('approval')
    })

    it('never uploads, changes, publishes, retires or removes a form, nor sees one still being set up', async () => {
      expect((await send(kiosk, 'POST', '/api/forms/read', { files: [] })).status).toBe(403)
      expect((await send(kiosk, 'POST', '/api/forms/loan-form-draft/publish', {})).status).toBe(403)
      expect((await send(kiosk, 'POST', '/api/forms/account-opening/retire', {})).status).toBe(403)
      expect((await send(kiosk, 'PATCH', '/api/forms/loan-form-draft', { edit: {} })).status).toBe(403)
      expect((await send(kiosk, 'DELETE', '/api/forms/loan-form-draft')).status).toBe(403)
      expect((await as(kiosk, '/api/forms/loan-form-draft')).status).toBe(404)
      expect((await as(kiosk, '/api/forms/old-form-retired')).status).toBe(404)
      expect((await formStore.get('loan-form-draft'))?.status).toBe('draft')
      expect((await formStore.get('account-opening'))?.status).toBe('published')
    })

    it('never switches a staff member on or off duty', async () => {
      const res = await send(kiosk, 'POST', '/api/staff/duty', { on: true })
      expect(res.status).toBe(403)
      expect((await send(desk, 'POST', '/api/staff/duty', { on: true })).status).toBe(200)
    })

    it('never starts a form for another branch, even signed in by a manager', async () => {
      const tablet = (await signIn('h.office@examplebank.com', { kiosk: true })).cookie
      expect((await send(tablet, 'POST', '/api/requests', { request: complaint({ branch: 'Ikoyi Branch' }) })).status).toBe(403)
      expect((await send(tablet, 'POST', '/api/requests', { request: complaint({ branch: 'Head Office' }) })).status).toBe(201)
      expect((await as(tablet, '/api/requests')).status).toBe(403)
    })
  })

  describe('the rule itself', () => {
    const actor = { id: 'n.musa@examplebank.com', name: 'N. Musa', branch: 'Ikoyi Branch', access: 'staff' as const }
    const mine = { branch: 'Ikoyi Branch', kiosk: { session: 'k1', at: 1_000_000 } }
    it('a kiosk session opens only a form it started, for a while', () => {
      expect(openToKiosk(mine, 'k1', 1_000_000 + 60_000)).toBe(true)
      expect(openToKiosk(mine, 'k2', 1_000_000 + 60_000)).toBe(false)
      expect(openToKiosk(mine, 'k1', 1_000_000 + KIOSK_OPEN_MS + 1)).toBe(false)
      expect(openToKiosk({ branch: 'Ikoyi Branch' }, 'k1', 1_000_000)).toBe(false)
      expect(openToKiosk({ branch: 'Ikoyi Branch', kiosk: 'k1' }, 'k1', 1_000_000)).toBe(false)
    })
    it('staff open their branch’s requests; a kiosk session only its own', () => {
      const staff = { guest: false, allowed: true, actor }
      expect(mayOpen(staff, mine)).toBe(true)
      expect(mayOpen(staff, { branch: 'Yaba Branch' })).toBe(false)
      expect(mayOpen({ ...staff, kiosk: 'k1' }, mine, 1_000_000)).toBe(true)
      expect(mayOpen({ ...staff, kiosk: 'k1' }, { branch: 'Ikoyi Branch' }, 1_000_000)).toBe(false)
      expect(mayOpen({ guest: false, allowed: true }, mine)).toBe(false)
    })
    it('each session has its own mark, which doesn’t give the session away', () => {
      const [a, b] = [newSession('n.musa@examplebank.com', 'hash'), newSession('n.musa@examplebank.com', 'hash')]
      expect(kioskKeyOf(a)).not.toBe(kioskKeyOf(b))
      expect(kioskKeyOf(a)).toBe(kioskKeyOf(touched(a)))
      expect(kioskKeyOf(a)).not.toContain(a.sid)
    })
  })
})
