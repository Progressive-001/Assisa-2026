// Assisa's live workspace: the step tracker, the masked call she is making, which runs show (live
// and just finished), the bank's systems by today's calls, and the demo's replay, which never
// reaches the store. Synthetic data only.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { replayRun } from '../../src/data/seed'
import { activeSystems, clockWords, liveRuns, replayAt, stepTracker, systemsToday, toolCall, trustWords } from '../../src/features/case/liveRuns'
import { ACT } from '../../src/features/resolve/policy'
import { todayImpact } from '../../src/features/case/caseList'
import LiveWorkspace from '../../src/ui/organisms/LiveWorkspace'

vi.mock('../../src/features/case/casesApi', () => ({ approvalLink: vi.fn(), decideCase: vi.fn(), caseNow: vi.fn(), investigateOnServer: vi.fn() }))

const MIN = 60_000
const T0 = new Date(2026, 10, 11, 14, 0).getTime()
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const SESSION = '000013261110140000123456789013'
let serial = 0

function request(type: string, c: CaseFile, extra: Partial<AssistedRequest> = {}): AssistedRequest {
  serial += 1
  return {
    id: `AR-L${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'K. Musa',
    createdAt: c.startedAt - 3 * MIN,
    status: 'submitted',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: { customerName: v('Kehinde Oladipo (synthetic)'), complaintType: v(type), amount: v('250000'), accountNumber: v('0123456789') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `k-${serial}`,
    audit: [],
    caseFile: c,
    ...extra,
  }
}

/** Kehinde's transfer: the account and statement done, NIBSS being asked. */
const asking = () =>
  request('Transfer not received', {
    state: 'checking',
    startedAt: T0,
    checks: [
      { kind: 'account', state: 'done', at: T0 + 380 },
      { kind: 'statement', state: 'done', at: T0 + 1200 },
      { kind: 'network', state: 'checking', at: T0 + 1200 },
    ],
    txn: { id: 't1', amount: 250000, at: T0 - 60 * MIN, channel: 'Mobile app', sessionId: SESSION, toBank: 'Lagoon Bank' },
  })

/** A case finished `ago` ms before T0, after 6 s. */
const finished = (ago: number, extra: Partial<CaseFile> = {}) =>
  request('Debited twice', {
    state: 'done',
    outcome: 'refunded',
    startedAt: T0 - ago - 6000,
    doneAt: T0 - ago,
    checks: [
      { kind: 'account', state: 'done', at: T0 - ago - 5000 },
      { kind: 'statement', state: 'done', at: T0 - ago - 4000 },
      { kind: 'duplicate', state: 'done', at: T0 - ago - 3000 },
      { kind: 'refund', state: 'done', at: T0 - ago - 1000 },
      { kind: 'ticket', state: 'done', at: T0 - ago },
    ],
    action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true, ref: 'RFD-SBX-1' },
    ...extra,
  })

describe('a run', () => {
  it('tracks its steps: done, the one now, then the ones to come', () => {
    expect(stepTracker(asking()).map((s) => `${s.word}:${s.state}`)).toEqual(['Account:done', 'Statement:done', 'NIBSS:current', 'Ticket:todo'])
    // Finished: only the steps she made; a dispute is the network asked twice.
    const dispute = request('Transfer not received', {
      state: 'done',
      outcome: 'dispute-raised',
      startedAt: T0,
      checks: [
        { kind: 'account', state: 'done', at: T0 },
        { kind: 'network', state: 'problem', at: T0 },
        { kind: 'network', state: 'done', at: T0 },
        { kind: 'ticket', state: 'done', at: T0 },
      ],
    })
    expect(stepTracker(dispute).map((s) => `${s.word}:${s.state}`)).toEqual(['Account:done', 'NIBSS:problem', 'Dispute:done', 'Ticket:done'])
    expect(stepTracker(finished(MIN)).map((s) => s.word)).toEqual(['Account', 'Statement', 'Duplicate', 'Reversal', 'Ticket'])
  })

  it('shows the call she is making, masked, with how long it has taken', () => {
    const r = asking()
    expect(toolCall(r, T0 + 1620)).toBe('nibss.status(session …013) · 420 ms…')
    expect(toolCall(r, T0, 0)).toBe('core.account(••••6789) · 380 ms')
    expect(toolCall(r, T0, 1)).toBe('core.statement(••••6789) · 820 ms')
    const f = finished(MIN)
    expect(toolCall(f, T0)).toBe(`complaints.open(${f.id}) · 1.0 s`)
    for (const call of [toolCall(r, T0 + 1620), toolCall(r, T0, 0)]) {
      expect(call).not.toContain('0123456789')
      expect(call).not.toContain(SESSION)
    }
    expect(clockWords(65_000)).toBe('01:05')
  })

  it('lists the cases being looked into, then up to three that just finished', () => {
    const live = asking()
    const recent = [finished(2 * MIN), finished(5 * MIN), finished(9 * MIN), finished(12 * MIN)]
    const old = finished(3 * 60 * MIN)
    const example = request('Transfer not received', { ...asking().caseFile! }, { example: true })
    const runs = liveRuns([old, ...recent, live, example], T0 + 1620)
    expect(runs.map((r) => r.request.id)).toEqual([live.id, recent[0].id, recent[1].id, recent[2].id])
    expect(runs[0]).toMatchObject({ running: true, name: 'Kehinde', line: 'Asking NIBSS about Kehinde’s ₦250,000 transfer…', elapsed: 1620 })
    expect(runs[1]).toMatchObject({ running: false, outcome: 'Reversed ₦18,500 · 6 s', tone: 'good' })
    // The examples only on a demo sign-in.
    expect(liveRuns([example], T0, true)).toHaveLength(1)
    expect(liveRuns([example], T0)).toHaveLength(0)
  })
})

describe('the bank’s systems', () => {
  it('count today’s calls to each, and light up the one a run is asking', () => {
    const live = asking()
    const yesterday = finished(24 * 60 * MIN)
    const systems = systemsToday([live, finished(MIN), yesterday], T0 + 2000)
    const of = (id: string) => systems.find((s) => s.id === id)!
    expect(of('core')).toMatchObject({ calls: 2 + 4, health: 'ok' })
    expect(of('nibss')).toMatchObject({ calls: 1 })
    expect(of('nibss').lastAt).toBeUndefined()
    expect(of('complaints')).toMatchObject({ calls: 1, lastAt: T0 - MIN })
    expect(of('atm').calls).toBe(0)
    expect([...activeSystems(liveRuns([live], T0))]).toEqual(['nibss'])
    const down = request('Transfer not received', { state: 'staff', startedAt: T0, checks: [{ kind: 'network', state: 'problem', fact: 'The bank’s system didn’t answer', at: T0 }] })
    expect(systemsToday([down], T0).find((s) => s.id === 'nibss')!.health).toBe('down')
  })

  it('say how far Assisa goes by herself, from the bank’s rules: watching by default', () => {
    expect(trustWords()).toBe('Watching · Assisa checks and prepares · a staff member confirms every action')
    expect(trustWords(ACT)).toBe('Acting within limits · reverses double charges up to ₦20,000 and blocks cards alone · refunds need a person')
    expect(trustWords({ mode: 'act', reverseDuplicateAloneUpTo: 0, blockCardAlone: false, hours: { refund: 1, dispute: 1, fraud: 1 } })).toBe('Acting within limits · asks a person for everything · refunds need a person')
  })
})

describe('the demo’s replay', () => {
  it('plays an example run step by step, about 1.2 s a step, without changing it', () => {
    const run = Object.freeze(replayRun(0, T0, 'Ikoyi Branch', 'A. Johnson'))
    const before = JSON.stringify(run)
    expect(run).toMatchObject({ id: 'AR-RPL0', example: true })
    expect(replayAt(run, T0 - 1)).toBeUndefined()
    const first = replayAt(run, T0 + 100)!
    expect(first.caseFile).toMatchObject({ state: 'checking', checks: [{ kind: 'account', state: 'checking' }] })
    const later = replayAt(run, T0 + 3000)!
    expect(stepTracker(later).filter((s) => s.state === 'done').length).toBeGreaterThanOrEqual(2)
    // The first replay is a double charge: on watch it ends prepared, waiting for a staff member.
    const end = replayAt(run, T0 + 60_000)!
    expect(end.caseFile).toMatchObject({ state: 'approval', outcome: 'refund-ready', action: { kind: 'reverse-duplicate', byAssisa: false } })
    const steps = run.caseFile!.checks.map((k) => k.at)
    for (let i = 1; i < steps.length; i++) expect(steps[i] - steps[i - 1]).toBeGreaterThanOrEqual(1200)
    expect(JSON.stringify(run)).toBe(before)
  })

  it('never reaches the store, nor the day’s numbers', () => {
    const requests = Object.freeze([finished(MIN)]) as unknown as AssistedRequest[]
    const calls = { refresh: vi.fn(async () => true), take: vi.fn(), approveCase: vi.fn(), declineCase: vi.fn(), go: vi.fn() }
    const store = { session: { id: 'aj', name: 'A. Johnson', role: 'x', branch: 'Ikoyi Branch' } satisfies Staff, requests, ...calls } as unknown as Store
    const html = renderToStaticMarkup(createElement(StoreContext.Provider, { value: store }, createElement(LiveWorkspace, { examples: true })))
    expect(html).toContain('Assisa’s live workspace')
    expect(html).toContain('(pretend bank)')
    for (const f of Object.values(calls)) expect(f).not.toHaveBeenCalled()
    expect(requests).toHaveLength(1)
    // A replay run counts nowhere: the numbers come from the store's requests only.
    expect(todayImpact(requests, T0).cases).toBe(todayImpact([...requests], T0).cases)
  })
})
