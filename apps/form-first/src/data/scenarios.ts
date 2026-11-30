import { FormDefinition, Language } from '../types/form';

/**
 * The demo's made-up situations, one set per kind of form.
 *
 * The visitor picks what they came for first, then which situation to play; only then does the form
 * appear. Each situation supplies the *suggested answers* for the nine steps, so the flow is exactly
 * the bank form's own nine steps — nothing is skipped and no parser changes — while the details are
 * someone else's, made up, never the visitor's own.
 *
 * `own` is the fourth choice: no suggestions at all, so every step is answered in the visitor's own
 * words (the form still asks all nine).
 */
export type Scenario = {
  id: string
  /** The tile's title, in both languages. */
  title: string
  titlePidgin: string
  /** One line under it: who the made-up customer is. */
  sub: string
  subPidgin: string
  /** The suggested answer for a step, by step id. Missing steps keep the form's own example. */
  answers: Record<string, { en: string; pcm: string }>
  /** No suggestions: the visitor answers every step themselves. */
  own?: boolean
}

/** The Meridian account-opening form's situations: three made-up customers, and their own words. */
export const BANK_FORM_SCENARIOS: Scenario[] = [
  {
    id: 'salary',
    title: 'A salary earner, savings',
    titlePidgin: 'Person wey dey collect salary',
    sub: 'Mrs Adaeze Okafor, pharmacist, Lagos',
    subPidgin: 'Mrs Adaeze Okafor, pharmacist, Lagos',
    // The form's own example answers, unchanged.
    answers: {},
  },
  {
    id: 'business',
    title: 'A trader, current account',
    titlePidgin: 'Trader wey wan current account',
    sub: 'Mr Emeka Nwosu, fabric trader, Onitsha',
    subPidgin: 'Mr Emeka Nwosu, fabric trader, Onitsha',
    answers: {
      step_account_type: { en: 'Current account', pcm: 'Current account' },
      step_full_name: { en: 'Mr Emeka Chukwudi Nwosu', pcm: 'Mr Emeka Chukwudi Nwosu' },
      step_dob: { en: '2 June 1985', pcm: '2 June 1985' },
      step_bvn: { en: '30917482650', pcm: '30917482650' },
      step_id: { en: "Driver's licence 22904183771", pcm: "Driver's licence 22904183771" },
      step_contact: {
        en: '0806 733 2140, emeka.nwosu@mail.ng, 22 Awka Road, Onitsha, Anambra',
        pcm: '0806 733 2140, emeka.nwosu@mail.ng, 22 Awka Road, Onitsha, Anambra',
      },
      step_income: {
        en: 'Fabric Trader, ₦500k – ₦1.5M, ₦250,000',
        pcm: 'Fabric Trader, ₦500k – ₦1.5M, ₦250,000',
      },
      step_services: {
        en: 'Debit card, mobile app, SMS alerts and a cheque book',
        pcm: 'Debit card, mobile app, SMS alert and cheque book',
      },
      step_signature: { en: 'Emeka Nwosu', pcm: 'Emeka Nwosu' },
    },
  },
  {
    id: 'student',
    title: 'A student, youth account',
    titlePidgin: 'Student wey wan youth account',
    sub: 'Ms Chiamaka Bello, undergraduate, Enugu',
    subPidgin: 'Ms Chiamaka Bello, undergraduate, Enugu',
    answers: {
      step_account_type: { en: 'Student account', pcm: 'Student account' },
      step_full_name: { en: 'Ms Chiamaka Bello', pcm: 'Ms Chiamaka Bello' },
      step_dob: { en: '9 September 2004', pcm: '9 September 2004' },
      step_bvn: { en: '52190384617', pcm: '52190384617' },
      step_id: { en: 'NIN 44178209365', pcm: 'NIN 44178209365' },
      step_contact: {
        en: '0812 449 7735, chiamaka.bello@mail.ng, 4 Ogui Road, Enugu, Enugu',
        pcm: '0812 449 7735, chiamaka.bello@mail.ng, 4 Ogui Road, Enugu, Enugu',
      },
      step_income: { en: 'Student, under ₦150,000, ₦5,000', pcm: 'Student, under ₦150,000, ₦5,000' },
      step_services: { en: 'Debit card and mobile app', pcm: 'Debit card and mobile app' },
      step_signature: { en: 'Chiamaka Bello', pcm: 'Chiamaka Bello' },
    },
  },
  {
    id: 'own',
    title: 'Use my own words',
    titlePidgin: 'Make I talk am my own way',
    sub: 'Answer each of the nine questions yourself',
    subPidgin: 'Answer the nine questions with your own mouth',
    answers: {},
    own: true,
  },
]

/**
 * An uploaded form's situations: the sample answer the loader already worked out for each of its
 * questions ("Yes, tick it" for a box, the field's example for a line), or the visitor's own.
 */
export function scenariosForUploaded(form: FormDefinition): Scenario[] {
  const answers: Scenario['answers'] = {}
  for (const step of form.steps) {
    answers[step.id] = { en: step.suggestionEn, pcm: step.suggestionPidgin }
  }
  return [
    {
      id: 'sample',
      title: 'A made-up customer',
      titlePidgin: 'Person wey we make up',
      sub: 'I’ll fill it with sample answers, one question at a time',
      subPidgin: 'I go fill am with sample answer, one question after the other',
      answers,
    },
    {
      id: 'own',
      title: 'Use my own words',
      titlePidgin: 'Make I talk am my own way',
      sub: 'Answer every question on this form yourself',
      subPidgin: 'Answer every question for dis form with your own mouth',
      answers: {},
      own: true,
    },
  ]
}

/** The situations offered for a form: the bank's own form has three customers, an upload has two. */
export function scenariosFor(form: FormDefinition): Scenario[] {
  return form.kind === 'uploaded-pdf' ? scenariosForUploaded(form) : BANK_FORM_SCENARIOS
}

/**
 * The suggested answer for the step the form is asking, in this situation.
 *
 * A correction keeps the form's own example (the field's suggestion), and a form whose step has no
 * situation answer keeps the form's example too. In "my own words" there is no suggestion at all.
 */
export function suggestionFor(
  scenario: Scenario | null,
  form: FormDefinition,
  stepIndex: number,
  language: Language,
  fallback: string | null
): string | null {
  if (!scenario) return fallback
  if (scenario.own) return null
  const step = form.steps[stepIndex]
  const answer = step ? scenario.answers[step.id] : undefined
  if (!answer) return fallback
  return language === 'pcm' ? answer.pcm : answer.en
}

