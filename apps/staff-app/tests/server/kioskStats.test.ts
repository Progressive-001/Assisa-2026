// The branch kiosk's visits: counts and times only. Practice mode: no provider is called, and the
// counts are kept in memory. The kiosk has one design ('B' in its events and counters); Design A,
// once tried beside it, was retired.
import { createServer, type Server } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { memoryCounters, upstashCounters, type Counters } from '../../server/counters.ts'
import { checkKioskEvent, kioskTotals, noteKioskEvent, type KioskEvent } from '../../server/kioskStats.ts'
import { apiHandler, keysFromEnv, type VoiceKeys } from '../../server/voiceProxy.ts'

const LIVE = { space: 'demo' } as const
const t0 = Date.parse('2026-11-09T10:00:00Z')
const DAY = 24 * 60 * 60 * 1000
const visit = (n: number) => `visit-${String(n).padStart(8, '0')}`

describe('a kiosk event', () => {
  it('is known words and whole numbers only', () => {
    expect(checkKioskEvent({ kind: 'start', visit: visit(1), design: 'B' })).toEqual({ kind: 'start', visit: visit(1), design: 'B' })
    expect(checkKioskEvent({ kind: 'end', visit: visit(1), design: 'B', outcome: 'finished', at: 'finish', furthest: 'finish', lang: 'pcm', how: 'type', seconds: 241 })).toMatchObject({ outcome: 'finished', seconds: 241 })
    expect(checkKioskEvent({ kind: 'rating', visit: visit(1), design: 'B', rating: 'easy' })).toMatchObject({ rating: 'easy' })
  })

  it('anything that could carry a personal detail is refused whole', () => {
    const start = { kind: 'start', visit: visit(1), design: 'B' }
    expect(checkKioskEvent(start)).toBeDefined()
    expect(checkKioskEvent({ ...start, name: 'Ada Eze' })).toBeUndefined() // an extra part
    expect(checkKioskEvent({ ...start, visit: 'ada@example.com' })).toBeUndefined() // not a random id
    expect(checkKioskEvent({ ...start, visit: '08031234567 Ada' })).toBeUndefined()
    expect(checkKioskEvent({ ...start, design: 'C' })).toBeUndefined()
    const end = { kind: 'end', visit: visit(1), design: 'B', outcome: 'away', at: 'chat', furthest: 'chat' }
    expect(checkKioskEvent(end)).toBeDefined()
    expect(checkKioskEvent({ ...end, at: 'my account is 0123456789' })).toBeUndefined()
    expect(checkKioskEvent({ ...end, lang: 'yo' })).toBeUndefined()
    expect(checkKioskEvent({ ...end, how: 'staff' })).toBeUndefined()
    expect(checkKioskEvent({ ...end, seconds: 30 })).toBeUndefined() // a time only for a finished visit
    expect(checkKioskEvent({ ...end, outcome: 'finished', seconds: 12.5 })).toBeUndefined()
    expect(checkKioskEvent({ ...end, outcome: 'finished', seconds: -1 })).toBeUndefined()
    expect(checkKioskEvent({ ...end, outcome: 'finished', seconds: 99_999 })).toBeUndefined()
    expect(checkKioskEvent({ kind: 'rating', visit: visit(1), design: 'B', rating: 'It was hard, my name is Ada' })).toBeUndefined()
    expect(checkKioskEvent([start])).toBeUndefined()
    expect(checkKioskEvent('start')).toBeUndefined()
    expect(checkKioskEvent(null)).toBeUndefined()
  })

  it('for Design A (retired) is refused: a tablet still showing the old screens adds nothing', () => {
    expect(checkKioskEvent({ kind: 'start', visit: visit(1), design: 'A' })).toBeUndefined()
    expect(checkKioskEvent({ kind: 'end', visit: visit(1), design: 'A', outcome: 'finished', at: 'finish', furthest: 'finish', seconds: 240 })).toBeUndefined()
    expect(checkKioskEvent({ kind: 'rating', visit: visit(1), design: 'A', rating: 'easy' })).toBeUndefined()
    expect(checkKioskEvent({ kind: 'start', visit: visit(1) })).toBeUndefined() // no design at all
  })
})

describe('the kiosk’s counts', () => {
  let counters: Counters
  beforeEach(() => {
    counters = memoryCounters()
  })
  const note = (event: KioskEvent, now = t0) => noteKioskEvent(counters, LIVE, event, now)

  it('who started, finished or stopped, and where; speak or type; language; time; how easy', async () => {
    // One finished in 4 minutes (typed, Pidgin, easy), one walked away in the conversation.
    await note({ kind: 'start', visit: visit(1), design: 'B' })
    await note({ kind: 'end', visit: visit(1), design: 'B', outcome: 'finished', at: 'finish', furthest: 'finish', lang: 'pcm', how: 'type', seconds: 240 })
    await note({ kind: 'rating', visit: visit(1), design: 'B', rating: 'easy' })
    await note({ kind: 'start', visit: visit(2), design: 'B' })
    await note({ kind: 'end', visit: visit(2), design: 'B', outcome: 'away', at: 'chat', furthest: 'chat', lang: 'en', how: 'speak' })
    // One finished in 2 minutes, rated hard; one started over at the form, before speaking or typing.
    await note({ kind: 'start', visit: visit(3), design: 'B' })
    await note({ kind: 'end', visit: visit(3), design: 'B', outcome: 'finished', at: 'finish', furthest: 'finish', lang: 'en', how: 'speak', seconds: 120 })
    await note({ kind: 'rating', visit: visit(3), design: 'B', rating: 'hard' })
    await note({ kind: 'start', visit: visit(4), design: 'B' })
    await note({ kind: 'end', visit: visit(4), design: 'B', outcome: 'over', at: 'form', furthest: 'form', lang: 'en' })

    const totals = await kioskTotals(counters, LIVE)
    expect(totals).toMatchObject({ started: 4, finished: 2, away: 1, over: 1, left: 0 })
    expect(totals.furthest).toEqual({ form: 1, chat: 1, check: 0, staff: 0, finish: 2 })
    expect(totals.awayAt.chat).toBe(1)
    expect(totals.overAt.form).toBe(1)
    expect(totals.language).toEqual({ en: 3, pcm: 1 })
    expect(totals.how).toEqual({ speak: 2, type: 1 }) // the one who started over hadn't chosen yet
    expect(totals.time).toEqual({ timed: 2, seconds: 360, average: 180, bands: { 'under-3-min': 1, '3-6-min': 1, '6-10-min': 0, 'over-10-min': 0 } })
    expect(totals.rating).toEqual({ easy: 1, okay: 0, hard: 1 })
  })

  it('each visit counts once for each kind of event', async () => {
    await note({ kind: 'start', visit: visit(1), design: 'B' })
    await note({ kind: 'start', visit: visit(1), design: 'B' })
    await note({ kind: 'rating', visit: visit(1), design: 'B', rating: 'easy' })
    await note({ kind: 'rating', visit: visit(1), design: 'B', rating: 'hard' })
    const totals = await kioskTotals(counters, LIVE)
    expect(totals.started).toBe(1)
    expect(totals.rating).toEqual({ easy: 1, okay: 0, hard: 0 })
  })

  it('no time yet: no average', async () => {
    const totals = await kioskTotals(counters, LIVE)
    expect(totals.started).toBe(0)
    expect(totals.time.average).toBeUndefined()
  })

  it('over the last few days, or all time', async () => {
    await note({ kind: 'start', visit: visit(1), design: 'B' }, t0 - 10 * DAY)
    await note({ kind: 'start', visit: visit(2), design: 'B' }, t0 - DAY)
    await note({ kind: 'start', visit: visit(3), design: 'B' }, t0)
    expect((await kioskTotals(counters, LIVE, { now: t0, days: 7 })).started).toBe(2)
    expect((await kioskTotals(counters, LIVE, { now: t0, days: 1 })).started).toBe(1)
    expect((await kioskTotals(counters, LIVE, { now: t0 })).started).toBe(3)
  })

  it('this machine’s and practice mode’s counts are kept apart from the branch’s', async () => {
    await noteKioskEvent(counters, { space: 'demo-local' }, { kind: 'start', visit: visit(1), design: 'B' })
    await noteKioskEvent(counters, { space: 'demo', practice: true }, { kind: 'start', visit: visit(2), design: 'B' })
    expect((await kioskTotals(counters, LIVE)).started).toBe(0)
    expect((await kioskTotals(counters, { space: 'demo-local' })).started).toBe(1)
    expect((await kioskTotals(counters, { space: 'demo', practice: true })).started).toBe(1)
  })

  it('counts kept for Design A, from when the two were compared, are left alone: never read, never mixed in', async () => {
    // What a store holds from then: A's counts beside B's, all time and by day.
    const kept: [string, number][] = [
      ['all:A:started', 7],
      ['all:A:finished', 5],
      ['all:A:timed', 5],
      ['all:A:seconds', 900],
      ['day:2026-11-09:A:started', 2],
      ['all:B:started', 3],
      ['day:2026-11-09:B:started', 1],
    ]
    for (const [name, by] of kept) await counters.add(`assisa:demo:kiosk:${name}`, 60, by)
    const all = await kioskTotals(counters, LIVE)
    expect(all).toMatchObject({ started: 3, finished: 0 })
    expect(all.time).toMatchObject({ timed: 0, seconds: 0 })
    expect(all.time.average).toBeUndefined()
    expect((await kioskTotals(counters, LIVE, { now: t0, days: 7 })).started).toBe(1)
    // The kiosk goes on counting under B, and A's counts are still as they were.
    await note({ kind: 'start', visit: visit(1), design: 'B' })
    expect((await kioskTotals(counters, LIVE)).started).toBe(4)
    expect(await counters.read(['assisa:demo:kiosk:all:A:started', 'assisa:demo:kiosk:all:A:finished'])).toEqual([7, 5])
  })

  it('in Upstash, the seconds are added up in one step', async () => {
    const sent: string[][] = []
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const commands = JSON.parse(String(init.body)) as string[][]
      sent.push(...commands)
      return new Response(JSON.stringify(commands.map(() => ({ result: 1 }))), { status: 200 })
    }) as typeof fetch
    try {
      await noteKioskEvent(upstashCounters('https://example.upstash.io', 'token'), LIVE, { kind: 'end', visit: visit(9), design: 'B', outcome: 'finished', at: 'finish', furthest: 'finish', seconds: 95 }, t0)
    } finally {
      globalThis.fetch = realFetch
    }
    expect(sent).toContainEqual(['INCRBY', 'assisa:demo:kiosk:all:B:seconds', '95'])
    expect(sent).toContainEqual(['INCR', 'assisa:demo:kiosk:all:B:finished'])
  })
})

describe('POST /api/kiosk/event', () => {
  let server: Server
  let base = ''
  let counters: Counters
  const start = (keys: Partial<VoiceKeys> = {}) => {
    counters = memoryCounters()
    const handle = apiHandler({ ...keysFromEnv({ VOICE_MOCK: '1' }), counters, ...keys })
    server = createServer((req, res) => handle(req, res, () => { res.statusCode = 404; res.end() }))
    return new Promise<void>((done) => server.listen(0, done)).then(() => {
      const address = server.address()
      base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`
    })
  }
  const send = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}/api/kiosk/event`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Assisa-Staff': 'pass-1', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  const started = async () => (await kioskTotals(counters, { space: 'demo-local', practice: true })).started

  beforeAll(() => start({ staffPasscode: 'pass-1' }))
  afterAll(() => server.close())

  it('counts an event from the kiosk (staff signed in), as practice in practice mode', async () => {
    const res = await send({ kind: 'start', visit: visit(1), design: 'B' })
    expect(res.status).toBe(200)
    expect(await started()).toBe(1)
  })

  it('needs the staff sign-in (never a demo guest)', async () => {
    const before = await started()
    expect((await send({ kind: 'start', visit: visit(2), design: 'B' }, { 'X-Assisa-Staff': 'wrong' })).status).toBe(401)
    expect((await send({ kind: 'start', visit: visit(2), design: 'B' }, { 'X-Assisa-Guest': '1' })).status).toBe(401)
    expect(await started()).toBe(before)
  })

  it('refuses anything else, and anything large', async () => {
    const before = await started()
    expect((await send({ kind: 'start', visit: visit(3), design: 'B', name: 'Ada Eze' })).status).toBe(400)
    expect((await send({ kind: 'start', visit: visit(3), design: 'A' })).status).toBe(400) // the retired design
    expect((await send('not json')).status).toBe(400)
    expect((await send({ kind: 'start', visit: visit(3), design: 'B', pad: 'x'.repeat(2000) })).status).toBe(413)
    expect((await fetch(`${base}/api/kiosk/event`, { headers: { 'X-Assisa-Staff': 'pass-1' } })).status).toBe(405)
    expect(await started()).toBe(before)
  })
})
