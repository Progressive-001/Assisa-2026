// After the form, Assisa looks into the complaint like a representative at the desk: the account,
// the statement, the system that knows what happened, then what should happen next, prepared for a
// staff member to confirm. On "watch" (every bank's starting point) she changes nothing at the bank
// by herself; the tests marked "acting" cover a bank that has let her act within limits (ACT).
// Everything here runs on the pretend bank: no network.
import { describe, expect, it } from 'vitest'
import { approveCase, canInvestigate, declineCase, type DemoAnswer } from '../../src/features/resolve/investigate'
import { ACT, POLICY } from '../../src/features/resolve/policy'
import { pretendPayments } from '../../src/features/bank/pretendBank'
import type { Txn } from '../../src/features/bank/bankSystem'
import { ATM, NOW, PIDGIN, TRANSFER, TWICE, at, complaint, final, fixedBank, run } from './helpers'

const HOUR = 3_600_000
const kinds = (c: { checks: { kind: string }[] }) => c.checks.map((k) => k.kind)
const factOf = (c: { checks: { kind: string; fact?: string }[] }, kind: string) => c.checks.find((k) => k.kind === kind)?.fact

describe('transfer not received', () => {
  it('the demo transfer: NIBSS says it failed, so a refund is prepared for a staff member to approve', async () => {
    const c = await final(complaint(TRANSFER))
    expect(kinds(c)).toEqual(['account', 'statement', 'network', 'ticket'])
    expect(c.checks.every((k) => k.state === 'done')).toBe(true)
    expect(factOf(c, 'account')).toMatch(/^Account ••••6789 · KEHINDE OGUNDEYI · card ••••\d{4}$/)
    expect(factOf(c, 'statement')).toMatch(/^₦250,000 transfer to OGUNDEYI T\. \(Lagoon Bank\), yesterday \d{1,2}:\d{2} (am|pm)$/)
    expect(factOf(c, 'network')).toBe('NIBSS: not credited (response 91), not reversed')
    expect(c).toMatchObject({ outcome: 'refund-ready', state: 'approval', action: { kind: 'refund', amount: 250000, byAssisa: false }, due: NOW + POLICY.hours.refund * HOUR })
    expect(c.txn).toMatchObject({ amount: 250000, channel: 'Mobile app', to: 'OGUNDEYI T.', toBank: 'Lagoon Bank', network: 'failed' })
    expect(c.txn?.sessionId).toMatch(/^\d{30}$/)
    expect(c.ticket).toMatch(/^CMP-SBX-\d{6}$/)
    expect(c.doneAt).toBeUndefined()
  })

  it('credited: the other bank has it, with the session ID for the customer’s person', async () => {
    const c = await final(complaint(TRANSFER), { demo: 'credited' })
    expect(c).toMatchObject({ outcome: 'went-through', state: 'done', doneAt: NOW, txn: { network: 'credited', toBank: 'Lagoon Bank' } })
    expect(c.txn?.sessionId).toMatch(/^\d{30}$/)
    expect(factOf(c, 'network')).toContain('Lagoon Bank received it (response 00)')
    expect(c.action).toBeUndefined()
  })

  it('failed and already reversed: the money is back, and Assisa says when it landed', async () => {
    const c = await final(complaint(TRANSFER), { demo: 'failed-refunded' })
    expect(c).toMatchObject({ outcome: 'already-back', state: 'done', txn: { network: 'failed-refunded' } })
    expect(factOf(c, 'network')).toMatch(/^NIBSS: not credited \(response 91\); reversed to the account (yesterday|today) \d{1,2}:\d{2} (am|pm)$/)
  })

  it('no clear answer, on watch: she raises nothing; a staff member is told to raise the dispute', async () => {
    const c = await final(complaint(TRANSFER), { demo: 'no-answer' })
    // One question to the payment network, and no second step: no dispute is raised.
    expect(kinds(c)).toEqual(['account', 'statement', 'network', 'ticket'])
    expect(c.checks[2]).toMatchObject({ state: 'problem', fact: 'NIBSS: no clear answer from Lagoon Bank (status 09)' })
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff', doneAt: NOW })
    expect(c.reason).toBe('NIBSS gave no clear answer from Lagoon Bank: Assisa suggests a dispute through NIBSS, for a staff member to raise')
    expect(c.action).toBeUndefined()
  })

  it('no clear answer, acting: Assisa raises a dispute with the other bank, answered within the bank’s time', async () => {
    const c = await final(complaint(TRANSFER), { demo: 'no-answer', policy: ACT })
    expect(kinds(c)).toEqual(['account', 'statement', 'network', 'network', 'ticket'])
    expect(c.checks[2]).toMatchObject({ state: 'problem', fact: 'NIBSS: no clear answer from Lagoon Bank (status 09)' })
    expect(c).toMatchObject({ outcome: 'dispute-raised', state: 'done', action: { kind: 'dispute', byAssisa: true }, due: NOW + POLICY.hours.dispute * HOUR })
    expect(c.action?.ref).toMatch(/^DSP-SBX-\d{6}$/)
  })
})

describe('ATM debited, no cash', () => {
  it('the demo ATM: the journal says no cash came out, so a refund is prepared', async () => {
    const c = await final(complaint(ATM))
    expect(kinds(c)).toEqual(['account', 'statement', 'atm-log', 'ticket'])
    expect(factOf(c, 'atm-log')).toBe('ATM KAD-ATM-02 journal: no cash given out')
    expect(factOf(c, 'statement')).toMatch(/^₦20,000 ATM withdrawal at KAD-ATM-02, today/)
    expect(c).toMatchObject({ outcome: 'refund-ready', state: 'approval', action: { kind: 'refund', amount: 20000, byAssisa: false }, txn: { atm: 'KAD-ATM-02' } })
  })

  it('the journal says it paid: a staff member reviews it with the customer', async () => {
    const c = await final(complaint(ATM), { demo: 'atm-dispensed' })
    expect(c.checks[2]).toMatchObject({ kind: 'atm-log', state: 'problem' })
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff', doneAt: NOW, reason: 'The ATM’s journal says it gave out the cash: a staff member reviews it with the customer (camera footage)' })
    expect(c.action).toBeUndefined()
  })

  it('atm-not-dispensed overrides an account whose ATM did pay', async () => {
    const c = await final(complaint({ ...ATM, accountNumber: '5550001111' }), { demo: 'atm-not-dispensed' })
    expect(c.outcome).toBe('refund-ready')
  })
})

describe('debited twice', () => {
  it('the demo double debit, on watch: the reversal is prepared for a staff member, whatever the amount; nothing is paid', async () => {
    const r = complaint(TWICE)
    const c = await final(r)
    expect(kinds(c)).toEqual(['account', 'statement', 'duplicate', 'ticket'])
    expect(c).toMatchObject({ outcome: 'refund-ready', state: 'approval', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: false } })
    expect(c.doneAt).toBeUndefined()
    expect(pretendPayments().some((p) => p.key.startsWith(r.idempotencyKey))).toBe(false)
  })

  it('the demo double debit, acting: a clear duplicate under the limit, reversed by Assisa alone', async () => {
    const r = complaint(TWICE)
    const c = await final(r, { policy: ACT })
    expect(kinds(c)).toEqual(['account', 'statement', 'duplicate', 'refund', 'ticket'])
    expect(factOf(c, 'duplicate')).toMatch(/^Two ₦18,500 card payments to GOODLIFE MART POLO PARK ENUGU, [1-3] min apart; the shop settled one$/)
    expect(factOf(c, 'statement')).toMatch(/^₦18,500 card payment at GOODLIFE MART POLO PARK ENUGU, Mon 9 Nov, /)
    expect(c).toMatchObject({ outcome: 'refunded', state: 'done', doneAt: NOW, action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true, at: NOW } })
    expect(c.action?.ref).toMatch(/^RFD-SBX-\d{6}$/)
    expect(factOf(c, 'refund')).toBe(`₦18,500 reversed to the account · ${c.action?.ref}`)
    expect(pretendPayments().filter((p) => p.key.startsWith(r.idempotencyKey))).toHaveLength(1)
  })

  it('acting, above the bank’s limit: prepared for a staff member to approve', async () => {
    const c = await final(complaint({ ...TWICE, amount: '35000' }), { policy: ACT })
    expect(c).toMatchObject({ outcome: 'refund-ready', state: 'approval', action: { kind: 'reverse-duplicate', amount: 35000, byAssisa: false } })
    expect(kinds(c)).not.toContain('refund')
  })

  it('acting, at a bank that never reverses alone (limit 0): prepared too', async () => {
    const c = await final(complaint(TWICE), { policy: { ...ACT, reverseDuplicateAloneUpTo: 0 } })
    expect(c.outcome).toBe('refund-ready')
  })

  const pay = (id: string, when: number): Txn => ({ id, amount: 7200, direction: 'debit', at: when, channel: 'POS terminal', type: 'Card payment', to: 'MAMA TEE PROVISIONS IKEJA' })

  it('only one debit on the statement: not found, with staff', async () => {
    const c = await final(complaint({ ...TWICE, amount: '7200', txnDate: '2026-11-10' }), { bank: fixedBank([pay('A', at(10, 12))]) })
    expect(c.checks[2]).toMatchObject({ kind: 'duplicate', state: 'problem' })
    expect(c).toMatchObject({ outcome: 'not-found', state: 'staff' })
  })

  it('the shop collected both: two purchases, perhaps; with staff', async () => {
    const bank = fixedBank([pay('A', at(10, 12)), pay('B', at(10, 12, 2))], { settled: async (ids) => ids })
    const c = await final(complaint({ ...TWICE, amount: '7200', txnDate: '2026-11-10' }), { bank })
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff' })
    expect(bank.refunds).toEqual([])
  })

  it('the one to reverse is the payment the shop never collected: prepared on watch, paid when acting', async () => {
    const watched = fixedBank([pay('A', at(10, 12)), pay('B', at(10, 12, 2))], { settled: async () => ['A'] })
    const prepared = await final(complaint({ ...TWICE, amount: '7200', txnDate: '2026-11-10' }), { bank: watched })
    expect(prepared).toMatchObject({ outcome: 'refund-ready', state: 'approval', txn: { id: 'B' } })
    expect(watched.refunds).toEqual([])
    const bank = fixedBank([pay('A', at(10, 12)), pay('B', at(10, 12, 2))], { settled: async () => ['A'] })
    const c = await final(complaint({ ...TWICE, amount: '7200', txnDate: '2026-11-10' }), { bank, policy: ACT })
    expect(c).toMatchObject({ outcome: 'refunded', txn: { id: 'B' } })
    expect(bank.refunds).toEqual(['B'])
  })
})

describe('unrecognised debit', () => {
  it('the demo “money comot”, on watch: she doesn’t touch the card; a staff member is told it is urgent, with the card’s last 4 digits', async () => {
    const c = await final(complaint(PIDGIN, { language: 'pcm' }))
    expect(kinds(c)).toEqual(['account', 'statement', 'ticket'])
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff', doneAt: NOW })
    expect(c.action).toBeUndefined()
    expect(c.reason).toMatch(/^Urgent: block the card ending \d{4} now \(the customer doesn’t recognise this debit\), then pass it to the fraud team$/)
    expect(factOf(c, 'account')).toContain(`card ••••${c.reason?.match(/ending (\d{4})/)?.[1]}`)
  })

  it('the demo “money comot”, acting: a card payment on the web, so Assisa blocks the card at once', async () => {
    const c = await final(complaint(PIDGIN, { language: 'pcm' }), { policy: ACT })
    expect(kinds(c)).toEqual(['account', 'statement', 'card', 'ticket'])
    expect(factOf(c, 'account')).toMatch(/^Account ••••8475 · CHINEDU EZE · card ••••\d{4}$/)
    expect(factOf(c, 'statement')).toMatch(/^₦45,000 card payment at WEB\*QUICKCART NG, yesterday/)
    expect(c).toMatchObject({ outcome: 'card-blocked', state: 'done', due: NOW + POLICY.hours.fraud * HOUR, action: { kind: 'block-card', byAssisa: true } })
    expect(c.action?.card).toMatch(/^\d{4}$/)
    expect(factOf(c, 'account')).toContain(`card ••••${c.action?.card}`)
  })

  const appTransfer = { ...PIDGIN, accountNumber: '6100223344', txnType: 'Transfer', channel: 'Mobile app' }

  it('an app transfer they didn’t make: the fraud team checks the sign-in, with staff', async () => {
    const c = await final(complaint(appTransfer))
    expect(kinds(c)).toEqual(['account', 'statement', 'ticket'])
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff' })
    expect(c.reason).toMatch(/sign-in and device/)
  })

  it('“Block my card and investigate”: urgent for a staff member on watch; blocked whatever the channel when acting', async () => {
    const asked = complaint({ ...appTransfer, resolution: 'Block my card and investigate' })
    const watched = await final(asked)
    expect(watched).toMatchObject({ outcome: 'with-staff', state: 'staff' })
    expect(watched.reason).toMatch(/^Urgent: block the card/)
    expect((await final(asked, { policy: ACT })).outcome).toBe('card-blocked')
  })

  it('acting, at a bank that doesn’t let Assisa block cards: with staff', async () => {
    const c = await final(complaint(PIDGIN), { policy: { ...ACT, blockCardAlone: false } })
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff' })
    expect(c.reason).toMatch(/^Urgent: block the card/)
  })
})

describe('when it can’t be found or the bank doesn’t answer', () => {
  it('the not-found demo answer: nothing on the statement, so a staff member takes over', async () => {
    const c = await final(complaint(TRANSFER), { demo: 'not-found' })
    expect(kinds(c)).toEqual(['account', 'statement', 'ticket'])
    expect(c.checks[1]).toMatchObject({ state: 'problem', fact: 'No ₦250,000 debit within a day of Tue 10 Nov on the statement' })
    expect(c).toMatchObject({ outcome: 'not-found', state: 'staff', doneAt: NOW })
    expect(c.reason).toMatch(/a staff member goes through the statement/)
    expect(c.ticket).toMatch(/^CMP-SBX-/)
  })

  it('finds the debit a day either side of the date given, the nearest first', async () => {
    const line = (id: string, day: number): Txn => ({ id, amount: 12500, direction: 'debit', at: at(day, 10), channel: 'Mobile app', type: 'Transfer', to: 'OKORO C.', toBank: 'Ember Pay', sessionId: '1'.repeat(30) })
    const r = complaint({ ...TRANSFER, amount: '12500', txnDate: '2026-11-08' })
    expect((await final(r, { bank: fixedBank([line('near', 9), line('far', 6)]) })).txn?.id).toBe('near')
    expect((await final(r, { bank: fixedBank([line('same', 8), line('near', 9)]) })).txn?.id).toBe('same')
    expect((await final(r, { bank: fixedBank([line('far', 6), line('far2', 10)]) })).outcome).toBe('not-found')
  })

  it('an account number the bank doesn’t have: with staff', async () => {
    const c = await final(complaint({ ...TRANSFER, accountNumber: '12345' }))
    expect(c.checks[0]).toMatchObject({ kind: 'account', state: 'problem' })
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff' })
  })

  it('a bank system that fails mid-way: that check is a problem, staff take over, and the ticket is still logged', async () => {
    const bank = fixedBank([], { statement: async () => Promise.reject(new Error('timeout')) })
    const c = await final(complaint(TRANSFER), { bank })
    expect(c.checks.map((k) => `${k.kind}:${k.state}`)).toEqual(['account:done', 'statement:problem', 'ticket:done'])
    expect(c).toMatchObject({ outcome: 'with-staff', state: 'staff', ticket: 'CMP-SBX-000001' })
  })
})

describe('step by step', () => {
  it('each check is yielded first as checking, then done or problem, one change at a time', async () => {
    const all = await run(complaint(TRANSFER))
    // Two yields per check: it starts, then it ends.
    expect(all).toHaveLength(all[all.length - 1].checks.length * 2)
    all.forEach((c, i) => {
      expect(c.checks).toHaveLength(Math.floor(i / 2) + 1)
      expect(c.checks[c.checks.length - 1].state).toBe(i % 2 === 0 ? 'checking' : 'done')
      if (i < all.length - 1) expect(c.state).toBe('checking')
    })
    // Each yield is its own snapshot: later steps don't change earlier ones.
    expect(all[0].checks[0].state).toBe('checking')
    expect(all[0].outcome).toBeUndefined()
  })

  it('waits between steps so the customer can follow it', async () => {
    const started = Date.now()
    await run(complaint(ATM), { pace: 15 })
    expect(Date.now() - started).toBeGreaterThanOrEqual(15 * 7)
  })
})

describe('canInvestigate', () => {
  it('a confirmed complaint with the account, amount and date', () => {
    expect(canInvestigate(complaint(TRANSFER))).toBe(true)
  })
  it('not before the customer confirms the current version', () => {
    expect(canInvestigate(complaint(TRANSFER, { confirmedVersion: null }))).toBe(false)
    expect(canInvestigate(complaint(TRANSFER, { version: 4, confirmedVersion: 3 }))).toBe(false)
  })
  it('not an example, not twice, not another form', () => {
    expect(canInvestigate(complaint(TRANSFER, { example: true }))).toBe(false)
    expect(canInvestigate(complaint(TRANSFER, { caseFile: { state: 'checking', checks: [], startedAt: 1 } }))).toBe(false)
    expect(canInvestigate(complaint(TRANSFER, { workflowId: 'uploaded-form-1' }))).toBe(false)
  })
  it('not “Something else”, and not without the account, amount or date', () => {
    expect(canInvestigate(complaint({ ...TRANSFER, complaintType: 'Something else' }))).toBe(false)
    for (const key of ['complaintType', 'accountNumber', 'amount', 'txnDate']) {
      const values: Record<string, string> = { ...TRANSFER }
      delete values[key]
      expect(canInvestigate(complaint(values)), key).toBe(false)
    }
    const r = complaint(TRANSFER)
    r.values.accountNumber = { value: '', source: 'customer', skipped: true, at: 1 }
    expect(canInvestigate(r)).toBe(false)
  })
})

describe('approving and declining', () => {
  it('approve pays the prepared refund once, however many times it’s pressed', async () => {
    const r = complaint(TRANSFER)
    r.caseFile = await final(r)
    const options = { now: () => NOW + 60_000 }
    const [a, b] = await Promise.all([approveCase(r, 'A. Johnson', options), approveCase(r, 'A. Johnson', options)])
    expect(a).toMatchObject({ outcome: 'refunded', state: 'done', doneAt: NOW + 60_000, action: { kind: 'refund', approvedBy: 'A. Johnson', at: NOW + 60_000 } })
    expect(a.action?.ref).toMatch(/^RFD-SBX-\d{6}$/)
    expect(b.action?.ref).toBe(a.action?.ref)
    expect(a.checks[a.checks.length - 1]).toMatchObject({ kind: 'refund', state: 'done', fact: `₦250,000 paid back to the account · approved by A. Johnson · ${a.action?.ref}` })
    expect(pretendPayments().filter((p) => p.key === `${r.idempotencyKey}:${r.caseFile?.txn?.id}`)).toHaveLength(1)
    // Once done, approving again changes nothing.
    const again = await approveCase({ ...r, caseFile: a }, 'T. Bello')
    expect(again).toBe(a)
  })

  it('approve only works on a case waiting for approval', async () => {
    const r = complaint(TRANSFER)
    r.caseFile = await final(r, { demo: 'credited' })
    expect(await approveCase(r, 'A. Johnson')).toBe(r.caseFile)
    await expect(approveCase(complaint(TRANSFER), 'A. Johnson')).rejects.toThrow()
  })

  it('a prepared duplicate reversal is paid on approval too', async () => {
    const r = complaint({ ...TWICE, amount: '35000' })
    r.caseFile = await final(r)
    const c = await approveCase(r, 'A. Johnson')
    expect(c).toMatchObject({ outcome: 'refunded', state: 'done', action: { kind: 'reverse-duplicate', byAssisa: false, approvedBy: 'A. Johnson' } })
  })

  it('decline: nothing is paid and the case is the staff member’s', async () => {
    const r = complaint(ATM)
    const c = await final(r)
    const declined = declineCase(c, 'A. Johnson', NOW + 5)
    expect(declined).toMatchObject({ state: 'staff', outcome: 'with-staff', reason: 'A staff member chose to handle it', doneAt: NOW + 5, action: { kind: 'refund', declinedBy: 'A. Johnson' } })
    expect(declined.action?.ref).toBeUndefined()
    expect(pretendPayments().some((p) => p.key.startsWith(r.idempotencyKey))).toBe(false)
    // A declined case can't then be approved.
    expect(await approveCase({ ...r, caseFile: declined }, 'A. Johnson')).toBe(declined)
    // Declining a finished case changes nothing.
    const done = await final(complaint(TRANSFER), { demo: 'credited' })
    expect(done.state).toBe('done')
    expect(declineCase(done, 'A. Johnson')).toBe(done)
  })
})

describe('privacy and determinism', () => {
  const demos: DemoAnswer[] = ['bank', 'credited', 'failed', 'failed-refunded', 'no-answer', 'atm-dispensed', 'atm-not-dispensed', 'not-found']

  it('no full account number anywhere in a saved case file', async () => {
    for (const values of [TRANSFER, TWICE, ATM, PIDGIN, { ...TRANSFER, accountNumber: '7788990011' }]) {
      for (const demo of demos) {
        const r = complaint(values)
        r.caseFile = await final(r, { demo })
        const saved = JSON.stringify(r.caseFile)
        expect(saved, `${values.complaintType} ${demo}`).not.toContain(values.accountNumber)
        if (r.caseFile.state === 'approval') expect(JSON.stringify(await approveCase(r, 'A. Johnson'))).not.toContain(values.accountNumber)
      }
    }
  })

  it('the same account and story always give the same case', async () => {
    for (const values of [TRANSFER, TWICE, ATM, PIDGIN, { ...TRANSFER, accountNumber: '8800112233' }]) {
      const a = await run(complaint(values, { id: 'AR-SAME', idempotencyKey: 'same' }))
      const b = await run(complaint(values, { id: 'AR-SAME', idempotencyKey: 'same' }))
      expect(b).toEqual(a)
    }
  })
})
