// Nothing is kept for ever (server/requestStore.ts). A request, its revision and its history are
// really gone from storage REQUEST_RETENTION_DAYS after the last thing recorded in its history, in
// memory and in Upstash alike; the index keeps no ID of a request that has gone; and the history
// never held a customer's details in the first place. Upstash is played by a stand-in whose clock
// the tests move: nothing is sent anywhere. All details are synthetic.
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { auditKey, CLOCKED_KEY, DEFAULT_RETENTION_DAYS, INDEX_KEY, memoryRequestStore, requestKey, requestStoreFromEnv, retentionDaysFrom, revKey, upstashRequestStore, type AuditEntry, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { update } from '../../server/requestWrites.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

const DAY = 24 * 60 * 60_000
const T0 = Date.parse('2026-11-01T09:00:00Z')
const NAME = 'Adaeze Synthetic-Okafor'
const PHONE = '0800 555 0199'
const ACCOUNT = '0123456789'

let n = 0
function request(at: number, over: Record<string, unknown> = {}): SavedRequest {
  n += 1
  const value = (v: string) => ({ value: v, source: 'customer', at, by: 'Customer' })
  return {
    id: `AR-K${String(n).padStart(4, '0')}`,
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
    narrative: 'Money left my account',
    quarantined: 0,
    values: { customerName: value(NAME), phone: value(PHONE), accountNumber: value(ACCOUNT) },
    version: 4,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: `keep-${n}`,
    audit: [{ at, actor: 'A. Johnson', action: 'Request started' }],
    ...over,
  }
}
const line = (r: SavedRequest, at: number, action: AuditEntry['action'] = 'changed'): AuditEntry => ({ at, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action })

/** A store of each kind, with a clock the test moves. `fake`: what is really in the stand-in Upstash. */
type Made = { store: RequestStore; clock: { at: number }; fake?: ReturnType<typeof upstashStandIn> }
const KINDS: [string, (days?: number) => Made][] = [
  [
    'in memory',
    (retentionDays) => {
      const clock = { at: T0 }
      return { store: memoryRequestStore([], { now: () => clock.at, retentionDays }), clock }
    },
  ],
  [
    'in Upstash',
    (retentionDays) => {
      const clock = { at: T0 }
      const fake = upstashStandIn(realFetch, () => clock.at)
      return { store: upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at, retentionDays }), clock, fake }
    },
  ],
]

describe('the retention period', () => {
  it('is 90 days unless REQUEST_RETENTION_DAYS says otherwise, and never "for ever"', () => {
    expect(DEFAULT_RETENTION_DAYS).toBe(90)
    expect(retentionDaysFrom(undefined)).toBe(90)
    expect(retentionDaysFrom('30')).toBe(30)
    expect(retentionDaysFrom(' 365 ')).toBe(365)
    for (const not of ['', '0', '-5', '1.5', 'never', 'off', '99999']) expect(retentionDaysFrom(not)).toBe(90)
    expect(requestStoreFromEnv({}).retentionDays).toBe(90)
    expect(requestStoreFromEnv({ REQUEST_RETENTION_DAYS: '30' }).retentionDays).toBe(30)
    expect(requestStoreFromEnv({ REQUEST_RETENTION_DAYS: '30', UPSTASH_REDIS_REST_URL: UPSTASH_URL, UPSTASH_REDIS_REST_TOKEN: 't' }).retentionDays).toBe(30)
  })
})

describe.each(KINDS)('a request kept %s', (_kind, make) => {
  it('is gone, with its history, 90 days after the last thing recorded in its history', async () => {
    const { store, clock, fake } = make()
    const r = request(T0)
    expect(await update(store, r.id, () => ({ write: r, entry: line(r, T0, 'created'), done: () => true }))).toBe(true)
    // Changed ten days on: the 90 days start again from there.
    clock.at = T0 + 10 * DAY
    await update(store, r.id, (latest) => ({ write: { ...latest!, narrative: 'More of the story' }, entry: line(r, clock.at), done: () => true }))

    clock.at = T0 + 99 * DAY
    expect((await store.get(r.id))?.narrative).toBe('More of the story')
    expect((await store.list({ limit: 10 })).requests.map((x) => x.id)).toEqual([r.id])
    expect(await store.history(r.id)).toHaveLength(2)

    clock.at = T0 + 100 * DAY + 1
    expect(await store.get(r.id)).toBeUndefined()
    expect((await store.list({ limit: 10 })).requests).toEqual([])
    expect(await store.history(r.id)).toEqual([])
    if (fake) {
      // Really gone from storage: the request, its revision and its history.
      for (const key of [requestKey(r.id), revKey(r.id)]) expect(fake.strings.has(key)).toBe(false)
      expect(fake.lists.has(auditKey(r.id))).toBe(false)
      expect(JSON.stringify([...fake.strings.values(), ...[...fake.lists.values()].flat()])).not.toMatch(/Synthetic-Okafor|0800 555 0199|0123456789/)
    }
  })

  it('leaves no ID behind in the index once it has gone', async () => {
    const { store, clock, fake } = make()
    const old = request(T0)
    const recent = request(T0 + 50 * DAY)
    await store.put(old, line(old, T0, 'created'))
    clock.at = T0 + 50 * DAY
    await store.put(recent, line(recent, clock.at, 'created'))
    clock.at = T0 + 91 * DAY
    expect(await store.sweep(true)).toBe(1)
    expect((await store.list({ limit: 10 })).requests.map((x) => x.id)).toEqual([recent.id])
    if (fake) expect([...(fake.zsets.get(INDEX_KEY)?.keys() ?? [])]).toEqual([recent.id])
    // Nothing more to take out.
    expect(await store.sweep(true)).toBe(0)
  })

  it('a shorter period, set by the bank, is the one that counts', async () => {
    const { store, clock } = make(30)
    const r = request(T0)
    await store.put(r, line(r, T0, 'created'))
    clock.at = T0 + 29 * DAY
    expect(await store.get(r.id)).toBeDefined()
    clock.at = T0 + 30 * DAY + 1
    expect(await store.get(r.id)).toBeUndefined()
  })

  it('a discarded draft’s history stays one more period, as the record that it was discarded, then goes too', async () => {
    const { store, clock, fake } = make()
    const r = request(T0)
    await update(store, r.id, () => ({ write: r, entry: line(r, T0, 'created'), done: () => true }))
    clock.at = T0 + 5 * DAY
    await update(store, r.id, () => ({ remove: true, entry: line(r, clock.at, 'discarded'), done: () => true }))
    expect(await store.get(r.id)).toBeUndefined()
    clock.at = T0 + 94 * DAY
    expect((await store.history(r.id)).map((e) => e.action)).toEqual(['created', 'discarded'])
    clock.at = T0 + 95 * DAY + 1
    expect(await store.history(r.id)).toEqual([])
    if (fake) expect(fake.lists.has(auditKey(r.id))).toBe(false)
  })

  it('its history names who did what, and never holds the customer’s details', async () => {
    const { store } = make()
    const r = request(T0)
    await update(store, r.id, () => ({ write: r, entry: { ...line(r, T0, 'created'), status: { to: 'draft' } }, done: () => true }))
    await update(store, r.id, (latest) => ({ write: { ...latest!, status: 'pending' }, entry: { ...line(r, T0 + 1), fields: ['values.customerName', 'values.phone', 'values.accountNumber', 'chat'], status: { from: 'draft', to: 'pending' } }, done: () => true }))
    const history = await store.history(r.id)
    expect(history.map((e) => e.actor.name)).toEqual(['A. Johnson', 'A. Johnson'])
    expect(JSON.stringify(history)).not.toMatch(/Adaeze|Synthetic-Okafor|0800|0199|0123456789|Money left/)
  })
})

describe('requests saved in Upstash before there was a retention period', () => {
  /** As the server kept them until now: no time to go on anything. */
  function legacy(fake: ReturnType<typeof upstashStandIn>, r: SavedRequest, lastChanged: number) {
    fake.strings.set(requestKey(r.id), JSON.stringify(r))
    fake.strings.set(revKey(r.id), '2')
    fake.zsets.set(INDEX_KEY, (fake.zsets.get(INDEX_KEY) ?? new Map<string, number>()).set(r.id, r.createdAt))
    fake.lists.set(auditKey(r.id), [JSON.stringify(line(r, r.createdAt, 'created')), JSON.stringify(line(r, lastChanged))])
  }

  it('the first sweep removes those last changed more than 90 days ago, and puts a time on all the rest', async () => {
    const clock = { at: T0 }
    const fake = upstashStandIn(realFetch, () => clock.at)
    const store = upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at })
    const stale = request(T0 - 200 * DAY)
    const worked = request(T0 - 200 * DAY) // started long ago, but changed last month
    const fresh = request(T0 - 3 * DAY)
    legacy(fake, stale, T0 - 120 * DAY)
    legacy(fake, worked, T0 - 30 * DAY)
    legacy(fake, fresh, T0 - 2 * DAY)

    expect(await store.sweep(true)).toBe(1)
    for (const key of [requestKey(stale.id), revKey(stale.id)]) expect(fake.strings.has(key)).toBe(false)
    expect(fake.lists.has(auditKey(stale.id))).toBe(false)
    expect([...fake.zsets.get(INDEX_KEY)!.keys()].sort()).toEqual([worked.id, fresh.id].sort())
    // The others go 90 days after their last history line: the request, its revision and its history.
    for (const key of [requestKey(worked.id), revKey(worked.id), auditKey(worked.id)]) expect(fake.expires.get(key)).toBe(T0 - 30 * DAY + 90 * DAY)
    for (const key of [requestKey(fresh.id), revKey(fresh.id), auditKey(fresh.id)]) expect(fake.expires.get(key)).toBe(T0 - 2 * DAY + 90 * DAY)
    expect(fake.strings.get(CLOCKED_KEY)).toBe('1')

    // From then on storage lets go of them by itself, whether or not anyone opens the console.
    clock.at = T0 + 61 * DAY
    expect(await store.get(worked.id)).toBeUndefined()
    expect((await store.get(fresh.id))?.id).toBe(fresh.id)
    clock.at = T0 + 89 * DAY
    expect(await store.get(fresh.id)).toBeUndefined()
    expect(await store.sweep(true)).toBe(2)
    expect(fake.zsets.has(INDEX_KEY)).toBe(false)
  })

  it('a period made shorter applies to what is already stored, at the next sweep', async () => {
    const clock = { at: T0 }
    const fake = upstashStandIn(realFetch, () => clock.at)
    const year = upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at, retentionDays: 365 })
    const old = request(T0)
    const newer = request(T0 + 40 * DAY)
    await year.put(old, line(old, T0, 'created'))
    clock.at = T0 + 40 * DAY
    await year.put(newer, line(newer, clock.at, 'created'))
    await year.sweep(true)

    // The bank now says 30 days.
    const month = upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at, retentionDays: 30 })
    clock.at = T0 + 75 * DAY
    expect(await month.sweep(true)).toBe(2)
    expect(await month.get(old.id)).toBeUndefined()
    expect(await month.get(newer.id)).toBeUndefined()
    expect(fake.zsets.has(INDEX_KEY)).toBe(false)
  })
})

describe('through the API', () => {
  const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' }
  async function serve(store: RequestStore) {
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store })
    const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    const address = server.address()
    return { server, base: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}` }
  }

  it.each(KINDS)('a request past its time is not listed, opened or given a history (%s)', async (_kind, make) => {
    const { store, clock, fake } = make()
    const api = await serve(store)
    try {
      const r = request(T0)
      expect((await realFetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: JSON.stringify({ request: r }) })).status).toBe(201)
      const listed = async () => ((await (await realFetch(`${api.base}/api/requests`, { headers: AJ })).json()) as { requests: { id: string }[] }).requests.map((x) => x.id)
      expect(await listed()).toEqual([r.id])

      clock.at = T0 + 90 * DAY + 1
      expect(await listed()).toEqual([])
      expect((await realFetch(`${api.base}/api/requests/${r.id}`, { headers: AJ })).status).toBe(404)
      expect((await realFetch(`${api.base}/api/requests/${r.id}/audit`, { headers: AJ })).status).toBe(404)
      // Its ID can be used again: nothing of the old request is in the way.
      expect((await realFetch(`${api.base}/api/requests`, { method: 'POST', headers: AJ, body: JSON.stringify({ request: { ...r, narrative: 'A new one' } }) })).status).toBe(201)
      if (fake) expect(JSON.parse(fake.strings.get(requestKey(r.id))!)).toMatchObject({ narrative: 'A new one', rev: 1 })
    } finally {
      api.server.close()
    }
  })
})
