// Which details "Read it to me" reads (features/voice/readAloud/details.ts): on the read-back, the
// card's, in its order; otherwise the ones just noted. As the screen shows them. Synthetic data only.
import { describe, expect, it } from 'vitest'
import { cardDetails, latestDetails } from '../../src/features/voice/readAloud/details'
import { reading, wordsOf } from '../../src/features/voice/readAloud/join'
import { WORKFLOW } from '../../src/data/workflow'
import type { FieldValue } from '../../src/types'

const v = (value: string, at = 1000, more: Partial<FieldValue> = {}): FieldValue => ({ value, source: 'customer', at, ...more })
const values = {
  customerName: v('Oyerinde Emmanuel Oluwatosin', 1000),
  accountNumber: v('2059394884', 1000),
  phone: v('09020445004', 5000),
  email: v('emmanuel.tosin@gmail.com', 5000),
  address: v('12 Allen Avenue, Ikeja, Lagos', 5000),
  complaintType: v('Transfer not received', 9000),
  txnDate: v('2026-11-25', 9000),
  amount: v('2000000', 9000),
  channel: v('Mobile app', 9000),
  txnRef: v('', 9000, { skipped: true }),
}

describe('the details read', () => {
  it('on the read-back: the customer’s own details, then what happened; never a choice or the story', () => {
    const details = cardDetails({ values }, WORKFLOW)
    expect(details.map((d) => d.kind)).toEqual(['name', 'account', 'phone', 'email', 'address', 'date', 'amount'])
    // The email as the screen shows it, so only that part is spelled.
    expect(details.find((d) => d.kind === 'email')?.shown).toBe('emmanuel.t••••@gmail.com')
    const said = wordsOf(reading(details, { ask: true, today: new Date(2026, 10, 27) }).steps)
    expect(said).toContain('Your account number ends in four double eight four')
    expect(said).toContain('Your phone number ends in five double zero four')
    expect(said).toContain('For your home address, please ask a member of staff.')
    expect(said).toContain('The amount is two million naira')
    expect(said).not.toMatch(/Allen|Ikeja|tosin|2059|0902|Transfer|Mobile/i)
  })

  it('at any other moment: the details she has just noted (the latest turn)', () => {
    expect(latestDetails({ values }, WORKFLOW).map((d) => d.kind)).toEqual(['date', 'amount'])
    const { txnDate: _d, amount: _a, complaintType: _c, channel: _ch, txnRef: _r, ...earlier } = values
    expect(latestDetails({ values: earlier }, WORKFLOW).map((d) => d.kind)).toEqual(['phone', 'email', 'address'])
    expect(latestDetails({ values: {} }, WORKFLOW)).toEqual([])
  })
})
