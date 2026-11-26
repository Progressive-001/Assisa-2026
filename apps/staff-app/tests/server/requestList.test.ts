// A branch's list is its own, a page at a time (server/requestStore.ts, server/requests.ts). It used
// to be the newest 500 requests of EVERY branch, filtered after: a busy branch pushed another's
// requests out of reach. Now each branch sees all of its own, newest first, and older ones come
// page by page, none twice and none passed over. Upstash is played by a stand-in. Synthetic data.
import { createServer, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiHandler, keysFromEnv } from '../../server/voiceProxy.ts'
import { auditKey, BRANCHED_KEY, branchKey, INDEX_KEY, memoryRequestStore, requestKey, revKey, upstashRequestStore, type AuditEntry, type RequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { PAGE } from '../../server/requests.ts'
import { update } from '../../server/requestWrites.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
afterEach(() => vi.unstubAllGlobals())

const DAY = 24 * 60 * 60_000
const T0 = Date.parse('2026-11-10T09:00:00Z')
let n = 0
function request(branch: string, at: number, over: Record<string, unknown> = {}): SavedRequest {
  n += 1
  return {
    id: `AR-L${String(n).padStart(5, '0')}`,
    workflowId: 'txn-complaint',
    branch,
    staffName: 'A. Johnson',
    createdAt: at,
    status: 'draft',
    phase: 'story',
    asking: null,
    chat: [],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 1,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: `list-${n}`,
    audit: [],
    ...over,
  }
}
const line = (r: SavedRequest, action: AuditEntry['action'] = 'created'): AuditEntry => ({ at: r.createdAt, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action })

type Made = { store: RequestStore; clock: { at: number }; fake?: ReturnType<typeof upstashStandIn> }
const KINDS: [string, () => Made][] = [
  [
    'in memory',
    () => {
      const clock = { at: T0 + DAY }
      return { store: memoryRequestStore([], { now: () => clock.at }), clock }
    },
  ],
  [
    'in Upstash',
    () => {
      const clock = { at: T0 + DAY }
      const fake = upstashStandIn(realFetch, () => clock.at)
      return { store: upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at }), clock, fake }
    },
  ],
]

/** Every page of a list, one after another, as the console asks for them. */
async function pages(store: RequestStore, branch: string | undefined, limit: number) {
  const out: string[][] = []
  let from: string | undefined
  for (let i = 0; i < 100; i++) {
    const page = await store.list({ ...(branch === undefined ? {} : { branch }), limit, ...(from ? { from } : {}) })
    out.push(page.requests.map((r) => r.id))
    if (!page.next) return out
    from = page.next
  }
  throw new Error('the pages never ended')
}

describe.each(KINDS)('a branch’s list, kept %s', (_kind, make) => {
  it('holds all of its own requests, however many newer ones other branches have', async () => {
    const { store } = make()
    const ikoyi = [request('Ikoyi Branch', T0 + 1), request('Ikoyi Branch', T0 + 2), request('Ikoyi Branch', T0 + 3)]
    for (const r of ikoyi) await store.put(r, line(r))
    // A busy branch: more newer requests than the old list ever read (500).
    for (let i = 0; i < 520; i++) {
      const r = request('Yaba Branch', T0 + 1000 + i)
      await store.put(r, line(r))
    }
    const mine = await store.list({ branch: 'Ikoyi Branch', limit: 500 })
    expect(mine.requests.map((r) => r.id)).toEqual(ikoyi.map((r) => r.id).reverse())
    expect(mine.next).toBeUndefined()
    // Every branch's, for a manager: the newest first, and the rest a page on.
    const all = await pages(store, undefined, 500)
    expect(all.map((p) => p.length)).toEqual([500, 23])
    expect(all[1].slice(-3)).toEqual(ikoyi.map((r) => r.id).reverse())
  })

  it('comes a page at a time, newest first: every request once, none passed over', async () => {
    const { store } = make()
    const mine: SavedRequest[] = []
    for (let i = 0; i < 11; i++) {
      // Three of them started at the very same moment (a page may end between them).
      const r = request('Ikoyi Branch', T0 + (i >= 4 && i <= 6 ? 500 : i * 100))
      mine.push(r)
      await store.put(r, line(r))
      const other = request('Yaba Branch', T0 + i * 100 + 50)
      await store.put(other, line(other))
    }
    for (const size of [1, 2, 3, 4, 5, 11, 50]) {
      const got = await pages(store, 'Ikoyi Branch', size)
      const flat = got.flat()
      expect(new Set(flat).size).toBe(flat.length)
      expect([...flat].sort()).toEqual(mine.map((r) => r.id).sort())
      for (const page of got.slice(0, -1)) expect(page).toHaveLength(size)
      // Newest first throughout.
      const started = flat.map((id) => mine.find((r) => r.id === id)!.createdAt)
      expect(started).toEqual([...started].sort((a, b) => b - a))
    }
    expect((await store.list({ branch: 'Lekki Branch', limit: 10 })).requests).toEqual([])
  })

  it('a request started while someone pages through is never shown twice', async () => {
    const { store } = make()
    const old = [request('Ikoyi Branch', T0 + 1), request('Ikoyi Branch', T0 + 2), request('Ikoyi Branch', T0 + 3), request('Ikoyi Branch', T0 + 4)]
    for (const r of old) await store.put(r, line(r))
    const first = await store.list({ branch: 'Ikoyi Branch', limit: 2 })
    expect(first.requests.map((r) => r.id)).toEqual([old[3].id, old[2].id])
    const arrived = request('Ikoyi Branch', T0 + 9)
    await store.put(arrived, line(arrived))
    const second = await store.list({ branch: 'Ikoyi Branch', limit: 2, from: first.next })
    expect(second.requests.map((r) => r.id)).toEqual([old[1].id, old[0].id])
    expect(second.next).toBeUndefined()
  })

  it('a request discarded, or past its time, leaves its branch’s list', async () => {
    const { store, clock, fake } = make()
    const kept = request('Ikoyi Branch', T0 + 3)
    const dropped = request('Ikoyi Branch', T0 + 2)
    const aged = request('Ikoyi Branch', T0 + 1)
    clock.at = T0 - 80 * DAY
    await store.put({ ...aged, createdAt: clock.at }, { ...line(aged), at: clock.at })
    clock.at = T0 + DAY
    await store.put(kept, line(kept))
    // Saved and discarded the way the API does it (requestWrites.ts).
    await update(store, dropped.id, () => ({ write: dropped, entry: line(dropped), done: () => true }))
    expect(await update(store, dropped.id, () => ({ remove: true, entry: line(dropped, 'discarded'), done: () => true }))).toBe(true)
    expect(await store.get(dropped.id)).toBeUndefined()
    expect((await pages(store, 'Ikoyi Branch', 2)).flat().sort()).toEqual([kept.id, aged.id].sort())

    // Ten days on, the old one's 90 days are up: gone from the list at once, and from the index at the sweep.
    clock.at = T0 + 11 * DAY
    expect((await pages(store, 'Ikoyi Branch', 1)).flat()).toEqual([kept.id])
    expect((await pages(store, undefined, 1)).flat()).toEqual([kept.id])
    await store.sweep(true)
    if (fake) {
      expect([...fake.zsets.get(branchKey('Ikoyi Branch'))!.keys()]).toEqual([kept.id])
      expect([...fake.zsets.get(INDEX_KEY)!.keys()]).toEqual([kept.id])
    }
  })
})

describe('requests saved in Upstash before each branch had its own list', () => {
  it('are put into their branch’s list the first time a list is read, once', async () => {
    const fake = upstashStandIn(realFetch)
    const old = [request('Ikoyi Branch', T0 + 1), request('Yaba Branch', T0 + 2), request('Ikoyi Branch', T0 + 3)]
    // As the server kept them until now: the one index of every branch's requests.
    for (const r of old) {
      fake.strings.set(requestKey(r.id), JSON.stringify(r))
      fake.strings.set(revKey(r.id), '1')
      fake.zsets.set(INDEX_KEY, (fake.zsets.get(INDEX_KEY) ?? new Map<string, number>()).set(r.id, r.createdAt))
      fake.lists.set(auditKey(r.id), [JSON.stringify(line(r))])
    }
    const store = upstashRequestStore(`${UPSTASH_URL}/`, 't')
    expect((await store.list({ branch: 'Ikoyi Branch', limit: 10 })).requests.map((r) => r.id)).toEqual([old[2].id, old[0].id])
    expect((await store.list({ branch: 'Yaba Branch', limit: 10 })).requests.map((r) => r.id)).toEqual([old[1].id])
    expect(fake.strings.get(BRANCHED_KEY)).toBe('1')
    // Another copy of the server sees the mark and doesn't do it again.
    const before = fake.calls.length
    await upstashRequestStore(`${UPSTASH_URL}/`, 't').list({ branch: 'Yaba Branch', limit: 10 })
    expect(fake.calls.slice(before).flatMap((c) => c.commands.map((x) => x[0]))).toEqual(['GET', 'ZRANGE', 'MGET'])
  })
})

describe('GET /api/requests', () => {
  const AJ = { 'X-Assisa-Staff-Id': 'aj', 'Content-Type': 'application/json' } // staff, Ikoyi Branch
  const TB = { 'X-Assisa-Staff-Id': 'tb', 'Content-Type': 'application/json' } // staff, Yaba Branch
  const FO = { 'X-Assisa-Staff-Id': 'fo', 'Content-Type': 'application/json' } // a manager
  type Listed = { requests: { id: string; branch: string }[]; storage: string; next?: string }

  async function serve(store: RequestStore) {
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), requestStore: store })
    const server: Server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    await new Promise<void>((done) => server.listen(0, done))
    const address = server.address()
    const base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    const list = async (headers: Record<string, string>, query = '') => {
      const res = await realFetch(`${base}/api/requests${query}`, { headers })
      return { status: res.status, body: (await res.json()) as Listed }
    }
    return { server, list }
  }

  it.each(KINDS)('a branch sees its own requests even behind 500 newer ones of another branch (%s)', async (_kind, make) => {
    const { store } = make()
    const mine = [request('Ikoyi Branch', T0 + 1), request('Ikoyi Branch', T0 + 2)]
    for (const r of mine) await store.put(r, line(r))
    for (let i = 0; i < 510; i++) {
      const r = request('Yaba Branch', T0 + 1000 + i)
      await store.put(r, line(r))
    }
    const api = await serve(store)
    try {
      const got = await api.list(AJ)
      expect(got.status).toBe(200)
      expect(got.body.requests.map((r) => r.id)).toEqual([mine[1].id, mine[0].id])
      expect(got.body.next).toBeUndefined()

      // The busy branch: a page (200), then the rest on request, all its own.
      const first = await api.list(TB)
      expect(first.body.requests).toHaveLength(PAGE)
      expect(first.body.requests.every((r) => r.branch === 'Yaba Branch')).toBe(true)
      const seen = new Set(first.body.requests.map((r) => r.id))
      let next = first.body.next
      for (let i = 0; next && i < 10; i++) {
        const more = await api.list(TB, `?from=${encodeURIComponent(next)}`)
        for (const r of more.body.requests) {
          expect(seen.has(r.id)).toBe(false)
          seen.add(r.id)
        }
        next = more.body.next
      }
      expect(seen.size).toBe(510)

      // A manager: every branch's, a page at a time.
      const every = await api.list(FO, '?limit=500')
      expect(every.body.requests).toHaveLength(500)
      const rest = await api.list(FO, `?limit=500&from=${encodeURIComponent(every.body.next!)}`)
      expect(rest.body.requests).toHaveLength(12)
      expect(rest.body.requests.slice(-2).map((r) => r.id)).toEqual([mine[1].id, mine[0].id])
      expect(rest.body.next).toBeUndefined()
    } finally {
      api.server.close()
    }
  })

  it('a page as small or large as asked, up to 500; anything else is refused', async () => {
    const { store } = KINDS[0][1]()
    for (let i = 0; i < 5; i++) {
      const r = request('Ikoyi Branch', T0 + i)
      await store.put(r, line(r))
    }
    const api = await serve(store)
    try {
      const two = await api.list(AJ, '?limit=2')
      expect(two.body.requests).toHaveLength(2)
      expect(two.body.next).toBeDefined()
      expect((await api.list(AJ, '?limit=9999')).body.requests).toHaveLength(5)
      for (const bad of ['?limit=0', '?limit=-1', '?limit=two', '?limit=1.5', '?from=yesterday', '?from=12', `?from=${encodeURIComponent('1-1; DROP')}`]) expect((await api.list(AJ, bad)).status).toBe(400)
    } finally {
      api.server.close()
    }
  })
})
