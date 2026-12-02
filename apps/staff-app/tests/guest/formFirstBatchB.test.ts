// The form screen's answers in practice: dates read day first (and a year that is never the future),
// a box never filled from words meant for another, names said in English and Pidgin, a made-up
// situation's own answers on every question, and the form that was really filled in.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMPLAINT_FORM, complaintSuggestions } from '../../src/data/complaintForm'
import { SAMPLE_FORM, SAMPLE_PAGES, sampleFormWithPidgin } from '../../src/data/sampleForm'
import { complaintHandover } from '../../src/features/guest/complaintHandover'
import { formFirstDefinition } from '../../src/features/guest/formFirstForm'
import { understandFor } from '../../src/features/guest/formFirstUnderstand'
import { formFilled } from '../../src/features/guest/formFirstWorkflow'
import { SCENARIOS } from '../../src/features/guest/scenarios'
import { buildActTimeline, completeCurrentAct, createInitialChoreographyState, getAssisaCaption, markCurrentActWriting } from '../../../form-first/src/lib/choreography'
import { present } from '../../src/features/assistant/answers'
import { isHidden, onScreen } from '../../src/features/kiosk/reveal'
import type { FieldDef } from '../../src/types'
import { fromHandedForm } from '../../../form-first/src/lib/handedForm'
import { applyResolved, resolveAnswer } from '../../../form-first/src/lib/understanding'
import type { ChoreographyState } from '../../../form-first/src/types/form'

beforeEach(() => {
  // Tuesday 2 December 2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 10, 0, 0))
})
afterEach(() => vi.useRealTimers())

const sample = formFirstDefinition(sampleFormWithPidgin(), SAMPLE_PAGES.map((p) => ({ kind: 'svg' as const, svg: p.svg })), undefined, { includeCustomerName: true, nameInParts: true })
const complaint = complaintHandover(SCENARIOS[0])
const SAMPLE = { ...SAMPLE_FORM, capitalLetters: true }
const fieldOf = (screen: { fields: { id: string }[] }, id: string) => screen.fields.find((f) => f.id === id) as unknown as Record<string, unknown>
const box = (screen: { fields: { id: string }[] }, id: string) => fieldOf(screen, id) as never
const readComplaint = (id: string, said: string) => understandFor(COMPLAINT_FORM)(box(complaint, id), said)

describe('a date is read day first, as DD/MM/YYYY, and a guess about the year is checked', () => {
  const day = (said: string) => readComplaint('txnDate', said)

  it('reads "28 november", "28th Nov" and "na 28 november" as 28 November, the most recent one that has passed', () => {
    for (const said of ['28 november', '28th Nov', 'na 28 november', 'it was 28 November']) {
      expect(day(said)).toMatchObject({ value: '28112026', unsure: true })
    }
  })

  it('"5th June" with no year is the most recent 5 June, and is checked', () => {
    expect(day('5th June')).toMatchObject({ value: '05062026', unsure: true })
    // In January, "28 november" can only be last year's.
    vi.setSystemTime(new Date(2027, 0, 10))
    expect(day('28 november')).toMatchObject({ value: '28112026', unsure: true })
  })

  it('a date with its year is not a guess, in any of the ways it is written', () => {
    expect(day('5/6/90')).toMatchObject({ value: '05061990', unsure: false })
    expect(day('14-03-1991')).toMatchObject({ value: '14031991', unsure: false })
    expect(day('14.03.1991')).toMatchObject({ value: '14031991', unsure: false })
    expect(day('5/6/1990')).toMatchObject({ value: '05061990', unsure: false })
    expect(day('5 june 1990')).toMatchObject({ value: '05061990', unsure: false })
    expect(day('yesterday')).toMatchObject({ value: '01122026', unsure: false })
  })

  it('a written date box gets DD/MM/YYYY', () => {
    const dob = (said: string) => understandFor(SAMPLE)(box(sample, 'dateOfBirth'), said)
    expect(dob('5/6/90')).toMatchObject({ value: '05/06/1990' })
    expect(dob('14-03-1991')).toMatchObject({ value: '14/03/1991' })
    expect(dob('28 november 1985')).toMatchObject({ value: '28/11/1985' })
  })

  it('a date of birth needs its year: a day and month alone are never guessed', () => {
    const dob = (said: string) => understandFor(SAMPLE)(box(sample, 'dateOfBirth'), said)
    expect(dob('5th June')).toBeNull()
    expect(dob('28 november')).toBeNull()
  })

  it('a six-cell date keeps DDMMYY, and the year is 1990, never 2090', () => {
    const cells = { id: 'dob', type: 'cells', label: 'Date of birth', kind: 'date', cellFormat: 'date', cellCount: 6 }
    expect(understandFor(undefined)(cells, '5/6/90')?.value).toBe('050690')
    expect(understandFor(undefined)(cells, '5 june 1990')?.value).toBe('050690')
  })
})

describe('a box is never filled from the words meant for another', () => {
  it('"28" in "na 28 november" is a day, never an amount', () => {
    expect(readComplaint('amount', 'na 28 november')).toBeNull()
    expect(readComplaint('amount', '28 november')).toBeNull()
    expect(readComplaint('amount', 'on 28 november I lost 5000')).toMatchObject({ value: '5000' })
    expect(readComplaint('amount', '5000')).toMatchObject({ value: '5000' })
  })

  /** A step that covers two boxes: the date and the amount. */
  const both = fromHandedForm({
    id: 'txn-complaint', title: 'Both', subtitle: 'Synthetic', formCode: 'B', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      { ...fieldOf(complaint, 'txnDate'), page: 0 },
      { ...fieldOf(complaint, 'amount'), page: 0 },
      { ...fieldOf(complaint, 'txnRef'), page: 0 },
    ],
    steps: [
      { id: 'when-and-how-much', section: 0, label: 'Date and amount', promptEn: 'When was it, and how much?', promptPidgin: 'When, and how much?', suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: ['txnDate', 'amount'], primaryFieldId: 'txnDate', answer: { kind: 'text' } },
      { id: 'txnRef-step', section: 0, label: 'Reference', promptEn: 'Reference?', promptPidgin: 'Reference?', suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: ['txnRef'], primaryFieldId: 'txnRef', answer: { kind: 'text' } },
    ],
  })!
  const understand = understandFor(COMPLAINT_FORM)
  const settle = (state: ChoreographyState) => {
    let current = state
    for (let guard = 0; current.phase === 'performing' && guard < 20; guard++) current = completeCurrentAct(markCurrentActWriting(current, both), both)
    return current
  }
  const say = async (state: ChoreographyState, text: string) => {
    const resolved = await resolveAnswer(state, both, text, 'en', { understand })
    return settle(applyResolved(state, both, text, resolved))
  }

  it('fills only the date from "na 28 november", checks it, then asks the amount on its own', async () => {
    let state = await say(createInitialChoreographyState(both), 'na 28 november')
    expect(state.values.amount).toBeUndefined()
    expect(state.check?.shown).toBe('28/11/2026')
    state = await say(state, 'yes')
    expect(state.values.txnDate).toBe('28112026')
    expect(state.values.amount).toBeUndefined()
    // The step is not done: the box still empty is asked on its own, with its own words.
    expect(state.phase).toBe('asking')
    expect(state.stepIndex).toBe(0)
    expect(state.activeFieldId).toBe('amount')
    expect(getAssisaCaption(state, both, 'en')).toBe('And the Amount?')
    state = await say(state, '250000')
    expect(state.values.amount).toBe('250000')
    expect(state.stepIndex).toBe(1)
  })

  it('fills both when both were said, each from its own words', async () => {
    let state = await say(createInitialChoreographyState(both), '28 november 2026, 5000 naira')
    expect(state.check).toBeNull()
    expect(state.values.txnDate).toBe('28112026')
    expect(state.values.amount).toBe('5000')
    expect(state.stepIndex).toBe(1)
    state = await say(state, 'skip')
    expect(state.phase).toBe('readback')
  })

  it('fills only the amount when only the amount was said, and asks the date on its own', async () => {
    const state = await say(createInitialChoreographyState(both), '5000 naira')
    expect(state.values.amount).toBe('5000')
    expect(state.values.txnDate).toBeUndefined()
    expect(state.activeFieldId).toBe('txnDate')
    expect(getAssisaCaption(state, both, 'en')).toBe('And the Transaction date?')
  })
})

describe('a name is read from its English and Pidgin lead-ins', () => {
  const name = (said: string) => readComplaint('customerName', said)

  it('strips "my name is", "my name na", "name na", "na", "I be", "call me"', () => {
    for (const said of ['my name is musa bello', 'my name na musa bello', 'name na musa bello', 'na musa bello', 'I be musa bello', 'call me musa bello', 'Musa Bello', 'na me be musa bello']) {
      expect(name(said), said).toEqual({ value: 'MUSA BELLO' })
    }
  })

  it('"na" on its own is not a name', () => {
    expect(name('na')).toBeNull()
    expect(name('my name na')).toBeNull()
  })

  it('does not copy the staff app’s own name rules', () => {
    const source = readFileSync(new URL('../../src/features/guest/formFirstUnderstand.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/NOT_A_PERSON|OTHER_NAME/)
    expect(source).toMatch(/isOtherPersonName/)
  })
})

describe('a situation’s one-tap answers are its own', () => {
  const printed = (key: string) => COMPLAINT_FORM.fields.find((f) => f.key === key)!.options!

  it('every question offers the chosen situation’s own detail, and a tap on it is read', () => {
    for (const scenario of SCENARIOS) {
      const handed = complaintHandover(scenario)
      const offered = complaintSuggestions(scenario)
      const read = understandFor(COMPLAINT_FORM)
      for (const step of handed.steps) {
        const key = step.id.replace(/-step$/, '')
        expect(step.suggestionEn, `${scenario.id}: ${key}`).toBe(offered[key].en)
        const primary = handed.fields.find((f) => f.id === step.primaryFieldId)!
        const reading = read(primary as never, step.suggestionEn)
        expect(reading, `${scenario.id}: ${key} "${step.suggestionEn}" is not read`).not.toBeNull()
      }
      expect(offered.customerName.en).toBe(scenario.details.find((d) => d.label === 'Name')!.value)
      expect(offered.accountNumber.en).toBe(scenario.details.find((d) => d.label === 'Account')!.value)
      expect(offered.txnDate.en).toBe(scenario.when)
      expect(offered.amount.en).toBe(scenario.amount)
      for (const key of ['complaintType', 'txnType', 'channel', 'resolution']) expect(printed(key)).toContain(offered[key].en)
    }
  })

  it('the ATM situation never offers a scam, a bill or airtime payment, or a transfer', () => {
    const atm = SCENARIOS.find((s) => s.id === 'atm')!
    const offered = complaintSuggestions(atm)
    expect(offered.complaintType.en).toBe('ATM debited, no cash')
    expect(offered.txnType.en).toBe('ATM withdrawal')
    expect(offered.channel.en).toBe('ATM')
    const all = JSON.stringify(complaintHandover(atm).steps.map((s) => s.suggestionEn))
    expect(all).not.toMatch(/scam|tricked|Bill or airtime|"Transfer"/)
  })

  it('"use my own words" offers believable values of each box’s own kind, never a placeholder', () => {
    const handed = complaintHandover(null)
    const read = understandFor(COMPLAINT_FORM)
    const said = Object.fromEntries(handed.steps.map((s) => [s.id.replace(/-step$/, ''), s.suggestionEn]))
    for (const text of Object.values(said)) expect(text).not.toMatch(/^Answer \d+$/)
    // A transaction's date is a recent day, not a date of birth.
    expect(said.txnDate).not.toMatch(/1991|march/i)
    expect(read(box(handed, 'txnDate'), said.txnDate)).toMatchObject({ value: '01122026' })
    expect(read(box(handed, 'amount'), said.amount)).toMatchObject({ value: '50000' })
    expect(read(box(handed, 'phone'), said.phone)).toMatchObject({ value: '08034128891' })
    expect(read(box(handed, 'accountNumber'), said.accountNumber)).toMatchObject({ value: '0123456789' })
    expect(read(box(handed, 'email'), said.email)).toMatchObject({ value: 'adaeze.okafor@example.com' })
    expect(read(box(handed, 'customerName'), said.customerName)).toMatchObject({ value: 'ADAEZE OKAFOR' })
    expect(said.description.length).toBeGreaterThan(20)
    for (const key of ['complaintType', 'txnType', 'channel', 'resolution']) expect(printed(key)).toContain(said[key])
    // The story also has a Pidgin line.
    expect(handed.steps.find((s) => s.id === 'description-step')?.suggestionPidgin).toMatch(/comot|no make/)
  })
})

describe('the form that was filled in is the one that goes to the staff side', () => {
  it('names the form on the screen, not the one first chosen', () => {
    expect(formFilled({ formId: 'txn-complaint' }, 'txn-complaint')?.id).toBe('txn-complaint')
    // The visitor switched to an upload on the form screen: that is not the complaint.
    expect(formFilled({ formId: 'uploaded-pdf-1234' }, 'txn-complaint')).toBeUndefined()
    // The screen's own drawn bank form has no request path here either.
    expect(formFilled({ formId: 'bank' }, 'txn-complaint')).toBeUndefined()
    // A screen that names no form falls back to the one chosen.
    expect(formFilled({}, 'txn-complaint')?.id).toBe('txn-complaint')
    expect(formFilled({}, null)).toBeUndefined()
  })
})

describe('the whole complaint, answered with a situation’s own answers', () => {
  const screen = fromHandedForm(JSON.parse(JSON.stringify(complaintHandover(SCENARIOS[2]))))!
  const understand = understandFor(COMPLAINT_FORM)

  it('goes to each group of tick boxes once and ticks only the box chosen: far less cursor travel', async () => {
    let state = createInitialChoreographyState(screen)
    const acts: (readonly [string, string | boolean])[] = []
    const apply = async (text: string) => {
      const resolved = await resolveAnswer(state, screen, text, 'en', { understand })
      state = applyResolved(state, screen, text, resolved)
      if (state.phase === 'performing') acts.push(...state.pendingActs)
      for (let guard = 0; state.phase === 'performing' && guard < 30; guard++) state = completeCurrentAct(markCurrentActWriting(state, screen), screen)
    }
    for (let guard = 0; state.phase === 'asking' && guard < 40; guard++) {
      const open = screen.steps[state.stepIndex]
      await apply(open.suggestionEn)
      // A guess about the year is checked once, as it would be with the customer.
      if (state.check) await apply('yes')
    }
    expect(state.phase).toBe('readback')
    const ticks = acts.filter(([id]) => screen.fields.find((f) => f.id === id)?.type === 'tick')
    // One tick for each of the four choices (what happened, kind, where, what they want).
    expect(ticks.map(([id]) => id)).toEqual([
      'complaintType:ATM debited, no cash',
      'txnType:ATM withdrawal',
      'channel:ATM',
      'resolution:Refund or reverse it',
    ])
    expect(ticks.every(([, value]) => value === true)).toBe(true)
    const fields = new Map(screen.fields.map((f) => [f.id, f]))
    const now = buildActTimeline(acts, fields, false).at(-1)!.writeEndMs
    // Before, every box of a group got its own move and tick: 21 boxes instead of 4.
    const everyBox = screen.fields.filter((f) => f.type === 'tick').map((f) => [f.id, false] as const)
    const before = buildActTimeline([...acts.filter(([id]) => !ticks.some(([t]) => t === id)), ...everyBox], fields, false).at(-1)!.writeEndMs
    expect(now).toBeLessThan(before - 15_000)
    // The situation's own details were written, from its own answers.
    expect(state.values.customerName).toBe('MUSA BELLO')
    expect(state.values.amount).toBe('20000')
    expect(state.values.channel).toBeUndefined()
  })
})

describe('a BVN or NIN on the staff side is masked', () => {
  const bvn = { key: 'bvn', label: 'Bank Verification Number (BVN)', kind: 'text', route: 'ai', required: true, critical: false, shown: 'masked', spoken: 'masked' } as FieldDef
  const v = { value: '22481905317', source: 'customer', at: 1 } as const

  it('shows all but the last four digits, and the whole number only when staff reveal it', () => {
    expect(present(bvn, v.value).display).toBe('•••••••5317')
    expect(present(bvn, v.value).speak ?? '').not.toContain('22481905317')
    expect(isHidden(bvn, v)).toBe(true)
    expect(onScreen(bvn, v, false)).toBe('•••••••5317')
    expect(onScreen(bvn, v, true)).toBe('22481905317')
    expect(present({ ...bvn, label: 'National Identification Number (NIN)' }, v.value).display).toBe('•••••••5317')
  })
})

describe('choosing a situation is a question on its own', () => {
  const kiosk = readFileSync(new URL('../../src/ui/screens/KioskB.tsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../../src/styles/kiosk/kiosk-demo.css', import.meta.url), 'utf8')

  it('shows no form beside the situations, and centres them like the first question', () => {
    // The paper and its strip appear only once a situation is chosen (a source check: the kiosk's
    // screen cannot be reached from here without its welcome).
    expect(kiosk).toContain('const formBeside = !!form && !picking')
    expect(kiosk).toMatch(/\$\{formBeside \? ' has-form' : ''\}\$\{picking \? ' is-picking' : ''\}/)
    expect(kiosk).toMatch(/\{formBeside && \(\s*<aside className="kb-form"/)
    expect(css).toMatch(/\.kb-body\.is-picking \.kb-col \{\s*justify-content: center;\s*\}/)
    // Tapping a situation hands over to the form screen.
    expect(kiosk).toContain('if (demo) return handOver(WORKFLOW.id, complaintHandover(_s))')
  })
})
