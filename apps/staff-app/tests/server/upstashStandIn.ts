// A stand-in for Upstash's REST API, for tests: just the commands the server uses, kept in Maps.
// Nothing is sent anywhere. The three scripts the server runs there (requestStore.ts, requestWrites.ts)
// are done here in plain code, step for step: each runs alone, as a script does in Redis.
import { expect, vi } from 'vitest'
import { PUT_IF, REMOVE_IF } from '../../server/requestStore.ts'
import { UNLOCK_IF } from '../../server/requestWrites.ts'

export const UPSTASH_URL = 'https://example.upstash.io'

export function upstashStandIn(realFetch: typeof fetch = globalThis.fetch) {
  const strings = new Map<string, string>()
  const zsets = new Map<string, Map<string, number>>()
  const lists = new Map<string, string[]>()
  const calls: { path: string; commands: string[][] }[] = []
  const run = ([cmd, key, ...args]: string[]): unknown => {
    switch (cmd) {
      case 'SET': {
        // SET key value NX EX seconds: only if there is none (the time limit isn't acted out here).
        if (args.includes('NX') && strings.has(key)) return null
        strings.set(key, args[0])
        return 'OK'
      }
      case 'GET':
        return strings.get(key) ?? null
      case 'MGET':
        return [key, ...args].map((k) => strings.get(k) ?? null)
      case 'EXISTS':
        return strings.has(key) ? 1 : 0
      case 'DEL':
        return strings.delete(key) ? 1 : 0
      case 'ZADD':
        zsets.set(key, (zsets.get(key) ?? new Map()).set(args[1], Number(args[0])))
        return 1
      case 'ZREM':
        return zsets.get(key)?.delete(args[0]) ? 1 : 0
      case 'ZRANGE': {
        const sorted = [...(zsets.get(key) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m)
        return sorted.slice(Number(args[0]), Number(args[1]) + 1)
      }
      case 'RPUSH':
        lists.set(key, [...(lists.get(key) ?? []), ...args])
        return lists.get(key)!.length
      case 'LRANGE':
        return (lists.get(key) ?? []).slice(Number(args[0]), Number(args[1]) + 1)
      case 'EVAL': {
        const script = key
        const count = Number(args[0])
        const keys = args.slice(1, 1 + count)
        const argv = args.slice(1 + count)
        if (script === PUT_IF) {
          const [request, rev, index, history] = keys
          const [expected, body, nextRev, startedAt, id, entry] = argv
          if (expected === 'new' ? strings.has(request) : !strings.has(request) || (strings.get(rev) ?? '0') !== expected) return 0
          strings.set(request, body)
          strings.set(rev, nextRev)
          run(['ZADD', index, startedAt, id])
          run(['RPUSH', history, entry])
          return 1
        }
        if (script === REMOVE_IF) {
          const [request, rev, index, history] = keys
          const [expected, id, entry] = argv
          if (!strings.has(request) || (strings.get(rev) ?? '0') !== expected) return 0
          strings.delete(request)
          strings.delete(rev)
          run(['ZREM', index, id])
          run(['RPUSH', history, entry])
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
    return new Response(JSON.stringify(commands.map((c) => ({ result: run(c) }))))
  })
  return { strings, zsets, lists, calls }
}
