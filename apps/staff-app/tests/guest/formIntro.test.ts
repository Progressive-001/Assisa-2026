// What Assisa says about a form before the first question: each demo form hands over its own words, in
// English and Pidgin, with the real count of questions the customer is asked and about a quarter of
// that in minutes. A visitor's own form gets a plain introduction by its title.
import { describe, expect, it } from 'vitest'
import { COMPLAINT_FORM } from '../../src/data/complaintForm'
import { questionsIn } from '../../src/features/guest/demoForms'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { formIntro, minutesFor } from '../../src/features/guest/formIntro'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'

const pages = SAMPLE_PAGES.map((p) => ({ kind: 'svg' as const, svg: p.svg }))
const accountOpening = () => formFirstDefinition(sampleFormWithPidgin(), pages, undefined, { includeCustomerName: true, nameInParts: true })

describe('minutes', () => {
  it('are about a quarter of the questions, rounded, and never none', () => {
    expect([1, 4, 10, 13, 22, 30].map(minutesFor)).toEqual([1, 1, 3, 3, 6, 8])
  })
})

describe('the complaint form', () => {
  it('introduces itself in English and Pidgin with the real number of questions', () => {
    for (const scenario of [SCENARIOS[0], null]) {
      const handed = complaintHandover(scenario)
      const n = handed.steps.length
      const m = minutesFor(n)
      expect(n).toBe(COMPLAINT_FORM.fields.filter((f) => f.route !== 'staff-only').length)
      expect(handed.intro).toEqual({
        en: `This is Sandbox Bank's complaint form. It records what went wrong with your money so the bank can look into it. I'll ask about ${n} short questions; it takes about ${m} minutes. Let's start.`,
        pcm: `Na Sandbox Bank complaint form be dis. E dey write wetin happen to your money so the bank fit check am. I go ask you like ${n} short questions; e go take like ${m} minutes. Make we start.`,
      })
    }
  })
})

describe('the account-opening form', () => {
  it('introduces itself in English and Pidgin with the real number of questions', () => {
    const handed = accountOpening()
    const n = handed.steps.length
    const m = minutesFor(n)
    expect(n).toBeGreaterThan(5)
    expect(handed.intro).toEqual({
      en: `This is Sandbox Bank's account-opening form. It's how you open a new account. I'll ask about ${n} questions: your details, contact, work and next of kin. About ${m} minutes. Let's start.`,
      pcm: `Na Sandbox Bank form for open account be dis. I go ask you like ${n} questions: your details, how we fit reach you, your work and your next of kin. E go take like ${m} minutes. Make we start.`,
    })
  })

  it('counts only the questions the customer is asked, never a staff-only box', () => {
    const withOffice = { ...SAMPLE_FORM, fields: [...SAMPLE_FORM.fields, { ...SAMPLE_FORM.fields[0], key: 'officeNote', label: 'Office use', route: 'staff-only' as const }] }
    const handed = formFirstDefinition(withOffice, pages, undefined, { includeCustomerName: true, nameInParts: true })
    expect(handed.steps.some((s) => s.id.startsWith('officeNote'))).toBe(false)
    expect(handed.steps).toHaveLength(accountOpening().steps.length)
    expect(handed.intro?.en).toContain(`ask about ${handed.steps.length} questions`)
  })
})

describe("a visitor's own form, of any kind", () => {
  const own = (name: string, institution: string | null, summary: string) =>
    formFirstDefinition({ ...SAMPLE_FORM, id: 'own-123', name, institution, summary } as typeof SAMPLE_FORM, [], undefined, {
      includeCustomerName: true,
      nameInParts: true,
      noSuggestions: true,
    })

  it('says whose form it is, what it is for and how long it takes, in both languages', () => {
    const handed = own('KYC Update Form', 'Lakeside Bank', 'Use it to update your details with the bank')
    const n = handed.steps.length
    const m = minutesFor(n)
    expect(handed.intro).toEqual({
      en: `This is Lakeside Bank's KYC Update Form. Use it to update your details with the bank. I'll ask about ${n} questions, one at a time; it takes about ${m} minutes. Let's start.`,
      pcm: `Na Lakeside Bank KYC Update Form be dis. Wetin e dey for: Use it to update your details with the bank. I go ask you like ${n} questions, one by one; e go take like ${m} minutes. Make we start.`,
    })
  })

  it('works for forms that are not bank forms too', () => {
    const intro = formIntro({ id: 'own-1', title: 'Patient Registration Form', institution: 'Hillview Clinic', summary: 'Registers a new patient at the clinic.' }, 9)
    expect(intro.en).toBe("This is Hillview Clinic's Patient Registration Form. Registers a new patient at the clinic. I'll ask about 9 questions, one at a time; it takes about 2 minutes. Let's start.")
  })

  it('does not name the bank twice when the title already has it', () => {
    const intro = formIntro({ id: 'own-2', title: 'Lakeside Bank Loan Application', institution: 'Lakeside Bank', summary: 'Applies for a personal loan.' }, 4)
    expect(intro.en.startsWith('This is the Lakeside Bank Loan Application. Applies for a personal loan.')).toBe(true)
  })

  it('leaves out what it is for when the reader could not tell, and whose when no one is printed', () => {
    const intro = formIntro({ id: 'own-3', title: 'The Dollar Transfer Request', institution: null, summary: 'Uploaded form.' }, 1)
    expect(intro.en).toBe("This is the Dollar Transfer Request. I'll ask one question; it takes about 1 minute. Let's start.")
  })

  it('is tidy whatever the reader found: no long dash, no double full stop, no cut-off word', () => {
    const intro = formIntro(
      { id: 'own-4', title: 'Account Update Form.', institution: 'Access Holdings', summary: 'Updates your details \u2014 address and phone' },
      6
    )
    expect(intro.en).toBe("This is Access Holdings' Account Update Form. Updates your details, address and phone. I'll ask about 6 questions, one at a time; it takes about 2 minutes. Let's start.")
    expect(intro.pcm.startsWith('Na Access Holdings Account Update Form be dis.')).toBe(true)
    const cut = `Opens a dollar account. ${'Then a long explanation that the reader cut off part'.padEnd(200 - 24, 'x')}`
    expect(cut.length).toBe(200)
    expect(formIntro({ id: 'own-5', title: 'Dollar Account', summary: cut }, 6).en).toContain('Dollar Account. Opens a dollar account. I\'ll ask')
    expect(formIntro({ id: 'own-6', title: 'Dollar Account', summary: 'x'.repeat(200) }, 6).en.startsWith("This is the Dollar Account. I'll ask")).toBe(true)
  })

  it('names the bank once even when the title spells it differently', () => {
    expect(formIntro({ id: 'own-7', title: 'FirstBank Account Opening Form', institution: 'First Bank' }, 6).en.startsWith('This is the FirstBank Account Opening Form.')).toBe(true)
  })

  it('agrees with the picker on how many questions there are', () => {
    const handed = formFirstDefinition(SAMPLE_FORM, [], undefined, { includeCustomerName: true, nameInParts: true, noSuggestions: true })
    expect(questionsIn(SAMPLE_FORM)).toBe(handed.steps.length)
  })

  it('has words even when the form has no name', () => {
    expect(formIntro({ id: 'x', title: '  ' }, 5).en).toBe("This is the form. I'll ask about 5 questions, one at a time; it takes about 1 minute. Let's start.")
  })
})

describe('the form screen receives it', () => {
  it('keeps the introduction when the form is handed over as JSON', () => {
    for (const handed of [complaintHandover(SCENARIOS[1]), accountOpening()]) {
      const screen = fromHandedForm(JSON.parse(JSON.stringify(handed)))
      expect(screen?.intro).toEqual(handed.intro)
    }
  })

  it('drops an introduction that is not whole', () => {
    const handed = JSON.parse(JSON.stringify(accountOpening()))
    handed.intro = { en: 'Only English' }
    expect(fromHandedForm(handed)?.intro).toBeUndefined()
    delete handed.intro
    expect(fromHandedForm(handed)?.intro).toBeUndefined()
  })
})

describe('the words', () => {
  it('have no long dash', () => {
    for (const intro of [complaintHandover(null).intro, accountOpening().intro, formIntro({ id: 'a', title: 'T' }, 3)]) {
      expect(`${intro?.en} ${intro?.pcm}`).not.toContain('\u2014')
    }
  })
})
