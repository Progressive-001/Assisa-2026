// A saved request may carry Assisa's case file (what she checked and did about a complaint) and the
// case card's mark in the conversation: the same strict shape as everything else. All synthetic.
import { describe, expect, it } from 'vitest'
import { checkChange, checkNew } from '../../server/requests.ts'

const at = Date.parse('2026-11-11T14:30:00Z')
const caseFile = {
  ticket: 'CMP-SBX-482913',
  state: 'approval',
  outcome: 'refund-ready',
  checks: [
    { kind: 'account', state: 'done', fact: 'Account ••••6789 · KEHINDE OGUNDEYI · card ••••4821', at },
    { kind: 'statement', state: 'done', fact: '₦250,000 transfer to OGUNDEYI T. (Lagoon Bank), yesterday 3:12 pm', at },
    { kind: 'network', state: 'done', fact: 'NIBSS: not credited (response 91), not reversed', at },
    { kind: 'ticket', state: 'done', fact: 'Complaint logged · CMP-SBX-482913', at },
  ],
  txn: { id: 'SBX-T1', amount: 250000, at, channel: 'Mobile app', to: 'OGUNDEYI T.', toBank: 'Lagoon Bank', sessionId: '000013261110151200000000123456', network: 'failed' },
  action: { kind: 'refund', amount: 250000, byAssisa: false },
  due: at + 86_400_000,
  startedAt: at,
  doneAt: at,
}

function draft(over: Record<string, unknown> = {}) {
  return {
    id: 'AR-CASE01', workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: at, status: 'submitted', phase: 'confirmed', asking: null,
    chat: [{ id: 7, from: 'assistant', text: 'Now let me look into this for you.', at, caseCard: true }],
    notice: { choice: 'voice-or-text', at }, identity: { state: 'verified' }, narrative: '', quarantined: 0, values: {}, version: 4, confirmedVersion: 4, handoff: 'sandbox',
    idempotencyKey: 'key-case', audit: [{ at, actor: 'Assisa', action: 'Found the account' }], reference: 'CMP-SBX-482913', referenceSource: 'sandbox', caseFile,
    ...over,
  }
}

describe('a saved case file', () => {
  it('is accepted whole, and as a change', () => {
    // A request no longer carries a conversation, so one sent is dropped rather than checked.
    const { chat: _chat, ...withoutChat } = draft()
    expect(checkNew(draft())).toEqual({ ok: true, value: withoutChat })
    expect(checkChange({ caseFile }).ok).toBe(true)
    expect(checkChange({ caseFile: { state: 'checking', checks: [], startedAt: at } }).ok).toBe(true)
    const approved = { ...caseFile, state: 'done', outcome: 'refunded', action: { ...caseFile.action, approvedBy: 'You, at the desk (demo)', ref: 'RFD-SBX-1', at } }
    expect(checkChange({ caseFile: approved }).ok).toBe(true)
    expect(checkChange({ caseFile: { ...caseFile, action: { kind: 'block-card', byAssisa: true, card: '4821', at } } }).ok).toBe(true)
  })

  it('refuses an unknown part, a wrong state or outcome, and a full card number', () => {
    expect(checkChange({ caseFile: { ...caseFile, bvn: '22222222222' } })).toEqual({ ok: false, error: 'Unknown field: change.caseFile.bvn' })
    expect(checkChange({ caseFile: { ...caseFile, state: 'paid' } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, outcome: 'sorted' } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, checks: [{ kind: 'credit-score', state: 'done', at }] } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, txn: { ...caseFile.txn, accountNumber: '0123456789' } } })).toEqual({ ok: false, error: 'Unknown field: change.caseFile.txn.accountNumber' })
    expect(checkChange({ caseFile: { ...caseFile, action: { kind: 'block-card', byAssisa: true, card: '5399123412344821' } } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, action: { kind: 'wire', byAssisa: true } } }).ok).toBe(false)
  })

  it('refuses one too large, or missing what every case has', () => {
    expect(checkChange({ caseFile: { ...caseFile, checks: Array.from({ length: 25 }, () => caseFile.checks[0]) } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, checks: [{ ...caseFile.checks[0], fact: 'x'.repeat(401) }] } }).ok).toBe(false)
    expect(checkChange({ caseFile: { ...caseFile, reason: 'x'.repeat(401) } }).ok).toBe(false)
    expect(checkChange({ caseFile: { state: 'checking', checks: [] } })).toEqual({ ok: false, error: 'change.caseFile.startedAt is missing' })
    expect(checkChange({ caseFile: { ...caseFile, txn: { id: 'x', amount: 1, at } } })).toEqual({ ok: false, error: 'change.caseFile.txn.channel is missing' })
    expect(checkChange({ caseFile: null }).ok).toBe(false)
  })

  it('a change that is only a conversation has nothing to change, since none is saved', () => {
    // The conversation is not part of a request any more (features/request/stored.ts): an old screen
    // sending one is not failed, its save just carries nothing the server holds.
    expect(checkChange({ chat: [{ id: 1, from: 'assistant', text: 'x', at, caseCard: true }] }).ok).toBe(false)
    expect(checkChange({ chat: [{ id: 1, from: 'assistant', text: 'x', at }], narrative: 'Said this' }).ok).toBe(true)
  })
})
