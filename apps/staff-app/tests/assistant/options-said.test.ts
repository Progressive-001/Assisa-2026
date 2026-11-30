// An option said the way people say it. A form prints "₦500k – ₦1.5M"; a customer says "500k to
// 1.5M". The printed option is what is stored, but the customer's own wording is let in — and only
// when it is unambiguous, because a choice is a decision about their money or their form.
import { describe, expect, it } from 'vitest'
import { parseAnswer, sameWords } from '../../src/features/assistant/answers'
import type { FieldDef } from '../../src/types'

const choice = (options: string[], key = 'incomeBand'): FieldDef => ({
  key,
  label: 'Income band',
  kind: 'choice',
  route: 'ai',
  required: true,
  critical: false,
  options,
})

const BANDS = choice(['Under ₦150,000', '₦150k – ₦500k', '₦500k – ₦1.5M', 'Above ₦1.5M'])

describe('an option in the customer’s own words', () => {
  it('takes a printed band said plainly: "500k to 1.5M" is "₦500k – ₦1.5M"', () => {
    expect(parseAnswer(BANDS, '500k to 1.5M')).toBe('₦500k – ₦1.5M')
    expect(parseAnswer(BANDS, 'between 500k and 1.5M')).toBe('₦500k – ₦1.5M')
    expect(parseAnswer(BANDS, '150k to 500k')).toBe('₦150k – ₦500k')
    expect(parseAnswer(BANDS, 'above 1.5M')).toBe('Above ₦1.5M')
    expect(parseAnswer(BANDS, 'under 150,000')).toBe('Under ₦150,000')
  })
  it('still takes the option exactly as printed, and with its sign', () => {
    expect(parseAnswer(BANDS, '₦500k – ₦1.5M')).toBe('₦500k – ₦1.5M')
  })
  it('is not an answer when it could be more than one, or names no option', () => {
    expect(parseAnswer(BANDS, '500k')).toBeUndefined()
    expect(parseAnswer(BANDS, '1.5M')).toBeUndefined()
    expect(parseAnswer(BANDS, 'I earn well')).toBeUndefined()
    expect(parseAnswer(BANDS, 'I don’t know')).toBeUndefined()
  })
  it('reads an option with a word of its own ("my parents", "a student")', () => {
    const who = choice(['Parents', 'Spouse', 'Student', 'Salary earner'], 'customerType')
    expect(parseAnswer(who, 'my parents')).toBe('Parents')
    expect(parseAnswer(who, 'I am a student')).toBe('Student')
  })
  it('the word match itself: order kept, joining words free, nothing else left over', () => {
    expect(sameWords('₦500k – ₦1.5M', '500k to 1.5m')).toBe(true)
    expect(sameWords('₦500k – ₦1.5M', '500k')).toBe(false)
    expect(sameWords('Savings Account', 'a savings account please')).toBe(true)
    expect(sameWords('Savings Account', 'current account')).toBe(false)
  })
})
