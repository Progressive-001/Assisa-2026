// The dashboard as an inbox: "Needs you" (ID checks and approvals in one list, one row per customer),
// "Assisa today", the "Recent" feed, and the console's rail. Signed in with a staff account, so the
// examples stay out (tests/case/pulse.test.ts has the demo sign-in). Nothing here calls a service.
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { assisaToday, nairaShort, needCount, needsLine, needState, needsYou, recentFeed, shortName, takeable, waitWords } from '../../src/features/case/caseList'
import NeedsYou from '../../src/ui/organisms/NeedsYou'
import DashboardScreen from '../../src/ui/screens/DashboardScreen'
import Shell from '../../src/ui/organisms/Shell'
import { approvalLimit } from '../../src/features/case/useManagerAbove'

vi.mock('../../src/features/case/casesApi', () => ({ approvalLink: vi.fn(), decideCase: vi.fn(), caseNow: vi.fn(), investigateOnServer: vi.fn() }))
// The voice download starts on sign-in; not in a test.
vi.mock('../../src/features/voice/useVoice', () => ({ useVoicePreload: () => {} }))

// The bank in these tests lets a staff member approve these refunds (₦250,000); the limit itself is
// tested where it says so, with the product's own default.
const HIGH_LIMIT = 1_000_000
approvalLimit.set(HIGH_LIMIT)

const MIN = 60_000
const T0 = new Date(2026, 10, 11, 10, 0).getTime()
const ME: Staff = { id: 's1', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch', email: 'tbello@bank.test' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
let serial = 0

function caseFile(extra: Partial<CaseFile> = {}): CaseFile {
  return {
    ticket: 'CMP-1001',
    state: 'approval',
    outcome: 'refund-ready',
    checks: [{ kind: 'network', state: 'done', at: T0 }],
    txn: { id: 't1', amount: 250000, at: T0 - 60 * MIN, channel: 'transfer' },
    action: { kind: 'refund', amount: 250000, byAssisa: false },
    startedAt: T0 - MIN,
    ...extra,
  }
}

function request(name: string, extra: Partial<AssistedRequest> = {}): AssistedRequest {
  serial += 1
  return {
    id: `AR-D${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'T. Bello',
    createdAt: T0 - 30 * MIN + serial,
    status: 'submitted',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: name ? { customerName: v(name), complaintType: v('Failed transfer'), amount: v('250000') } : {},
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `k-${serial}`,
    audit: [],
    ...extra,
  }
}

/** A kiosk customer on their way to the desk, confirmed `ago` minutes before T0. */
const atDesk = (name: string, ago: number, extra: Partial<AssistedRequest> = {}) =>
  request(name, { channel: 'kiosk', status: 'draft', identity: { state: 'not-checked' }, audit: [{ at: T0 - ago * MIN, actor: 'Customer', action: 'Confirmed the read-back' }], ...extra })

function render(child: ReactNode, store: Partial<Store> = {}) {
  const full = {
    session: ME,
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

describe('needs you', () => {
  // Ada: at the desk and a refund to approve (one customer, one row). Musa: a refund ready.
  // Bola: at the desk for anyone. Chi: at the desk for me. Dayo: at the desk for another staff member.
  const ada = atDesk('Ada Obi', 40, { status: 'submitted', caseFile: caseFile({ action: { kind: 'refund', amount: 20000, byAssisa: false } }) })
  const musa = request('Musa Bello', { caseFile: caseFile({ checks: [{ kind: 'network', state: 'done', at: T0 - 10 * MIN }] }) })
  const bola = atDesk('Bola Ade', 25)
  const chi = atDesk('Chi Eze', 5, { assignedTo: 'T. Bello' })
  const dayo = atDesk('Dayo Ola', 60, { assignedTo: 'A. Musa' })
  const solved = request('Kemi Ojo', { caseFile: caseFile({ state: 'done', outcome: 'refunded', doneAt: T0 }) })
  const example = atDesk('Example Person', 90, { example: true })
  const all = [solved, chi, musa, dayo, ada, bola, example]

  it('lists each customer once, the longest wait first, others’ customers last', () => {
    const rows = needsYou(all, ME)
    expect(rows.map((r) => r.request.id)).toEqual([ada.id, bola.id, musa.id, chi.id, dayo.id])
    expect(rows.map((r) => r.kind)).toEqual(['check-then-approve', 'check-id', 'approve', 'check-id', 'check-id'])
    expect(rows.map((r) => r.group)).toEqual(['anyone', 'anyone', 'anyone', 'mine', 'others'])
    expect(needCount(rows)).toBe(4)
    expect(needsLine(4)).toBe('4 customers need you')
    expect(needsLine(1)).toBe('One customer needs you')
    expect(needsLine(0)).toBe('All clear')
  })

  it('says each state in a few words, and offers “Take this one” only for an untaken kiosk customer', () => {
    const rows = needsYou(all, ME)
    expect(rows.map(needState)).toEqual(['Check ID, then approve ₦20,000', 'Check ID at the desk', 'Refund ready', 'Check ID at the desk', 'Check ID at the desk'])
    expect(rows.map(takeable)).toEqual([true, true, false, false, false])
    expect(waitWords(30_000)).toBe('just now')
    expect(waitWords(4 * MIN)).toBe('4 min')
    expect(waitWords(65 * MIN)).toBe('1 h 5 min')
  })

  it('shows one main action per row: Approve, Take this one, or Open', () => {
    const html = render(createElement(NeedsYou), { requests: all })
    expect(html.match(/class="nx-row/g)).toHaveLength(5)
    expect(html.match(/>Approve ₦250,000</g)).toHaveLength(1)
    expect(html.match(/>Take this one</g)).toHaveLength(2)
    expect(html).toContain('For you')
    expect(html).toContain('For A. Musa')
    // Ada's refund waits for her ID check: no Approve button on her row.
    const adaRow = html.slice(html.indexOf('>Ada<'), html.indexOf('>Bola<'))
    expect(adaRow).not.toContain('>Approve')
    expect(adaRow).toContain('aria-label="More for Ada"')
    expect(html).not.toContain('Example')
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('is one calm line when nobody waits', () => {
    const html = render(createElement(NeedsYou), { requests: [solved] })
    expect(html).toContain('<p class="nx-clear">')
    expect(html).toContain('All clear.')
    expect(html).toContain('Assisa will bring customers here when they need you.')
    expect(html).not.toContain('<ol')
  })
})

describe('Assisa today', () => {
  const day = (ms: number, extra: Partial<CaseFile>) => request('Kemi Ojo', { caseFile: caseFile({ state: 'done', startedAt: T0, doneAt: T0 + ms, ...extra }) })

  it('counts what she handled alone, the money back today, the median time and what went to a team', () => {
    const rs = [
      day(2 * MIN, { outcome: 'refunded', action: { kind: 'reverse-duplicate', amount: 5000, byAssisa: true } }),
      day(6 * MIN, { outcome: 'refunded', action: { kind: 'refund', amount: 250000, byAssisa: false, approvedBy: 'T. Bello' } }),
      day(4 * MIN, { outcome: 'went-through', action: undefined }),
      day(MIN, { outcome: 'card-blocked', action: { kind: 'block-card', byAssisa: true, card: '1234' } }),
      // Yesterday's refund doesn't count today.
      request('Old Case', { caseFile: caseFile({ state: 'done', outcome: 'refunded', startedAt: T0 - 24 * 60 * MIN, doneAt: T0 - 24 * 60 * MIN + MIN }) }),
      request('Still Open', { caseFile: caseFile() }),
    ]
    const t = assisaToday(rs, T0 + 60 * MIN)
    expect(t.handled).toBe(3)
    expect(t.returned).toBe(255000)
    expect(t.median).toBe(3 * MIN)
    expect(t.team).toBe(1)
    expect(assisaToday([], T0)).toEqual({ handled: 0, returned: 0, median: undefined, team: 0 })
  })

  it('writes money in a few characters', () => {
    expect(nairaShort(0)).toBe('₦0')
    expect(nairaShort(950)).toBe('₦950')
    expect(nairaShort(250000)).toBe('₦250k')
    expect(nairaShort(1_240_000)).toBe('₦1.2m')
  })
})

describe('recent', () => {
  it('leaves out kiosk forms the customer never finished, and examples; the newest first', () => {
    const older = request('Kehinde Oladipo', { createdAt: T0 - 50 * MIN })
    const newer = request('Musa Bello', { createdAt: T0 - 5 * MIN })
    const unfinished = request('', { channel: 'kiosk', status: 'draft', phase: 'ask', confirmedVersion: null, createdAt: T0 })
    const example = request('Example Person', { example: true, createdAt: T0 })
    expect(recentFeed([older, unfinished, newer, example]).map((r) => r.id)).toEqual([newer.id, older.id])
    expect(shortName(older)).toBe('Kehinde O.')
    expect(shortName(request('Ada'))).toBe('Ada')

    const html = render(createElement(DashboardScreen), { requests: [older, unfinished, newer, example] })
    // Told as Assisa's day, in sentences; a staff account never counts the examples.
    expect(html).toContain('<span>Sent </span><b>Kehinde’s</b>')
    expect(html).toContain('<span>Sent </span><b>Musa’s</b>')
    expect(html).not.toContain('Example’s')
    expect(html).not.toContain('Example data')
    expect(html).not.toContain('At the kiosk')
    expect(html).not.toContain(unfinished.id)
    expect(html).toContain('All clear')
    expect(html).toContain('aria-label="Assisa’s live workspace"')
    expect(html).toContain('Today’s impact')
    expect(html).not.toMatch(/\bAI\b/)
  })
})

describe('the shell', () => {
  it('has a rail of named icon buttons with tooltips, the current page marked', () => {
    const html = render(createElement(Shell, null, 'page'), { view: { name: 'request', id: 'AR-1' } })
    for (const label of ['Dashboard', 'Requests', 'Forms']) expect(html).toContain(`aria-label="${label}"`)
    expect(html).toMatch(/aria-label="Requests" aria-current="page"/)
    expect(html).not.toMatch(/aria-label="Dashboard" aria-current/)
    expect(html.match(/class="rail-btn[^"]*"[^>]*data-tip="/g)?.length).toBeGreaterThanOrEqual(5)
    expect(html).toContain('aria-label="Help a customer here"')
    expect(html).toContain('data-tip="Help a customer here: sit with a walk-in customer and Assisa talks them through a form"')
    expect(html).toContain('aria-label="Switch to light theme"')
    expect(html).toContain('class="rail-save is-saved"')
    // The top bar: the page's name, a quiet Prototype chip, On duty and the account.
    expect(html).toContain('<p class="topbar-title">Request</p>')
    expect(html).toContain('class="proto-chip"')
    expect(html).toContain('aria-label="On duty"')
    expect(html).toContain('aria-label="Your account: T. Bello"')
    expect(html).toContain('<main class="main" id="main">page</main>')
    expect(render(createElement(Shell, null, 'page'))).toContain('<p class="topbar-title">Dashboard</p>')
  })
})
