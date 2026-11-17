// Filling in a form other than the complaint (here the sample account opening form): no story,
// the form's questions one at a time, plain written answers, details for the bank's records left
// to the staff member, and a read-back built from the form itself.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue, Workflow } from '../../src/types'
import { registerForms } from '../../src/data/forms'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { afterIdentity, listeningHint, quickReplies, readback, respond } from '../../src/features/assistant/agent'
import { freeText } from '../../src/features/assistant/answers'
import { aiPayload } from '../../src/features/assistant/interpret'
import { applyTurn } from '../../src/features/request/requestOps'
import { instructionsFor } from '../../server/understand'

/** A form with a required detail from the bank's records. */
const WITH_RECORDS: Workflow = {
  id: 'test-card-request-v1',
  name: 'Debit card request',
  summary: 'A new debit card.',
  identityRequired: true,
  identityReason: 'The card is for an existing account.',
  fields: [
    { key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false },
    { key: 'cardType', label: 'Card type', kind: 'choice', options: ['Verve', 'Mastercard'], route: 'ai', required: true, critical: false, question: 'Which card would you like, Verve or Mastercard?' },
    { key: 'accountTier', label: 'Account tier', kind: 'text', route: 'staff-only', required: true, critical: false },
  ],
}
registerForms([SAMPLE_FORM, WITH_RECORDS])

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

function request(phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null, workflowId = SAMPLE_FORM.id): AssistedRequest {
  return {
    id: 'AR-OPEN', workflowId, branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1,
    status: 'draft', phase, asking, chat: [], notice: null, identity: { state: 'not-checked' }, narrative: '',
    quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}

/** Everything the customer gives on the sample form. */
const GIVEN = {
  customerName: v('Ada Eze'),
  dateOfBirth: v('1990-03-12'),
  gender: v('Female'),
  maritalStatus: { value: '', source: 'customer' as const, skipped: true, at: 1 },
  stateOfOrigin: v('Enugu'),
  phone: v('0803 123 4567'),
  email: v('ada.eze@gmail.com'),
  address: v('12 Allen Avenue, Ikeja, Lagos'),
  occupation: v('Trader'),
  employer: v('Self-employed'),
  typeOfAccount: v('Savings'),
  nextOfKinsFullName: v('Chidi Eze'),
}

describe('starting another form', () => {
  it('goes from the name straight to the form’s first question: no story', () => {
    const turn = respond(request('name', {}), 'Ada Eze')
    expect(turn.say.join(' ')).toContain('Let’s fill in your account opening form, one question at a time.')
    expect(turn.say.at(-1)).toBe('What is your date of birth?')
    expect(turn.phase).toBe('ask')
    expect(turn.asking).toEqual({ key: 'dateOfBirth', mode: 'ask' })
  })

  it('after the bank’s identity check, also goes to the questions', () => {
    const turn = afterIdentity('verified', { customerName: v('Ada Eze') }, WITH_RECORDS)
    expect(turn.phase).toBe('ask')
    expect(turn.say.at(-1)).toBe('Which card would you like, Verve or Mastercard?')
  })
})

describe('plain written answers', () => {
  it('takes the customer’s words for a detail with no special format', () => {
    expect(freeText('I’m a trader.', 300)).toBe('Trader')
    expect(freeText('My state of origin is Enugu', 300)).toBe('Enugu')
    expect(freeText('Lagos State', 300)).toBe('Lagos State')
  })

  it('never takes a question, a bare yes, or "I don’t know" as the answer', () => {
    for (const said of ['Why do you need that?', 'yes', 'I don’t know', 'no', 'What do you mean?']) expect(freeText(said, 300)).toBeUndefined()
  })

  it('notes the answer, then asks the next question', () => {
    const { nextOfKinsFullName: _n, occupation: _o, employer: _e, typeOfAccount: _a, ...before } = GIVEN
    const r = request('ask', before, { key: 'occupation', mode: 'ask' })
    const turn = respond(r, 'I sell fabrics, I am a trader')
    expect(applyTurn(r, turn).values.occupation?.value).toBe('I sell fabrics, I am a trader')
    // The detail is named, so the short answer makes sense when said back.
    expect(turn.say[0]).toMatch(/I’ve noted your occupation, I sell fabrics, I am a trader\.$/)
    expect(turn.asking).toEqual({ key: 'employer', mode: 'ask' })
  })

  it('an optional detail can be skipped', () => {
    const { maritalStatus: _m, stateOfOrigin: _s, phone: _p, email: _e, address: _a, occupation: _o, employer: _w, typeOfAccount: _t, nextOfKinsFullName: _k, ...before } = GIVEN
    const turn = respond(request('ask', before, { key: 'maritalStatus', mode: 'ask' }), 'Skip that one, please')
    expect(turn.values?.[0]).toMatchObject({ key: 'maritalStatus', value: { skipped: true } })
    expect(turn.asking).toEqual({ key: 'stateOfOrigin', mode: 'ask' })
  })
})

describe('details from the bank’s records', () => {
  it('are never asked of the customer; the staff member adds them', () => {
    const r = request('ask', { customerName: v('Ada Eze') }, { key: 'cardType', mode: 'ask' }, WITH_RECORDS.id)
    const turn = respond(r, 'Mastercard please')
    expect(turn.phase).toBe('staff')
    expect(turn.say.at(-1)).toContain('The staff member will now add a few details from the bank’s records.')
  })

  it('are never sent for understanding', () => {
    const r = request('ask', { customerName: v('Ada Eze'), accountTier: { value: 'Tier 3', source: 'staff', at: 1 } }, { key: 'cardType', mode: 'ask' }, WITH_RECORDS.id)
    const { context } = aiPayload(r, 'Mastercard')
    expect(context.fields.map((f) => f.key)).toEqual(['customerName', 'cardType'])
    expect(context.known).not.toHaveProperty('accountTier')
  })
})

describe('the read-back', () => {
  const values = { ...GIVEN, nextOfKinsPhoneNumber: v('0805 555 0199') }

  it('reads the form’s own details, private ones masked or left on the screen', () => {
    const said = readback(values, SAMPLE_FORM).say[0]
    expect(said).toContain('Your full name is Ada Eze.')
    expect(said).toContain('Your occupation is Trader.')
    expect(said).toContain('Your phone number ends in 4567.')
    expect(said).toContain('Your next of kin’s phone number ends in 0199.')
    expect(said).toContain('Please check your email address and your home address on the screen.')
    expect(said).not.toMatch(/ada\.eze|Allen Avenue|0803|complaint/i)
    expect(said.endsWith('Is everything correct?')).toBe(true)
  })

  it('a detail named by its label can be put right', () => {
    const r = request('correct', values)
    const turn = respond(r, 'The occupation should be teacher')
    expect(applyTurn(r, turn).values.occupation?.value).toBe('Teacher')
  })

  it('the correction buttons are the form’s own details', () => {
    expect(quickReplies(request('correct', values))).toEqual(['No, that’s all', 'Full name', 'Date of birth', 'Gender', 'Marital status', 'State of origin', 'Phone number', 'Email address', 'Home address'])
  })
})

describe('the rest of the conversation fits the form', () => {
  it('another service: offers to carry on with this form, not a complaint', () => {
    const r = request('other', GIVEN)
    expect(respond(r, 'hmm').say.join(' ')).toContain('Would you like to carry on with your account opening form?')
    expect(quickReplies(r)[0]).toBe('Yes, let’s carry on')
  })

  it('listening is primed for the detail by its kind, and for a bank form', () => {
    const hint = listeningHint(request('ask', GIVEN, { key: 'nextOfKinsPhoneNumber', mode: 'ask' }))
    expect(hint.expect).toBe('phone')
    expect(hint.topic).toBe('form')
  })

  it('the understanding service is told which form, and the complaint prompt stays exactly as it was', () => {
    const r = request('ask', GIVEN, { key: 'nextOfKinsFullName', mode: 'ask' })
    expect(aiPayload(r, 'Chidi Eze').context).toMatchObject({ form: 'Account opening' })
    expect(instructionsFor('Account opening')).toContain('filling in the bank\'s "Account opening" form')
    expect(instructionsFor('Account opening')).not.toContain('transaction complaint')
    expect(instructionsFor(undefined)).toContain('filling in a transaction complaint form')
  })
})
