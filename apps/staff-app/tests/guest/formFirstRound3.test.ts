// The third round of reading fixes: a name box is never filled with who someone is to the customer or a
// little word ("na my brother", "he is dead"), a date said with spaces is a date and never an amount,
// and a date of birth is read with a full stop after it or with the month first.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { nameFrom } from '../../src/features/assistant/answers'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'
import { SCENARIOS } from '../../src/features/guest/scenarios'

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

describe('names that are not names', () => {
  const kin = (said: string) => sampleReader(box(sample, 'nextOfKinsFullName'), said)

  it('who someone is, a pronoun or a little word is never written as a name', () => {
    for (const said of ['na my brother', 'he is dead', 'na nobody', 'Na wa o', 'my sister', 'she na my wife', 'na my mother', 'none', 'nobody', 'e dey dead']) {
      expect(kin(said), said).toBeNull()
    }
  })

  it('a real name is still read, with or without a lead-in', () => {
    expect(kin('na Ada Eze')).toMatchObject({ value: 'ADA EZE' })
    expect(kin('my name na Musa Bello')).toMatchObject({ value: 'MUSA BELLO' })
    expect(kin('my name is Musa Bello')).toMatchObject({ value: 'MUSA BELLO' })
    expect(kin('Ada Eze')).toMatchObject({ value: 'ADA EZE' })
    expect(kin('my mother, Mrs Ada Eze')).toMatchObject({ value: 'MY MOTHER, MRS ADA EZE' })
  })

  it('a word about who someone is, or that they are gone, is not a name (Pidgin too)', () => {
    for (const said of ['e don die', 'na my pikin', 'my oga', 'my pastor', 'na my oga', 'my madam', 'she don die', 'he pass away', 'Pastor', 'my pikin']) {
      expect(kin(said), said).toBeNull()
    }
  })

  it('"Abi" and "Mama Ni" are names', () => {
    expect(kin('Abi')).toMatchObject({ value: 'ABI' })
    expect(kin('Mama Ni')).toMatchObject({ value: 'MAMA NI' })
    expect(kin('na Abi')).toMatchObject({ value: 'ABI' })
  })

  it('names that are also ordinary words are still read, for the next of kin and for the customer', () => {
    for (const name of ['Blessing', 'Precious', 'Gift', 'Sunday', 'Favour', 'Wisdom', 'Goodluck', 'Don']) {
      expect(kin(name), name).toMatchObject({ value: name.toUpperCase() })
      expect(nameFrom(name), name).toBe(name)
    }
  })
})

describe('a date said with spaces', () => {
  it('"28 11 2026" is a date and never an amount', () => {
    expect(complaintReader(box(complaint, 'txnDate'), '28 11 2026')).toMatchObject({ value: '28112026' })
    expect(complaintReader(box(complaint, 'amount'), '28 11 2026')).toBeNull()
  })

  it('"28 11 2026 5000" gives the date and the amount', () => {
    expect(complaintReader(box(complaint, 'txnDate'), '28 11 2026 5000')).toMatchObject({ value: '28112026' })
    expect(complaintReader(box(complaint, 'amount'), '28 11 2026 5000')).toMatchObject({ value: '5000' })
  })

  it('"28 nov 26 5000": the amount is 5000, not 26', () => {
    expect(complaintReader(box(complaint, 'amount'), '28 nov 26 5000')).toMatchObject({ value: '5000' })
    expect(complaintReader(box(complaint, 'txnDate'), '28 nov 26 5000')).toMatchObject({ value: '28112026' })
  })

  it('a plain amount is still an amount', () => {
    expect(complaintReader(box(complaint, 'amount'), '5000')).toMatchObject({ value: '5000' })
    expect(complaintReader(box(complaint, 'amount'), '28 november 5000')).toMatchObject({ value: '5000' })
  })
})

describe('a date of birth with a full stop, or the month first', () => {
  const dob = (said: string) => sampleReader(box(sample, 'dateOfBirth'), said)

  it('"5 june 90." and "June 5 90" are 5 June 1990', () => {
    expect(dob('5 june 90.')).toMatchObject({ value: '05/06/1990', unsure: false })
    expect(dob('June 5 90')).toMatchObject({ value: '05/06/1990', unsure: false })
    expect(dob('June 5, 90.')).toMatchObject({ value: '05/06/1990' })
  })

  it('the ones that worked still work', () => {
    expect(dob('5 june 90')).toMatchObject({ value: '05/06/1990', used: '5 june 90' })
    expect(dob('June 5 1990')).toMatchObject({ value: '05/06/1990' })
  })
})
