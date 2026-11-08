// A real test of the debit card form, by voice (8 Nov 2026), and what it showed. Synthetic values only.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue, Workflow } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { readback, readbackCard, respond } from '../../src/features/assistant/agent'
import { emailIn } from '../../src/features/assistant/understand'
import { likelyFullName } from '../../src/features/language/names'
import { normalise, type RawField, type RawForm } from '../../src/features/forms/normalise'

const FORM: Workflow = {
  id: 'test-debit-voice-v1',
  name: 'Debit Card Application Form',
  summary: 'A debit card.',
  identityRequired: false,
  identityReason: '',
  fields: [
    { key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false },
    { key: 'usd', label: 'US Dollar Domiciliary Account', kind: 'choice', options: ['Yes', 'No'], route: 'ai', required: true, critical: false, question: 'Do you have a US Dollar Domiciliary Account?' },
    { key: 'usdNumber', label: 'US Dollar domiciliary account number', kind: 'account', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked', when: { key: 'usd', is: 'Yes' } },
    { key: 'phone', label: 'Telephone number', kind: 'phone', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked' },
    { key: 'mobileNumber', label: 'Mobile number', kind: 'phone', route: 'ai', required: true, critical: false, spoken: 'masked', shown: 'masked', question: 'What is your mobile number?' },
    { key: 'cardHolder', label: 'Card holder name', kind: 'text', route: 'ai', required: false, critical: false, question: 'What is the card holder name?' },
    { key: 'firstDate', label: 'First authorised signatory date', kind: 'date', route: 'ai', required: true, critical: false },
    { key: 'secondDate', label: 'Second authorised signatory date', kind: 'date', route: 'ai', required: true, critical: false },
    { key: 'termsDate', label: 'Authorised signatory date', kind: 'date', route: 'ai', required: true, critical: false },
  ],
}
registerForms([FORM])

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const request = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking']): AssistedRequest =>
  ({
    id: 'AR-VOICE', workflowId: FORM.id, branch: 'Yaba Branch', staffName: 'T. Bello', createdAt: 1, status: 'draft', phase, asking,
    chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  }) as AssistedRequest

describe('the name', () => {
  it('“Oluwatosin” is never changed to “Oluwatoyin” (two real names, one letter apart)', () => {
    expect(likelyFullName('Oyerinde Emmanuel Oluwatosin')).toBe('Oyerinde Emmanuel Oluwatosin')
    // A name heard as two words is still put back together ("Chukwu Emeke" → "Chukwuemeka").
    expect(likelyFullName('Chukwu Emeke')).toBe('Chukwuemeka')
  })

  it('“O, not Oluwatoyin, Oluwatosin. O-L-U-W-A-T-O-S-I-N.” puts that one name right', () => {
    const turn = respond(request('ask', { customerName: v('Oyerinde Emmanuel Oluwatoyin') }, { key: 'customerName', mode: 'ask', tries: 1 }), 'O, not Oluwatoyin, Oluwatosin. O-L-U-W-A-T-O-S-I-N.', undefined, { spoken: true })
    expect(turn.values?.[0]).toMatchObject({ key: 'customerName', value: { value: 'Oyerinde Emmanuel Oluwatosin' } })
  })
})

describe('“same as …”', () => {
  const before = { customerName: v('Oyerinde Emmanuel Oluwatosin'), usd: v('No'), phone: v('09020445004') }

  it('“It is the same as the telephone number” gives the mobile number', () => {
    const turn = respond(request('ask', before, { key: 'mobileNumber', mode: 'ask' }), 'It is the same as the telephone number.')
    expect(turn.values?.[0]).toMatchObject({ key: 'mobileNumber', value: { value: '09020445004' } })
    expect(turn.say[0]).toBe('Thank you. I’ve used your telephone number for the mobile number.')
  })

  it('“Same as my account name” gives the card holder’s name, never those words', () => {
    const turn = respond(request('ask', { ...before, mobileNumber: v('09020445004') }, { key: 'cardHolder', mode: 'ask' }), 'Same as my account name.')
    expect(turn.values?.[0]).toMatchObject({ key: 'cardHolder', value: { value: 'Oyerinde Emmanuel Oluwatosin' } })
  })
})

describe('the read-back', () => {
  const all = {
    customerName: v('Oyerinde Emmanuel Oluwatosin'), usd: v('No'), phone: v('09020445004'), mobileNumber: v('09020445004'), cardHolder: v('Oyerinde Emmanuel Oluwatosin'),
    firstDate: v('2026-10-10'), secondDate: v('2026-10-10'), termsDate: v('2026-10-10'),
  }

  it('the same date is said once, for all three, in plain words: not three times like a loop', () => {
    const said = readback(all, FORM).say.join(' ')
    expect(said).toContain('Your first authorised signatory date, second authorised signatory date and authorised signatory date are all 10 October 2026.')
    expect(said.match(/10 October 2026/g)).toHaveLength(1)
    expect(said).toContain('Your telephone number and mobile number all end in 5004.')
  })

  it('a detail that no longer applies (the US Dollar account number, after “No”) is not shown', () => {
    expect(readbackCard(all, FORM).map((r) => r.key)).not.toContain('usdNumber')
  })
})

describe('reading the form', () => {
  it('the name’s own label printed again (“(ACCOUNT NAME)” on the terms page) is not asked again', () => {
    const raw: RawForm = {
      form_name: 'Debit Card Application Form', institution: null, summary: 'A test.', readable: true, problems: [], identity_needed: false, identity_reason: null,
      sections: [{
        title: 'Details',
        fields: [
          { label: 'Account name', printed_text: 'Account Name', kind: 'longtext', box: { x: 0.54, y: 0.28, w: 0.39, h: 0.03 } },
          { label: 'Mobile number', printed_text: 'Mobile Number', kind: 'phone', box: { x: 0.54, y: 0.55, w: 0.28, h: 0.018 } },
          { label: 'Account name for agreement', printed_text: '(ACCOUNT NAME)', kind: 'text', page: 2, box: { x: 0.53, y: 0.56, w: 0.4, h: 0.016 } },
        ].map((f) => ({ who_fills: 'customer', sensitive: 'none', required: true, options: [], question: 'What is it?', simpler: 'What is it?', ask_for: null, only_if: null, page: 1, option_boxes: [], ...f }) as RawField),
      }],
    }
    const r = normalise(raw, 'f', [{ w: 1000, h: 1414 }, { w: 1000, h: 1414 }])
    if (!r.ok) throw new Error(r.problems.join())
    expect(r.form.fields.map((f) => f.key)).toEqual(['customerName', 'phone'])
    expect(r.form.fields[0].place?.also).toEqual([{ page: 2, box: { x: 0.53, y: 0.56, w: 0.4, h: 0.016 } }])
  })
})

it('an email followed by another sentence: only the email', () => {
  expect(emailIn('Emmanuel Tosin 2017 at gmail dot com. Write it out like this.')).toBe('emmanueltosin2017@gmail.com')
})

describe('a second voice test of the debit card form', () => {
  const given = { customerName: v('Oyerinde Emmanuel Oluwatosin'), usd: v('Yes'), phone: v('09020445004'), mobileNumber: v('09020445004') }

  it('“I don’t have it” for a detail the form needs: moves on, never round in circles', () => {
    const turn = respond(request('ask', given, { key: 'usdNumber', mode: 'ask' }), 'I don’t have it. I don’t have. I don’t understand.')
    expect(turn.values?.[0]).toMatchObject({ key: 'usdNumber', value: { skipped: true } })
    expect(turn.say[0]).toBe('That’s alright. The staff member will help you with it before the form is sent.')
    expect(turn.asking?.key).not.toBe('usdNumber')
  })

  it('“Same as my phone number, my mobile number”: two named, the same answer, so that answer', () => {
    const turn = respond(request('ask', { ...given, usdNumber: v('2059394884') }, { key: 'cardHolder', mode: 'ask' }), 'Same as my account name.')
    expect(turn.values?.[0]).toMatchObject({ value: { value: 'Oyerinde Emmanuel Oluwatosin' } })
    const gsm: Workflow = { ...FORM, id: 'test-debit-voice-v2', fields: [...FORM.fields, { key: 'gsm', label: 'Nominated GSM number', kind: 'phone', route: 'ai', required: false, critical: false }] }
    registerForms([gsm])
    const twice = respond({ ...request('ask', given, { key: 'gsm', mode: 'ask' }), workflowId: gsm.id }, 'Same as my phone number, my mobile number.')
    expect(twice.values?.[0]).toMatchObject({ key: 'gsm', value: { value: '09020445004' } })
  })

  it('a date said back in plain words: “10 September 2026”, not “Thu, 10 Sept 2026”', () => {
    const turn = respond(request('ask', { ...given, usdNumber: v('2059394884'), cardHolder: v('Oyerinde Emmanuel') }, { key: 'firstDate', mode: 'ask' }), '10th of September 2026.')
    expect(turn.say.join(' ')).toContain('10 September 2026')
  })
})
