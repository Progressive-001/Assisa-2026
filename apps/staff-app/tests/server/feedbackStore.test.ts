// Where the demo's feedback is kept: 12 months, newest first. Upstash is never called here: fetch is
// replaced with a stand-in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { feedbackStoreFromEnv, KEEP_MS, memoryFeedbackStore, upstashFeedbackStore } from '../../server/feedbackStore.ts'

afterEach(() => vi.unstubAllGlobals())

const one = (note: string) => ({ worked: 'yes' as const, note, email: '', demo: { ended: 'finished' as const, details: 1, messages: 2, seconds: 3, situation: '', device: 'phone' as const } })
const t0 = Date.parse('2026-11-06T10:00:00Z')

describe('feedback kept in memory', () => {
  it('newest first, each space apart, and gone after 12 months', async () => {
    const store = memoryFeedbackStore()
    await store.add('demo', one('first'), t0)
    await store.add('demo', one('second'), t0 + 1000)
    await store.add('demo-local', one('from a laptop'), t0)
    expect((await store.list('demo', 500, t0 + 2000)).map((r) => r.note)).toEqual(['second', 'first'])
    expect((await store.list('demo-local', 500, t0)).map((r) => r.note)).toEqual(['from a laptop'])
    expect(await store.list('demo', 500, t0 + KEEP_MS + 1)).toHaveLength(1) // "first" is over 12 months old
  })
})

describe('feedback kept in Upstash', () => {
  it('saved in one request: added, the old ones removed, and kept 12 months', async () => {
    const calls: string[][][] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)))
      return new Response(JSON.stringify([{ result: 1 }, { result: 0 }, { result: 0 }, { result: 1 }]))
    })
    await upstashFeedbackStore('https://example.upstash.io', 't').add('demo', one('hello'), t0)
    const [cmds] = calls
    expect(cmds.map((c) => c[0])).toEqual(['ZADD', 'ZREMRANGEBYSCORE', 'ZREMRANGEBYRANK', 'EXPIRE'])
    expect(cmds[0].slice(1, 3)).toEqual(['assisa:demo:feedback', String(t0)])
    expect(JSON.parse(cmds[0][3])).toMatchObject({ note: 'hello', at: t0 })
    expect(cmds[1]).toEqual(['ZREMRANGEBYSCORE', 'assisa:demo:feedback', '-inf', String(t0 - KEEP_MS)])
  })

  it('read newest first; anything unreadable or too old is left out', async () => {
    const rows = [JSON.stringify({ ...one('new'), id: 'a', at: t0 }), 'not json', JSON.stringify({ ...one('old'), id: 'b', at: t0 - KEEP_MS - 1 })]
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([{ result: rows }])))
    const list = await upstashFeedbackStore('https://example.upstash.io', 't').list('demo', 500, t0)
    expect(list.map((r) => r.note)).toEqual(['new'])
  })

  it('when Upstash can’t be reached, it carries on in memory', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }))
    const store = upstashFeedbackStore('https://example.upstash.io', 't')
    await store.add('demo', one('kept anyway'), t0)
    expect((await store.list('demo', 500, t0)).map((r) => r.note)).toEqual(['kept anyway'])
  })

  it('is used when Upstash is set up', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify([{ result: [] }])))
    expect(await feedbackStoreFromEnv({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }).list('demo')).toEqual([])
  })
})
