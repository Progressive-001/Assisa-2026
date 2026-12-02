// "A money problem" opens the transaction complaint form, drawn on A4 like the account opening
// form, with the chosen made-up situation's details offered as the answers. Not the account form.
import { describe, expect, it } from 'vitest'
import { COMPLAINT_FORM, COMPLAINT_PAGES, complaintSuggestions } from '../../src/data/complaintForm'
import { WORKFLOW } from '../../src/data/workflow'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstChoice } from '../../src/features/guest/formFirst'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { PCM } from '../../src/features/language/lines/pcm'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'

describe('a money problem opens the complaint form', () => {
  it('hands over the complaint, not the account opening form', () => {
    const handed = complaintHandover(SCENARIOS[0])
    expect(handed.id).toBe('txn-complaint')
    expect(handed.title).toBe('Transaction complaint')
    // The kiosk keeps the complaint's own id when it hands the form over.
    expect(formFirstChoice('txn-complaint', handed, 'pcm')).toMatchObject({ formId: 'txn-complaint', language: 'pcm' })
    // With no form of its own handed over, the old mapping (the drawn bank form) is unchanged.
    expect(formFirstChoice('txn-complaint', undefined, 'en').formId).toBe('bank')
    // The form screen takes it as it takes any handed form.
    const screen = fromHandedForm(JSON.parse(JSON.stringify(handed)))
    expect(screen?.id).toBe('txn-complaint')
    expect(screen?.steps[0].promptEn).toBe('May I know your name, please?')
  })

  it('uses the form’s own details in the form’s own order, each in a box on a drawn page', () => {
    const handed = complaintHandover(SCENARIOS[0])
    expect(handed.steps.map((s) => s.id)).toEqual(WORKFLOW.fields.map((f) => `${f.key}-step`))
    // Each is asked with its own question; the story is asked as a real question (its label stays on the form).
    expect(handed.steps.map((s) => s.promptEn)).toEqual(WORKFLOW.fields.map((f) => f.question ?? (f.key === 'description' ? 'Tell me what happened, in your own words.' : f.label)))
    expect(handed.steps.find((s) => s.id === 'description-step')?.promptPidgin).toBe('Tell me wetin happen, for your own words.')
    expect(handed.fields.find((f) => f.id === 'description')?.label).toBe('What happened, in the customer\'s words')
    expect(handed.pageCount).toBe(2)
    expect(handed.drawings).toHaveLength(2)
    for (const field of handed.fields) {
      expect(field.page).toBeGreaterThanOrEqual(0)
      expect(field.page).toBeLessThan(2)
      expect(field.x + field.w).toBeLessThanOrEqual(handed.pageWidth)
      expect(field.y + field.h).toBeLessThanOrEqual(handed.pageHeight)
    }
    // A choice is ticked at the square printed beside each option.
    const type = handed.steps.find((s) => s.id === 'complaintType-step')
    expect(type?.answer).toMatchObject({ kind: 'choice', multi: false })
    expect(handed.fields.filter((f) => f.tickGroup === 'complaintType')).toHaveLength(WORKFLOW.fields.find((f) => f.key === 'complaintType')!.options!.length)
    // The date and the amount are boxes of letter cells; the story is a paragraph.
    expect(handed.fields.find((f) => f.id === 'txnDate')).toMatchObject({ type: 'cells', cellFormat: 'date', kind: 'date' })
    expect(handed.fields.find((f) => f.id === 'amount')).toMatchObject({ type: 'cells', cellFormat: 'amount', kind: 'money' })
    expect(handed.fields.find((f) => f.id === 'accountNumber')).toMatchObject({ type: 'cells', cellFormat: 'bvn', cellCount: 10 })
    expect(handed.fields.find((f) => f.id === 'description')?.type).toBe('textarea')
  })

  it('is plainly a made-up bank, drawn on two pages, with the form’s three sections', () => {
    expect(COMPLAINT_PAGES).toHaveLength(2)
    for (const page of COMPLAINT_PAGES) {
      expect(page.svg).toContain('SANDBOX BANK PLC')
      expect(page.svg).toContain('SYNTHETIC: NOT A REAL BANK FORM')
    }
    expect(COMPLAINT_PAGES[0].svg).toContain('A. CUSTOMER DETAILS')
    expect(COMPLAINT_PAGES[0].svg).toContain('B. COMPLAINT DETAILS')
    expect(COMPLAINT_PAGES[1].svg).toContain('C. WHAT THE CUSTOMER WOULD LIKE')
    expect(COMPLAINT_FORM.sections?.map((s) => s.title)).toEqual(['Customer details', 'Complaint details', 'What the customer would like'])
    expect(COMPLAINT_FORM.sections?.flatMap((s) => s.keys)).toEqual(WORKFLOW.fields.map((f) => f.key))
  })

  it('asks in Pidgin too, in the words of the Pidgin conversation', () => {
    const handed = complaintHandover(SCENARIOS[0])
    const step = (key: string) => handed.steps.find((s) => s.id === `${key}-step`)
    expect(step('txnDate')?.promptPidgin).toBe(PCM.complaintQuestions.txnDate?.question)
    expect(step('txnDate')?.simplerPidgin).toBe(PCM.complaintQuestions.txnDate?.simpler)
    expect(step('txnDate')?.simplerEn).toBe(WORKFLOW.fields.find((f) => f.key === 'txnDate')!.simpler)
  })
})

describe('the chosen situation’s made-up details are the suggestions', () => {
  const suggestion = (id: string, key: string, language: 'en' | 'pcm' = 'en') => {
    const handed = complaintHandover(SCENARIOS.find((s) => s.id === id) ?? null)
    const step = handed.steps.find((s) => s.id === `${key}-step`)!
    return language === 'en' ? step.suggestionEn : step.suggestionPidgin
  }

  it('offers the situation’s person, account, day and amount', () => {
    expect(suggestion('transfer', 'customerName')).toBe('Kehinde Ogundeyi')
    expect(suggestion('transfer', 'accountNumber')).toBe('0123456789')
    expect(suggestion('transfer', 'phone')).toBe('0803 123 4567')
    expect(suggestion('transfer', 'txnDate')).toBe('Yesterday')
    expect(suggestion('transfer', 'amount')).toBe('₦250,000')
    expect(suggestion('atm', 'customerName')).toBe('Musa Bello')
    expect(suggestion('atm', 'txnDate')).toBe('This morning')
    expect(suggestion('atm', 'amount')).toBe('₦20,000')
  })

  it('ticks what the situation is, in the form’s own words', () => {
    expect(suggestion('transfer', 'complaintType')).toBe('Transfer not received')
    expect(suggestion('twice', 'complaintType')).toBe('Debited twice')
    expect(suggestion('atm', 'complaintType')).toBe('ATM debited, no cash')
    expect(suggestion('unknown', 'complaintType')).toBe('Unrecognised debit')
    // Every one of them is an option the form prints.
    const printed = WORKFLOW.fields.find((f) => f.key === 'complaintType')!.options!
    for (const s of SCENARIOS) expect(printed).toContain(complaintSuggestions(s).complaintType.en)
  })

  it('says the story in Pidgin for a Pidgin visitor', () => {
    expect(suggestion('atm', 'description', 'en')).toBe(SCENARIOS[2].tryLine)
    expect(suggestion('atm', 'description', 'pcm')).toBe(SCENARIOS[2].pidginLine)
  })

  it('offers the form’s usual made-up answers for “use my own words”', () => {
    // Real values of each box's own kind, not placeholders.
    const expected: Record<string, string> = {
      customerName: 'Adaeze Okafor',
      accountNumber: '0123456789',
      phone: '0803 412 8891',
      email: 'adaeze.okafor@example.com',
      address: '18 Bode Thomas Street, Surulere, Lagos',
      complaintType: 'Unrecognised debit',
      txnDate: 'Yesterday',
      amount: '₦50,000',
      txnType: 'Transfer',
      channel: 'Mobile app',
      txnRef: 'SBX-0042',
      description: 'Money left my account yesterday, but I did not make the payment.',
      resolution: 'Refund or reverse it',
    }
    for (const [key, value] of Object.entries(expected)) expect(suggestion('own', key), key).toBe(value)
    expect(Object.keys(expected).sort()).toEqual(WORKFLOW.fields.map((f) => f.key).sort())
  })
})
