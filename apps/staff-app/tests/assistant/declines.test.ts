// An optional detail the customer hasn't got, said the way people actually say it (15 Nov 2026).
// The old rule was a loose prefix match: it caught "I don't have it" but missed "I do not have it",
// "I haven't got one", "not at all" and "I have no receipt", so Assisa asked again and again for a
// detail the customer had already said they hadn't got. It was loose enough, too, that it could
// read a real answer ("No 4 Allen Avenue") as a no.
import { describe, expect, it } from 'vitest'
import { declines } from '../../src/features/assistant/understand'

describe('declines()', () => {
  const YES = [
    'no', 'none', 'nothing', 'skip', 'not at all', 'no idea', 'no reference',
    "I don't have it", 'I do not have it', "I don't have one", 'I do not have one',
    "I haven't got it", 'I have not got it', "I haven't got one",
    'I have no receipt', 'I have no reference', "I didn't get one", 'I did not get any',
    "I can't remember", "I don't have the reference",
    // Scenario D of the owner's brief, and the thing named in full.
    'I don’t have the reference number.', "I haven't got the session ID", 'I didn’t get a receipt', 'I do not have the transaction reference',
    'No, I don’t have it', 'Oh, I haven’t got one.', 'Skip that one, please',
    'I no get am', 'I no get email', 'e no dey', 'nothing dey', 'make we skip am', 'leave am',
  ]
  const NO = [
    // Real answers that happen to contain "no" or "nothing".
    'No 4 Allen Avenue', 'No. 12 Bode Thomas Street, Surulere', 'no, my address is 4 Allen Avenue',
    'I have an account', 'I have a receipt here', 'nothing happened', 'no problem', 'no, keep going',
    "I don't know what happened to the card", 'not sure what you mean', 'No, it’s 4 Allen Avenue',
    '2059394884', 'ade.221@gmail.com',
  ]

  it('hears a no however it is said', () => {
    for (const t of YES) expect(declines(t), t).toBe(true)
  })

  it('never mistakes an answer for a no', () => {
    for (const t of NO) expect(declines(t), t).toBe(false)
  })
})
