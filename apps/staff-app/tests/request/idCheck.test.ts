// The console's side of the ID check (src/features/request/saved.ts): it asks the server to record
// it as the signed-in staff member, and shows what the server answered. Nothing is sent anywhere but
// this test's stand-in. Synthetic data only.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { historyTitle, recordIdCheck, SaveError } from '../../src/features/request/saved'
import type { Staff } from '../../src/types'

afterEach(() => vi.unstubAllGlobals())

const STAFF: Staff = { id: 'aj', name: 'A. Johnson', role: 'Staff', branch: 'Ikoyi Branch' }

function server(...replies: { status: number; body: unknown }[]) {
  const sent: { url: string; method?: string; body: unknown }[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, method: init.method, body: JSON.parse(String(init.body)) })
    const reply = replies[Math.min(sent.length, replies.length) - 1]
    return new Response(JSON.stringify(reply.body), { status: reply.status })
  })
  return sent
}

describe('recording the ID check', () => {
  it('sends only the result, and answers with the server’s record of it (its reference, who, when)', async () => {
    const identity = { state: 'verified', ref: 'IDV-0A1B2C3D4E', at: 5, by: 'A. Johnson' }
    const sent = server({ status: 200, body: { request: { id: 'AR-IDCHK1', identity } } })
    expect(await recordIdCheck(STAFF, 'AR-IDCHK1', 'verified')).toEqual(identity)
    expect(sent).toEqual([{ url: '/api/requests/AR-IDCHK1/identity', method: 'POST', body: { state: 'verified' } }])
  })

  it('a request the server doesn’t have yet is saved first, then the check is recorded', async () => {
    const identity = { state: 'not-verified', at: 5, by: 'A. Johnson' }
    const sent = server({ status: 404, body: { error: 'Not found' } }, { status: 200, body: { request: { identity } } })
    const saveFirst = vi.fn()
    expect(await recordIdCheck(STAFF, 'AR-IDCHK2', 'not-verified', saveFirst, 1)).toEqual(identity)
    expect(saveFirst).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(2)
  })

  it('when it can’t be recorded, it says so and nothing is marked on the screen', async () => {
    const sent = server({ status: 404, body: { error: 'Not found' } })
    const failed = await recordIdCheck(STAFF, 'AR-IDCHK3', 'verified', () => {}, 1).catch((e: unknown) => e)
    expect(failed).toBeInstanceOf(SaveError)
    expect(sent).toHaveLength(3)
    server({ status: 403, body: { error: 'The kiosk can only work on the form it is filling in' } })
    await expect(recordIdCheck(STAFF, 'AR-IDCHK3', 'verified')).rejects.toMatchObject({ status: 403 })
  })

  it('reads in the request’s history as its own step', () => {
    expect(historyTitle({ at: 1, requestId: 'AR-IDCHK1', actor: { id: 'aj', name: 'A. Johnson' }, action: 'id-checked', fields: ['identity'] })).toBe('Recorded the ID check')
  })
})
