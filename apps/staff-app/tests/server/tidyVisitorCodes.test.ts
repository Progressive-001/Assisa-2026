// The one-off tidy-up: old (unkeyed) visitor codes go, new ones and every count stay.
import { describe, expect, it } from 'vitest'
import { tidyVisitorCodes, type Redis } from '../../server/tidyVisitorCodes.ts'

/** A small Redis in memory: keys with a time to live, enough for SCAN, DEL and EXPIRE … LT. */
function fakeRedis(start: Record<string, number>) {
  const ttl = new Map(Object.entries(start))
  const glob = (p: string) => new RegExp(`^${p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`)
  const redis: Redis = async (commands) =>
    commands.map(([cmd, ...a]) => {
      if (cmd === 'SCAN') {
        // Two pages, to check the cursor is followed.
        const all = [...ttl.keys()].filter((k) => glob(a[2]).test(k))
        const half = Math.ceil(all.length / 2)
        return a[0] === '0' ? ['7', all.slice(0, half)] : ['0', all.slice(half)]
      }
      if (cmd === 'DEL') return a.filter((k) => ttl.delete(k)).length
      if (cmd === 'EXPIRE') {
        const [k, s, mode] = a
        if (!ttl.has(k) || (mode === 'LT' && Number(s) >= ttl.get(k)!)) return 0
        ttl.set(k, Number(s))
        return 1
      }
      throw new Error(`unexpected ${cmd}`)
    })
  return { redis, ttl }
}

const YEAR = 365 * 24 * 60 * 60
const keys = () => ({
  'assisa:demo:person:0123456789abcdef': 10 * YEAR, // old, unkeyed
  'assisa:demo-local:person:fedcba9876543210': YEAR,
  'assisa:demo:visitor:00112233aabbccdd': YEAR, // new, keyed: stays
  'assisa:demo:person-day:2026-11-07:0123456789abcdef': 2 * 24 * 3600, // a daily one: left to expire
  'assisa:demo:all:people': 10 * YEAR,
  'assisa:demo:all:hello': 2 * YEAR, // already shorter: never raised
  'assisa:demo:day:2026-11-07:hello': 400 * 24 * 3600,
})

describe('tidying the old visitor codes', () => {
  it('without --apply, only counts', async () => {
    const { redis, ttl } = fakeRedis(keys())
    expect(await tidyVisitorCodes(redis, false)).toEqual({ oldCodes: 2, totals: 2 })
    expect(Object.fromEntries(ttl)).toEqual(keys())
  })

  it('with --apply, removes the old codes and brings 10-year totals down to 3 years', async () => {
    const { redis, ttl } = fakeRedis(keys())
    await tidyVisitorCodes(redis, true)
    expect([...ttl.keys()].filter((k) => k.includes(':person:'))).toEqual([])
    expect(ttl.get('assisa:demo:visitor:00112233aabbccdd')).toBe(YEAR)
    expect(ttl.get('assisa:demo:person-day:2026-11-07:0123456789abcdef')).toBe(2 * 24 * 3600)
    expect(ttl.get('assisa:demo:all:people')).toBe(3 * YEAR)
    expect(ttl.get('assisa:demo:all:hello')).toBe(2 * YEAR)
    expect(ttl.get('assisa:demo:day:2026-11-07:hello')).toBe(400 * 24 * 3600)
  })
})
