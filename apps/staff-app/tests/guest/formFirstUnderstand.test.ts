// What a visitor says for a box is read by the kiosk's own tested rules and written the way the box
// wants it: a date as DD/MM/YYYY (or its cell digits), an amount as naira digits, a phone as 11
// digits, an email in lower case, a name in capitals where the form says CAPITAL LETTERS, ticks from
// the words said in English and Pidgin. Anything it cannot read is `null`, never the sentence.
import { describe, expect, it } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'
import { workflowFor } from '../../src/features/guest/formFirstWorkflow'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { completeCurrentAct, createInitialChoreographyState, getAssisaCaption, markCurrentActWriting } from '../../../form-first/src/lib/choreography'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'
import { applyResolved, resolveAnswer } from '../../../form-first/src/lib/understanding'
import type { ChoreographyState } from '../../../form-first/src/types/form'

const sample = formFirstDefinition(sampleFormWithPidgin(), SAMPLE_PAGES.map((p) => ({ kind: 'svg' as const, svg: p.svg })), undefined, { includeCustomerName: true, nameInParts: true })
const complaint = complaintHandover(SCENARIOS[0])
const boxOf = (screen: typeof sample, id: string) => screen.fields.find((f) => f.id === id)!
// The example form, as the kiosk holds it for the visitor: its first page says CAPITAL LETTERS.
const SAMPLE = workflowFor(SAMPLE_FORM.id)!
const read = (form: typeof SAMPLE_FORM, screen: typeof sample, id: string, said: string) => understandFor(form)(boxOf(screen, id), said)

describe('dates, amounts, phones and emails come out in the box’s format', () => {
  it('"my birthday na 5 june 1990" is 05/06/1990 in a written box', () => {
    expect(read(SAMPLE, sample, 'dateOfBirth', 'my birthday na 5 june 1990')).toMatchObject({ value: '05/06/1990', unsure: false })
    expect(read(SAMPLE, sample, 'dateOfBirth', '5/6/1990')?.value).toBe('05/06/1990')
    expect(read(SAMPLE, sample, 'dateOfBirth', '05061990')?.value).toBe('05/06/1990')
  })

  it('and its digits in letter cells (DDMMYYYY, or DDMMYY in six)', () => {
    const cells = { id: 'dob', type: 'cells', label: 'Date of birth', kind: 'date', cellFormat: 'date', cellCount: 8 }
    const read8 = understandFor(undefined)(cells, 'my birthday na 5 june 1990')
    expect(read8?.value).toBe('05061990')
    expect(understandFor(undefined)({ ...cells, cellCount: 6 }, '5 june 1990')?.value).toBe('050690')
    expect(read(COMPLAINT_FORM, complaint, 'txnDate', 'the 5th of June 2025')?.value).toBe('05062025')
  })

  it('"I lose 5k" and "five thousand naira" are 5000 for an amount box', () => {
    expect(read(COMPLAINT_FORM, complaint, 'amount', 'I lose 5k')).toMatchObject({ value: '5000', unsure: false })
    expect(read(COMPLAINT_FORM, complaint, 'amount', 'five thousand naira')?.value).toBe('5000')
    expect(read(COMPLAINT_FORM, complaint, 'amount', '₦250,000')?.value).toBe('250000')
    expect(read(COMPLAINT_FORM, complaint, 'amount', 'one point five million')?.value).toBe('1500000')
  })

  it('a phone is 11 digits, an email is lower case, an account is 10 digits', () => {
    expect(read(COMPLAINT_FORM, complaint, 'phone', 'my number na 0803 123 4567')?.value).toBe('08031234567')
    expect(read(COMPLAINT_FORM, complaint, 'phone', '+234 803 123 4567')?.value).toBe('08031234567')
    expect(read(SAMPLE, sample, 'email', 'My email is Adaeze.Okafor@Mail.NG')?.value).toBe('adaeze.okafor@mail.ng')
    expect(read(COMPLAINT_FORM, complaint, 'accountNumber', 'it is 0123 456 789')?.value).toBe('0123456789')
    expect(read(COMPLAINT_FORM, complaint, 'accountNumber', '012345')).toBeNull()
  })

  it('reads nothing it cannot read, never the sentence', () => {
    expect(read(SAMPLE, sample, 'dateOfBirth', 'a long time ago')).toBeNull()
    expect(read(SAMPLE, sample, 'dateOfBirth', '31 February 1990')).toBeNull()
    expect(read(COMPLAINT_FORM, complaint, 'amount', 'plenty money')).toBeNull()
    expect(read(COMPLAINT_FORM, complaint, 'phone', 'I will call you')).toBeNull()
    expect(read(SAMPLE, sample, 'email', 'I have an email')).toBeNull()
  })

  it('says it is unsure when it had to guess', () => {
    expect(read(SAMPLE, sample, 'dateOfBirth', 'monday')?.unsure).toBe(true)
    expect(read(COMPLAINT_FORM, complaint, 'txnDate', 'yesterday')?.unsure).toBe(false)
  })
})

describe('names are in capitals where the form says CAPITAL LETTERS', () => {
  it('the account opening form says so, in its parts and as a whole', () => {
    expect(read(SAMPLE, sample, 'customerName:surname', 'Okafor')?.value).toBe('OKAFOR')
    expect(read(SAMPLE, sample, 'customerName:first', 'my first name na Adaeze')?.value).toBe('ADAEZE')
    expect(read(SAMPLE, sample, 'nextOfKinsFullName', 'Ngozi Okafor')?.value).toBe('NGOZI OKAFOR')
  })

  it('so does the complaint form', () => {
    expect(read(COMPLAINT_FORM, complaint, 'customerName', 'My name is Kehinde Ogundeyi')?.value).toBe('KEHINDE OGUNDEYI')
  })

  it('a form that does not say so keeps the name as it was said', () => {
    const plain = { ...SAMPLE, capitalLetters: undefined }
    expect(read(plain, sample, 'customerName:surname', 'Okafor')?.value).toBe('Okafor')
  })
})

describe('ticks come from the words said, in English and Pidgin', () => {
  it('a choice says which option, in either language', () => {
    expect(read(COMPLAINT_FORM, complaint, 'complaintType:Transfer not received', 'my transfer did not arrive')?.value).toEqual(['Transfer not received'])
    expect(read(COMPLAINT_FORM, complaint, 'complaintType:Transfer not received', 'ATM no give me money')?.value).toEqual(['ATM debited, no cash'])
    expect(read(COMPLAINT_FORM, complaint, 'complaintType:Transfer not received', 'dem charge me two times')?.value).toEqual(['Debited twice'])
    expect(read(COMPLAINT_FORM, complaint, 'channel:Mobile app', 'for the mobile app')?.value).toEqual(['Mobile app'])
    expect(read(COMPLAINT_FORM, complaint, 'resolution:Refund or reverse it', 'make dem return my money')?.value).toEqual(['Refund or reverse it'])
  })

  it('yes or no is read as Nigerians say it', () => {
    expect(read(SAMPLE, sample, 'debitCard:Yes', 'yes o')?.value).toEqual(['Yes'])
    expect(read(SAMPLE, sample, 'debitCard:Yes', 'na so, I want am')?.value).toEqual(['Yes'])
    expect(read(SAMPLE, sample, 'debitCard:Yes', 'no be so')?.value).toEqual(['No'])
    expect(read(SAMPLE, sample, 'debitCard:Yes', 'maybe tomorrow')).toBeNull()
  })

  it('a group that allows several ticks every option named', () => {
    expect(read(SAMPLE, sample, 'eBankingServices:SMS alerts', 'SMS alerts and the mobile app')?.value).toEqual(['SMS alerts', 'Mobile app'])
    expect(read(SAMPLE, sample, 'eBankingServices:SMS alerts', 'nothing like that')).toBeNull()
  })
})

// The whole thing, through the form-first screen's own steps with the kiosk's real reader.
describe('through the form screen', () => {
  const screen = fromHandedForm(JSON.parse(JSON.stringify(sample)))!
  const understand = understandFor(SAMPLE)
  const settle = (state: ChoreographyState) => {
    let now = state
    for (let guard = 0; now.phase === 'performing' && guard < 50; guard++) now = completeCurrentAct(markCurrentActWriting(now, screen), screen)
    return now
  }
  const say = async (state: ChoreographyState, words: string) => settle(applyResolved(state, screen, words, await resolveAnswer(state, screen, words, 'pcm', { understand })))

  it('writes the date, not the sentence, and asks again when it cannot read one', async () => {
    let state = createInitialChoreographyState(screen)
    state = await say(state, 'Okafor')
    state = await say(state, 'Adaeze')
    state = await say(state, 'no')
    expect(state.values['customerName:surname']).toBe('OKAFOR')
    expect(state.values['customerName:other']).toBeUndefined()
    state = await say(state, 'a long time ago')
    expect(state.values.dateOfBirth).toBeUndefined()
    expect(getAssisaCaption(state, screen, 'pcm')).toContain('I no catch that one.')
    state = await say(state, 'my birthday na 5 june 1990')
    expect(state.values.dateOfBirth).toBe('05/06/1990')
  })

  it('a date that was a guess is checked once, then written on yes', async () => {
    let state = createInitialChoreographyState(screen)
    for (const words of ['Okafor', 'Adaeze', 'no']) state = await say(state, words)
    state = await say(state, 'monday')
    expect(state.values.dateOfBirth).toBeUndefined()
    expect(getAssisaCaption(state, screen, 'en')).toMatch(/^I heard \d\d\/\d\d\/\d{4}\. Is that right\?$/)
    state = await say(state, 'yes')
    expect(state.values.dateOfBirth).toMatch(/^\d\d\/\d\d\/\d{4}$/)
  })
})
