// The whole conversation that exposed the problems, end to end, through the same state updates the
// app uses (applyTurn, applyIdentity). Rules only, so it runs free; AI behaviour is covered elsewhere.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { submissionPayload } from '../../src/features/request/payload'
import { applyIdentity, applyTurn } from '../../src/features/request/requestOps'
import { opening, readbackCard, respond } from '../../src/features/assistant/agent'
import { emailIn } from '../../src/features/assistant/understand'

function newRequest(): AssistedRequest {
  const blank: AssistedRequest = {
    id: 'AR-TEST',
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'A. Johnson',
    createdAt: Date.now(),
    status: 'draft',
    phase: 'greet',
    asking: null,
    chat: [],
    notice: null,
    identity: { state: 'not-checked' },
    narrative: '',
    quarantined: 0,
    values: {},
    version: 0,
    confirmedVersion: null,
    handoff: 'sandbox',
    idempotencyKey: 'test-key',
    audit: [],
  }
  return applyTurn(blank, opening())
}

/** Everything Assisa said since the customer last spoke. */
const lastSaid = (r: AssistedRequest) => {
  const i = r.chat.map((m) => m.from).lastIndexOf('customer')
  return r.chat.slice(i + 1).filter((m) => m.from === 'assistant').map((m) => m.text).join(' ')
}

describe('the full conversation recovers from every correction without restarting', () => {
  it('runs from "Speak" to a confirmed, masked read-back and an exact submission', () => {
    let r = newRequest()
    const say = (text: string) => {
      r = applyTurn(r, respond(r, text))
      return lastSaid(r)
    }

    // 1-2. Speak, name, the bank's identity check.
    say('Speak')
    expect(r.phase).toBe('name')
    say('Oyerinde Emmanuel')
    expect(r.phase).toBe('identity')
    r = applyIdentity(r, 'verified', 'IDV-test')
    // The check confirms the person; with no name from the bank, the name stays the customer's own.
    expect(r.identity.state).toBe('verified')
    expect(r.values.customerName?.verified).toBeUndefined()
    // 3. The paper form's order: the customer's details first, from the account number.
    expect(r.asking?.key).toBe('accountNumber')
    // The customer corrects their own name (no name came from the bank's record), then answers.
    say('My full name is Oyerinde Ayomikun Samuel')
    expect(r.values.customerName?.value).toBe('Oyerinde Ayomikun Samuel')
    expect(r.staffChecks ?? []).toHaveLength(0)
    expect(lastSaid(r)).toMatch(/account number/i)
    say('2059394884')

    // 4-5. Phone, then a correction while asked for the email.
    say('0902 054 5004')
    expect(r.asking?.key).toBe('email')
    say('No, not five four. It is four four.')
    expect(r.values.phone?.value).toBe('0902 044 5004')
    expect(r.asking?.key).toBe('email')

    // 6-7. Email with numbers said as words: checked, then confirmed.
    expect(lastSaid(r)).not.toContain('emmanueltosinthirtyseventeen')
    say('Emmanuel Tosin thirty seventeen at gmail dot com')
    expect(r.asking).toMatchObject({ key: 'email', mode: 'check' })
    expect(lastSaid(r)).toContain('E, M, M, A, N, U, E, L, T, O, S, I, N, 3, 0, 1, 7, at gmail dot com')
    say('Yes')
    expect(r.values.email).toMatchObject({ value: 'emmanueltosin3017@gmail.com', checked: true })

    // 8. Address: the customer's details are done, so the complaint begins with their story.
    say('27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta, Ogun State')
    expect(r.phase).toBe('story')

    // 9-10. The transfer problem, with the amount.
    say('I made a transfer of 200,000 naira to my friend and it never reached him')
    expect(r.values.complaintType?.value).toBe('Transfer not received')
    expect(r.values.amount?.value).toBe('200000')
    expect(r.values.channel).toBeUndefined() // "transfer" is not a channel
    expect(r.asking?.key).toBe('txnDate')

    // 11. An unclear date, then the right one.
    say('Last Tuesday')
    expect(r.asking).toMatchObject({ key: 'txnDate', mode: 'check' })
    say('No')
    say('6th of September 2025')
    expect(r.values.txnDate?.value).toBe('2025-09-06')

    say('On the mobile app')
    expect(r.values.channel?.value).toBe('Mobile app')

    // 12. No reference.
    expect(r.asking?.key).toBe('txnRef')
    say('I don’t have one')
    expect(r.values.txnRef?.skipped).toBe(true)

    // 13. What they want from the bank is the last box: then the read-back, masked.
    say('Refund or reverse it')
    expect(r.phase).toBe('readback')
    let card = readbackCard(r.values).map((row) => row.display).join(' ')
    for (const full of ['2059394884', '0902 044 5004', 'emmanueltosin3017@', 'Olumorefẹdayo Estate']) expect(card).not.toContain(full)

    // 14-16. "Something is wrong" → which detail → the email → the right one.
    say('Something is wrong')
    expect(lastSaid(r)).toBe('No problem. Which detail would you like to correct?')
    say('The email.')
    expect(lastSaid(r)).toMatch(/correct email address/)
    say('emmanuel.tosin3017@gmail.com')
    expect(r.values.email?.value).toBe('emmanuel.tosin3017@gmail.com')

    // 17-18. No full read-back again: a short update, the card on screen (still masked), more changes?
    expect(r.phase).toBe('correct')
    expect(lastSaid(r)).toMatch(/The review on your screen has been updated\. Is there anything else you’d like to change\?/)
    card = readbackCard(r.values).map((row) => row.display).join(' ')
    expect(card).toContain('••••••4884')
    expect(card).not.toContain('emmanuel.tosin3017@')
    say('No, that’s all')
    expect(lastSaid(r)).toMatch(/Is everything on the screen correct now\?/)
    expect(r.confirmedVersion).toBeNull() // "that's all" is not a confirmation

    // 19. Confirmed.
    say('Yes, that’s correct')
    expect(r.confirmedVersion).toBe(r.version)

    // 20. The submission has every exact value.
    expect(submissionPayload(r)).toMatchObject({
      customerName: 'Oyerinde Ayomikun Samuel',
      complaintType: 'Transfer not received',
      txnType: 'Transfer',
      amount: '200000',
      txnDate: '2025-09-06',
      channel: 'Mobile app',
      txnRef: '',
      resolution: 'Refund or reverse it',
      phone: '0902 044 5004',
      email: 'emmanuel.tosin3017@gmail.com',
      address: '27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta, Ogun State',
      accountNumber: '2059394884',
    })
  })
})

describe('identity and bank records', () => {
  it('details from the bank’s records are confirmed, not asked for again', () => {
    let r = newRequest()
    r = applyTurn(r, respond(r, 'Speak'))
    r = applyTurn(r, respond(r, 'Oyerinde Emmanuel'))
    r = applyIdentity(r, 'verified', 'IDV-test', { phone: '0902 044 5004', accountNumber: '2059394884' })
    expect(r.values.phone).toMatchObject({ value: '0902 044 5004', source: 'system' })
    // The account number is the first box after the name, and it came from the bank: confirmed, masked.
    expect(r.asking).toMatchObject({ key: 'accountNumber', mode: 'check' })
    expect(r.asking?.mode).not.toBe('ask')
    r = applyTurn(r, respond(r, 'Yes'))
    // Then the phone number, from the bank too.
    expect(r.asking).toMatchObject({ key: 'phone', mode: 'check' })
    expect(lastSaid(r)).toMatch(/From the bank’s records, I have your phone number, ending in 5004\. Is that still right\?$/)
  })
  it('a name from the bank’s record that differs from what was said goes to staff', () => {
    let r = newRequest()
    r = applyTurn(r, respond(r, 'Speak'))
    r = applyTurn(r, respond(r, 'Oyerinde'))
    r = applyIdentity(r, 'verified', 'IDV-test', { customerName: 'Oyerinde Emmanuel Oluwatosin' })
    expect(r.values.customerName).toMatchObject({ value: 'Oyerinde Emmanuel Oluwatosin', verified: true })
    expect(r.staffChecks?.[0]).toMatchObject({ key: 'customerName', said: 'Oyerinde' })
  })
})

describe('email numbers', () => {
  it('digit by digit is read as digits; whole numbers are read too, and checked', () => {
    expect(emailIn('Emmanuel Tosin three zero one seven at gmail dot com')).toBe('emmanueltosin3017@gmail.com')
    expect(emailIn('Emmanuel Tosin thirty seventeen at gmail dot com')).toBe('emmanueltosin3017@gmail.com')
    expect(emailIn('ada twenty one at yahoo dot com')).toBe('ada21@yahoo.com')
  })
})
