// Assisa's own voice, heard back through the microphone, is not the customer.
import { describe, expect, it } from 'vitest'
import { isEcho } from '../../src/features/voice/echo'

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
})
