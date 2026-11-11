// The demo's pretend bank: made-up accounts that always behave the same way, with the customer's
// transaction on the statement looking like any other line. Nothing here is a real bank.
import { describe, expect, it } from 'vitest'
import { createPretendBank, pretendPayments } from '../../src/features/bank/pretendBank'
import { NOW, at } from './helpers'

const now = () => NOW
const story = { complaintType: 'Transfer not received', amount: 250000, date: '2026-11-10', txnType: 'Transfer', channel: 'Mobile app' }
const month = (bank: ReturnType<typeof createPretendBank>, n: string) => bank.statement(n, NOW - 31 * 86_400_000, NOW)

describe('the pretend bank', () => {
  it('every 10-digit number has an account; anything else has none', async () => {
    const bank = createPretendBank({ now })
    const a = await bank.account('5512345678')
    expect(a).toMatchObject({ last4: '5678', card: { blocked: false } })
    expect(a?.name).toMatch(/^[A-Z]+ [A-Z]+$/)
    expect(a?.card?.last4).toMatch(/^\d{4}$/)
    expect(await bank.account('12345')).toBeNull()
  })

  it('the demo’s accounts carry the demo’s names', async () => {
    const bank = createPretendBank({ now })
    expect((await bank.account('0123456789'))?.name).toBe('KEHINDE OGUNDEYI')
    expect((await bank.account('2034567891'))?.name).toBe('ADAEZE OKAFOR')
    expect((await bank.account('3019283746'))?.name).toBe('MUSA BELLO')
    expect((await bank.account('4021938475'))?.name).toBe('CHINEDU EZE')
  })

  it('about a month of ordinary banking, newest first, never in the future', async () => {
    const lines = await month(createPretendBank({ now }), '5512345678')
    expect(lines.length).toBeGreaterThan(10)
    expect(lines.every((l, i) => i === 0 || lines[i - 1].at >= l.at)).toBe(true)
    expect(lines.every((l) => l.at <= NOW)).toBe(true)
    expect(lines.some((l) => l.direction === 'credit')).toBe(true)
  })

  it('the customer’s transfer is on the statement, looking real: a person, a bank, a session ID, a time', async () => {
    const bank = createPretendBank({ story, now })
    const lines = await bank.statement('5512345678', at(10, 0), at(11, 0))
    const mine = lines.filter((l) => l.amount === 250000 && l.direction === 'debit')
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ type: 'Transfer', channel: 'Mobile app' })
    expect(mine[0].to).toMatch(/^[A-Z]+ [A-Z]\.$/)
    expect(mine[0].toBank).toBeTruthy()
    expect(mine[0].sessionId).toMatch(/^\d{30}$/)
    expect(new Date(mine[0].at).getHours()).toBeGreaterThanOrEqual(7)
  })

  it('a double debit is two identical card payments 1–3 minutes apart', async () => {
    const bank = createPretendBank({ story: { complaintType: 'Debited twice', amount: 18500, date: '2026-11-09', txnType: 'Card payment', channel: 'POS terminal' }, now })
    const pair = (await bank.statement('2034567891', at(9, 0), at(10, 0))).filter((l) => l.amount === 18500)
    expect(pair).toHaveLength(2)
    expect(pair[0].to).toBe(pair[1].to)
    const gap = pair[0].at - pair[1].at
    expect(gap).toBeGreaterThanOrEqual(60_000)
    expect(gap).toBeLessThan(3 * 60_000)
    expect(await bank.settled?.(pair.map((p) => p.id).reverse())).toEqual([pair[1].id])
  })

  it('a reversed transfer has its reversal on the statement', async () => {
    const bank = createPretendBank({ story, demo: 'failed-refunded', now })
    const lines = await bank.statement('0123456789', at(10, 0), NOW)
    const debit = lines.find((l) => l.amount === 250000 && l.direction === 'debit')!
    expect(lines.find((l) => l.reverses === debit.id)).toMatchObject({ direction: 'credit', amount: 250000 })
    expect(await bank.network(debit.sessionId!)).toEqual({ status: 'failed-refunded', code: '91' })
  })

  it('not-found leaves the customer’s amount off the statement entirely', async () => {
    const lines = await month(createPretendBank({ story, demo: 'not-found', now }), '0123456789')
    expect(lines.some((l) => l.amount === 250000)).toBe(false)
  })

  it('the demo answer overrides the account’s own', async () => {
    for (const demo of ['credited', 'failed', 'no-answer'] as const) {
      const bank = createPretendBank({ story, demo, now })
      const line = (await bank.statement('0123456789', at(10, 0), at(11, 0))).find((l) => l.amount === 250000 && l.direction === 'debit')!
      expect((await bank.network(line.sessionId!)).status).toBe(demo)
    }
    const atm = { complaintType: 'ATM debited, no cash', amount: 20000, date: '2026-11-11' }
    for (const [demo, dispensed] of [['atm-dispensed', true], ['atm-not-dispensed', false]] as const) {
      const bank = createPretendBank({ story: atm, demo, now })
      const line = (await bank.statement('3019283746', at(11, 0), NOW)).find((l) => l.amount === 20000)!
      expect(line.atm).toBe('KAD-ATM-02')
      expect((await bank.atmJournal(line.id)).dispensed).toBe(dispensed)
    }
  })

  it('other accounts answer by their number, mostly in the customer’s favour', async () => {
    const counts: Record<string, number> = {}
    for (let i = 0; i < 200; i++) {
      const n = String(6000000000 + i * 7919)
      const bank = createPretendBank({ story, now })
      const line = (await bank.statement(n, at(10, 0), at(11, 0))).find((l) => l.amount === 250000 && l.direction === 'debit')!
      const { status } = await bank.network(line.sessionId!)
      counts[status] = (counts[status] ?? 0) + 1
    }
    expect(Object.keys(counts).sort()).toEqual(['credited', 'failed', 'failed-refunded', 'no-answer'])
    expect(counts.failed).toBeGreaterThan(counts['no-answer'])
  })

  it('the same account is the same in every pretend bank', async () => {
    const a = createPretendBank({ story, now })
    const b = createPretendBank({ story, now })
    expect(await b.account('5512345678')).toEqual(await a.account('5512345678'))
    expect(await month(b, '5512345678')).toEqual(await month(a, '5512345678'))
    expect((await a.account('5512345678'))?.name === (await a.account('5512345679'))?.name && (await a.account('5512345680'))?.name === (await a.account('5512345681'))?.name).toBe(false)
  })

  it('a refund key pays once; references say they are pretend', async () => {
    const bank = createPretendBank({ now })
    const key = `pretend-test-${Math.random()}`
    const first = await bank.refund('5512345678', 'T1', 5000, key)
    const second = await createPretendBank({ now }).refund('5512345678', 'T1', 5000, key)
    expect(first.ref).toMatch(/^RFD-SBX-\d{6}$/)
    expect(second).toEqual(first)
    expect(pretendPayments().filter((p) => p.key === key)).toHaveLength(1)
    expect((await bank.statement('5512345678', NOW - 1, NOW + 1)).find((l) => l.reverses === 'T1')).toMatchObject({ direction: 'credit', amount: 5000 })
    expect((await bank.openTicket('AR-1', 'x')).ticket).toMatch(/^CMP-SBX-\d{6}$/)
    expect((await bank.raiseDispute('1'.repeat(30), 'k')).ref).toMatch(/^DSP-SBX-\d{6}$/)
    expect(await bank.blockCard('5512345678')).toEqual({ last4: (await bank.account('5512345678'))?.card?.last4 })
    expect((await bank.account('5512345678'))?.card?.blocked).toBe(true)
  })
})
