// Records saved before the conversation rule (server/conversation.ts) are cleaned on the list path in small
// chunks, with any failure logged (never a record's content), and by the hourly sweep too, so records nobody
// opens are cleaned as well. Cleaning never changes when a record expires (CLEAN_IF: SET ... KEEPTTL).
// Upstash is played by a stand-in whose clock the tests move: nothing is sent anywhere. All details are synthetic.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLEAN_CHUNK, CLEAN_IF, CLEANED_KEY, INDEX_KEY, requestKey, upstashRequestStore, type SavedRequest } from '../../server/requestStore.ts'
import { upstashStandIn, UPSTASH_URL } from './upstashStandIn.ts'

const realFetch = globalThis.fetch
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const DAY = 24 * 60 * 60_000
const T0 = Date.parse('2026-11-01T09:00:00Z')
const SAID = 'My name is Adaeze Synthetic-Okafor and 45,250 naira left my account'
const PRIVATE = /My name is|45,250 naira/

function old(i: number, at = T0): SavedRequest {
  return {
    id: `AR-OLD${String(i).padStart(4, '0')}`, branch: 'Ikoyi Branch', createdAt: at + i, status: 'draft', rev: 1,
    chat: [{ id: 1, from: 'customer', text: SAID, at }], narrative: SAID,
    values: { amount: { value: '45250', source: 'customer', at, heard: SAID } }, audit: [],
  } as unknown as SavedRequest
}

async function setup(count: number) {
  const clock = { at: T0 }
  const fake = upstashStandIn(realFetch, () => clock.at)
  const store = upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at })
  const records = Array.from({ length: count }, (_, i) => old(i))
  for (const r of records) await store.put(r, { at: T0, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
  fake.calls.length = 0
  return { clock, fake, store, records }
}
const dirty = (fake: ReturnType<typeof upstashStandIn>) => [...fake.strings].filter(([k, v]) => k.startsWith('assisa:requests:') && /AR-OLD/.test(k) && PRIVATE.test(v)).length
const fixCalls = (fake: ReturnType<typeof upstashStandIn>) => fake.calls.filter((c) => c.commands.some((x) => x[0] === 'EVAL'))

describe('cleaning on the list path', () => {
  it('sends the fixes in small chunks, not all at once', async () => {
    const { fake, store } = await setup(45)
    expect(dirty(fake)).toBe(45)
    const page = await store.list({ limit: 45 })
    expect(page.requests).toHaveLength(45)
    expect(JSON.stringify(page.requests)).not.toMatch(PRIVATE)
    expect(fixCalls(fake).map((c) => c.commands.length)).toEqual([CLEAN_CHUNK, CLEAN_CHUNK, 45 - 2 * CLEAN_CHUNK])
    expect(CLEAN_CHUNK).toBe(20)
    expect(dirty(fake)).toBe(0)
  })

  it('a chunk that fails is logged without any content, the others still go, and the list is still answered', async () => {
    const { fake, store } = await setup(45)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let seen = 0
    const standIn = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body ?? '[]')) as string[][]
      if (commands[0]?.[0] === 'EVAL' && (seen += 1) === 2) return new Response('{"error":"nope"}', { status: 500 })
      return standIn(url, init)
    })
    const page = await store.list({ limit: 45 })
    // Every record is returned, cleaned, whether or not its write-back went.
    expect(page.requests).toHaveLength(45)
    expect(JSON.stringify(page.requests)).not.toMatch(PRIVATE)
    expect(dirty(fake)).toBe(CLEAN_CHUNK) // the failed chunk is still as it was
    expect(warn).toHaveBeenCalledTimes(1)
    const said = String(warn.mock.calls[0].join(' '))
    expect(said).toContain('20 saved requests')
    expect(said).toContain('Upstash status 500')
    expect(said).not.toMatch(PRIVATE)
    expect(said).not.toContain('AR-OLD')
  })
})

describe('the sweep cleans the records nobody reads', () => {
  it('cleans every record, keeps each one’s expiry, and marks the job done', async () => {
    const { clock, fake, store, records } = await setup(45)
    const goes = new Map(records.map((r) => [r.id, fake.expires.get(requestKey(r.id))]))
    expect([...goes.values()].every((t) => t === T0 + 90 * DAY)).toBe(true)
    clock.at = T0 + 30 * DAY
    await store.sweep(true)
    expect(dirty(fake)).toBe(0)
    for (const r of records) expect(fake.expires.get(requestKey(r.id)), r.id).toBe(goes.get(r.id))
    expect(fake.strings.get(CLEANED_KEY)).toBe('1')
    // After that a sweep does not read the records again.
    fake.calls.length = 0
    await store.sweep(true)
    expect(fake.calls.some((c) => c.commands.some((x) => x[0] === 'MGET'))).toBe(false)
  })

  it('a failure is logged and the job is not marked done, so the next sweep tries again', async () => {
    const { fake, store } = await setup(25)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const standIn = globalThis.fetch
    let fail = true
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body ?? '[]')) as string[][]
      if (fail && commands[0]?.[0] === 'EVAL') return new Response('{"error":"nope"}', { status: 500 })
      return standIn(url, init)
    })
    await store.sweep(true)
    expect(warn).toHaveBeenCalled()
    expect(fake.strings.has(CLEANED_KEY)).toBe(false)
    expect(dirty(fake)).toBeGreaterThan(0)
    fail = false
    await store.sweep(true)
    expect(dirty(fake)).toBe(0)
    expect(fake.strings.get(CLEANED_KEY)).toBe('1')
  })
})

describe('the sweep pages by score, so no record is skipped', () => {
  /** Between the sweep's first page and its second, `gone` records of the first page are removed from the store (as
   *  another copy of the server, or the end of their time, would): an offset would then slide past that many records. */
  const removeAfterFirstPage = (fake: ReturnType<typeof upstashStandIn>, gone: string[]) => {
    const standIn = globalThis.fetch
    let pages = 0
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const commands = JSON.parse(String(init?.body ?? '[]')) as string[][]
      if (commands[0]?.[0] === 'ZRANGE' && commands[0][1] === INDEX_KEY && commands[0].includes('BYSCORE') && (pages += 1) === 2) {
        const keys = gone.flatMap((id) => [['DEL', requestKey(id)], ['ZREM', INDEX_KEY, id]])
        await standIn(url, { ...init, body: JSON.stringify(keys) })
      }
      return standIn(url, init)
    })
    return fake
  }

  it('a record removed while the sweep runs does not make it skip the next ones', async () => {
    const { fake, store, records } = await setup(450)
    removeAfterFirstPage(fake, records.slice(0, 60).map((r) => r.id))
    await store.sweep(true)
    expect(dirty(fake)).toBe(0)
    expect(fake.strings.get(CLEANED_KEY)).toBe('1')
  })

  it('records that share one start time (more than a page of them) are all reached', async () => {
    const clock = { at: T0 }
    const fake = upstashStandIn(realFetch, () => clock.at)
    const store = upstashRequestStore(`${UPSTASH_URL}/`, 't', { now: () => clock.at })
    for (let i = 0; i < 450; i += 1) {
      const r = { ...old(i), createdAt: T0 }
      await store.put(r, { at: T0, requestId: r.id, branch: r.branch, actor: { id: 'aj', name: 'A. Johnson' }, action: 'created' })
    }
    expect(dirty(fake)).toBe(450)
    await store.sweep(true)
    expect(dirty(fake)).toBe(0)
    expect(fake.strings.get(CLEANED_KEY)).toBe('1')
  })
})

describe('CLEAN_IF', () => {
  // No Lua runner is available to the tests (and none may be installed for this), so the script's text is
  // checked here, and the stand-in's mirror of it (tests/server/upstashStandIn.ts) is checked for what it must do.
  it('compares first, then writes with KEEPTTL, and never reads a time and puts it back', () => {
    const lines = CLEAN_IF.trim().split('\n').map((l) => l.trim())
    expect(lines[0]).toBe("if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end")
    expect(lines[1]).toBe("redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')")
    expect(lines[2]).toBe('return 1')
    expect(lines).toHaveLength(3)
    expect(CLEAN_IF.replace('KEEPTTL', '')).not.toMatch(/TTL|EXPIRE/)
  })

  it('the mirror: written only if unchanged, and the key’s own expiry (or none) stays exactly as it was', async () => {
    const clock = { at: T0 }
    const fake = upstashStandIn(realFetch, () => clock.at)
    const call = async (commands: string[][]) => ((await (await fetch(`${UPSTASH_URL}/pipeline`, { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(commands) })).json()) as { result: unknown }[]).map((r) => r.result)
    await call([['SET', 'k-timed', 'old'], ['PEXPIREAT', 'k-timed', String(T0 + 5000)], ['SET', 'k-untimed', 'old']])
    // Changed since it was read: nothing is written.
    expect(await call([['EVAL', CLEAN_IF, '1', 'k-timed', 'stale', 'new']])).toEqual([0])
    expect(fake.strings.get('k-timed')).toBe('old')
    // Unchanged: written, and the time to go is the very same.
    expect(await call([['EVAL', CLEAN_IF, '1', 'k-timed', 'old', 'new']])).toEqual([1])
    expect(fake.strings.get('k-timed')).toBe('new')
    expect(fake.expires.get('k-timed')).toBe(T0 + 5000)
    // Within a millisecond of going (a time left of 0 is not "no expiry"): still going at the same moment.
    clock.at = T0 + 5000 - 1
    expect(await call([['EVAL', CLEAN_IF, '1', 'k-timed', 'new', 'newer']])).toEqual([1])
    expect(fake.expires.get('k-timed')).toBe(T0 + 5000)
    // No expiry stays none.
    expect(await call([['EVAL', CLEAN_IF, '1', 'k-untimed', 'old', 'new']])).toEqual([1])
    expect(fake.expires.has('k-untimed')).toBe(false)
  })
})
