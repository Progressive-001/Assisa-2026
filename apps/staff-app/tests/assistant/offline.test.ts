// On a dead network every answer used to wait up to 11 seconds for the understanding service before
// Assisa's own rules took over, for the whole conversation (audit, 25 Nov 2026). One failure is now
// enough: the service rests for a short while, the answers in between are read by her rules at once,
// and it is tried again afterwards, with less patience, resting longer each time it fails again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { interpret, UNDERSTAND_REST_MS, UNDERSTAND_RETRY_WAIT_MS, UNDERSTAND_WAIT_MS, understandingBack, understandingRests, wantsAI } from '../../src/features/assistant/interpret'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const request = { phase: 'ask', values: { customerName: v('Ada Eze') }, asking: { key: 'amount', mode: 'ask' }, chat: [], audit: [], quarantined: 0, version: 1, confirmedVersion: null, identity: { state: 'verified' } } as unknown as AssistedRequest

const dead = () => vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
const refused = () => vi.fn().mockImplementation(async () => new Response(JSON.stringify({ error: 'limit', status: 429 }), { status: 429 }))
const answer = { intent: 'answer', details: [{ field: 'amount', value: '50,000', is_correction: false }], ask_for: [], declined: [], story: null, other_service: null }
const working = () => vi.fn().mockImplementation(async () => new Response(JSON.stringify({ ai: answer }), { status: 200 }))
const practice = () => vi.fn().mockImplementation(async () => new Response(JSON.stringify({ mock: true }), { status: 200 }))

/** How long each call to the service was given, in order. */
const waits: number[] = []

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 25, 10, 0, 0))
  understandingBack()
  waits.length = 0
  const timeout = AbortSignal.timeout.bind(AbortSignal)
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
    waits.push(ms)
    return timeout(ms)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  understandingBack()
})

describe('after a failure, the next answers do not wait for the service', () => {
  it('the first failure is the only one that waits: the answers after it are not sent at all', async () => {
    const fetch = dead()
    vi.stubGlobal('fetch', fetch)
    expect(await interpret(request, '50k')).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(waits).toEqual([UNDERSTAND_WAIT_MS])
    expect(understandingRests()).toBe(true)

    // Three more answers, a few seconds apart: read by her own rules at once, nothing sent.
    for (const said of ['50k', 'yesterday', 'a transfer']) {
      vi.advanceTimersByTime(5000)
      expect(await interpret(request, said)).toBeUndefined()
    }
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('the conversation is told to use her rules straight away (no “understanding…” wait on screen)', async () => {
    vi.stubGlobal('fetch', dead())
    expect(wantsAI(request)).toBe(true)
    await interpret(request, '50k')
    expect(wantsAI(request)).toBe(false)
    // And her rules still read the answer.
    expect(respond(request, '50k', undefined).values?.[0]?.value.value).toBe('50000')
    vi.advanceTimersByTime(UNDERSTAND_REST_MS[0] + 1)
    expect(wantsAI(request)).toBe(true)
  })

  it('a refusal from the service (a limit, no credit, it is down) rests it too', async () => {
    const fetch = refused()
    vi.stubGlobal('fetch', fetch)
    await interpret(request, '50k')
    await interpret(request, '50k')
    await interpret(request, '50k')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('a tablet that knows it is offline does not wait at all', async () => {
    const fetch = dead()
    vi.stubGlobal('fetch', fetch)
    vi.stubGlobal('navigator', { onLine: false })
    expect(await interpret(request, '50k')).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
    expect(understandingRests()).toBe(true)
  })
})

describe('the service is tried again after a short rest', () => {
  it('half a minute later it is asked again, and given less time than the first try', async () => {
    const fetch = dead()
    vi.stubGlobal('fetch', fetch)
    await interpret(request, '50k')
    vi.advanceTimersByTime(UNDERSTAND_REST_MS[0] - 1000)
    await interpret(request, '50k')
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1001)
    expect(understandingRests()).toBe(false)
    await interpret(request, '50k')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(waits).toEqual([UNDERSTAND_WAIT_MS, UNDERSTAND_RETRY_WAIT_MS])
    expect(UNDERSTAND_RETRY_WAIT_MS).toBeLessThan(UNDERSTAND_WAIT_MS)
    expect(UNDERSTAND_REST_MS[0]).toBeLessThanOrEqual(60_000)
  })

  it('still dead: it rests longer each time, five minutes at most', async () => {
    const fetch = dead()
    vi.stubGlobal('fetch', fetch)
    const rests: number[] = []
    for (let i = 0; i < 6; i++) {
      await interpret(request, '50k')
      let rested = 0
      while (understandingRests()) {
        vi.advanceTimersByTime(1000)
        rested += 1000
      }
      rests.push(rested)
    }
    expect(fetch).toHaveBeenCalledTimes(6)
    expect(rests).toEqual([30_000, 60_000, 120_000, 300_000, 300_000, 300_000])
  })

  it('back: the answer is used, and everything is as it was', async () => {
    vi.stubGlobal('fetch', dead())
    await interpret(request, '50k')
    vi.advanceTimersByTime(UNDERSTAND_REST_MS[0] + 1)

    const fetch = working()
    vi.stubGlobal('fetch', fetch)
    expect(await interpret(request, '50,000 naira')).toMatchObject({ intent: 'answer' })
    expect(understandingRests()).toBe(false)
    // The next answer goes to the service at once, with the usual patience; and a later failure
    // starts again from the shortest rest.
    await interpret(request, '50,000 naira')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(waits.at(-1)).toBe(UNDERSTAND_WAIT_MS)
    vi.stubGlobal('fetch', dead())
    await interpret(request, '50k')
    vi.advanceTimersByTime(UNDERSTAND_REST_MS[0] + 1)
    expect(understandingRests()).toBe(false)
  })

  it('practice mode is an answer from the server, not a failure: nothing rests', async () => {
    const fetch = practice()
    vi.stubGlobal('fetch', fetch)
    await interpret(request, '50k')
    await interpret(request, '50k')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(understandingRests()).toBe(false)
  })
})
