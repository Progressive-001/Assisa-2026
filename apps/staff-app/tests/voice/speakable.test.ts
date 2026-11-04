// What Assisa's voice is given to say: the same values, written the way a person reads them aloud.
import { describe, expect, it } from 'vitest'
import { speakable } from '../../src/features/voice/speakable'

describe('speakable', () => {
  it('reads amounts as naira', () => {
    expect(speakable('Thank you. I’ve noted ₦2,000,000.')).toBe('Thank you. I’ve noted 2,000,000 naira.')
    expect(speakable('₦50,000,000 and ₦200,000')).toBe('50,000,000 naira and 200,000 naira')
  })
  it('says PIN as a word, and spells OTP, BVN and NIN', () => {
    expect(speakable('Before we begin, never share your PIN, password, OTP, BVN or NIN with me.')).toBe('Before we begin, never share your pin, password, O T P, B V N or N I N with me.')
    expect(speakable('Your card PINs are private.')).toBe('Your card pins are private.')
  })
  it('says dates in full', () => {
    expect(speakable('on Wed, 15 Oct 2025')).toBe('on Wednesday, 15 October 2025')
  })
  it('reads the last four digits of a masked number one by one', () => {
    expect(speakable('Your phone number ends in 5004.')).toBe('Your phone number ends in 5 0 0 4.')
    expect(speakable('account number ending in 4884')).toBe('account number ending in 4 8 8 4')
  })
  it('reads references letter by letter and digit by digit', () => {
    expect(speakable('RF678910NX45')).toBe('R F, 6 7 8, 9 1 0, N X, 4 5')
    expect(speakable('FT2345678')).toBe('F T, 2 3 4, 5 6 7 8')
  })
  it('reads phone numbers digit by digit, in groups', () => {
    expect(speakable('0803 123 4567')).toBe('0 8 0 3, 1 2 3, 4 5 6 7')
  })
  it('leaves ordinary words and years alone', () => {
    expect(speakable('I’m sorry to hear that, Oyerinde. Let’s sort it out.')).toBe('I’m sorry to hear that, Oyerinde. Let’s sort it out.')
    expect(speakable('in 2025')).toBe('in 2025')
    expect(speakable('NIGERIA')).toBe('NIGERIA')
  })
})
