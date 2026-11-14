// A kiosk complaint Assisa looked into while the customer walked to the desk: it is logged at once
// (its ticket), waits for the ID check like any kiosk form, then for the refund's approval. All synthetic.
import { describe, expect, it } from 'vitest'
import type { AssistedRequest, CaseFile } from '../../src/types'
import { caseNote, DESK_STAGE, deskStage, idQueue } from '../../src/features/kiosk/desk'
import { linesFor } from '../../src/features/language/lines'
import { changedLabels } from '../../src/features/request/saved'

let n = 0
const refundReady: CaseFile = {
  state: 'approval',
  outcome: 'refund-ready',
  ticket: 'CMP-SBX-482913',
  checks: [{ kind: 'ticket', state: 'done', at: 3 }],
  txn: { id: 't1', amount: 250000, at: 1, channel: 'Mobile app' },
  action: { kind: 'refund', amount: 250000, byAssisa: false },
  startedAt: 1,
}

/** A complaint confirmed at the kiosk, logged by Assisa. */
function logged(over: Partial<AssistedRequest> = {}): AssistedRequest {
  n += 1
  return {
    id: `AR-CASE${n}`, workflowId: 'txn-complaint', branch: 'Yaba Branch', staffName: 'Kiosk tablet', createdAt: 100 + n, status: 'submitted', reference: 'CMP-SBX-482913', referenceSource: 'sandbox',
    phase: 'confirmed', asking: null, chat: [], notice: { choice: 'text-touch', at: 1 }, identity: { state: 'not-checked' }, narrative: '', quarantined: 0, values: {}, version: 3, confirmedVersion: 3,
    handoff: 'print', idempotencyKey: `k${n}`, audit: [{ at: 1000, actor: 'Customer', action: 'Confirmed the read-back' }], channel: 'kiosk', caseFile: refundReady, ...over,
  }
}

describe('a kiosk complaint Assisa looked into', () => {
  it('waits for the ID check, though it is logged already', () => {
    const r = logged()
    expect(deskStage(r)).toBe('waiting-id')
    expect(idQueue([r], { name: 'T. Bello' }).map((row) => row.request.id)).toEqual([r.id])
    expect(caseNote(r)).toBe('Refund of ₦250,000 ready to approve after the ID check')
  })

  it('then waits for the refund’s approval, then leaves the desk', () => {
    const verified = logged({ identity: { state: 'verified', ref: 'x' } })
    expect(deskStage(verified)).toBe('approve')
    expect(DESK_STAGE.approve.label).toBe('Refund to approve')
    expect(caseNote(verified)).toBe('Refund of ₦250,000 ready to approve')
    const paid = logged({ identity: { state: 'verified' }, caseFile: { ...refundReady, state: 'done', outcome: 'refunded', action: { ...refundReady.action!, approvedBy: 'T. Bello' } } })
    expect(deskStage(paid)).toBeUndefined()
    expect(caseNote(paid)).toBe('Refunded ₦250,000 · approved by T. Bello')
  })

  it('a name to review, or an ID not verified, still says so', () => {
    expect(deskStage(logged({ identity: { state: 'needs-review' } }))).toBe('name-review')
    expect(deskStage(logged({ identity: { state: 'not-verified' } }))).toBe('not-verified')
  })

  it('says what Assisa did, for each ending', () => {
    const ended = (c: Partial<CaseFile>) => caseNote(logged({ caseFile: { ...refundReady, state: 'done', ...c } }))
    expect(caseNote(logged({ caseFile: { state: 'checking', checks: [], startedAt: 1 } }))).toBe('Assisa is looking into it now')
    expect(ended({ outcome: 'card-blocked' })).toBe('Card blocked by Assisa; with the fraud team')
    expect(ended({ outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true } })).toBe('Assisa reversed the double charge of ₦18,500')
    expect(ended({ state: 'staff', outcome: 'not-found' })).toMatch(/No matching transaction/)
    expect(caseNote(logged({ caseFile: undefined }))).toBeUndefined()
  })

  it('a submitted form from the console, or a printed kiosk form, isn’t at the desk', () => {
    expect(deskStage(logged({ channel: undefined }))).toBeUndefined()
    expect(deskStage(logged({ caseFile: undefined }))).toBeUndefined()
  })

  it('its history names the case in the console’s words', () => {
    expect(changedLabels(['caseFile', 'chat'])).toEqual(['Assisa’s case', 'Conversation'])
  })

  it('the kiosk’s last screen has the ticket’s words in both languages', () => {
    for (const lang of ['en', 'pcm'] as const) {
      const T = linesFor(lang)
      expect(T.kioskCaseSaid({ staff: 'T. Bello' })).toContain('T. Bello')
      expect(T.kioskCaseSaidDesk).toMatch(/ticket/)
    }
  })
})
