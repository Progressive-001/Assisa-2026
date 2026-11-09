// An uploaded form's questions in Pidgin: every Pidgin line is checked like an English question (one
// that fails is dropped, and Assisa asks in English), only what is missing is filled in, and staff can
// change or take away the Pidgin before publishing. Rules only, so it runs free.
import { describe, expect, it } from 'vitest'
import { applyEdit, needsPidgin, PIDGIN_NAME, pidginWording, sayablePidgin, withPidgin } from '../../src/features/forms/normalise'
import { SAMPLE_FORM, SAMPLE_PIDGIN } from '../../src/data/sampleForm'
import type { FieldDef } from '../../src/types'

const field = (key: string) => SAMPLE_FORM.fields.find((f) => f.key === key)!
const sentAll = new Map(SAMPLE_FORM.fields.map((f) => [f.key, f.question]))

describe('a Pidgin line is checked like an English one', () => {
  it('a question about a secret, long numbers, a link, "AI", no "?", too long, or street words is dropped', () => {
    expect(sayablePidgin('Wetin be your state of origin?')).toBe(true)
    expect(sayablePidgin('Wetin be your BVN?')).toBe(false)
    expect(sayablePidgin('Please tell me your PIN?')).toBe(false)
    expect(sayablePidgin('Your number na 08031234567?')).toBe(false)
    expect(sayablePidgin('Check www.bank.com?')).toBe(false)
    expect(sayablePidgin('I be AI, wetin be your name?')).toBe(false)
    expect(sayablePidgin('Wetin be your occupation')).toBe(false)
    expect(sayablePidgin(`${'wetin '.repeat(26)}?`)).toBe(false)
    expect(sayablePidgin('Oya, wetin be your occupation?')).toBe(false)
    expect(sayablePidgin('Wetin una dey do for work?')).toBe(false)
    // What to say after "yes, I have it" need not be a question.
    expect(sayablePidgin('Okay. Please tell me am.', false)).toBe(true)
  })

  it('each line of a wording is kept or dropped on its own; "ask_for" only where the English has one', () => {
    expect(pidginWording(field('occupation'), { question: 'Wetin you dey do for work?', simpler: 'Tell me your PIN?', ask_for: 'Okay. Tell me.' })).toEqual({ question: 'Wetin you dey do for work?' })
    expect(pidginWording(field('email'), SAMPLE_PIDGIN.email)).toEqual({ question: SAMPLE_PIDGIN.email.question, simpler: SAMPLE_PIDGIN.email.simpler, askFor: SAMPLE_PIDGIN.email.ask_for })
    expect(pidginWording(field('occupation'), 'not an object')).toEqual({})
  })
})

describe('filling in the Pidgin', () => {
  it('every question gets its Pidgin; the name is asked the same way on every form; staff-only boxes get none', () => {
    const { form, added } = withPidgin(SAMPLE_FORM, SAMPLE_PIDGIN, sentAll)
    expect(added).toBeGreaterThan(20)
    const by = (k: string) => form.fields.find((f) => f.key === k)!
    expect(by('customerName').pcm).toEqual(PIDGIN_NAME)
    expect(by('typeOfAccount').pcm).toEqual({ question: 'You want Savings account or Current account?', simpler: 'Savings or Current account?' })
    expect(by('accountOfficer').pcm).toBeUndefined()
    expect(form.fields.filter(needsPidgin)).toEqual([])
    // The English is as it was.
    expect(form.fields.map((f) => f.question)).toEqual(SAMPLE_FORM.fields.map((f) => f.question))
  })

  it('never replaces a staff member’s own Pidgin, and skips a question whose English changed meanwhile', () => {
    const own: FieldDef = { ...field('occupation'), pcm: { question: 'Which work you dey do?' } }
    const changed: FieldDef = { ...field('stateOfOrigin'), question: 'Which state be your home state?' }
    const start = { ...SAMPLE_FORM, fields: SAMPLE_FORM.fields.map((f) => (f.key === 'occupation' ? own : f.key === 'stateOfOrigin' ? changed : f)) }
    const { form } = withPidgin(start, SAMPLE_PIDGIN, sentAll)
    const by = (k: string) => form.fields.find((f) => f.key === k)!
    expect(by('occupation').pcm).toEqual({ question: 'Which work you dey do?', simpler: SAMPLE_PIDGIN.occupation.simpler })
    expect(by('stateOfOrigin').pcm).toBeUndefined()
  })

  it('a line that fails is left out, so that question stays in English (and can be written again)', () => {
    const { form } = withPidgin(SAMPLE_FORM, { ...SAMPLE_PIDGIN, phone: { question: 'Wetin be your BVN?', simpler: 'Oya talk am?', ask_for: null } }, sentAll)
    const phone = form.fields.find((f) => f.key === 'phone')!
    expect(phone.pcm).toBeUndefined()
    expect(needsPidgin(phone)).toBe(true)
  })
})

describe('staff change the Pidgin before publishing', () => {
  const withAll = withPidgin(SAMPLE_FORM, SAMPLE_PIDGIN, sentAll).form

  it('a Pidgin line can be changed, checked like the English', () => {
    const r = applyEdit(withAll, { key: 'occupation', pcm: { question: 'Wetin be your work?' } })
    if (!r.ok) throw new Error(r.error)
    expect(r.form.fields.find((f) => f.key === 'occupation')!.pcm).toEqual({ question: 'Wetin be your work?', simpler: SAMPLE_PIDGIN.occupation.simpler })
    expect(applyEdit(withAll, { key: 'occupation', pcm: { question: 'Wetin be your BVN?' } })).toMatchObject({ ok: false })
    expect(applyEdit(withAll, { key: 'occupation', pcm: { question: 'Oya, wetin be your work?' } })).toMatchObject({ ok: false })
    expect(applyEdit(withAll, { key: 'occupation', pcm: 'Wetin?' })).toMatchObject({ ok: false })
    expect(applyEdit(withAll, { key: 'occupation', pcm: { askFor: 'Okay. Tell me.' } })).toMatchObject({ ok: false })
  })

  it('an empty line takes it away (Assisa asks in English); the English and the Pidgin can change together', () => {
    const cleared = applyEdit(withAll, { key: 'occupation', pcm: { question: '', simpler: ' ' } })
    if (!cleared.ok) throw new Error(cleared.error)
    expect(cleared.form.fields.find((f) => f.key === 'occupation')!.pcm).toBeUndefined()
    const both = applyEdit(withAll, { key: 'email', question: 'Do you have an email address?', pcm: { askFor: 'Okay. Please tell me the email.' } })
    if (!both.ok) throw new Error(both.error)
    const email = both.form.fields.find((f) => f.key === 'email')!
    expect(email.question).toBe('Do you have an email address?')
    expect(email.pcm).toEqual({ question: SAMPLE_PIDGIN.email.question, simpler: SAMPLE_PIDGIN.email.simpler, askFor: 'Okay. Please tell me the email.' })
  })

  it('other changes keep the Pidgin', () => {
    const r = applyEdit(withAll, { key: 'occupation', required: false })
    const placed = applyEdit(withAll, { key: 'occupation', place: { page: 2, box: { x: 0.2, y: 0.4, w: 0.3, h: 0.03 } } })
    if (!r.ok || !placed.ok) throw new Error('not changed')
    expect(r.form.fields.find((f) => f.key === 'occupation')!.pcm?.question).toBe(SAMPLE_PIDGIN.occupation.question)
    expect(placed.form.fields.find((f) => f.key === 'occupation')!.pcm?.question).toBe(SAMPLE_PIDGIN.occupation.question)
  })
})
