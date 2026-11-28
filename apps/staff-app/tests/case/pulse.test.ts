// The dashboard's pulse: what Assisa is doing now, today's impact, the hour chart, the day's story,
// the example requests counted only on a demo sign-in, and the example day's seeds. Synthetic data.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { byHour, countsExamples, hourlyToday, LIVE_IDLE, liveLine, liveLines, needsYou, outcomesToday, storyFeed, storyFits, storyText, todayImpact } from '../../src/features/case/caseList'
import { seedRequests } from '../../src/data/seed'
import { checkNew } from '../../server/requests'
import DashboardScreen from '../../src/ui/screens/DashboardScreen'
import NeedsYou from '../../src/ui/organisms/NeedsYou'

vi.mock('../../src/features/case/casesApi', () => ({ approvalLink: vi.fn(), decideCase: vi.fn(), caseNow: vi.fn(), investigateOnServer: vi.fn() }))

const MIN = 60_000
const T0 = new Date(2026, 10, 11, 15, 0).getTime()
const STAFF: Staff = { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch', email: 'aj@bank.test' }
const DEMO: Staff = { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
let serial = 0

function request(name: string, c: CaseFile | undefined, extra: Partial<AssistedRequest> = {}): AssistedRequest {
  serial += 1
  return {
    id: `AR-P${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'K. Musa',
    createdAt: (c?.startedAt ?? T0) - 3 * MIN,
    status: 'submitted',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: { customerName: v(`${name} Okafor (synthetic)`), complaintType: v('Transfer not received'), amount: v('250000'), accountNumber: v('0123456789') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `k-${serial}`,
    audit: [],
    ...(c ? { caseFile: c } : {}),
    ...extra,
  }
}

/** A case Assisa finished at `at`, after `took` ms. */
const done = (at: number, took: number, extra: Partial<CaseFile>): CaseFile => ({ state: 'done', checks: [{ kind: 'ticket', state: 'done', at }], startedAt: at - took, doneAt: at, ...extra })
const checking = (at: number, checks: CaseFile['checks'], extra: Partial<CaseFile> = {}): CaseFile => ({ state: 'checking', checks, startedAt: at, ...extra })

function render(child: ReturnType<typeof createElement>, store: Partial<Store>) {
  const full = {
    session: STAFF,
    requests: [],
    forms: [],
    view: { name: 'dashboard' },
    go: () => {},
    take: () => {},
    refresh: async () => true,
    approveCase: async () => undefined,
    declineCase: async () => undefined,
    remaining: 10 * MIN,
    duty: true,
    saving: { state: 'saved', storage: 'shared', savedIds: new Set(), unsaved: 0, savedAt: 0 },
    ...store,
  } as unknown as Store
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: full }, child))
}

describe('Assisa, live', () => {
  it('says what she is doing from the check in progress', () => {
    const kehinde = request('Kehinde', checking(T0, [{ kind: 'account', state: 'done', at: T0 + 900 }, { kind: 'statement', state: 'done', at: T0 + 1800 }, { kind: 'network', state: 'checking', at: T0 + 1800 }], { txn: { id: 't', amount: 250000, at: T0 - 60 * MIN, channel: 'Mobile app' } }))
    expect(liveLine(kehinde)).toBe('Asking NIBSS about Kehinde’s ₦250,000 transfer…')
    const musa = request('Musa', checking(T0, [{ kind: 'atm-log', state: 'checking', at: T0 + 2000 }]))
    expect(liveLine(musa)).toBe('Checking the ATM’s record for Musa…')
    const dispute = request('Emeka', checking(T0, [{ kind: 'network', state: 'problem', at: T0 }, { kind: 'network', state: 'checking', at: T0 + 900 }], { txn: { id: 't', amount: 9, at: T0, channel: 'x', toBank: 'Lagoon Bank' } }))
    expect(liveLine(dispute)).toBe('Raising a dispute with Lagoon Bank for Emeka…')
    expect(liveLine(request('Ada', checking(T0, [])))).toBe('Starting to look into Ada’s complaint…')
    // The latest step first; examples only when asked for.
    const example = request('Bola', checking(T0, [{ kind: 'card', state: 'checking', at: T0 + 5000 }]), { example: true })
    expect(liveLines([kehinde, musa, example])).toEqual(['Checking the ATM’s record for Musa…', 'Asking NIBSS about Kehinde’s ₦250,000 transfer…'])
    expect(liveLines([kehinde, example], true)[0]).toBe('Blocking Bola’s card to keep the money safe…')
    expect(LIVE_IDLE).toMatch(/^Ready\./)
  })
})

describe('today’s impact', () => {
  const day = [
    request('Adaeze', done(T0 - 30 * MIN, 6000, { outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true } })),
    request('Kehinde', done(T0 - 60 * MIN, 8 * MIN, { outcome: 'refunded', action: { kind: 'refund', amount: 250000, byAssisa: false, approvedBy: 'A. Johnson' } })),
    request('Chinedu', done(T0 - 2 * 60 * MIN, 5000, { outcome: 'card-blocked', action: { kind: 'block-card', amount: 45000, byAssisa: true, card: '3801' } })),
    request('Ifeoma', done(T0 - 3 * 60 * MIN - 5 * MIN, 7000, { outcome: 'went-through' })),
    request('Musa', { state: 'approval', outcome: 'refund-ready', checks: [{ kind: 'ticket', state: 'done', at: T0 - 10 * MIN }], startedAt: T0 - 11 * MIN, action: { kind: 'refund', amount: 40000, byAssisa: false } }),
    request('Ngozi', checking(T0 - MIN, [])),
    // Yesterday's doesn't count today.
    request('Old', done(T0 - 24 * 60 * MIN, 5000, { outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 5000, byAssisa: true } })),
  ]

  it('adds up the money returned, the cases, who they needed and the share solved alone', () => {
    const t = todayImpact(day, T0)
    expect(t).toMatchObject({ returned: 268500, cases: 6, alone: 3, person: 2, open: 1, share: 60 })
    expect(t.median).toBe(6500)
    expect(todayImpact([], T0)).toMatchObject({ returned: 0, cases: 0, share: undefined })
  })

  it('counts each hour, from the first case to now, by who it needed', () => {
    const hours = hourlyToday(day, T0)
    expect(hours.map((h) => h.hour)).toEqual([8, 9, 10, 11, 12, 13, 14, 15])
    const at = (h: number) => hours.find((b) => b.hour === h)!
    expect(at(11)).toMatchObject({ alone: 1, person: 0 })
    expect(at(12)).toMatchObject({ alone: 1, person: 0 })
    expect(at(13)).toMatchObject({ alone: 0, person: 1 })
    expect(at(14)).toMatchObject({ alone: 1, person: 1, open: 1 })
    expect(at(15).now).toBe(true)
    // Just after midnight: only the hours so far.
    expect(hourlyToday([], new Date(2026, 10, 11, 0, 20).getTime()).map((h) => h.hour)).toEqual([0])
  })

  it('says how the cases ended, the most first', () => {
    expect(outcomesToday(day, T0).map((o) => [o.label, o.count, o.who])).toEqual([
      ['Reversed a double charge', 1, 'alone'],
      ['Found it went through', 1, 'alone'],
      ['Card blocked', 1, 'alone'],
      ['Refunded with approval', 1, 'person'],
      ['Waiting for approval', 1, 'person'],
    ])
  })
})

describe('what Assisa did today', () => {
  it('tells each outcome in a plain sentence', () => {
    const say = (c: CaseFile, name = 'Adaeze') => storyText(storyFeed([request(name, c)], T0).stories[0])
    expect(say(done(T0, 5000, { outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 18500, byAssisa: true } }))).toBe('Reversed a ₦18,500 double charge for Adaeze')
    expect(say(done(T0, 5000, { outcome: 'card-blocked', action: { kind: 'block-card', byAssisa: true, card: '3801' } }), 'Chinedu')).toBe('Blocked Chinedu’s card ending 3801 and alerted the fraud team')
    expect(say(done(T0, 5000, { outcome: 'refunded', action: { kind: 'refund', amount: 250000, byAssisa: false, approvedBy: 'A. Johnson' } }), 'Kehinde')).toBe('Refunded ₦250,000 to Kehinde, approved by A. Johnson')
    expect(say(done(T0, 5000, { outcome: 'went-through' }), 'Ifeoma')).toBe('Found Ifeoma’s transfer went through')
    expect(say({ state: 'approval', checks: [], startedAt: T0, action: { kind: 'refund', amount: 40000, byAssisa: false } }, 'Musa')).toBe('Prepared a ₦40,000 refund for Musa, waiting for approval')
    expect(say({ state: 'staff', outcome: 'with-staff', checks: [], startedAt: T0, doneAt: T0 }, 'Aisha')).toBe('Passed Aisha’s case to a staff member, with everything she found')
  })

  it('groups the log by the hour and filters it by outcome', () => {
    const rs = [request('A', done(T0 - 5 * MIN, 1, { outcome: 'went-through' })), request('B', done(T0 - 50 * MIN, 1, { outcome: 'card-blocked', action: { kind: 'block-card', byAssisa: true } }))]
    const { stories } = storyFeed(rs, T0)
    expect(byHour(stories).map((g) => [g.hour, g.stories.length])).toEqual([['14:00', 2]])
    expect(stories.filter((s) => storyFits(s, 'protected')).map(storyText)).toEqual(['Blocked B’s card and alerted the fraud team'])
  })
})

describe('the example requests', () => {
  const example = request('Funmilayo', { state: 'approval', checks: [{ kind: 'ticket', state: 'done', at: T0 - 5 * MIN }], startedAt: T0 - 6 * MIN, outcome: 'refund-ready', action: { kind: 'reverse-duplicate', amount: 210000, byAssisa: false } }, { example: true })

  it('count only on a demo sign-in', () => {
    expect(countsExamples(DEMO)).toBe(true)
    expect(countsExamples(STAFF)).toBe(false)
    expect(countsExamples(null)).toBe(false)
    expect(needsYou([example], STAFF)).toHaveLength(0)
    expect(needsYou([example], DEMO, true)).toHaveLength(1)
    const staff = render(createElement(DashboardScreen), { session: STAFF, requests: [example] })
    expect(staff).not.toContain('Example data')
    expect(staff).toContain('All clear')
    const demo = render(createElement(DashboardScreen), { session: DEMO, requests: [example] })
    expect(demo).toContain('Example data')
    expect(demo).toContain('One customer needs you')
    expect(demo).not.toMatch(/\bAI\b/)
  })

  it('show Approve, with nothing to approve', () => {
    const html = render(createElement(NeedsYou), { session: DEMO, requests: [example] })
    expect(html).toContain('data-tip="Example: nothing to approve"')
    expect(html).toMatch(/<button type="button" class="primary" disabled=""[^>]*>Approve ₦210,000<\/button>/)
    expect(html).not.toContain('Take this one')
    expect(html).toContain('class="nx-row is-approve is-longest"')
  })
})

describe('the example day', () => {
  const NOW = new Date(2026, 10, 11, 16, 30).getTime()
  const seeds = seedRequests(NOW)
  const cases = seeds.filter((r) => r.caseFile)

  it('is a realistic day of cases at two branches, all today, all marked as made up', () => {
    const at = (b: string) => cases.filter((r) => r.branch === b).length
    expect(at('Ikoyi Branch')).toBeGreaterThanOrEqual(10)
    expect(at('Ikoyi Branch')).toBeLessThanOrEqual(16)
    expect(at('Yaba Branch')).toBeGreaterThanOrEqual(8)
    for (const r of seeds) expect(r.example && r.values.customerName.value.includes('(synthetic)')).toBe(true)
    const day = new Date(NOW).toDateString()
    for (const r of cases) expect(new Date(r.caseFile!.startedAt).toDateString()).toBe(day)
    const outcomes = new Set(cases.map((r) => (r.caseFile!.state === 'approval' ? 'approval' : r.caseFile!.state === 'staff' ? 'staff' : r.caseFile!.outcome)))
    for (const o of ['refunded', 'went-through', 'already-back', 'approval', 'staff']) expect(outcomes).toContain(o)
    // On watch (every bank's starting point) no example shows Assisa changing anything at the bank
    // by herself: no card blocked, no dispute raised, and every refund approved by a staff member.
    for (const r of cases) {
      expect(r.caseFile!.action?.byAssisa ?? false).toBe(false)
      expect(['card-blocked', 'dispute-raised']).not.toContain(r.caseFile!.outcome)
    }
    expect(cases.some((r) => /^Urgent: block the card ending \d{4} now/.test(r.caseFile!.reason ?? ''))).toBe(true)
    for (const r of cases) {
      const c = r.caseFile!
      if (c.state !== 'checking') expect(c.ticket).toMatch(/^CMP-SBX-\d{6}$/)
      if (c.outcome === 'refunded') expect(!!c.action?.approvedBy).toBe(true)
      // The staff member who helped the customer never approves their own case.
      if (c.action?.approvedBy && r.channel !== 'kiosk') expect(c.action.approvedBy).not.toBe(r.staffName)
      if (r.channel === 'kiosk') expect(r.identity.state).toBe('verified')
      expect(Number(r.values.amount.value)).toBeGreaterThanOrEqual(3500)
    }
    expect(Math.max(...cases.map((r) => r.caseFile!.txn?.amount ?? 0))).toBe(480000)
  })

  it('passes the server’s checks, as a request saved to it would', () => {
    for (const r of seeds) {
      const checked = checkNew(JSON.parse(JSON.stringify(r)))
      expect(checked.ok ? 'ok' : `${r.id}: ${checked.error}`).toBe('ok')
    }
  })

  it('makes A. Johnson’s demo dashboard come alive', () => {
    const ikoyi = seeds.filter((r) => r.branch === 'Ikoyi Branch')
    const html = render(createElement(DashboardScreen), { session: DEMO, requests: ikoyi })
    expect(html).toContain('2 customers need you')
    expect(html).toContain('returned to customers today')
    // The double charge Assisa found: prepared by her, paid back once a second staff member approved.
    expect(html).toMatch(/Refunded <\/span><b>₦18,500<\/b>.{0,40}<b>Adaeze<\/b><span>, approved by K\. Musa/)
    expect(html).not.toMatch(/Reversed a |Blocked .{0,60} card|Raised a dispute/)
    expect(html).toContain('Watching · Assisa checks and prepares · a staff member confirms every action')
    expect(html).toContain('Assisa connected to the bank’s systems')
  })
})
