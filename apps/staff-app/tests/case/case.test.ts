// After the form: what Assisa says and records as she looks into a complaint (features/case), and
// the whole story with the pretend bank (no network, no paid service: it all runs in memory).
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue } from '../../src/types'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'
import { speaking } from '../../src/features/language/lines'
import { byWords, dueWords, guestSolved, maskNumbers, mayInvestigate, outcomeLine, partName, ruleWords, stepWords, whenWords } from '../../src/features/case/caseWords'
import { ACT, type Policy } from '../../src/features/resolve/policy'
import { applyCase, applyDecision, caseStopped, sayDecision, startCase } from '../../src/features/case/caseOps'
import { needsDesk } from '../../src/features/case/caseRules'
import { approveCase, declineCase, investigate } from '../../src/features/resolve/investigate'

/** Wed 11 Nov 2026, 2:30 pm, local time. */
const NOW = new Date(2026, 10, 11, 14, 30).getTime()
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
let serial = 0

function confirmed(values: Record<string, string>, extra: Partial<AssistedRequest> = {}): AssistedRequest {
  serial += 1
  return {
    id: `AR-C${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'T. Bello',
    createdAt: 1,
    status: 'draft',
    phase: 'confirmed',
    asking: null,
    chat: [{ id: 1, from: 'assistant', text: 'Thank you for confirming.', at: 1 }],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, v(value)])),
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `case-key-${serial}-${Math.random().toString(36).slice(2)}`,
    audit: [],
    ...extra,
  }
}

// The guest demo's situations (features/guest/scenarios.ts), as confirmed.
const TRANSFER = { customerName: 'Kehinde Ogundeyi', complaintType: 'Transfer not received', amount: '250000', txnDate: '2026-11-10', txnType: 'Transfer', channel: 'Mobile app', resolution: 'Refund or reverse it', accountNumber: '0123456789' }
const TWICE = { customerName: 'Adaeze Okafor', complaintType: 'Debited twice', amount: '18500', txnDate: '2026-11-09', txnType: 'Card payment', channel: 'POS terminal', resolution: 'Refund or reverse it', accountNumber: '2034567891' }
const PIDGIN = { customerName: 'Chinedu Eze', complaintType: 'Unrecognised debit', amount: '45000', txnDate: '2026-11-10', txnType: 'Other', channel: 'Not sure', resolution: 'Investigate and explain', accountNumber: '4021938475' }

/** Look into it the way the store does: start, then one update per step. */
async function lookInto(r: AssistedRequest, policy?: Policy): Promise<AssistedRequest> {
  let next = speaking(r.language, () => startCase(r, NOW))
  for await (const c of investigate(r, { pace: 0, now: () => NOW, ...(policy ? { policy } : {}) })) next = speaking(r.language, () => applyCase(next, c, NOW))
  return next
}
const said = (r: AssistedRequest) => r.chat.filter((m) => m.from === 'assistant').map((m) => m.text)

const caseOf = (over: Partial<CaseFile>): CaseFile => ({ state: 'done', checks: [], startedAt: NOW, ticket: 'CMP-SBX-123456', ...over })

describe('when to expect it, in plain words', () => {
  it('rounds up to the hour and says the day plainly', () => {
    expect(dueWords(NOW + 24 * 3_600_000, NOW, EN)).toBe('tomorrow, 3 pm')
    expect(dueWords(new Date(2026, 10, 11, 17, 0).getTime(), NOW, EN)).toBe('today, 5 pm')
    expect(dueWords(NOW + 72 * 3_600_000, NOW, EN)).toBe('Saturday, 3 pm')
    expect(dueWords(NOW + 10 * 24 * 3_600_000, NOW, EN)).toBe('Saturday 21 November, 3 pm')
    expect(dueWords(new Date(2026, 10, 12, 9, 0).getTime(), NOW, EN)).toBe('tomorrow, 9 am')
  })

  it('says when the transaction happened', () => {
    expect(whenWords(new Date(2026, 10, 10, 15, 12).getTime(), NOW, EN)).toBe('yesterday, 3:12 pm')
    expect(whenWords(new Date(2026, 10, 11, 8, 5).getTime(), NOW, PCM)).toBe('today, 8:05 am')
  })
})

describe('what the customer sees', () => {
  it('shows a person by first name and initial, a shop as it is', () => {
    expect(partName('ADEBAYO KUNLE', true)).toBe('ADEBAYO K.')
    expect(partName('OGUNDEYI T.', true)).toBe('OGUNDEYI T.')
    expect(partName('GOODLIFE MART LEKKI', false)).toBe('GOODLIFE MART LEKKI')
  })

  it('names the payment network asked again as the dispute with the other bank', () => {
    const c = caseOf({ checks: [{ kind: 'network', state: 'problem', at: 1 }, { kind: 'network', state: 'checking', at: 2 }] })
    expect(stepWords(c, 0, EN)).toBe('No clear answer from the payment network')
    expect(stepWords(c, 1, EN)).toBe('Asking the other bank directly')
    expect(stepWords(c, 1, PCM)).toBe('I dey ask the other bank direct')
  })

  it('never keeps a long number in the audit trail', () => {
    expect(maskNumbers('NIBSS: received, session 000013261110143012345678901234')).toBe('NIBSS: received, session ••••1234')
    expect(maskNumbers('Account ••••6789 · card ••••1234')).toBe('Account ••••6789 · card ••••1234')
  })

  it('says who approved it in a sentence', () => {
    expect(byWords('You, at the desk (demo)')).toBe('you, at the desk (demo)')
    expect(byWords('T. Bello')).toBe('T. Bello')
  })
})

describe('one line per outcome, with the ticket and the time', () => {
  const due = NOW + 24 * 3_600_000
  const txn = { id: 't1', amount: 250000, at: NOW, channel: 'Mobile app', toBank: 'Lagoon Bank', network: 'failed' as const }
  const cases: [string, CaseFile, RegExp][] = [
    ['refund-ready', caseOf({ state: 'approval', outcome: 'refund-ready', txn, action: { kind: 'refund', amount: 250000, byAssisa: false }, due }), /didn’t go through\. So I’ve prepared a refund of ₦250,000.*CMP-SBX-123456\. The money should be back by tomorrow, 3 pm\./],
    ['refunded alone', caseOf({ outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true } }), /^Good news, Ada\. You were charged twice, so I’ve reversed the extra ₦18,500/],
    ['already back', caseOf({ outcome: 'already-back', txn }), /already put the ₦250,000 back/],
    ['went through', caseOf({ outcome: 'went-through', txn: { ...txn, network: 'credited' } }), /reached Lagoon Bank\. Please ask the person/],
    ['dispute', caseOf({ outcome: 'dispute-raised', txn, due: NOW + 72 * 3_600_000 }), /asked Lagoon Bank directly .* by Saturday, 3 pm/],
    ['card blocked', caseOf({ outcome: 'card-blocked', action: { kind: 'block-card', byAssisa: true, card: '4821' }, txn: { ...txn, amount: 45000 }, due }), /blocked your card ending in 4821.*the ₦45,000/],
    ['not found', caseOf({ state: 'staff', outcome: 'not-found' }), /couldn’t find a matching transaction/],
    ['with staff', caseOf({ state: 'staff', outcome: 'with-staff' }), /staff member will take it from here/],
  ]
  for (const [name, c, line] of cases) {
    it(name, () => expect(outcomeLine(c, ', Ada', NOW, EN)).toMatch(line))
  }

  it('without a ticket, says the staff member will log it', () => {
    expect(outcomeLine(caseOf({ ticket: undefined, outcome: 'with-staff', state: 'staff' }), '', NOW, EN)).toBe('The staff member will take it from here, and log it for you.')
  })

  it('in Pidgin too, with the same ticket and time', () => {
    const line = outcomeLine(cases[0][1], ', Ada', NOW, PCM)
    expect(line).toContain('CMP-SBX-123456')
    expect(line).toContain('tomorrow, 3 pm')
    expect(line).toMatch(/^I don find am, Ada\./)
  })

  it('says which of the bank’s rules applied: on watch a person approves every money move; acting has a limit to be over', () => {
    const prepared = caseOf({ action: { kind: 'reverse-duplicate', amount: 25000, byAssisa: false } })
    // On watch (every bank's starting point): no limit is mentioned, because she has none.
    expect(ruleWords(prepared)).toEqual({ did: 'Prepared a reversal of ₦25,000 for you to approve', rule: 'The bank’s rule: moving money back needs a staff member.' })
    // A bank that lets her act within limits.
    expect(ruleWords(prepared, ACT)?.rule).toMatch(/needs a staff member\. It’s over the ₦20,000/)
    expect(ruleWords(caseOf({ action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true } }), ACT)?.rule).toMatch(/up to ₦20,000/)
    expect(ruleWords(caseOf({ action: { kind: 'block-card', byAssisa: true, card: '4821' } }), ACT)?.did).toBe('Blocked card ••••4821 at once')
  })
})

describe('the case in the conversation and the records', () => {
  it('starts once, with the case card on her line and an empty case file', () => {
    const r = confirmed(TRANSFER)
    expect(mayInvestigate(r)).toBe(true)
    const started = startCase(r, NOW)
    expect(started.chat.at(-1)).toMatchObject({ from: 'assistant', text: EN.caseStart, caseCard: true })
    expect(started.caseFile).toEqual({ state: 'checking', checks: [], startedAt: NOW })
    expect(mayInvestigate(started)).toBe(false)
    expect(startCase(started)).toBe(started)
  })

  it('at the kiosk, a debit they don’t recognise: she sends them to the desk now (a card can’t wait), still saying nothing about the account', async () => {
    const r = await lookInto(confirmed(PIDGIN, { channel: 'kiosk', identity: { state: 'not-checked' } }))
    expect(r.caseFile).toMatchObject({ state: 'staff', outcome: 'with-staff' })
    expect(said(r).at(-1)).toBe(EN.caseSayAtDeskNow({ to: ', Chinedu' }))
    expect(said(r).at(-1)).toMatch(/go to the desk now/)
    expect(said(r).join(' ')).not.toMatch(/45,000|d{4}/)
    // In Pidgin too.
    const p = await lookInto(confirmed(PIDGIN, { channel: 'kiosk', identity: { state: 'not-checked' }, language: 'pcm' }))
    expect(said(p).at(-1)).toBe(PCM.caseSayAtDeskNow({ to: ', Chinedu' }))
  })

  it('at the kiosk, when she blocked the card herself: she says so, then only the ID at the desk', async () => {
    // A blocked card needs the customer's ID before the bank goes on; nothing else is waiting.
    const r = await lookInto(confirmed(PIDGIN, { channel: 'kiosk', identity: { state: 'not-checked' } }), ACT)
    expect(r.caseFile?.outcome).toBe('card-blocked')
    expect(r.caseFile?.action?.byAssisa).toBe(true)
    const last = said(r).at(-1)!
    expect(last).toBe(EN.caseSaySafeNow({ to: ', Chinedu' }))
    expect(last).not.toMatch(/go to the desk now|waiting for you|ready for the staff/i)
    // It says what she did, so the visitor can see the work happened, and the one thing left.
    expect(last).toMatch(/blocked your card/)
    expect(last).toMatch(/show your ID at the desk/)
    // And still nothing about the account (this screen is public, before the ID check).
    expect(said(r).join(' ')).not.toMatch(/45,000|\d{4}/)
  })

  it('at the kiosk, when the card is still at risk: she does send them to the desk, and says why', async () => {
    // The other half: where the bank keeps blocking for staff, the card is still open, so the trip is
    // real and she must not pretend otherwise.
    const r = await lookInto(confirmed(PIDGIN, { channel: 'kiosk', identity: { state: 'not-checked' } }))
    expect(r.caseFile?.action).toBeUndefined()
    expect(said(r).at(-1)).toBe(EN.caseSayAtDeskNow({ to: ', Chinedu' }))
    expect(said(r).at(-1)).toMatch(/needs to make your card safe/)
  })

  it('at the kiosk, a refund to approve: only the ID at the desk, and nothing about the account', async () => {
    const r = await lookInto(confirmed(TRANSFER, { channel: 'kiosk', identity: { state: 'not-checked' } }))
    expect(said(r)).toContain(EN.caseStartKiosk)
    expect(said(r).at(-1)).toBe(EN.caseSayAtDesk({ to: ', Kehinde' }))
    expect(said(r).at(-1)).toBe('One more step, Kehinde: please show your ID at the desk.')
    expect(said(r).join(' ')).not.toMatch(/250,000|6789/)
    expect(r.caseFile?.state).toBe('approval')
    const p = await lookInto(confirmed(TRANSFER, { channel: 'kiosk', identity: { state: 'not-checked' }, language: 'pcm' }))
    expect(said(p).at(-1)).toBe('One more thing remain, Kehinde: abeg show your ID for the desk.')
  })

  // A debit they don't recognise, made by transfer on the app (not the card): logged for the fraud
  // team to look into, and nothing in it needs their ID. They may go.
  const BY_APP = { ...PIDGIN, txnType: 'Transfer', channel: 'Mobile app', accountNumber: '3012345678' }

  it('at the kiosk, logged for the bank to look into: they can go, and the bank reaches them on the phone they gave', async () => {
    const r = await lookInto(confirmed({ ...BY_APP, phone: '08031234567' }, { channel: 'kiosk', identity: { state: 'not-checked' } }))
    expect(r.caseFile).toMatchObject({ state: 'staff', outcome: 'with-staff' })
    expect(needsDesk(r.caseFile)).toBe(false)
    expect(said(r).at(-1)).toBe('You can go now, Chinedu. The bank will contact you on the phone number you gave.')
    // One closing line: nothing about the desk, no promise of an outcome or a time.
    const closing = said(r).slice(said(r).indexOf(EN.caseStartKiosk) + 1)
    expect(closing).toHaveLength(1)
    expect(closing[0]).not.toMatch(/desk|will be|by (today|tomorrow)|refund/i)
    const p = await lookInto(confirmed({ ...BY_APP, phone: '08031234567' }, { channel: 'kiosk', identity: { state: 'not-checked' }, language: 'pcm' }))
    expect(said(p).at(-1)).toBe('You fit go now, Chinedu. The bank go reach you for the phone number wey you give.')
  })

  it('with no phone: the email they gave, or else keep the ticket, never a call nobody can make', async () => {
    const byEmail = await lookInto(confirmed({ ...BY_APP, email: 'c.eze@example.com' }, { channel: 'kiosk', identity: { state: 'not-checked' } }))
    expect(said(byEmail).at(-1)).toBe(EN.caseSayCanGoEmail({ to: ', Chinedu' }))
    const neither = await lookInto(confirmed(BY_APP, { channel: 'kiosk', identity: { state: 'not-checked' }, language: 'pcm' }))
    expect(said(neither).at(-1)).toBe(PCM.caseSayCanGoKeep({ to: ', Chinedu' }))
    expect(said(neither).at(-1)).not.toMatch(/phone|email|call/i)
  })

  it('the desk only when the next step needs their ID', () => {
    expect(needsDesk(caseOf({ state: 'approval', outcome: 'refund-ready', action: { kind: 'refund', amount: 5000, byAssisa: false } }))).toBe(true)
    expect(needsDesk(caseOf({ outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 5000, byAssisa: true } }))).toBe(true)
    expect(needsDesk(caseOf({ outcome: 'card-blocked', action: { kind: 'block-card', byAssisa: true, card: '4821' } }))).toBe(true)
    expect(needsDesk(caseOf({ state: 'staff', outcome: 'with-staff', reason: 'Urgent: block the card now' }))).toBe(true)
    expect(needsDesk(caseOf({ state: 'staff', outcome: 'not-found' }))).toBe(true)
    // Logged for the bank to look into, or nothing at the bank to do: no desk.
    expect(needsDesk(caseOf({ state: 'staff', outcome: 'with-staff', reason: 'The fraud team checks the sign-in' }))).toBe(false)
    expect(needsDesk(caseOf({ outcome: 'went-through' }))).toBe(false)
    expect(needsDesk(caseOf({ outcome: 'already-back' }))).toBe(false)
    expect(needsDesk(caseOf({ outcome: 'dispute-raised', action: { kind: 'dispute', amount: 5000, byAssisa: true } }))).toBe(false)
    expect(needsDesk({ state: 'checking' })).toBe(false)
  })

  it('a failed transfer: found, refund prepared, approved, money back', async () => {
    let r = await lookInto(confirmed(TRANSFER))
    expect(r.caseFile?.outcome).toBe('refund-ready')
    expect(r).toMatchObject({ status: 'submitted', referenceSource: 'sandbox', reference: r.caseFile?.ticket })
    expect(said(r).at(-1)).toMatch(/^I’ve found it, Kehinde\. The payment network says your transfer didn’t go through\./)
    // The key moments are in the audit trail, by Assisa, with no long number.
    const actions = r.audit.filter((a) => a.actor === 'Assisa').map((a) => a.action)
    expect(actions).toEqual(expect.arrayContaining(['Started looking into the complaint', 'Found the account', 'Found the transaction', 'Payment network answered', 'Opened a complaint ticket', 'Prepared a refund for approval']))
    expect(r.audit.map((a) => a.detail ?? '').join(' ')).not.toMatch(/\d{8,}/)
    // Said once, however many steps came after the outcome.
    expect(said(r).filter((t) => t.startsWith('I’ve found it')).length).toBe(1)

    // The decision and its audit line come from the server (server/cases.ts); the screen the customer
    // is in front of then says it.
    const by = 'You, at the desk (demo)'
    const paid = await approveCase(r, by, { now: () => NOW })
    r = sayDecision(applyDecision(r, paid, [{ at: Date.now(), actor: by, action: 'Approved the refund', detail: '₦250,000 · from the console' }]))
    expect(r.caseFile).toMatchObject({ state: 'done', outcome: 'refunded', action: { approvedBy: by } })
    expect(said(r).at(-1)).toBe('Good news, Kehinde. ₦250,000 is back in your account.')
    expect(r.audit.at(-1)).toMatchObject({ actor: by, action: 'Approved the refund' })
    expect(guestSolved(r.caseFile!).line).toMatch(/payment network.*a staff member approved it/)
  })

  it('a double charge, on watch: the reversal is prepared and waits for a staff member, and she says so', async () => {
    const r = await lookInto(confirmed(TWICE))
    expect(r.caseFile).toMatchObject({ state: 'approval', outcome: 'refund-ready', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: false } })
    expect(said(r).at(-1)).toMatch(/^I’ve found it, Adaeze\. .*a staff member is approving it now\. Your ticket number is CMP-/)
    expect(r.audit.some((a) => a.action === 'Reversed the duplicate')).toBe(false)
  })

  it('a double charge under the limit, at a bank that lets her act: reversed by Assisa alone', async () => {
    const r = await lookInto(confirmed(TWICE), ACT)
    expect(r.caseFile).toMatchObject({ state: 'done', outcome: 'refunded', action: { byAssisa: true } })
    expect(said(r).at(-1)).toMatch(/^Good news, Adaeze\. You were charged twice/)
    expect(r.audit.some((a) => a.action === 'Reversed the duplicate')).toBe(true)
  })

  it('a debit they don’t recognise, in Pidgin, on watch: she doesn’t touch the card; the staff member takes it, urgently', async () => {
    const r = await lookInto(confirmed(PIDGIN, { language: 'pcm' }))
    expect(r.caseFile).toMatchObject({ state: 'staff', outcome: 'with-staff' })
    expect(r.caseFile?.action).toBeUndefined()
    expect(r.caseFile?.reason).toMatch(/^Urgent: block the card ending \d{4} now/)
    expect(said(r)).toContain(PCM.caseStart)
    expect(said(r).at(-1)).toMatch(/^I don log your complaint, Chinedu, and the staff go handle am from here\. Your ticket number na CMP-/)
  })

  it('a debit they don’t recognise, in Pidgin, at a bank that lets her act: the card is blocked at once', async () => {
    const r = await lookInto(confirmed(PIDGIN, { language: 'pcm' }), ACT)
    expect(r.caseFile?.outcome).toBe('card-blocked')
    expect(said(r).at(-1)).toMatch(/^Make your money dey safe, Chinedu, I don block your card wey end with \d{4}/)
  })

  it('“I’ll handle it”: nothing is paid, and she says the staff member takes it', async () => {
    let r = await lookInto(confirmed(TRANSFER))
    r = sayDecision(applyDecision(r, declineCase(r.caseFile!, 'T. Bello', NOW), [{ at: Date.now(), actor: 'T. Bello', action: 'Chose to handle it' }]))
    expect(r.caseFile).toMatchObject({ state: 'staff', outcome: 'with-staff', action: { declinedBy: 'T. Bello' } })
    expect(said(r).at(-1)).toMatch(/^The staff member will take it from here, Kehinde, and help you with it themselves\. Your ticket number is CMP-/)
  })

  it('checks that stop half-way go to a staff member', () => {
    const r = caseStopped(startCase(confirmed(TRANSFER), NOW), NOW)
    expect(r.caseFile).toMatchObject({ state: 'staff', outcome: 'with-staff' })
    expect(said(r).at(-1)).toBe('The staff member will take it from here, Kehinde, and log it for you.')
  })

  it('is not started for “Something else”, another form, or an unconfirmed one', () => {
    expect(mayInvestigate(confirmed({ ...TRANSFER, complaintType: 'Something else' }))).toBe(false)
    expect(mayInvestigate(confirmed(TRANSFER, { confirmedVersion: null }))).toBe(false)
    expect(mayInvestigate(confirmed(TRANSFER, { workflowId: 'account-opening' }))).toBe(false)
  })
})
