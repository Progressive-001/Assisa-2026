// The conversation is never kept on the server (server/conversation.ts), so the console sends none of
// it, and keeps what is on screen when it takes a request back from the server. All details are made up.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest } from '../../src/types'
import { mergeAudit, auditKey } from '../../src/features/request/mergeAudit'
import { changeToSave, mergeSaved, savedForm } from '../../src/features/request/saved'

const SAID = 'My name is Ada Synthetic and 5,000 naira left my account'

function live(over: Partial<AssistedRequest> = {}): AssistedRequest {
  return {
    id: 'AR-MEM001', workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: 1, status: 'draft', phase: 'story', asking: null,
    chat: [{ id: 1, from: 'customer', text: SAID, at: 1 }],
    notice: null, identity: { state: 'not-checked' }, narrative: 'Money left my account',
    quarantined: 0,
    values: { customerName: { value: 'Ada Synthetic', source: 'customer', at: 1, heard: SAID }, amount: { value: '5000', source: 'customer', at: 1, heard: 'five thousand', corrected: true } },
    version: 2, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k',
    audit: [{ at: 1, actor: 'Customer', action: 'Corrected Amount', detail: 'Changed after it was first written on the form' }],
    ...over,
  } as AssistedRequest
}

describe('what the console sends', () => {
  it('has no chat, no customer’s words, no "heard" and no audit detail: those stay in this browser', () => {
    const form = savedForm(live())
    expect(form.chat).toEqual([])
    expect(form.narrative).toBe('')
    expect(JSON.stringify(form)).not.toMatch(/My name is|Money left|five thousand|Changed after/)
    expect(form.values).toMatchObject({ customerName: { value: 'Ada Synthetic' }, amount: { value: '5000', corrected: true } })
    expect((form.audit as { action: string }[]).map((a) => a.action)).toEqual(['Corrected Amount'])
    // The request in memory is untouched.
    expect(live().chat).toHaveLength(1)
  })

  it('a new line in the conversation is not a change to save; a new answer is', () => {
    const before = savedForm(live())
    const talked = live({ chat: [...live().chat, { id: 2, from: 'assistant', text: 'Thank you', at: 2 }], narrative: 'More words' })
    expect(changeToSave(before, savedForm(talked))).toEqual({})
    const answered = live({ values: { ...live().values, phone: { value: '0800 555 0199', source: 'customer', at: 3, heard: 'zero eight' } } })
    expect(Object.keys(changeToSave(before, savedForm(answered)))).toEqual(['values'])
  })
})

describe('taking a request back from the server', () => {
  it('keeps the conversation on screen: the server holds none, and must not wipe it', () => {
    const here = live()
    const onServer = new Map([[here.id, savedForm(here)]])
    // What a list read gives: the same request, with its conversation empty.
    const fromServer = { ...live(), chat: [], narrative: '', values: { customerName: { value: 'Ada Synthetic', source: 'customer', at: 1 }, amount: { value: '5000', source: 'customer', at: 1, corrected: true } } } as AssistedRequest
    const { requests, saved } = mergeSaved([here], [fromServer], onServer, true)
    expect(requests[0].chat).toEqual(here.chat)
    expect(requests[0].narrative).toBe(here.narrative)
    expect(requests[0].values.customerName.heard).toBe(SAID)
    // And nothing is sent back to the server for it: it is the same request as before.
    expect(JSON.stringify(savedForm(requests[0]))).toBe(JSON.stringify(saved.get(here.id)))
  })

  it('an answer another screen changed does not keep the old words it was heard from', () => {
    const here = live()
    const onServer = new Map([[here.id, savedForm(here)]])
    const fromServer = { ...live(), chat: [], narrative: '', values: { customerName: { value: 'Ada Synthetic', source: 'customer', at: 1 }, amount: { value: '6000', source: 'staff', at: 2 } } } as AssistedRequest
    const { requests } = mergeSaved([here], [fromServer], onServer, true)
    expect(requests[0].values.amount).toMatchObject({ value: '6000' })
    expect(requests[0].values.amount).not.toHaveProperty('heard')
    expect(requests[0].values.customerName.heard).toBe(SAID)
  })

  it('a line is the same line with or without its detail (the server never keeps a screen’s detail)', () => {
    const withDetail = { at: 5, actor: 'Customer', action: 'Confirmed the read-back', detail: 'Version 3' }
    const kept = { at: 5, actor: 'A. Johnson', action: 'Confirmed the read-back', by: 'A. Johnson', saved: 9 }
    expect(auditKey(withDetail)).toBe(auditKey(kept))
    expect(mergeAudit([withDetail], [kept])).toEqual([withDetail])
  })
})
