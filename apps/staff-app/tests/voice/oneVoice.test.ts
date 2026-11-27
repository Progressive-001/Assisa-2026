// One voice in Bank Privacy Mode (features/voice/tts/oneVoice.ts): she says only approved fixed lines,
// with a safe line in place of every customer detail, which stays on the screen. Rules only.
import { describe, expect, it } from 'vitest'
import { oneVoiceSpeech, withoutName } from '../../src/features/voice/tts/oneVoice'
import { isApprovedLine } from '../../src/features/privacy/approvedLines'
import { speakable } from '../../src/features/voice/speakable'
import { linesFor } from '../../src/features/language/lines'
import { WORKFLOW } from '../../src/data/workflow'

const EN = linesFor('en')
const PCM = linesFor('pcm')
const NAME = 'Oyerinde Emmanuel Oluwatosin'
const say = (text: string, more: Parameters<typeof oneVoiceSpeech>[1] = {}) => oneVoiceSpeech(speakable(text), { forms: [WORKFLOW], names: [NAME], ...more })
/** Nothing of the customer's, in any form a voice could say it. */
const PRIVATE = /\d|oyerinde|emmanuel|oluwatosin|gmail|allen|ikeja|naira|₦|nov|monday|yesterday|ft2345/i

describe('one voice: what she says of a message with the customer’s details', () => {
  const messages = [
    EN.notedField({ opener: 'Thank you.', label: 'phone number', shown: 'ending in 5004' }),
    EN.endsInCheck({ label: 'account number', digits: '4 8 8 4' }),
    EN.nameCheck({ name: NAME }),
    EN.thankYou({ to: `, ${NAME}` }),
    EN.readbackIs({ label: 'email address', value: 'emmanuel.tosin@gmail.com' }),
    `${EN.correctedTheTo({ opener: 'Got it.', label: 'transaction date', value: 'Mon, 23 Nov 2026' })} ${EN.isEverythingCorrect}`,
    EN.logged({ to: `, ${NAME}`, reference: 'FT2345678', goodbye: EN.goodbye({ to: '' }) }),
    `So far I have: transfer not received, ₦2,000,000, on Wed, 25 Nov 2026, on the mobile app. ${EN.whatIsThe({ label: 'transaction reference' })}`,
    'Your phone number ends in 5004. Your account number ends in 4884. Your home address is 12 Allen Avenue, Ikeja.',
  ]

  it('says no name, phone, email, address, account number, reference, amount or date: all approved fixed lines', () => {
    for (const m of messages) {
      const { text } = say(m)
      expect(text, m).not.toMatch(PRIVATE)
      if (text) expect(isApprovedLine(text, [WORKFLOW]), text).toBe(true)
    }
  })

  it('a detail noted: “I’ve noted your phone number. It’s on the screen.”', () => {
    expect(say(EN.notedField({ opener: 'Thank you.', label: 'phone number', shown: 'ending in 5004' })).text).toBe('Thank you. I’ve noted your phone number. It’s on the screen.')
  })

  it('a check of a value becomes a check of the screen', () => {
    expect(say(EN.endsInCheck({ label: 'account number', digits: '4 8 8 4' })).text).toBe('Is the account number on the screen right?')
  })

  it('her name check: the name is on the screen, and the question stays', () => {
    const { text } = say(EN.nameCheck({ name: NAME }))
    expect(EN.natural.onScreenName.map((line) => `Thank you. ${line} Is that correct? If not, please spell it for me, or type it.`)).toContain(text)
  })

  it('“Thank you, <name>.” is just “Thank you.”', () => {
    expect(say(EN.thankYou({ to: `, ${NAME}` })).text).toBe('Thank you.')
    expect(withoutName('Thank you, Ada Eze. What can I help you with today?', ['Ada Eze'])).toBe('Thank you. What can I help you with today?')
  })

  it('several details: one general line, never two safe lines running', () => {
    const { text, replaced } = say('Your phone number ends in 5004. Your account number ends in 4884. Your home address is 12 Allen Avenue, Ikeja.')
    expect(replaced).toBe(1)
    expect(EN.natural.onScreen).toContain(text)
  })

  it('the first time in a visit, she says the staff can read the details out (for a customer who can’t read)', () => {
    expect(say(EN.readbackIs({ label: 'email address', value: 'a@b.com' }), { firstOfVisit: true }).text).toBe(EN.staffReadsDetails)
  })

  it('varies the safe line from turn to turn', async () => {
    const { setNaturalRandom } = await import('../../src/features/assistant/natural')
    setNaturalRandom(() => 0)
    const a = say('Thank you. I have 12 Allen Avenue.').text
    const b = say('Thank you. I have 14 Allen Avenue.').text
    expect(a).not.toBe(b)
  })

  it('in Pidgin, the same rule with her Pidgin lines', () => {
    const { text } = say(PCM.notedField({ opener: 'Thank you.', label: 'phone number', shown: 'ending in 5004' }), { language: 'pcm' })
    expect(text).toBe('Thank you. I don write your phone number. E dey the screen.')
    expect(isApprovedLine(text, [WORKFLOW])).toBe(true)
  })

  it('a message wholly of her fixed wording is said as it is', () => {
    expect(say(EN.isEverythingCorrect).text).toBe(EN.isEverythingCorrect)
  })
})
