// Assisa's own voice, heard back through the microphone, is not the customer.
import { describe, expect, it } from 'vitest'
import { endsLine, insideLine, isEcho, wordForWord } from '../../src/features/voice/echo'

describe('her own voice, heard back', () => {
  it('mostly the words of her last line: her, not the customer', () => {
    expect(isEcho('which main account type do you have', 'Which main account type do you have?')).toBe(true)
    expect(isEcho('account type do you', 'Okay. I’ve noted your card type, MasterCard. Which main account type do you have?')).toBe(true)
  })

  it('an answer is never taken for her voice', () => {
    expect(isEcho('Savings account', 'Which main account type do you have?')).toBe(false)
    expect(isEcho('2059394884', 'What is the main account number?')).toBe(false)
    expect(isEcho('Yes', 'Is that right?')).toBe(false)
    expect(isEcho('my main account is savings', 'Which main account type do you have?')).toBe(false)
  })

  it('an earlier line of hers, played back word for word, is her too (even when listening was sure)', () => {
    expect(wordForWord('Sorry, would you like to', 'Sorry, would you like to talk to me, type, or have the staff member type for you?')).toBe(true)
    // Too short to be sure, or with words of the customer's own: an answer.
    expect(wordForWord('Ada Eze', 'May I know your name, please?')).toBe(false)
    expect(wordForWord('would you like my name', 'Sorry, would you like to talk to me?')).toBe(false)
  })

  it('a short piece of her line, caught by the microphone, is hers (two words or more, in order)', () => {
    const line = 'What is your date of birth, please?'
    expect(insideLine('date of birth', line)).toBe(true)
    expect(insideLine('Your date.', line)).toBe(true)
    // One word is never enough, and a different order or a word of the customer's own is an answer.
    expect(insideLine('birth', line)).toBe(false)
    expect(insideLine('birth date', line)).toBe(false)
    expect(insideLine('date of birth 1990', line)).toBe(false)
    expect(insideLine('Yes', 'Is that right? Say yes or change.')).toBe(false)
    expect(insideLine('date of', undefined)).toBe(false)
  })
})

describe('the end of her line, as a trailing echo', () => {
  const asked = 'Is this a savings account or a current account?'
  it('her last words (three or more, in order, at the very end) are hers', () => {
    expect(endsLine('or a current account', asked)).toBe(true)
    expect(endsLine('a current account', asked)).toBe(true)
  })
  it('a short answer that merely uses words from her question is not', () => {
    expect(endsLine('Savings account', asked)).toBe(false)
    expect(endsLine('It is a savings account', asked)).toBe(false)
    expect(endsLine('current account', asked)).toBe(false)
    expect(endsLine('a savings account', asked)).toBe(false)
    expect(endsLine('or a current', asked)).toBe(false)
  })
})
