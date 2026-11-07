// Every request is filled in on its own form: Assisa asks, checks and keeps only that form's
// details. The complaint form is the default; a form that isn't loaded asks nothing and never
// falls back to the complaint form.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, FieldValue, Workflow } from '../../src/types'
import { allForms, formById, formOf, MISSING_FORM, registerForms } from '../../src/data/forms'
import { WORKFLOW } from '../../src/data/workflow'
import { nextStep, quickReplies, readbackCard, respond } from '../../src/features/assistant/agent'
import { aiPayload } from '../../src/features/assistant/interpret'
import { applyTurn, withValue } from '../../src/features/request/requestOps'
import { blockers } from '../../src/features/request/fields'
import { submissionPayload } from '../../src/features/request/payload'

/** A small synthetic form: change of phone number. */
const PHONE_CHANGE: Workflow = {
  id: 'test-phone-change-v1',
  name: 'Change of phone number',
  summary: 'Update the phone number on an account.',
  identityRequired: false,
  identityReason: '',
  fields: [
    { key: 'customerName', label: 'Full name', kind: 'text', route: 'ai', required: true, critical: false, question: 'What is your full name?' },
    { key: 'accountNumber', label: 'Account number', kind: 'account', route: 'ai', required: true, critical: true, spoken: 'masked', shown: 'masked', question: 'What is your account number?' },
    { key: 'phone', label: 'New phone number', kind: 'phone', route: 'ai', required: true, critical: true, spoken: 'masked', shown: 'masked', question: 'What is the new phone number?' },
  ],
}
registerForms([PHONE_CHANGE])

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

function request(workflowId: string, phase: AssistedRequest['phase'], values: AssistedRequest['values'], asking: AssistedRequest['asking'] = null): AssistedRequest {
  return {
    id: 'AR-FORM', workflowId, branch: 'Yaba Branch', staffName: 'A. Johnson', createdAt: 1,
    status: 'draft', phase, asking, chat: [], notice: null, identity: { state: 'verified' }, narrative: '',
    quarantined: 0, values, version: 0, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k', audit: [],
  } as AssistedRequest
}

describe('finding the request’s form', () => {
  it('the complaint form is the default, and always first', () => {
    expect(formById(undefined)).toBe(WORKFLOW)
    expect(formById('txn-complaint')).toBe(WORKFLOW)
    expect(allForms()[0]).toBe(WORKFLOW)
    expect(formById(PHONE_CHANGE.id)).toBe(PHONE_CHANGE)
  })

  it('a form that isn’t loaded is never the complaint form', () => {
    expect(formById('retired-form')).toBe(MISSING_FORM)
    expect(MISSING_FORM.fields).toEqual([])
  })

  it('a published form can’t replace the complaint form', () => {
    registerForms([{ ...PHONE_CHANGE, id: WORKFLOW.id, name: 'Not the complaint' }])
    expect(formById(WORKFLOW.id).name).toBe(WORKFLOW.name)
  })
})

describe('asking on another form', () => {
  it('asks that form’s questions, in its order', () => {
    const form = formById(PHONE_CHANGE.id)
    expect(nextStep({ customerName: v('Ada Eze') }, form).asking).toEqual({ key: 'accountNumber', mode: 'ask' })
    expect(nextStep({ customerName: v('Ada Eze'), accountNumber: v('0123456789') }, form).say[0]).toBe('What is the new phone number?')
  })

  it('takes the answer, and keeps nothing that isn’t on the form', () => {
    const r = request(PHONE_CHANGE.id, 'ask', { customerName: v('Ada Eze') }, { key: 'accountNumber', mode: 'ask' })
    // An answer that also sounds like a complaint: the complaint details are not on this form.
    const turn = respond(r, 'It is 0123456789. Someone took 50,000 naira from it yesterday.')
    const after = applyTurn(r, turn)
    expect(after.values.accountNumber?.value).toBe('0123456789')
    expect(Object.keys(after.values).sort()).toEqual(['accountNumber', 'customerName'])
    expect(turn.asking).toEqual({ key: 'phone', mode: 'ask' })
  })

  it('a value for a detail the form doesn’t have is never written', () => {
    const r = request(PHONE_CHANGE.id, 'ask', {})
    expect(withValue(r, 'amount', { value: '50000', source: 'customer' }, 'Customer')).toBe(r)
  })

  it('the read-back card, what blocks it, and what goes to the bank follow the form', () => {
    const values = { customerName: v('Ada Eze'), accountNumber: v('0123456789') }
    const r = request(PHONE_CHANGE.id, 'readback', values)
    expect(readbackCard(values, formOf(r)).map((row) => row.key)).toEqual(['customerName', 'accountNumber', 'phone'])
    expect(blockers(r).missing.map((f) => f.key)).toEqual(['phone'])
    expect(Object.keys(submissionPayload(r))).toEqual(['customerName', 'accountNumber', 'phone'])
  })

  it('the understanding service is told this form’s details, not the complaint’s', () => {
    const r = request(PHONE_CHANGE.id, 'ask', {}, { key: 'customerName', mode: 'ask' })
    expect(aiPayload(r, 'Ada Eze').context.fields.map((f) => f.key)).toEqual(['customerName', 'accountNumber', 'phone'])
  })
})

describe('a form that isn’t loaded', () => {
  it('asks nothing, offers nothing, and never throws', () => {
    const r = request('retired-form', 'ask', {}, { key: 'amount', mode: 'ask' })
    expect(quickReplies(r)).toEqual([])
    const turn = respond(r, '50,000 naira')
    expect(turn.values ?? []).toEqual([])
    expect(applyTurn(r, turn).values).toEqual({})
  })
})
