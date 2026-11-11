// A case decided on the server (server/cases.ts), as the screens see it: saving never sends the case
// file, reading again always takes the server's, a decision made elsewhere is told to the customer
// once, and the calls the screens make. No network: fetch is a stand-in. All details are synthetic.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, AuditEvent, CaseFile, Staff } from '../../src/types'
import { seedRequests } from '../../src/data/seed'
import { changeToSave, mergeSaved, savedForm } from '../../src/features/request/saved'
import { mergeAudit } from '../../src/features/request/mergeAudit'
import { applyDecision, decisionToTell, sayDecision, type DecisionsSeen } from '../../src/features/case/caseOps'
import { caseNow, decideCase, investigateOnServer } from '../../src/features/case/casesApi'
import { setGuest } from '../../src/features/guest/guest'
import { speaking } from '../../src/features/language/lines'

afterEach(() => {
  vi.unstubAllGlobals()
  setGuest(false)
})

const at = Date.parse('2026-11-11T13:30:00Z')
const waitingCase: CaseFile = {
  state: 'approval',
  outcome: 'refund-ready',
  ticket: 'CMP-SBX-482913',
  checks: [{ kind: 'ticket', state: 'done', fact: 'Complaint logged · CMP-SBX-482913', at }],
  txn: { id: 'SBX-T1', amount: 250000, at, channel: 'Mobile app' },
  action: { kind: 'refund', amount: 250000, byAssisa: false },
  startedAt: at,
}
const paidCase: CaseFile = { ...waitingCase, state: 'done', outcome: 'refunded', action: { ...waitingCase.action!, approvedBy: 'H. Office', ref: 'RFD-SBX-123456', at: at + 60_000 }, doneAt: at + 60_000 }
const approvedLine: AuditEvent = { at: at + 60_000, actor: 'H. Office', action: 'Approved the refund', detail: '₦250,000 · RFD-SBX-123456 · from a one-tap link' }

const [base] = seedRequests().map((r) => ({ ...r, example: undefined }))
const request = (over: Partial<AssistedRequest> = {}): AssistedRequest => ({ ...base, caseFile: waitingCase, audit: [{ at, actor: 'Assisa', action: 'Prepared a refund for approval' }], ...over })

describe('saving and reading again', () => {
  it('a save never sends the case file', () => {
    const before = savedForm(request())
    const after = savedForm(request({ caseFile: paidCase, phase: 'closed' }))
    expect(changeToSave(before, after)).toEqual({ phase: 'closed' })
  })

  it('takes the server’s case file and audit lines, even for one with changes not saved yet', () => {
    const mine = request({ assignedTo: 'T. Bello' })
    const theirs = request({ caseFile: paidCase, audit: [...request().audit, approvedLine] })
    const onServer = new Map([[mine.id, savedForm(request())]])
    const { requests, saved } = mergeSaved([mine], [theirs], onServer, true)
    expect(requests[0]).toMatchObject({ assignedTo: 'T. Bello', caseFile: paidCase })
    expect(requests[0].audit).toContainEqual(approvedLine)
    // Only the unsaved change is sent back: neither the case file nor the server's line.
    expect(changeToSave(saved.get(mine.id)!, savedForm(requests[0]))).toEqual({ assignedTo: 'T. Bello' })
  })

  it('leaves alone a case this screen is still showing step by step', () => {
    const mine = request({ caseFile: { state: 'checking', checks: [], startedAt: at } })
    const theirs = request()
    const { requests } = mergeSaved([mine], [theirs], new Map([[mine.id, savedForm(mine)]]), true, new Set(), new Set([mine.id]))
    expect(requests[0]).toBe(mine)
  })

  it('audit lines are merged: each once, in time order', () => {
    const a = { at: 1, actor: 'Assisa', action: 'Found the account' }
    const b = { at: 3, actor: 'A. Johnson', action: 'Printed the form' }
    const c = { at: 2, actor: 'H. Office', action: 'Approved the refund' }
    const mine = [a, b]
    expect(mergeAudit(mine, [a])).toBe(mine)
    expect(mergeAudit(mine, [a, c])).toEqual([a, c, b])
  })
})

describe('a decision made elsewhere, seen by the screen the customer is in front of', () => {
  it('is told to the customer once, however often it arrives', () => {
    const seen: DecisionsSeen = { waiting: new Set(), told: new Set() }
    let r = request({ values: { ...base.values, customerName: { value: 'Kehinde Ogundeyi', source: 'customer', at } } })
    expect(decisionToTell(r, seen)).toBe(false) // waiting
    // The poll brings the server's case and its audit trail.
    r = applyDecision(r, paidCase, [...r.audit, approvedLine])
    expect(decisionToTell(r, seen)).toBe(true)
    r = speaking('en', () => sayDecision(r))
    expect(r.chat.at(-1)).toMatchObject({ from: 'assistant', text: 'Good news, Kehinde. ₦250,000 is back in your account.' })
    // Seen again (a refresh, a second poll answer): nothing more is said or recorded.
    r = applyDecision(r, paidCase, [approvedLine])
    expect(decisionToTell(r, seen)).toBe(false)
    expect(r.audit.filter((a) => a.action === 'Approved the refund')).toHaveLength(1)
  })

  it('a case Assisa settled alone, without waiting, has nothing more to tell', () => {
    const seen: DecisionsSeen = { waiting: new Set(), told: new Set() }
    expect(decisionToTell(request({ caseFile: { ...paidCase, action: { kind: 'reverse-duplicate', byAssisa: true } } }), seen)).toBe(false)
  })

  it('“I’ll handle it” elsewhere: she says the staff member takes it, with the ticket', () => {
    const r = sayDecision(applyDecision(request(), { ...waitingCase, state: 'staff', outcome: 'with-staff' }, []))
    expect(r.chat.at(-1)?.text).toMatch(/take it from here.*CMP-SBX-482913/)
  })
})

describe('the calls the screens make', () => {
  const staff: Staff = { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch' }
  type Sent = { url: string; init: RequestInit }
  const answer = (body: unknown, status = 200) => {
    const sent: Sent[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push({ url, init })
      return new Response(JSON.stringify(body), { status })
    })
    return sent
  }
  const bodyOf = (s: Sent) => JSON.parse(String(s.init.body)) as Record<string, unknown>
  const headersOf = (s: Sent) => s.init.headers as Record<string, string>

  it('staff: the server looks into its own saved copy (only the id is sent)', async () => {
    const sent = answer({ steps: [waitingCase] })
    expect(await investigateOnServer(staff, request(), 'failed')).toEqual([waitingCase])
    expect(sent[0].url).toBe('/api/cases/investigate')
    expect(bodyOf(sent[0])).toEqual({ request: { id: base.id }, demo: 'failed' })
    expect(headersOf(sent[0])['X-Assisa-Staff-Id']).toBe('aj')
  })

  it('the guest demo: the whole request is sent, and no staff member', async () => {
    setGuest(true)
    const sent = answer({ ok: true, caseFile: paidCase, audit: approvedLine })
    expect(await decideCase(null, request(), 'approve')).toMatchObject({ ok: true })
    expect(sent[0].url).toBe(`/api/cases/${base.id}/approve`)
    expect(bodyOf(sent[0])).toMatchObject({ channel: 'console', request: { id: base.id, caseFile: waitingCase } })
    expect(headersOf(sent[0])).toMatchObject({ 'X-Assisa-Guest': '1' })
    expect(headersOf(sent[0])['X-Assisa-Staff-Id']).toBeUndefined()
  })

  it('a case the server doesn’t have (or can’t show here) is null', async () => {
    answer({ error: 'Not found' }, 404)
    expect(await caseNow(staff, base.id)).toBeNull()
  })
})
