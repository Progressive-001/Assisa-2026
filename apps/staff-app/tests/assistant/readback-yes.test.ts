// The final "Is everything correct?": only a plain yes confirms the form. Doubt, a question, a
// "not" or a correction never does, even with "okay", "right", "sure" or "correct" in it (audit,
// 25 Nov 2026: "I'm not sure", "Is that right?" and "Okay, change the amount to 5000" all confirmed).
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue } from '../../src/types'
import { respond } from '../../src/features/assistant/agent'
import { plainYes, yesNo } from '../../src/features/assistant/answers'
import type { Interpretation } from '../../src/features/assistant/interpret'
import { speaking } from '../../src/features/language/lines'
import { EN } from '../../src/features/language/lines/en'
import { PCM } from '../../src/features/language/lines/pcm'

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const full = {
  customerName: v('Kehinde Ogundeyi'),
  complaintType: v('Transfer not received'),
  amount: v('200000'),
  txnDate: v('2025-10-24'),
  txnType: v('Transfer'),
  channel: v('Mobile app'),
  txnRef: v('RF6678968'),
  resolution: v('Refund or reverse it'),
  phone: v('0902 044 5004'),
  email: v('emmanueloyerinde3017@gmail.com'),
  address: v('27, Ojodu Bridge, Abeokuta, Ogun State'),
  accountNumber: v('2059394884'),
}
const atReadback = (over: Partial<AssistedRequest> = {}) =>
  ({ phase: 'readback', values: full, asking: null, chat: [], audit: [], version: 1, confirmedVersion: null, identity: { state: 'verified' }, ...over }) as unknown as AssistedRequest
const ai = (o: Partial<Interpretation>): Interpretation => ({ intent: 'answer', details: [], ask_for: [], declined: [], story: null, other_service: null, reply: null, ...o })
const say = (text: string, read?: Interpretation, over?: Partial<AssistedRequest>) => respond(atReadback(over), text, read)

const DOUBT = ['I’m not sure', "I'm not sure", 'I am not sure', 'Not sure', 'Hmm, I think so', 'Maybe', 'I guess so', 'Sure?', 'Wait', 'Let me check first', 'I no sure', 'I no too sure o', 'E be like say e correct']
const QUESTIONS = ['Is that right?', 'Is that right', 'is that correct', 'Okay, is the amount right?', 'Are you sure?', 'Is everything okay', 'What happens when I say yes?', 'E correct?', 'Na so?', 'Abi e correct', 'Shey e correct']
const NEGATIONS = ['That’s not right', 'It isn’t correct', 'Not okay', 'It is not correct', 'This doesn’t look right', 'E no correct', 'No be so', 'No, something is wrong', 'Nothing is correct here']
const CORRECTIONS = ['Okay, change the amount to 5000', 'Okay but the amount is 5000', 'Yes, but my phone number is 0803 123 4567', 'Right, actually the amount should be 5000', 'Okay, make it 5000', 'Correct the amount', 'Okay, abeg change the amount', 'Sure, update my address']
const YES = ['Yes', 'yes', 'Yes.', 'Yes, that’s correct', 'Yes, everything is correct', 'Correct', 'That’s right', 'That is correct', 'Okay', 'OK', 'Sure', 'Yes please', 'Yes, no problem', 'Yes, I confirm', 'Everything is correct', 'It is correct', 'Is correct', 'Yeah, all correct', 'Exactly']
const YES_PIDGIN = ['Na so', 'na im', 'E correct', 'e dey correct', 'e dey fine', 'Everything dey correct', 'Yes o', 'Yes, e correct', 'Na so e be', 'Oya', 'Yes, no wahala']

describe('the final read-back is confirmed only by a plain yes', () => {
  it.each(DOUBT)('doubt does not confirm: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
    expect(plainYes(text)).toBe(false)
  })
  it.each(QUESTIONS)('a question does not confirm: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
    expect(plainYes(text)).toBe(false)
  })
  it.each(NEGATIONS)('a “not” does not confirm: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
    expect(plainYes(text)).toBe(false)
  })
  it.each(CORRECTIONS)('a correction does not confirm, even after “okay”: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
    expect(plainYes(text)).toBe(false)
  })
  it.each(YES)('a plain yes still confirms: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBe(true)
    expect(t.phase).toBe('confirmed')
  })
  it.each(YES_PIDGIN)('a plain yes in Pidgin still confirms: “%s”', (text) => {
    const t = speaking('pcm', () => say(text, undefined, { language: 'pcm' }))
    expect(t.confirm).toBe(true)
    expect(t.phase).toBe('confirmed')
  })
  it('the buttons under the read-back still work, in both languages', () => {
    expect(say(EN.tapAllCorrect).confirm).toBe(true)
    expect(say(PCM.tapAllCorrect).confirm).toBe(true)
    expect(say(EN.tapSomethingWrong).phase).toBe('correct')
    expect(say(PCM.tapSomethingWrong).phase).toBe('correct')
  })
})

describe('a correction given with “okay” is made, and the read-back is shown again', () => {
  it('“Okay, change the amount to 5000”: the amount is changed, nothing is confirmed, the card comes back', () => {
    const t = say('Okay, change the amount to 5000')
    expect(t.values?.find((u) => u.key === 'amount')?.value.value).toBe('5000')
    expect(t.confirm).toBeFalsy()
    expect(t.phase).toBe('correct')
    expect(t.readback).toBe(true)
    expect(t.say.join(' ')).toMatch(/I’ve corrected the amount to ₦5,000\./)
  })
  it('“Yes, but my phone number is 0803 123 4567”: the phone number is changed, nothing is confirmed', () => {
    const t = say('Yes, but my phone number is 0803 123 4567')
    expect(t.values?.find((u) => u.key === 'phone')?.value.value).toBe('0803 123 4567')
    expect(t.confirm).toBeFalsy()
    expect(t.readback).toBe(true)
  })
  it('“Okay, change the amount” with no new amount: she asks for it, and comes back to the review', () => {
    const t = say('Okay, change the amount')
    expect(t.confirm).toBeFalsy()
    expect(t.phase).toBe('ask')
    expect(t.asking).toMatchObject({ key: 'amount', fix: true })
  })
  it('a change she cannot place (“Okay, change it”): she asks which detail, never confirms', () => {
    const t = say('Okay, change it')
    expect(t.confirm).toBeFalsy()
    expect(t.phase).toBe('correct')
    expect(t.say.join(' ')).toMatch(/Which detail would you like to correct\?/)
  })
  it('in Pidgin: “Okay, abeg change the amount to 5000”', () => {
    const t = speaking('pcm', () => say('Okay, abeg change the amount to 5000', undefined, { language: 'pcm' }))
    expect(t.values?.find((u) => u.key === 'amount')?.value.value).toBe('5000')
    expect(t.confirm).toBeFalsy()
  })
  it('a new number after “okay” is a correction, not a yes: “Okay, 5000”', () => {
    const t = say('Okay, 5000')
    expect(t.values?.find((u) => u.key === 'amount')?.value.value).toBe('5000')
    expect(t.confirm).toBeFalsy()
    expect(t.readback).toBe(true)
  })
  it.each(['Okay, five thousand naira', 'Yes, fifty thousand', 'Okay, it was yesterday', 'Right, 0803 123 4567', 'Okay, ada.eze@gmail.com'])('a new value said with a yes word is never the yes: “%s”', (text) => {
    const t = say(text)
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
  })
  it.each(['Yes, 200,000 is correct', 'Yes, the amount is 200,000', 'Yes, 200k', 'Yes, my account number 2059394884 is correct', 'Yes, my phone number is 0902 044 5004', 'Yes, the one ending 5004', 'Yes, the 24th of October 2025', 'Yes, 100% correct'])(
    'saying a detail again as it is changes nothing and still confirms: “%s”',
    (text) => {
      const t = say(text)
      expect(t.values ?? []).toHaveLength(0)
      expect(t.confirm).toBe(true)
    },
  )
})

describe('what the AI understood is honoured at the read-back', () => {
  it('the AI reads a correction: it is made, whatever “okay” says', () => {
    const read = ai({ intent: 'correction', details: [{ field: 'amount', value: '5000', is_correction: true }] })
    const t = say('Okay, change the amount to 5000', read)
    expect(t.values?.find((u) => u.key === 'amount')?.value.value).toBe('5000')
    expect(t.confirm).toBeFalsy()
    expect(t.readback).toBe(true)
  })
  it('the AI reads a correction but gives nothing usable: still never a yes', () => {
    const t = say('Okay, that one is right but fix the other one', ai({ intent: 'correction' }))
    expect(t.confirm).toBeFalsy()
    expect(t.phase).toBe('correct')
  })
  it.each(['question', 'no', 'correction', 'add_detail', 'decline', 'other_service'] as const)('the AI reads “%s”: “Okay, right” is not taken as the yes', (intent) => {
    const t = say('Okay, right', ai({ intent, other_service: intent === 'other_service' ? 'a loan' : null }))
    expect(t.confirm).toBeFalsy()
    expect(t.phase).not.toBe('confirmed')
  })
  it('the AI reads a yes, but the customer’s own words doubt it: not confirmed', () => {
    for (const text of ['I’m not sure', 'Is that right?', 'Okay, change the amount to 5000', 'It is not correct']) {
      const t = say(text, ai({ intent: 'yes' }))
      expect(t.confirm, text).toBeFalsy()
      expect(t.phase, text).not.toBe('confirmed')
    }
  })
  it('the AI reads a yes in words the lists don’t know: confirmed', () => {
    expect(say('Go ahead, send it', ai({ intent: 'yes' })).confirm).toBe(true)
    expect(say('Yes', ai({ intent: 'yes' })).confirm).toBe(true)
  })
  it('the AI reads an answer (not a yes) for a plain yes: the customer’s own plain yes still counts', () => {
    expect(say('Yes, that’s correct', ai({ intent: 'answer' })).confirm).toBe(true)
  })
})

describe('doubt is met kindly, with a way forward', () => {
  it('“I’m not sure”: she stays at the read-back and says what to do, in English and Pidgin', () => {
    const en = say('I’m not sure')
    expect(en.phase).toBe('readback')
    expect(en.say.at(-1)).toBe(EN.takeYourTimeCheck)
    const pcm = speaking('pcm', () => say('I no sure', undefined, { language: 'pcm' }))
    expect(pcm.phase).toBe('readback')
    expect(pcm.say.at(-1)).toBe(PCM.takeYourTimeCheck)
  })
  it('“Is that right?”: asked plainly to say yes or what to change', () => {
    const t = say('Is that right?')
    expect(t.phase).toBe('readback')
    expect(t.say.at(-1)).toBe(EN.sayYesIfCorrect)
  })
})

describe('a detail being checked is not confirmed by doubt or a question either', () => {
  it('“I’m not sure” and “Is that right?” are not a yes', () => {
    for (const text of ['I’m not sure', 'Is that right?', 'Sure?', 'I no sure']) expect(yesNo(text), text).toBeUndefined()
    const check = { ...atReadback(), phase: 'ask', asking: { key: 'amount', mode: 'check' } } as unknown as AssistedRequest
    const t = respond(check, 'I’m not sure')
    expect(t.values?.find((u) => u.key === 'amount')?.value.checked).toBeFalsy()
    expect(t.asking).toMatchObject({ key: 'amount', mode: 'check' })
  })
  it('a plain yes or no still is', () => {
    for (const text of ['Yes', 'Yes, that’s right', 'Correct', 'Na so', 'E correct', 'Sure', 'Okay']) expect(yesNo(text), text).toBe('yes')
    for (const text of ['No', 'That’s not right', 'No be so', 'E no correct']) expect(yesNo(text), text).toBe('no')
  })
})
