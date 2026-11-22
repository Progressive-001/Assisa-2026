// Regressions from the user's live test (1 Nov 2026). Each one failed live; each must stay fixed.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { readback, readbackCard, respond } from '../../src/features/assistant/agent'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { date, understand } from '../../src/features/assistant/understand'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const req = (phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null) =>
  ({ phase, values, asking, chat: [] }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const valueOf = (t: ReturnType<typeof respond>, key: string) => t.values?.find((u) => u.key === key)?.value
const today = new Date(2026, 10, 1)
const sofar = {
  customerName: v('Oyerinde Emmanuel'),
  complaintType: v('Transfer not received'),
  amount: v('200000'),
  txnDate: v('2025-09-06'),
  channel: v('Mobile app'),
  txnRef: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  resolution: v('Refund or reverse it'),
  txnType: v('Transfer'),
  phone: v('0902 044 5004'),
  email: { value: '', source: 'customer' as const, skipped: true, at: 1 },
}

describe('1. an explicit year is kept', () => {
  it('"6th of September 2025" is 2025-09-06, not this year', () => {
    expect(date('6th of September 2025', today)?.value).toBe('2025-09-06')
    expect(date('September 6, 2025', today)?.value).toBe('2025-09-06')
    expect(date('6 Sept 2025', today)?.value).toBe('2025-09-06')
    expect(date('the sixth of September twenty twenty-five'.replace('sixth', '6th'), today)?.value).toBe('2025-09-06')
  })
  it('as an answer, it is stored exactly', () => {
    const t = respond(req('ask', { customerName: v('Oyerinde Emmanuel') }, { key: 'txnDate', mode: 'ask' }), 'It was 6th of September 2025')
    expect(valueOf(t, 'txnDate')?.value).toBe('2025-09-06')
  })
  it('without a year, the most recent such day', () => {
    expect(date('6th of September', today)?.value).toBe('2026-09-06')
  })
})

describe('"two fifty thousand" is ₦250,000 (2 Nov live test: it was read as ₦52,000)', () => {
  const amountFor = (said: string) =>
    respond(req('ask', { customerName: v('Kehinde Ogundeyi') }, { key: 'amount', mode: 'ask' }), said).values?.find((u) => u.key === 'amount')?.value.value
  it('the ways people say it', () => {
    expect(amountFor('two fifty thousand')).toBe('250000')
    expect(amountFor('Two fifty thousand naira.')).toBe('250000')
    expect(amountFor('two fifty k')).toBe('250000')
    expect(amountFor('one twenty-five thousand')).toBe('125000')
    expect(amountFor('two hundred and fifty thousand')).toBe('250000')
    expect(amountFor('250,000')).toBe('250000')
    expect(amountFor('250k')).toBe('250000')
  })
  it('ordinary numbers are unchanged', () => {
    expect(amountFor('twenty five thousand')).toBe('25000')
    expect(amountFor('fifty two thousand')).toBe('52000')
    expect(amountFor('two thousand five hundred')).toBe('2500')
    expect(amountFor('one million two hundred thousand')).toBe('1200000')
  })
})

describe('2 and 3. a correction interrupts, and is never stored as the current answer', () => {
  const line = 'Oh, I think there’s a mistake. I have an email address.'
  it('rules: asked the address, the customer offers the email they skipped', () => {
    const t = respond(req('ask', sofar, { key: 'address', mode: 'ask' }), line)
    expect(valueOf(t, 'address')).toBeUndefined()
    expect(t.asking?.key).toBe('email')
  })
  it('AI: the same, even if the AI is asked', () => {
    const t = respond(req('ask', sofar, { key: 'address', mode: 'ask' }), line, ai({ intent: 'add_detail', ask_for: ['email'] }))
    expect(valueOf(t, 'address')).toBeUndefined()
    expect(t.asking?.key).toBe('email')
  })
  it('correction talk is never an address', () => {
    for (const said of ['Oh, I think there’s a mistake', 'Sorry, that is wrong', 'Actually, I made a mistake there']) {
      const t = respond(req('ask', sofar, { key: 'address', mode: 'ask' }), said)
      expect(valueOf(t, 'address')).toBeUndefined()
    }
  })
})

describe('4. an unclear transfer outcome triggers a clarification', () => {
  const said = 'The transfer went through, but on the app, my current balance didn’t change.'
  it('rules: no complaint type, a clarifying question', () => {
    const t = respond(req('story', { customerName: v('Oyerinde Emmanuel'), accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('ade@example.com'), address: v('12 Allen Avenue, Ikeja') }), said)
    expect(valueOf(t, 'complaintType')).toBeUndefined()
    expect(t.say.at(-1)).toMatch(/Just to make sure I understand/)
  })
  it('AI: its "transfer not received" is not kept', () => {
    const t = respond(req('story', { customerName: v('Oyerinde Emmanuel'), accountNumber: v('0123456789'), phone: v('0803 123 4567'), email: v('ade@example.com'), address: v('12 Allen Avenue, Ikeja') }), said, ai({ intent: 'story', details: [{ field: 'complaintType', value: 'Transfer not received', is_correction: false }], story: said }))
    expect(valueOf(t, 'complaintType')).toBeUndefined()
    expect(t.say.join(' ')).not.toMatch(/transfer not received/i)
  })
  it('asked what happened, the same answer gets the clarifying question', () => {
    const t = respond(req('ask', { customerName: v('Oyerinde Emmanuel') }, { key: 'complaintType', mode: 'ask' }), said)
    expect(valueOf(t, 'complaintType')).toBeUndefined()
    expect(t.say.at(-1)).toMatch(/Just to make sure I understand/)
  })
})

describe('5. the channel is what was said, never broadened', () => {
  it('"on the app" is the mobile app', () => {
    expect(understand('The transfer went through on the app').channel?.value).toBe('Mobile app')
  })
  it('a transfer is a type of transaction, not a channel', () => {
    const u = understand('I sent 5,000 naira by transfer yesterday and it never arrived')
    expect(u.txnType?.value).toBe('Transfer')
    expect(u.channel).toBeUndefined()
  })
  it('internet banking and USSD stay what they are', () => {
    expect(understand('I did it on internet banking').channel?.value).toBe('Internet banking')
    expect(understand('I used the *737# code').channel?.value).toBe('USSD')
  })
})

describe('6. the final read-back keeps private details masked', () => {
  const all = { ...sofar, email: v('emmanueltosin3017@gmail.com'), address: v('27, Olumorefẹdayo Estate, Ojodu Bridge, Abeokuta, Ogun State'), accountNumber: v('2059394884') }
  it('on screen and aloud', () => {
    const shown = readbackCard(all).map((r) => r.display).join(' ')
    const said = readback(all).say.join(' ')
    for (const full of ['2059394884', '0902 044 5004', 'emmanueltosin3017@', 'Olumorefẹdayo Estate']) {
      expect(shown).not.toContain(full)
      expect(said).not.toContain(full)
    }
    expect(shown).toContain('••••••4884')
    expect(said).toContain('ends in 4884')
  })
})

describe('the AI’s correct reading of "two fifty thousand" is accepted', () => {
  it('250,000 from the AI agrees with Assisa’s own reading of the words', () => {
    const t = respond(req('ask', { customerName: v('Kehinde Ogundeyi') }, { key: 'amount', mode: 'ask' }), 'two fifty thousand', ai({ details: [{ field: 'amount', value: '250,000', is_correction: false }] }))
    expect(t.values?.find((u) => u.key === 'amount')?.value).toMatchObject({ value: '250000', source: 'customer' })
  })
})
