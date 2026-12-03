// The limits' counts survive restarts when Upstash is connected, and fall back to memory when it
// isn't. Upstash is never called here: fetch is replaced with a stand-in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countersFromEnv, memoryCounters, upstashCounters } from '../../server/counters.ts'

afterEach(() => vi.unstubAllGlobals())

describe('counts in memory', () => {
  it('count up, and start again once their time runs out', async () => {
    let t = 0
    const c = memoryCounters(() => t)
    expect(await c.add('k', 60)).toBe(1)
    expect(await c.add('k', 60)).toBe(2)
    t = 61_000
    expect(await c.add('k', 60)).toBe(1)
  })
})

describe('listing counts by their name', () => {
  it('memory lists the keys that start with a prefix and have not run out', async () => {
    let t = 0
    const c = memoryCounters(() => t)
    await c.add('a:1', 60)
    await c.add('a:2', 600)
    await c.add('b:1', 600)
    expect((await c.keys('a:')).sort()).toEqual(['a:1', 'a:2'])
    t = 61_000
    expect(await c.keys('a:')).toEqual(['a:2'])
  })

  it('Upstash is scanned until it says it is done, and falls back to memory when it is down', async () => {
    const bodies: unknown[] = []
    const pages = [{ result: ['17', ['a:1', 'a:2']] }, { result: ['0', ['a:2', 'a:3']] }]
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)))
      return new Response(JSON.stringify([pages[bodies.length - 1]]))
    })
    const c = upstashCounters('https://example.upstash.io', 't')
    expect(await c.keys('a:')).toEqual(['a:1', 'a:2', 'a:3'])
    expect(bodies).toEqual([[['SCAN', '0', 'MATCH', 'a:*', 'COUNT', '500']], [['SCAN', '17', 'MATCH', 'a:*', 'COUNT', '500']]])
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }))
    expect(await c.keys('a:')).toEqual([])
  })
})

describe('counts in Upstash', () => {
  it('one request per count: add one, and set it to expire', async () => {
    const calls: { url: string; body: unknown; auth: string }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) })
      return new Response(JSON.stringify([{ result: 7 }, { result: 1 }]))
    })
    const c = upstashCounters('https://example.upstash.io/', 'token-1')
    expect(c.kind).toBe('shared')
    expect(await c.add('assisa:k', 3600)).toBe(7)
    expect(calls).toEqual([{ url: 'https://example.upstash.io/pipeline', body: [['INCR', 'assisa:k'], ['EXPIRE', 'assisa:k', '3600', 'NX'], ['EXPIRE', 'assisa:k', '3600', 'LT']], auth: 'Bearer token-1' }])
  })

  it('when Upstash can’t be reached, counting carries on in memory', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }))
    const c = upstashCounters('https://example.upstash.io', 't')
    expect(await c.add('k', 60)).toBe(1)
    expect(await c.add('k', 60)).toBe(2)
  })

  it('the "sure" calls (a lockout, a sign-out) throw instead of counting in memory when Upstash can’t be reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }))
    const c = upstashCounters('https://example.upstash.io', 't')
    await expect(c.addSure('k', 60)).rejects.toThrow('503')
    await expect(c.readSure(['k'])).rejects.toThrow('503')
    // Nothing was counted in memory behind the caller's back: the ordinary read sees none of it.
    expect(await c.read(['k'])).toEqual([0])
    // And they are the same counts when it is there.
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => new Response(JSON.stringify(String(init.body).includes('MGET') ? [{ result: ['4'] }] : [{ result: 4 }, { result: 1 }, { result: 0 }])))
    expect(await c.addSure('k', 60)).toBe(4)
    expect(await c.readSure(['k'])).toEqual([4])
  })

  it('in memory the "sure" calls are the ordinary ones: there is nowhere to fall back from', async () => {
    const c = memoryCounters()
    expect(await c.addSure('k', 60)).toBe(1)
    expect(await c.readSure(['k'])).toEqual([1])
  })

  it('reads many counts in one request (0 for any not counted yet)', async () => {
    const calls: unknown[] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)))
      return new Response(JSON.stringify([{ result: ['3', null, '12'] }]))
    })
    const c = upstashCounters('https://example.upstash.io', 't')
    expect(await c.read(['a', 'b', 'c'])).toEqual([3, 0, 12])
    expect(calls).toEqual([[['MGET', 'a', 'b', 'c']]])
  })

  it('is used when either pair of settings is there', () => {
    expect(countersFromEnv({}).kind).toBe('memory')
    expect(countersFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }).kind).toBe('shared')
    expect(countersFromEnv({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }).kind).toBe('shared')
    expect(countersFromEnv({ KV_REST_API_URL: 'https://x' }).kind).toBe('memory')
  })
})
