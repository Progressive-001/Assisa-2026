// A date still to come on an uploaded form ("Ship by", "Delivery date", "Appointment"): the dates
// Assisa knew were all days that had happened (a transaction's), so "next Friday" or "5 December"
// for the ORDER FORM's "Ship by" was not understood, or put last year. Rules only.
import { describe, expect, it } from 'vitest'
import { dateAhead } from '../../src/features/assistant/understand'
import { asksAhead, parseAnswer } from '../../src/features/assistant/answers'
import type { FieldDef } from '../../src/types'

const TODAY = new Date(2026, 10, 28) // a Saturday
const box = (label: string): FieldDef => ({ key: 'd', label, kind: 'date', route: 'ai', required: true, critical: false })

describe('a day still to come', () => {
  it('tomorrow, a weekday, next week’s, in a few days, a day and month', () => {
    expect(dateAhead('tomorrow', TODAY)?.value).toBe('2026-11-29')
    expect(dateAhead('next Friday', TODAY)?.value).toBe('2026-12-04')
    expect(dateAhead('Friday', TODAY)?.value).toBe('2026-12-04')
    expect(dateAhead('in two weeks', TODAY)?.value).toBe('2026-12-12')
    expect(dateAhead('5 December', TODAY)?.value).toBe('2026-12-05')
    // Already past this year: next year's, not last year's.
    expect(dateAhead('3 January', TODAY)?.value).toBe('2027-01-03')
    expect(dateAhead('today', TODAY)?.value).toBe('2026-11-28')
  })

  it('only for a box that asks for one: an order date or a birthday is read as before', () => {
    expect(asksAhead(box('Ship by'))).toBe(true)
    expect(asksAhead(box('Delivery date'))).toBe(true)
    expect(asksAhead(box('Appointment date'))).toBe(true)
    expect(asksAhead(box('Order date'))).toBe(false)
    expect(asksAhead(box('Date of birth'))).toBe(false)
    expect(parseAnswer(box('Ship by'), 'tomorrow')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(parseAnswer(box('Order date'), 'today')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
