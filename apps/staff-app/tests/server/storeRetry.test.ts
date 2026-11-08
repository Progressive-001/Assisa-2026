// Storage on a slow connection: a call that misses once is tried again before the staff member sees
// "can't be reached"; one that adds to a request's history is never sent twice. No real storage is called.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { upstashFormStore } from '../../server/formStore.ts'
import { upstashRequestStore } from '../../server/requestStore.ts'

afterEach(() => vi.unstubAllGlobals())

/** A fetch that fails the first `misses` times, then answers with `reply`. */
function flaky(misses: number, reply: unknown) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    calls.push(String(init.body))
    if (calls.length <= misses) throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    return new Response(JSON.stringify(reply), { status: 200 })
  })
  return calls
}

describe('storage on a slow connection', () => {
  it('a form read that times out once is tried again', async () => {
    const calls = flaky(1, [{ result: null }])
    expect(await upstashFormStore('https://storage.test', 'token').get('form-x')).toBeUndefined()
    expect(calls).toHaveLength(2)
  })

  it('twice in a row: it gives up (the staff member is told)', async () => {
    flaky(2, [{ result: null }])
    await expect(upstashFormStore('https://storage.test', 'token').get('form-x')).rejects.toThrow()
  })

  it('a request’s history line is never sent twice', async () => {
    const calls = flaky(1, [{ result: 'OK' }, { result: 1 }])
    const store = upstashRequestStore('https://storage.test', 'token')
    const entry = { at: 1, requestId: 'AR-1', branch: 'Yaba Branch', actor: { id: 'tb', name: 'T. Bello' }, action: 'discarded' } as Parameters<typeof store.remove>[1]
    await expect(store.remove('AR-1', entry)).rejects.toThrow()
    expect(calls).toHaveLength(1)
  })
})
