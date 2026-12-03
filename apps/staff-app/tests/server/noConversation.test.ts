// The conversation is never kept (server/conversation.ts). A request saved on the server holds the
// form's answers and what was done to them, never what was said: the chat is saved empty, the
// customer's words (`narrative`) too, an answer's `heard` is dropped, and an audit line keeps who,
// what and when, never its detail. A request saved before this rule is cleaned the first time it is
// read, and keeps the time it had left: reading never extends the retention period.
// Upstash is played by a stand-in whose clock the tests move: nothing is sent anywhere. All details
// are synthetic.
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { withoutConversation } from '../../server/conversation.ts'
import { memoryRequestStore, requestKey, upstashRequestStore, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

const DAY = 24 * 60 * 60_000
const T0 = Date.parse('2026-11-01T09:00:00Z')
const SAID = 'My name is Adaeze Synthetic-Okafor and 45,250 naira left my account'
const STORY = 'Money left my account on Friday night'
const HEARD = 'forty five thousand two hundred and fifty naira'
const FREE_TEXT = 'The customer asked for a loan on her sister’s account'
// What was said, never the answers themselves (the form keeps those).
const PRIVATE = /My name is|45,250 naira|Friday night|forty five thousand|sister/

let n = 0
/** A desk request as the console sends it today: with the chat, the narrative, what was heard and the
 *  detail of its audit lines. */
function desk(at = T0, over: Record<string, unknown> = {}) {
  n += 1
  const value = (v: string, extra: Record<string, unknown> = {}) => ({ value: v, source: 'customer', at, by: 'Customer', ...extra })
  return {
    id: `AR-NC${String(n).padStart(4, '0')}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'draft',
    phase: 'story',
    asking: null,
    chat: [{ id: 1, from: 'customer', text: SAID, at }],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'not-checked' },
    narrative: STORY,
    quarantined: 0,
    values: { customerName: value('Adaeze Synthetic-Okafor', { heard: SAID }), amount: value('45250', { heard: HEARD, corrected: true }) },
    version: 4,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: `no-conversation-${n}`,
    audit: [
      { at, actor: 'A. Johnson', action: 'Request started', detail: 'Transaction complaint' },
      { at: at + 1, actor: 'Assisa assistant', action: 'Customer asked for another service', detail: FREE_TEXT },
      { at: at + 2, actor: 'Customer', action: 'Confirmed the read-back', detail: 'Version 4' },
    ],
    ...over,
  }
}

const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' }
const FO = { 'X-Assisa-Staff-Id': 'fo', 'Content-Type': 'application/json' }

type Made = { store: RequestStore; clock: { at: number }; fake?: ReturnType<typeof upstashStandIn> }
const KINDS: [string, () => Made][] = [
  ['in memory', () => {
    const clock = { at: T0 }
    return { store: memoryRequestStore([], { now: () => clock.at }), clock }
  }],
  ['in Upstash', () => {
    const clock = { at: T0 }
    const fake = upstashStandIn(realFetch, () => clock.at)
    return { store: upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at }), clock, fake }
  }],
]

async function serve(store: RequestStore) {
  const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store })
  const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
  const call = (as: Record<string, string>, path: string, init: RequestInit = {}) => realFetch(`${base}/api/requests${path}`, { ...init, headers: as })
  return { server, call }
}

/** What is stored, as text: for "nowhere in it". */
const stored = async (made: Made, id: string) => (made.fake ? made.fake.strings.get(requestKey(id)) : JSON.stringify(await made.store.get(id))) ?? ''

describe('a desk request is saved without its conversation', () => {
  it.each(KINDS)('the chat, narrative, what was heard and the audit detail are never written (%s)', async (_kind, make) => {
    const made = make()
    const api = await serve(made.store)
    try {
      vi.spyOn(console, 'info').mockImplementation(() => {})
      const r = desk()
      const created = await api.call(AJ, '', { method: 'POST', body: JSON.stringify({ request: r }) })
      expect(created.status).toBe(201)
      const body = await stored(made, r.id)
      expect(body).not.toMatch(PRIVATE)
      const now = (await (await api.call(AJ, `/${r.id}`)).json()) as { request: SavedRequest & { audit: Record<string, unknown>[]; values: Record<string, Record<string, unknown>> } }
      // The shape stays valid: the same parts, empty. The answers themselves are kept.
      expect(now.request).toMatchObject({ chat: [], narrative: '' })
      expect(now.request.values.customerName).toMatchObject({ value: 'Adaeze Synthetic-Okafor' })
      expect(now.request.values.amount).toMatchObject({ value: '45250', corrected: true })
      expect(now.request.values.customerName).not.toHaveProperty('heard')
      // The audit trail keeps who, what and when, never the detail.
      expect(now.request.audit.map((a) => a.action)).toEqual(['Request started', 'Customer asked for another service', 'Confirmed the read-back'])
      expect(now.request.audit.every((a) => !('detail' in a) && typeof a.at === 'number' && typeof a.actor === 'string')).toBe(true)
    } finally {
      api.server.close()
      vi.restoreAllMocks()
    }
  })

  it.each(KINDS)('a change that carries a conversation saves none of it, and it is never a "change" in the history (%s)', async (_kind, make) => {
    const made = make()
    const api = await serve(made.store)
    try {
      vi.spyOn(console, 'info').mockImplementation(() => {})
      const r = desk(T0, { chat: [], narrative: '', values: {}, audit: [] })
      await api.call(AJ, '', { method: 'POST', body: JSON.stringify({ request: r }) })
      const values = { customerName: { value: 'Adaeze Synthetic-Okafor', source: 'customer', at: 5, heard: SAID } }
      const chat = [{ id: 1, from: 'customer', text: SAID, at: 5 }]
      const patch = await api.call(AJ, `/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat, narrative: STORY, values } }) })
      expect(patch.status).toBe(200)
      expect(await stored(made, r.id)).not.toMatch(PRIVATE)
      expect(((await patch.json()) as { request: SavedRequest }).request).toMatchObject({ chat: [], narrative: '' })
      // Only the answer is a change.
      const history = (await made.store.history(r.id)).at(-1)
      expect(history).toMatchObject({ action: 'changed', fields: ['values.customerName'] })
      // A change of the conversation alone changes nothing at all.
      const before = (await made.store.history(r.id)).length
      expect((await api.call(AJ, `/${r.id}`, { method: 'PATCH', body: JSON.stringify({ change: { chat, narrative: 'More words' } }) })).status).toBe(200)
      expect(await made.store.history(r.id)).toHaveLength(before)
    } finally {
      api.server.close()
      vi.restoreAllMocks()
    }
  })

  it('the server’s own audit lines keep their detail (an amount and a reference from the bank, never words)', () => {
    const lines = [
      { at: 1, actor: 'F. Okafor', action: 'Approved the refund', detail: '₦250,000 · REF-1 · from the console' },
      { at: 2, actor: 'A. Johnson', action: 'Recorded the ID check', detail: 'Verified · reference IDV-1' },
      { at: 3, actor: 'Customer', action: 'Corrected Amount', detail: 'Changed after it was first written on the form' },
    ]
    const clean = withoutConversation({ chat: [], narrative: '', values: {}, audit: lines })
    expect(clean.audit[0].detail).toBe('₦250,000 · REF-1 · from the console')
    expect(clean.audit[1].detail).toBe('Verified · reference IDV-1')
    expect(clean.audit[2]).not.toHaveProperty('detail')
  })

  it('a request with nothing to take out comes back as the very same object', () => {
    const r = { id: 'AR-X', chat: [], narrative: '', values: { a: { value: 'x', source: 'customer', at: 1 } }, audit: [{ at: 1, actor: 'A', action: 'Started' }] }
    expect(withoutConversation(r)).toBe(r)
  })
})

describe('a request saved before this rule', () => {
  it.each(KINDS)('is cleaned when it is read, and keeps the time it had left (%s)', async (_kind, make) => {
    const made = make()
    const r = desk(T0) as unknown as SavedRequest
    // As it was saved before: with its conversation (put as given, as the old server did).
    await made.store.put({ ...r, rev: 1 }, { at: T0, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
    // (In memory the only way to look is to read it, which cleans it: the raw text is checked in Upstash.)
    if (made.fake) expect(await stored(made, r.id)).toMatch(PRIVATE)
    const goesAt = made.fake?.expires.get(requestKey(r.id))
    if (made.fake) expect(goesAt).toBe(T0 + 90 * DAY)

    // Read sixty days on: clean, and the end of its 90 days has not moved.
    made.clock.at = T0 + 60 * DAY
    const read = await made.store.get(r.id)
    expect(read).toMatchObject({ chat: [], narrative: '' })
    expect(JSON.stringify(read)).not.toMatch(PRIVATE)
    expect(await stored(made, r.id)).not.toMatch(PRIVATE)
    if (made.fake) expect(made.fake.expires.get(requestKey(r.id))).toBe(goesAt)

    // The proof for both kinds: it still goes at the old time. A read at day 60 did not give it 90 more.
    made.clock.at = T0 + 90 * DAY + 1
    expect(await made.store.get(r.id)).toBeUndefined()
    if (made.fake) expect(made.fake.strings.has(requestKey(r.id))).toBe(false)
  })

  it.each(KINDS)('is cleaned when it is listed too (%s)', async (_kind, make) => {
    const made = make()
    const r = desk(T0) as unknown as SavedRequest
    await made.store.put({ ...r, rev: 1 }, { at: T0, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
    const goesAt = made.fake?.expires.get(requestKey(r.id))
    const page = await made.store.list({ limit: 10 })
    expect(JSON.stringify(page.requests)).not.toMatch(PRIVATE)
    expect(await stored(made, r.id)).not.toMatch(PRIVATE)
    if (made.fake) expect(made.fake.expires.get(requestKey(r.id))).toBe(goesAt)
  })

  it('a save of a request from a stored record that changed since it was read is not overwritten by the cleaning (Upstash)', async () => {
    const made = KINDS[1][1]()
    const r = desk(T0) as unknown as SavedRequest
    await made.store.put({ ...r, rev: 1 }, { at: T0, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
    // Someone saves just after the read: the cleaning, made from what was read, finds the record changed and writes nothing.
    const real = globalThis.fetch
    let swapped = false
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body ?? '[]')) as string[][]
      if (!swapped && commands[0]?.[0] === 'EVAL') {
        swapped = true
        made.fake!.strings.set(requestKey(r.id), JSON.stringify({ ...r, reason: 'saved by someone else', rev: 2, chat: [] }))
      }
      return real(url, init)
    })
    await made.store.get(r.id)
    expect(JSON.parse(made.fake!.strings.get(requestKey(r.id))!)).toMatchObject({ reason: 'saved by someone else', rev: 2 })
  })

  it.each(KINDS)('its export has no conversation (%s)', async (_kind, make) => {
    const made = make()
    const api = await serve(made.store)
    try {
      vi.spyOn(console, 'info').mockImplementation(() => {})
      const r = desk(Date.now() - 1000) as unknown as SavedRequest
      await made.store.put({ ...r, rev: 1 }, { at: Date.now(), requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
      const res = await api.call(FO, `/${r.id}/export`)
      expect(res.status).toBe(200)
      const text = await res.text()
      expect(text).not.toMatch(PRIVATE)
      const doc = JSON.parse(text) as { about: string; request: { chat: unknown[]; narrative: string; values: Record<string, Record<string, unknown>> } }
      expect(doc.request.chat).toEqual([])
      expect(doc.request.narrative).toBe('')
      expect(doc.request.values.customerName.value).toBe('Adaeze Synthetic-Okafor')
      expect(doc.about).toContain('conversation is not kept')
    } finally {
      api.server.close()
      vi.restoreAllMocks()
    }
  })
})

describe('the name a customer disputed is kept on purpose (an owner decision)', () => {
  // `identity.disputedName` is the name the customer gave when it did not match the bank's account. Staff need it for the
  // identity check, and it is the answer to the form's name question, not conversation (server/conversation.ts).
  it('stays when the conversation is taken out, while the words of the conversation do not', () => {
    const r = desk(T0, { identity: { state: 'needs-review', bankName: 'Adaeze Okafor', disputedName: 'Ada Eze', disputes: 1 } })
    const clean = withoutConversation(r as unknown as Record<string, unknown>) as unknown as typeof r
    expect(clean.identity).toEqual({ state: 'needs-review', bankName: 'Adaeze Okafor', disputedName: 'Ada Eze', disputes: 1 })
    expect(clean.chat).toEqual([])
    expect(JSON.stringify(clean)).not.toMatch(PRIVATE)
  })
})
