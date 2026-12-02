// The second round of reading fixes, with the kiosk's own reader: the words a reader used are the
// literal text it took (so a date typed as digits never feeds the amount), a date with an amount after
// it, a date of birth with a two-digit year, and another person's name said in Pidgin.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'
import { completeCurrentAct, createInitialChoreographyState, markCurrentActWriting } from '../../../form-first/src/lib/choreography'
import { applyResolved, resolveAnswer } from '../../../form-first/src/lib/understanding'
import type { ChoreographyState } from '../../../form-first/src/types/form'

beforeEach(() => {
  // Wednesday 2 December 2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 10, 0, 0))
})
afterEach(() => vi.useRealTimers())

const complaint = complaintHandover(SCENARIOS[2])
const sample = formFirstDefinition(sampleFormWithPidgin(), SAMPLE_PAGES.map((p) => ({ kind: 'svg' as const, svg: p.svg })), undefined, { includeCustomerName: true, nameInParts: true })
const SAMPLE = { ...SAMPLE_FORM, capitalLetters: true }
const box = (screen: { fields: { id: string }[] }, id: string) => screen.fields.find((f) => f.id === id) as never
const complaintReader = understandFor(COMPLAINT_FORM)
const sampleReader = understandFor(SAMPLE)

describe('the words a reader used are the literal text it took', () => {
  const date = (said: string) => complaintReader(box(complaint, 'txnDate'), said)

  it('a date typed as digits says "28112026" was used, not the rewritten "28/11/2026"', () => {
    expect(date('28112026')).toMatchObject({ value: '28112026', used: '28112026' })
    expect(date('5/6/1990')).toMatchObject({ used: '5/6/1990' })
    expect(date('it was 28 november')).toMatchObject({ used: '28 november' })
  })

  /** One question for two boxes: the date and the amount. */
  const both = fromHandedForm({
    id: 'txn-complaint', title: 'Both', subtitle: 'Synthetic', formCode: 'B', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      { ...(box(complaint, 'txnDate') as object), page: 0 },
      { ...(box(complaint, 'amount') as object), page: 0 },
    ],
    steps: [
      { id: 'when-and-how-much', section: 0, label: 'Date and amount', promptEn: 'When was it, and how much?', promptPidgin: 'When, and how much?', suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: ['txnDate', 'amount'], primaryFieldId: 'txnDate', answer: { kind: 'text' } },
    ],
  })!
  const say = async (text: string) => {
    const state = createInitialChoreographyState(both)
    const resolved = await resolveAnswer(state, both, text, 'en', { understand: complaintReader })
    let current: ChoreographyState = applyResolved(state, both, text, resolved)
    for (let guard = 0; current.phase === 'performing' && guard < 20; guard++) current = completeCurrentAct(markCurrentActWriting(current, both), both)
    return current
  }

  it('"28112026" in a step of a date and an amount writes the date only, never ₦28,112,026', async () => {
    const state = await say('28112026')
    expect(state.values.txnDate).toBe('28112026')
    expect(state.values.amount).toBeUndefined()
  })

  it('"28 november 5000" reads the date and the amount (the date is checked first)', async () => {
    const state = await say('28 november 5000')
    expect(state.check?.acts).toEqual([['txnDate', '28112026'], ['amount', '5000']])
    expect(state.check?.shown).toBe('28/11/2026, ₦5,000')
  })

  it('a date and an amount with the year said is not checked', async () => {
    const state = await say('28 november 2026, 5000 naira')
    expect(state.values).toMatchObject({ txnDate: '28112026', amount: '5000' })
  })
})

describe('a date with an amount after it, read on its own', () => {
  it('"28 november 5000": the date is 28 November, and 5000 is the amount', () => {
    expect(complaintReader(box(complaint, 'txnDate'), '28 november 5000')).toMatchObject({ value: '28112026', unsure: true, used: '28 november' })
    expect(complaintReader(box(complaint, 'amount'), '28 november 5000')).toMatchObject({ value: '5000' })
  })

  it('a number after a month that is not a year is never a year', () => {
    expect(complaintReader(box(complaint, 'txnDate'), '3 december 2000')).toMatchObject({ value: '03122000' })
    expect(complaintReader(box(complaint, 'txnDate'), '3 december 1500')).toMatchObject({ used: '3 december' })
  })
})

describe('a date of birth with a two-digit year', () => {
  const dob = (said: string) => sampleReader(box(sample, 'dateOfBirth'), said)

  it('"5 june 90" is 5 June 1990, and "5 june 26" is 2026', () => {
    expect(dob('5 june 90')).toMatchObject({ value: '05/06/1990', unsure: false, used: '5 june 90' })
    expect(dob('5th of June, 90')).toMatchObject({ value: '05/06/1990' })
    expect(dob('5 june 26')).toMatchObject({ value: '05/06/2026' })
  })

  it('still needs a year, and a two-digit number after a month in another date is an amount', () => {
    expect(dob('5 june')).toBeNull()
    const when = complaintReader(box(complaint, 'txnDate'), '28 november 20')
    expect(when).toMatchObject({ value: '28112026', used: '28 november' })
  })
})

describe('another person’s name, said the way people say it', () => {
  const kin = (said: string) => sampleReader(box(sample, 'nextOfKinsFullName'), said)

  it('"na Ada Eze" is Ada Eze, the same as saying it plainly', () => {
    expect(kin('Ada Eze')).toMatchObject({ value: 'ADA EZE' })
    for (const said of ['na Ada Eze', 'Na Ada Eze', 'her name is Ada Eze', 'e na Ada Eze', 'it’s Ada Eze', 'dem call am Ada Eze']) {
      expect(kin(said), said).toMatchObject({ value: 'ADA EZE' })
    }
  })

  it('does not strip a name that only starts with the same letters', () => {
    expect(kin('Nasir Bello')).toMatchObject({ value: 'NASIR BELLO' })
  })
})
