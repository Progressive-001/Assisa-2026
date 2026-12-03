// A stand-in for Upstash's REST API, for tests: just the commands the server uses, kept in Maps.
// Nothing is sent anywhere. The four scripts the server runs there (requestStore.ts, requestWrites.ts)
// are done here in plain code, step for step: each runs alone, as a script does in Redis. (No Lua runner is
// available to the tests, so each mirror is kept in step by hand; tests/server/cleanScript.test.ts checks the
// script's text, and what it must do, against this mirror.)
//
// A key given a time to go (PEXPIREAT) is gone once the stand-in's clock (`now`) passes it, as in
// Redis: tests move the clock to see what a retention period really removes.
import { expect, vi } from 'vitest'
import { CLEAN_IF, PUT_IF, REMOVE_IF } from '../../server/requestStore.ts'
import { UNLOCK_IF } from '../../server/requestWrites.ts'

export const UPSTASH_URL = 'https://example.upstash.io'

export function upstashStandIn(realFetch: typeof fetch = globalThis.fetch, now: () => number = Date.now) {
  const strings = new Map<string, string>()
  const zsets = new Map<string, Map<string, number>>()
  const lists = new Map<string, string[]>()
  /** When each key goes (ms), for those given a time. */
  const expires = new Map<string, number>()
  const calls: { path: string; commands: string[][] }[] = []
  const has = (key: string) => strings.has(key) || zsets.has(key) || lists.has(key)
  const drop = (key: string) => {
    const had = has(key)
    strings.delete(key)
    zsets.delete(key)
    lists.delete(key)
    expires.delete(key)
    return had
  }
  /** What has run out of time is gone before anything else happens. */
  const expire = () => {
    for (const [key, at] of expires) if (at <= now()) drop(key)
  }
  /** A sorted set's members with their scores, lowest first (ties by name, as Redis orders them). */
  const sorted = (key: string) => [...(zsets.get(key) ?? new Map<string, number>()).entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  const bound = (raw: string) => ({ open: raw.startsWith('('), value: raw === '-inf' || raw === '(-inf' ? -Infinity : raw === '+inf' || raw === 'inf' || raw === '(+inf' ? Infinity : Number(raw.replace(/^\(/, '')) })
  const run = ([cmd, key, ...args]: string[]): unknown => {
    switch (cmd) {
      case 'SET': {
        // SET key value NX EX seconds: only if there is none (the time limit isn't acted out here).
        if (args.includes('NX') && strings.has(key)) return null
        strings.set(key, args[0])
        // KEEPTTL keeps the key's own time to go; a plain SET clears it, as in Redis.
        if (!args.includes('KEEPTTL')) expires.delete(key)
        return 'OK'
      }
      case 'GET':
        return strings.get(key) ?? null
      case 'MGET':
        return [key, ...args].map((k) => strings.get(k) ?? null)
      case 'EXISTS':
        return has(key) ? 1 : 0
      case 'DEL':
        return [key, ...args].filter(drop).length
      case 'PEXPIREAT': {
        if (!has(key)) return 0
        expires.set(key, Number(args[0]))
        return 1
      }
      case 'PTTL':
        return !has(key) ? -2 : expires.has(key) ? Math.max(0, expires.get(key)! - now()) : -1
      case 'ZADD':
        zsets.set(key, (zsets.get(key) ?? new Map()).set(args[1], Number(args[0])))
        return 1
      case 'ZREM': {
        const removed = args.filter((member) => zsets.get(key)?.delete(member)).length
        if (zsets.get(key)?.size === 0) zsets.delete(key)
        return removed
      }
      case 'ZCARD':
        return zsets.get(key)?.size ?? 0
      case 'ZRANGE': {
        const [first, second, ...flags] = args
        const reversed = flags.includes('REV')
        let found = sorted(key)
        if (flags.includes('BYSCORE')) {
          // With REV the higher end comes first: ZRANGE key max min BYSCORE REV.
          const [min, max] = reversed ? [bound(second), bound(first)] : [bound(first), bound(second)]
          found = found.filter(([, score]) => (min.open ? score > min.value : score >= min.value) && (max.open ? score < max.value : score <= max.value))
          if (reversed) found.reverse()
          const limit = flags.indexOf('LIMIT')
          if (limit >= 0) found = found.slice(Number(flags[limit + 1]), Number(flags[limit + 1]) + Number(flags[limit + 2]))
        } else {
          if (reversed) found.reverse()
          found = found.slice(Number(first), Number(second) + 1)
        }
        return flags.includes('WITHSCORES') ? found.flatMap(([member, score]) => [member, String(score)]) : found.map(([member]) => member)
      }
      case 'SADD': {
        const set = zsets.get(key) ?? new Map<string, number>()
        for (const member of args) set.set(member, 0)
        zsets.set(key, set)
        return args.length
      }
      case 'SMEMBERS':
        return [...(zsets.get(key) ?? new Map<string, number>()).keys()]
      case 'RPUSH':
        lists.set(key, [...(lists.get(key) ?? []), ...args])
        return lists.get(key)!.length
      case 'LRANGE': {
        const list = lists.get(key) ?? []
        const at = (i: number) => (i < 0 ? Math.max(0, list.length + i) : i)
        return list.slice(at(Number(args[0])), at(Number(args[1])) + 1)
      }
      case 'EVAL': {
        const script = key
        const count = Number(args[0])
        const keys = args.slice(1, 1 + count)
        const argv = args.slice(1 + count)
        if (script === PUT_IF) {
          const [request, rev, index, history, branch, branches] = keys
          const [expected, body, nextRev, startedAt, id, entry, goes, branchName] = argv
          if (expected === 'new' ? strings.has(request) : !strings.has(request) || (strings.get(rev) ?? '0') !== expected) return 0
          run(['SET', request, body])
          run(['SET', rev, nextRev])
          run(['ZADD', index, startedAt, id])
          if (branch) run(['ZADD', branch, startedAt, id])
          if (branches) run(['SADD', branches, branchName])
          run(['RPUSH', history, entry])
          for (const k of [request, rev, history]) run(['PEXPIREAT', k, goes])
          return 1
        }
        if (script === REMOVE_IF) {
          const [request, rev, index, history, branch] = keys
          const [expected, id, entry, goes] = argv
          if (!strings.has(request) || (strings.get(rev) ?? '0') !== expected) return 0
          run(['DEL', request, rev])
          run(['ZREM', index, id])
          if (branch) run(['ZREM', branch, id])
          run(['RPUSH', history, entry])
          run(['PEXPIREAT', history, goes])
          return 1
        }
        if (script === CLEAN_IF) {
          // A cleaned request is written back with the time it had left (SET ... KEEPTTL).
          if (strings.get(keys[0]) !== argv[0]) return 0
          run(['SET', keys[0], argv[1], 'KEEPTTL'])
          return 1
        }
        if (script === UNLOCK_IF) return strings.get(keys[0]) === argv[0] ? run(['DEL', keys[0]]) : 0
        throw new Error('stand-in Upstash: a script it doesn’t know')
      }
      default:
        throw new Error(`stand-in Upstash: no ${cmd}`)
    }
  }
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
    if (!u.startsWith(UPSTASH_URL)) return realFetch(url, init)
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer t')
    const commands = JSON.parse(String(init?.body)) as string[][]
    calls.push({ path: new URL(u).pathname, commands })
    expire()
    return new Response(JSON.stringify(commands.map((c) => ({ result: run(c) }))))
  })
  return { strings, zsets, lists, expires, calls }
}
