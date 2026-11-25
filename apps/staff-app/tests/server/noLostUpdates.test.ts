// Two saves at once never overwrite each other (server/requestStore.ts, requestWrites.ts): a save is
// written only if nobody else saved in between, and "this case is being decided" is known to every
// copy of the server. Practice mode: the pretend bank only, and Upstash is a stand-in (nothing is
// sent anywhere). All details are synthetic.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { memoryRequestStore, revKey, upstashRequestStore, type AuditEntry, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { Contended, locksFromEnv, memoryLocks, update, upstashLocks } from '../../server/requestWrites.ts'
import { handleCases, type CaseDeps } from '../../server/cases.ts'
import { linkKeyFrom, memoryUsedLinks } from '../../server/caseLinks.ts'
import { memoryCounters } from '../../server/counters.ts'
import { stampOf } from '../../src/features/request/stamp.ts'
import type { AuditEvent, CaseFile } from '../../src/types.ts'
import type { BankSystem } from '../../src/features/bank/bankSystem.ts'
import { createPretendBank } from '../../src/features/bank/pretendBank.ts'
import { storyOf } from '../../src/features/resolve/investigate.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

async function listen(handle: (req: IncomingMessage, res: ServerResponse) => void) {
  const server: Server = createServer(handle)
  await new Promise<void>((done) => server.listen(0, done))
  const address = server.address()
  return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
}

/** A local copy of the whole API over `store`, on a free port. */
async function serve(store: RequestStore) {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store, linkSecret: 'test-only-link-secret-not-real-0123456789', usedLinks: memoryUsedLinks(), approvalLimit: 1_000_000 })
  return listen((req, res) => handle(req, res, () => {
    res.statusCode = 404
    res.end()
  }))
}

const iso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let n = 0
/** A transfer that didn't arrive, confirmed by the customer: Assisa prepares a refund. */
function complaint(over: Record<string, unknown> = {}) {
  n += 1
  const at = Date.now()
  const v = (value: string) => ({ value, source: 'customer', at })
  return {
    id: `AR-NL${String(n).padStart(4, '0')}`,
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
    idempotencyKey: `no-lost-${n}-${Math.random().toString(36).slice(2)}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}

const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // A. Johnson, Ikoyi Branch
type Saved = SavedRequest & { caseFile?: CaseFile; audit: AuditEvent[]; chat: { id: number; text: string }[]; rev: number }
const entryFor = (r: { id: string; branch: string }, action: AuditEntry['action'] = 'changed'): AuditEntry => ({ at: 1, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action })

describe.each([
  ['in memory', () => memoryRequestStore()],
  [
    'in Upstash',
    () => {
      upstashStandIn(realFetch)
      return upstashRequestStore(`${UPSTASH_URL}/`, 't')
    },
  ],
])('a save says which revision it was made from (%s)', (_where, make) => {
  it('two saves made from the same revision: the first is written, the second is told and writes nothing', async () => {
    const store = make()
    const r = { ...complaint(), rev: 1 } as unknown as SavedRequest
    expect(await store.put(r, entryFor(r, 'created'), 'new')).toBe(true)
    // Two screens (or two copies of the server) read revision 1, and both save.
    expect(await store.put({ ...r, narrative: 'first', rev: 2 }, entryFor(r), 1)).toBe(true)
    expect(await store.put({ ...r, narrative: 'second', rev: 2 }, entryFor(r), 1)).toBe(false)
    expect(await store.get(r.id)).toMatchObject({ narrative: 'first', rev: 2 })
    // Nothing of the refused save reached the history either.
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created', 'changed'])
  })

  it('a new request is saved once: the same ID again is refused, not overwritten', async () => {
    const store = make()
    const r = { ...complaint(), rev: 1 } as unknown as SavedRequest
    expect(await store.put(r, entryFor(r, 'created'), 'new')).toBe(true)
    expect(await store.put({ ...r, narrative: 'again' }, entryFor(r, 'created'), 'new')).toBe(false)
    expect((await store.get(r.id))?.narrative).toBe('')
  })

  it('a draft changed since it was read is not removed; nor is one that is gone already changed', async () => {
    const store = make()
    const r = { ...complaint({ status: 'draft' }), rev: 1 } as unknown as SavedRequest
    await store.put(r, entryFor(r, 'created'), 'new')
    await store.put({ ...r, status: 'submitted', rev: 2 }, entryFor(r), 1)
    expect(await store.remove(r.id, entryFor(r, 'discarded'), 1)).toBe(false)
    expect((await store.get(r.id))?.status).toBe('submitted')
    expect(await store.remove(r.id, entryFor(r, 'discarded'), 2)).toBe(true)
    expect(await store.put({ ...r, rev: 3 }, entryFor(r), 2)).toBe(false)
    expect(await store.get(r.id)).toBeUndefined()
  })

  it('a request saved before revisions were kept counts as revision 0', async () => {
    const store = make()
    const old = complaint() as unknown as SavedRequest
    await store.put(old, entryFor(old, 'created')) // as it was saved before: no revision, no check
    expect(await store.put({ ...old, narrative: 'now', rev: 1 }, entryFor(old), 0)).toBe(true)
    expect(await store.put({ ...old, narrative: 'late', rev: 1 }, entryFor(old), 0)).toBe(false)
  })

  it('`update` redoes its change on top of a save that came in between', async () => {
    const store = make()
    const r = complaint() as unknown as SavedRequest
    await update(store, r.id, () => ({ write: r, entry: entryFor(r, 'created'), done: () => undefined }))
    let first = true
    const saved = await update(store, r.id, async (latest) => {
      // Someone else saves just after this one read the request.
      if (first) {
        first = false
        await store.put({ ...latest!, narrative: 'theirs', rev: 2 }, entryFor(r), 1)
      }
      return { write: { ...latest!, otherService: 'mine' }, entry: entryFor(r), done: (s) => s }
    })
    expect(saved).toMatchObject({ narrative: 'theirs', otherService: 'mine', rev: 3 })
    expect(await store.get(r.id)).toEqual(saved)
  })
})

describe('saved requests in Upstash: the check and the write are one step', () => {
  it('a checked save is one script (never read-then-write), and keeps the revision beside the request', async () => {
    const fake = upstashStandIn(realFetch)
    const store = upstashRequestStore(`${UPSTASH_URL}/`, 't')
    const r = { ...complaint(), rev: 1 } as unknown as SavedRequest
    await store.put(r, entryFor(r, 'created'), 'new')
    expect(fake.calls).toHaveLength(1)
    expect(fake.calls[0].commands.map((c) => c[0])).toEqual(['EVAL'])
    expect(fake.strings.get(revKey(r.id))).toBe('1')
  })

  it('a save that kept losing to others gives up rather than overwrite (the console is told to try again)', async () => {
    const store = memoryRequestStore()
    const r = complaint() as unknown as SavedRequest
    await store.put({ ...r, rev: 1 }, entryFor(r, 'created'), 'new')
    let rev = 1
    const racing = update(store, r.id, async (latest) => {
      await store.put({ ...latest!, rev: rev + 1 }, entryFor(r), rev)
      rev += 1
      return { write: { ...latest!, narrative: 'never lands' }, entry: entryFor(r), done: () => undefined }
    })
    await expect(racing).rejects.toBeInstanceOf(Contended)
    expect((await store.get(r.id))?.narrative).toBe('')
  })
})

describe('a save from a screen while a refund is being approved', () => {
  /** `store`, where one thing can be made to happen just before the next write (as on a busy day). */
  function withMoment(store: RequestStore) {
    let moment: (() => Promise<unknown>) | undefined
    const wrapped: RequestStore = {
      kind: store.kind,
      list: (limit) => store.list(limit),
      get: (id) => store.get(id),
      history: (id) => store.history(id),
      remove: (id, entry, expect) => store.remove(id, entry, expect),
      async put(request, entry, expect) {
        const now = moment
        moment = undefined
        if (now) await now()
        return store.put(request, entry, expect)
      },
    }
    return { store: wrapped, justBeforeTheNextWrite: (what: () => Promise<unknown>) => void (moment = what) }
  }

  it('the kiosk’s save lands during the approval: the approval stands, and no chat or audit line is lost', async () => {
    const racing = withMoment(memoryRequestStore())
    const api = await serve(racing.store)
    try {
      const call = (path: string, init: RequestInit = {}) => fetch(`${api.base}${path}`, { ...init, headers: AJ })
      const r = complaint()
      expect((await call('/api/requests', { method: 'POST', body: JSON.stringify({ request: r }) })).status).toBe(201)
      expect((await call('/api/cases/investigate', { method: 'POST', body: JSON.stringify({ request: { id: r.id }, demo: 'failed' }) })).status).toBe(200)
      // The screen read the request while it waited for approval…
      const seen = ((await (await call(`/api/requests/${r.id}`)).json()) as { request: Saved }).request
      expect(seen.caseFile?.state).toBe('approval')
      // …and its save reaches the server at the very moment a staff member approves.
      let approved: { ok?: boolean } = {}
      racing.justBeforeTheNextWrite(async () => {
        approved = (await (await call(`/api/cases/${r.id}/approve`, { method: 'POST', body: JSON.stringify({ channel: 'console' }) })).json()) as { ok?: boolean }
      })
      const chat = [...seen.chat, { id: 2, from: 'assistant', text: 'Please take your reference to the desk.', at: Date.now() }]
      const audit = [...seen.audit, { at: Date.now(), actor: 'A. Johnson', action: 'Showed the reference' }]
      const save = await call(`/api/requests/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat, audit, narrative: 'Typed at the kiosk' } }) })
      expect(save.status).toBe(200)
      expect(approved.ok).toBe(true)

      const now = ((await (await call(`/api/requests/${r.id}`)).json()) as { request: Saved }).request
      // The approval was not undone…
      expect(now.caseFile).toMatchObject({ state: 'done', outcome: 'refunded', action: { approvedBy: 'A. Johnson' } })
      expect(now.audit.filter((a) => a.action === 'Approved the refund')).toHaveLength(1)
      // …and the save was not lost either.
      expect(now.chat.map((m) => m.text)).toEqual(['Thank you for confirming.', 'Please take your reference to the desk.'])
      expect(now.audit.map((a) => a.action)).toContain('Showed the reference')
      expect(now.narrative).toBe('Typed at the kiosk')
      // Each write has its own revision, in order, in the request's history.
      const history = await racing.store.history(r.id)
      expect(history.map((e) => e.rev)).toEqual([1, 2, 3, 4])
      expect(now.rev).toBe(4)
    } finally {
      api.server.close()
    }
  })

  it('a part another screen changed meanwhile is not overwritten: 409, with the request as it is now', async () => {
    const api = await serve(memoryRequestStore())
    try {
      const call = (path: string, init: RequestInit = {}) => fetch(`${api.base}/api/requests${path}`, { ...init, headers: AJ })
      const r = complaint({ status: 'draft', phase: 'story', confirmedVersion: null })
      await call('', { method: 'POST', body: JSON.stringify({ request: r }) })
      // The desk adds a line to the conversation.
      const desk = [...r.chat, { id: 2, from: 'assistant', text: 'A staff member is with you.', at: Date.now() }]
      expect((await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat: desk }, was: { chat: stampOf(r.chat) } }) })).status).toBe(200)
      // The kiosk, which hasn't seen it, saves its own line over what it thinks is there.
      const kiosk = [...r.chat, { id: 2, from: 'customer', text: 'It was a transfer.', at: Date.now() }]
      const stale = await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat: kiosk, narrative: 'It was a transfer.' }, was: { chat: stampOf(r.chat), narrative: stampOf(r.narrative) } }) })
      expect(stale.status).toBe(409)
      const told = (await stale.json()) as { stale: boolean; fields: string[]; request: Saved; error: string }
      expect(told).toMatchObject({ stale: true, fields: ['chat'], error: 'This request was changed on another screen. Please try again' })
      expect(told.request.chat.map((m) => m.text)).toEqual(['Thank you for confirming.', 'A staff member is with you.'])
      // Nothing of the stale save was written, not even the part that was fine.
      const kept = ((await (await call(`/${r.id}`)).json()) as { request: Saved }).request
      expect(kept.narrative).toBe('')
      expect(kept.rev).toBe(2)
      // Merged with what is there now and sent again: both lines are kept.
      const merged = [...told.request.chat, kiosk[1]]
      const again = await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat: merged, narrative: 'It was a transfer.' }, was: { chat: stampOf(told.request.chat), narrative: stampOf(told.request.narrative) } }) })
      expect(again.status).toBe(200)
      expect(((await again.json()) as { request: Saved }).request.chat.map((m) => m.text)).toEqual(['Thank you for confirming.', 'A staff member is with you.', 'It was a transfer.'])
    } finally {
      api.server.close()
    }
  })

  it('the revision is the server’s: a screen can’t set it', async () => {
    const api = await serve(memoryRequestStore())
    try {
      const call = (path: string, init: RequestInit = {}) => fetch(`${api.base}/api/requests${path}`, { ...init, headers: AJ })
      const r = complaint()
      const made = ((await (await call('', { method: 'POST', body: JSON.stringify({ request: { ...r, rev: 40 } }) })).json()) as { request: Saved }).request
      expect(made.rev).toBe(1)
      const saved = ((await (await call(`/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { rev: 99, narrative: 'x' } }) })).json()) as { request: Saved }).request
      expect(saved.rev).toBe(2)
    } finally {
      api.server.close()
    }
  })
})

describe('"this case is being decided": known to every copy of the server', () => {
  it('a lock in Upstash is held by one at a time, given back only by its holder, and runs out by itself', async () => {
    const fake = upstashStandIn(realFetch)
    const [one, two] = [upstashLocks(`${UPSTASH_URL}/`, 't'), upstashLocks(UPSTASH_URL, 't')]
    const release = await one.take('case:AR-1', 120)
    expect(release).toBeTypeOf('function')
    expect(await two.take('case:AR-1', 120)).toBeUndefined()
    // It is set only if there is none, with a time limit, in one command.
    expect(fake.calls[0].commands[0]).toEqual(['SET', 'assisa:lock:case:AR-1', expect.any(String), 'NX', 'EX', '120'])
    // Someone else's lock (ours ran out and was taken again) is not given back by us.
    fake.strings.set('assisa:lock:case:AR-1', 'another-holder')
    await release!()
    expect(fake.strings.get('assisa:lock:case:AR-1')).toBe('another-holder')
    fake.strings.delete('assisa:lock:case:AR-1')
    const second = await two.take('case:AR-1', 120)
    await second!()
    expect(fake.strings.has('assisa:lock:case:AR-1')).toBe(false)
  })

  it('in memory (a laptop, practice mode): one at a time, free again after it is given back or runs out', async () => {
    let t = 0
    const locks = memoryLocks(() => t)
    const release = await locks.take('case:AR-2', 60)
    expect(await locks.take('case:AR-2', 60)).toBeUndefined()
    await release!()
    expect(await locks.take('case:AR-2', 60)).toBeTypeOf('function')
    t = 61_000
    expect(await locks.take('case:AR-2', 60)).toBeTypeOf('function')
  })

  it('Upstash when it is connected, memory otherwise', () => {
    expect(locksFromEnv({}).kind).toBe('memory')
    expect(locksFromEnv({ UPSTASH_REDIS_REST_URL: UPSTASH_URL, UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('shared')
  })

  it('when the lock can’t be reached, nothing is decided (503)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = memoryRequestStore()
    const base: CaseDeps = { store, counters: memoryCounters(), accounts: false, practice: true, staffLimit: 1_000_000, linkKey: linkKeyFrom('test-only-link-secret-not-real-0123456789'), usedLinks: memoryUsedLinks() }
    const access = { guest: false, allowed: true, actor: { id: 'aj', name: 'A. Johnson', branch: 'Ikoyi Branch', access: 'staff' as const } }
    const up = await listen((req, res) => void handleCases(base, access, req, res, (req.url ?? '').split('?')[0]))
    const down = await listen((req, res) => void handleCases({ ...base, locks: upstashLocks(UPSTASH_URL, 't') }, access, req, res, (req.url ?? '').split('?')[0]))
    try {
      const r = complaint()
      await store.put({ ...(r as unknown as SavedRequest), rev: 1 }, entryFor(r, 'created'), 'new')
      await realFetch(`${up.base}/api/cases/investigate`, { method: 'POST', body: JSON.stringify({ request: { id: r.id }, demo: 'failed' }) })
      vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => (String(url).startsWith(UPSTASH_URL) ? new Response('down', { status: 503 }) : realFetch(url, init)))
      const res = await fetch(`${down.base}/api/cases/${r.id}/approve`, { method: 'POST', body: JSON.stringify({ channel: 'console' }) })
      expect(res.status).toBe(503)
      expect(((await store.get(r.id))!.caseFile as CaseFile).state).toBe('approval')
    } finally {
      up.server.close()
      down.server.close()
    }
  })

  it('two copies of the server are asked to approve the same refund at once: the bank is asked once', async () => {
    upstashStandIn(realFetch)
    const store = memoryRequestStore()
    let refunds = 0
    let open!: () => void
    const gate = new Promise<void>((done) => (open = done))
    let reached!: () => void
    const atTheBank = new Promise<void>((done) => (reached = done))
    const bank = (r: Parameters<NonNullable<CaseDeps['bank']>>[0]): BankSystem => {
      const real = createPretendBank({ story: storyOf(r), demo: 'failed' })
      return {
        ...real,
        refund: async (...args) => {
          refunds += 1
          reached()
          await gate // the bank takes its time
          return real.refund(...args)
        },
      }
    }
    const access = { guest: false, allowed: true, actor: { id: 'aj', name: 'A. Johnson', branch: 'Ikoyi Branch', access: 'staff' as const } }
    // Each copy has its own memory, and the same Upstash.
    const copy = () => {
      const deps: CaseDeps = { store, counters: memoryCounters(), accounts: false, staffLimit: 1_000_000, linkKey: linkKeyFrom('test-only-link-secret-not-real-0123456789'), usedLinks: memoryUsedLinks(), bank, locks: upstashLocks(UPSTASH_URL, 't') }
      return listen((req, res) => void handleCases(deps, access, req, res, (req.url ?? '').split('?')[0]))
    }
    const [one, two] = [await copy(), await copy()]
    try {
      const r = complaint()
      await store.put({ ...(r as unknown as SavedRequest), rev: 1 }, entryFor(r, 'created'), 'new')
      const post = (base: string, path: string, body: unknown) => fetch(`${base}${path}`, { method: 'POST', body: JSON.stringify(body) })
      expect((await post(one.base, '/api/cases/investigate', { request: { id: r.id } })).status).toBe(200)
      const first = post(one.base, `/api/cases/${r.id}/approve`, { channel: 'console' })
      await atTheBank
      // While the first is still at the bank, the other copy is asked too.
      const second = (await (await post(two.base, `/api/cases/${r.id}/approve`, { channel: 'console' })).json()) as { ok: boolean; refusal?: string }
      expect(second).toMatchObject({ ok: false, refusal: 'already-decided' })
      open()
      expect(await (await first).json()).toMatchObject({ ok: true, caseFile: { state: 'done' } })
      expect(refunds).toBe(1)
      // Free again once it is done: a later try is answered from the saved case, not left "busy".
      expect(await (await post(two.base, `/api/cases/${r.id}/approve`, { channel: 'console' })).json()).toMatchObject({ ok: false, refusal: 'already-decided', caseFile: { state: 'done' } })
    } finally {
      one.server.close()
      two.server.close()
    }
  })
})
