// Approving what Assisa prepared, from anywhere: the dashboard's "Needs you" and its tiles,
// the requests list's filters, the decision's confirm step, and the phone approval page. The server
// is mocked: nothing here calls a service.
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import * as api from '../../src/features/case/casesApi'
import { approvalRows, fits, headline, TILES } from '../../src/features/case/caseList'
import { medianSolve, REFUSAL, spanWords } from '../../src/features/case/caseWords'
import { press, settled } from '../../src/ui/molecules/decisionFlow'
import { approveToken, isApprovePath, loadLink } from '../../src/features/case/approvePath'
import NeedsYou from '../../src/ui/organisms/NeedsYou'
import ApprovePage, { ApproveView } from '../../src/ui/screens/ApprovePage'
import RequestDetailScreen from '../../src/ui/screens/RequestDetailScreen'
import { approvalLimit } from '../../src/features/case/useManagerAbove'
import { STAFF_APPROVAL_LIMIT } from '../../src/features/case/approvalLimit'

// Hoisted above the imports: the screens get these instead of the real calls.
vi.mock('../../src/features/case/casesApi', () => {
  class CaseError extends Error {
    status: number
    constructor(status: number, message: string) {
      super(message)
      this.status = status
    }
  }
  return { CaseError, linkSummary: vi.fn(), decideByLink: vi.fn(), approvalLink: vi.fn(), decideCase: vi.fn(), caseNow: vi.fn(), investigateOnServer: vi.fn() }
})
// The case panel prints through a portal on <body>, which a page rendered in Node doesn't have.
vi.mock('react-dom', async (actual) => ({ ...(await actual<typeof import('react-dom')>()), createPortal: () => null }))


// The bank in these tests lets a staff member approve these refunds (₦250,000); the limit itself is
// tested where it says so, with the product's own default.
const HIGH_LIMIT = 1_000_000
approvalLimit.set(HIGH_LIMIT)

const MIN = 60_000
const T0 = new Date(2026, 10, 11, 10, 0).getTime()
const STAFF: Staff = { id: 's1', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
let serial = 0

function caseFile(extra: Partial<CaseFile> = {}): CaseFile {
  return {
    ticket: 'CMP-1001',
    state: 'approval',
    outcome: 'refund-ready',
    checks: [
      { kind: 'account', state: 'done', fact: 'Account ••••6789, active', at: T0 + MIN },
      { kind: 'network', state: 'done', fact: 'NIBSS: not credited (response 91)', at: T0 + 2 * MIN },
    ],
    txn: { id: 't1', amount: 250000, at: T0 - 60 * MIN, channel: 'transfer', to: 'ADA O.', toBank: 'Ember Pay' },
    action: { kind: 'refund', amount: 250000, byAssisa: false },
    startedAt: T0,
    ...extra,
  }
}

function request(c: CaseFile | undefined, extra: Partial<AssistedRequest> = {}, name = 'Kehinde Ade'): AssistedRequest {
  serial += 1
  return {
    id: `AR-A${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'T. Bello',
    createdAt: T0 + serial,
    status: 'submitted',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: { customerName: v(name), complaintType: v('Failed transfer'), amount: v('250000'), accountNumber: v('0123456789') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `k-${serial}`,
    audit: [],
    caseFile: c,
    ...extra,
  }
}

function withStore(store: Partial<Store>, child: ReactNode) {
  const full = { session: STAFF, requests: [], go: () => {}, approveCase: async () => undefined, declineCase: async () => undefined, saving: { state: 'saved', savedIds: new Set(), unsaved: 0, savedAt: 0 }, ...store } as unknown as Store
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: full }, child))
}

const done = (ms: number, extra: Partial<CaseFile> = {}) => caseFile({ state: 'done', outcome: 'refunded', doneAt: T0 + ms, action: { kind: 'reverse-duplicate', amount: 5000, byAssisa: true }, ...extra })

describe('needs your approval', () => {
  it('lists only cases waiting for a decision, the ready ones first and the longest wait first', () => {
    const older = request(caseFile({ checks: [{ kind: 'account', state: 'done', at: T0 - 30 * MIN }] }))
    const newer = request(caseFile())
    const kiosk = request(caseFile({ checks: [{ kind: 'account', state: 'done', at: T0 - 90 * MIN }] }), { channel: 'kiosk', identity: { state: 'not-checked' } }, 'Ada Obi')
    const rows = approvalRows([newer, request(done(4 * MIN)), request(undefined), kiosk, older, request(caseFile(), { example: true })])
    expect(rows.map((r) => r.request.id)).toEqual([older.id, newer.id, kiosk.id])
    expect(rows.map((r) => r.idFirst)).toEqual([false, false, true])
  })

  it('shows each row with an Approve button, and “Check ID, then approve” (no Approve) at the kiosk before the ID check', () => {
    const ready = request(caseFile())
    const kiosk = request(caseFile({ ticket: 'CMP-2002' }), { channel: 'kiosk', identity: { state: 'not-checked' } }, 'Ada Obi')
    const html = withStore({ requests: [ready, kiosk] }, createElement(NeedsYou))
    expect(html).toContain('Kehinde')
    expect(html).toContain('₦250,000')
    expect(html).toContain('Refund ready')
    expect(html.match(/Approve ₦250,000/g)).toHaveLength(1)
    // One row per customer, the longest wait first: Ada (at the kiosk since she started) before Kehinde.
    const kioskRow = html.slice(html.indexOf('Ada'), html.indexOf('Kehinde'))
    expect(kioskRow).toContain('Check ID, then approve ₦250,000')
    expect(kioskRow).not.toContain('Approve ₦')
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('is one calm line when nothing waits', () => {
    const html = withStore({ requests: [request(done(MIN))] }, createElement(NeedsYou))
    expect(html).toContain('Assisa will bring customers here when they need you.')
    expect(html).not.toContain('<ol')
  })
})

describe('the decision', () => {
  it('asks once more before approving, then approves', async () => {
    const approve = vi.fn(async () => ({ ok: true as const, caseFile: done(MIN), audit: { at: 1, actor: 'T. Bello', action: 'Approved' } }))
    const decline = vi.fn(async () => undefined)
    const steps: unknown[] = []
    const set = (f: unknown) => steps.push(f)
    await press({ step: 'idle' }, 'approve', { approve, decline }, set)
    expect(steps).toEqual([{ step: 'confirm', decision: 'approve' }])
    expect(approve).not.toHaveBeenCalled()
    await press({ step: 'idle' }, 'yes', { approve, decline }, set)
    expect(approve).not.toHaveBeenCalled()
    await press({ step: 'confirm', decision: 'approve' }, 'yes', { approve, decline }, set)
    expect(approve).toHaveBeenCalledOnce()
    expect(steps.slice(1)).toEqual([{ step: 'busy', decision: 'approve' }, { step: 'done', decision: 'approve' }])
  })

  it('shows a refusal in words, and a lost connection as safe to try again', async () => {
    const steps: unknown[] = []
    await press({ step: 'confirm', decision: 'approve' }, 'yes', { approve: async () => ({ ok: false, refusal: 'same-person' }), decline: () => {} }, (f) => steps.push(f))
    expect(steps.at(-1)).toEqual({ step: 'refused', refusal: 'same-person' })
    await press({ step: 'confirm', decision: 'approve' }, 'yes', { approve: async () => Promise.reject(new Error('offline')), decline: () => {} }, (f) => steps.push(f))
    expect(steps.at(-1)).toEqual({ step: 'refused', refusal: 'bank-down' })
    expect(settled('decline', undefined)).toEqual({ step: 'idle' })
    expect(REFUSAL['same-person']).toBe('You helped this customer, so another staff member must approve it.')
    expect(REFUSAL['bank-down']).toBe('The bank’s system didn’t answer. Safe to try again: it never pays twice.')
  })

  it('“I’ll handle it” asks once more too (it can’t be taken back), and Cancel leaves everything as it was', async () => {
    const approve = vi.fn(async () => undefined)
    const decline = vi.fn(async () => ({ ok: true as const, caseFile: done(MIN), audit: { at: 1, actor: 'T. Bello', action: 'Chose to handle it' } }))
    const steps: unknown[] = []
    const set = (f: unknown) => steps.push(f)
    await press({ step: 'idle' }, 'decline', { approve, decline }, set)
    expect(steps).toEqual([{ step: 'confirm', decision: 'decline' }])
    expect(decline).not.toHaveBeenCalled()
    // Cancel: back to the two buttons, nothing sent.
    await press({ step: 'confirm', decision: 'decline' }, 'cancel', { approve, decline }, set)
    expect(steps.at(-1)).toEqual({ step: 'idle' })
    expect(decline).not.toHaveBeenCalled()
    // Yes: the answer to the question on screen, never the other decision.
    await press({ step: 'confirm', decision: 'decline' }, 'yes', { approve, decline }, set)
    expect(decline).toHaveBeenCalledOnce()
    expect(approve).not.toHaveBeenCalled()
    expect(steps.slice(-2)).toEqual([{ step: 'busy', decision: 'decline' }, { step: 'done', decision: 'decline' }])
  })
})

describe('the request page', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { body: {} })
    return () => vi.unstubAllGlobals()
  })

  it('pins the decision at the top, with the approval link once saved, and folds the record away', () => {
    const r = request(caseFile(), { chat: [{ id: 1, from: 'assistant', text: 'Hello', at: 1 }, { id: 2, from: 'customer', text: 'Hi', at: 2 }] })
    const html = withStore({ requests: [r], saving: { state: 'saved', savedIds: new Set([r.id]), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } }, createElement(RequestDetailScreen, { id: r.id }))
    const bar = html.indexOf('class="db is-sticky')
    expect(bar).toBeGreaterThan(-1)
    expect(bar).toBeLessThan(html.indexOf('Assisa’s case'))
    expect(html).toContain('Refund ₦250,000 to ••••6789')
    expect(html).toContain('aria-label="Copy approval link"')
    // The case panel further down points up to it instead of showing the buttons again.
    expect(html.match(/>Approve</g)).toHaveLength(1)
    expect(html).toContain('in the bar at the top')
    // Staff see the filled form, never the conversation (it is not kept): even a chat still in memory is not shown.
    expect(html).not.toContain('Conversation')
    expect(html).not.toContain('Hi</span>')
    expect(html).toContain('<span>Audit trail</span><span class="rq-fold-count">0</span>')
    expect(html).not.toContain('<details class="rq-fold" open')
  })

  it('renders with an empty conversation: the filled form, who corrected what, and when the customer confirmed', () => {
    // As the server holds it: no chat, no customer's words, no "heard", and audit lines with no detail.
    const confirmedAt = T0 + 5 * MIN
    const r = request(done(MIN), {
      chat: [],
      narrative: '',
      values: { customerName: v('Kehinde Ade'), amount: { value: '250000', source: 'customer', at: 1, corrected: true }, accountNumber: v('0123456789') },
      audit: [{ at: T0, actor: 'Customer', action: 'Corrected Amount' }, { at: confirmedAt, actor: 'Customer', action: 'Confirmed the read-back' }],
    })
    const html = withStore({ requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))
    expect(html).toContain('Kehinde Ade')
    expect(html).toContain('Yes · version 3 · ')
    expect(html).toContain('Corrected Amount')
    expect(html).toContain('<span>Audit trail</span><span class="rq-fold-count">2</span>')
    expect(html).not.toContain('Conversation')
  })

  it('has no approval link before the request is saved, and no bar once decided', () => {
    const r = request(caseFile())
    expect(withStore({ requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))).not.toContain('Copy approval link')
    const decided = request(done(MIN))
    expect(withStore({ requests: [decided] }, createElement(RequestDetailScreen, { id: decided.id }))).not.toContain('class="db')
  })
})

const HOUR_LATER = 60 * 60_000
const DAY = 24 * HOUR_LATER

describe('the dashboard’s tiles and the requests list', () => {
  const rs = [
    request(done(2 * MIN)),
    request(done(4 * MIN, { outcome: 'went-through', action: undefined })),
    request(done(10 * MIN, { outcome: 'card-blocked', action: { kind: 'block-card', card: '1234', byAssisa: true } })),
    request(caseFile()),
    request(caseFile({ state: 'staff', outcome: 'not-found', action: undefined })),
    request(undefined, { status: 'draft' }),
  ]
  const tile = (label: string) => TILES.find((t) => t.label === label)!

  it('leads with what needs a person, then what Assisa did on her own today', () => {
    // One refund to approve; three cases Assisa finished alone (a reversal, a payment that went through,
    // a blocked card), all today.
    expect(headline(rs, T0 + HOUR_LATER)).toBe('One customer needs you. Assisa handled 3 cases on her own today.')
    expect(headline([], T0)).toBe('Nothing needs you right now.')
    // The next day, nothing counts as today any more.
    expect(headline([rs[0]], T0 + 2 * DAY)).toBe('Nothing needs you right now.')
  })

  it('counts what Assisa solved, what waits, what is with a team, and the median time', () => {
    expect(tile('Solved by Assisa').value(rs)).toBe(2)
    expect(tile('Needs your approval').value(rs)).toBe(1)
    expect(tile('With the fraud team or staff').value(rs)).toBe(2)
    // Done cases: 2, 4 and 10 minutes.
    expect(tile('Median time to solve').value(rs)).toBe('4 min')
    expect(tile('Median time to solve').value([request(caseFile())])).toBe('—')
    expect(medianSolve([done(2 * MIN), undefined, done(4 * MIN)])).toBe(3 * MIN)
    expect(spanWords(40_000)).toBe('40 s')
    expect(spanWords(65 * MIN)).toBe('1 h 5 min')
  })

  it('filters “Needs approval” and “Solved”', () => {
    expect(rs.filter((r) => fits(r, 'approval'))).toEqual([rs[3]])
    expect(rs.filter((r) => fits(r, 'solved'))).toEqual([rs[0], rs[1]])
    expect(TILES.map((t) => t.filter)).toEqual(['solved', 'approval', 'team', 'solved'])
  })
})

describe('the phone approval page', () => {
  const summary = { requestId: 'AR-1', ticket: 'CMP-1001', customer: 'Kehinde', branch: 'Yaba Branch', caseFile: caseFile(), expiresIn: 900 }
  const run = { approve: async () => undefined, decline: async () => undefined }
  beforeEach(() => vi.mocked(api.linkSummary).mockReset())

  it('is picked by its path, with the token', () => {
    expect(isApprovePath('/approve/abc123')).toBe(true)
    expect(isApprovePath('/approve/')).toBe(false)
    expect(isApprovePath('/requests')).toBe(false)
    expect(approveToken('/approve/abc%2D1/')).toBe('abc-1')
  })

  it('asks to sign in first', () => {
    const html = withStore({ session: null }, createElement(ApprovePage))
    expect(html).toContain('Checking your sign-in')
    expect(api.linkSummary).not.toHaveBeenCalled()
  })

  it('reads what the link is for, or why it can’t be used', async () => {
    vi.mocked(api.linkSummary).mockResolvedValueOnce(summary)
    expect(await loadLink(STAFF, 'tok')).toEqual({ kind: 'summary', summary })
    expect(api.linkSummary).toHaveBeenCalledWith(STAFF, 'tok')
    vi.mocked(api.linkSummary).mockResolvedValueOnce({ refusal: 'link-not-valid' })
    expect(await loadLink(STAFF, 'tok')).toEqual({ kind: 'refused', refusal: 'link-not-valid' })
    vi.mocked(api.linkSummary).mockRejectedValueOnce(new api.CaseError(0, 'No connection'))
    expect(await loadLink(STAFF, 'tok')).toEqual({ kind: 'offline' })
  })

  it('shows the branch, the customer, what Assisa found and prepared, and the decision', () => {
    const html = renderToStaticMarkup(createElement(ApproveView, { state: { kind: 'summary', summary }, run, onRetry: () => {}, now: T0 }))
    expect(html).toContain('YABA BRANCH')
    expect(html).toContain('CMP-1001')
    expect(html).toContain('Kehinde')
    expect(html).toContain('What Assisa found')
    expect(html).toContain('NIBSS: not credited (response 91)')
    expect(html).toContain('Refund ₦250,000 to ••••6789')
    expect(html).toContain('Moving money back needs a staff member.')
    expect(html).toContain('>Approve<')
    expect(html).toContain('Hand back to the branch')
    expect(html).toContain('for the next 15 min')
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('says it’s done, or why not', () => {
    const view = (state: Parameters<typeof ApproveView>[0]['state']) => renderToStaticMarkup(createElement(ApproveView, { state, run, onRetry: () => {}, now: T0 }))
    expect(view({ kind: 'done', decision: 'approve', summary })).toContain('Approved.</h1><p>₦250,000 is on its way back to Kehinde. The customer has been told.')
    expect(view({ kind: 'done', decision: 'decline', summary })).toContain('Handed back to the branch.')
    const refused = view({ kind: 'refused', refusal: 'link-not-valid' })
    expect(refused).toContain('This link has expired or was already used. Open the case in the console.')
    expect(refused).toContain('Open the console')
    expect(view({ kind: 'refused', refusal: 'already-decided' })).toContain('Someone already decided this one.')
  })
})

describe('above what a staff member may approve', () => {
  // The product's own default here: ₦100,000 for a staff member, any amount for a manager.
  // (The request page prints through <body>, which a page drawn in Node doesn't have.)
  beforeEach(() => {
    approvalLimit.set(STAFF_APPROVAL_LIMIT)
    vi.stubGlobal('document', { body: {} })
  })
  afterEach(() => {
    approvalLimit.set(HIGH_LIMIT)
    vi.unstubAllGlobals()
  })
  const OFFICER: Staff = { ...STAFF, access: 'staff' }
  const MANAGER: Staff = { id: 'm1', name: 'F. Okafor', role: 'Branch manager', branch: 'Yaba Branch', access: 'manager' }
  const savedWith = (r: AssistedRequest) => ({ state: 'saved', savedIds: new Set([r.id]), unsaved: 0, savedAt: 0 }) as unknown as Store['saving']

  it('the dashboard row says it needs a manager and offers the link for one, never an Approve that would be refused', () => {
    const r = request(caseFile())
    const html = withStore({ session: OFFICER, requests: [r], saving: savedWith(r) }, createElement(NeedsYou))
    expect(html).toContain('Needs a manager')
    expect(html).toContain('>Copy link for a manager<')
    expect(html).not.toContain('Approve ₦250,000')
    // The money still shows: it is why it needs a manager.
    expect(html).toContain('₦250,000')
  })

  it('before the request is saved there is no link yet: the row opens the case instead', () => {
    const r = request(caseFile())
    const html = withStore({ session: OFFICER, requests: [r] }, createElement(NeedsYou))
    expect(html).toContain('Needs a manager')
    expect(html).not.toContain('Copy link for a manager')
    expect(html).toContain('>Open<')
  })

  it('at the limit, or under it, a staff member has their Approve button', () => {
    const r = request(caseFile({ txn: { id: 't1', amount: 100000, at: T0, channel: 'transfer' }, action: { kind: 'refund', amount: 100000, byAssisa: false } }))
    const html = withStore({ session: OFFICER, requests: [r] }, createElement(NeedsYou))
    expect(html).toContain('Approve ₦100,000')
    expect(html).not.toContain('Needs a manager')
  })

  it('a manager has the Approve button, and is told why it has come to them', () => {
    const r = request(caseFile())
    const html = withStore({ session: MANAGER, requests: [r] }, createElement(NeedsYou))
    expect(html).toContain('Approve ₦250,000')
    expect(html).toContain('Above staff limit')
    expect(html).not.toContain('Needs a manager')
  })

  it('someone whose role isn’t known is not treated as a manager', () => {
    const r = request(caseFile())
    expect(withStore({ session: STAFF, requests: [r] }, createElement(NeedsYou))).toContain('Needs a manager')
  })

  it('the request page: the bar says so, with the link as its main button and "I’ll handle it" still there', () => {
    const r = request(caseFile())
    const html = withStore({ session: OFFICER, requests: [r], saving: savedWith(r) }, createElement(RequestDetailScreen, { id: r.id }))
    expect(html).toContain('<p class="db-k">Needs a manager</p>')
    expect(html).toContain('<p class="db-rule">Above the ₦100,000 you can approve.</p>')
    expect(html).toContain('Send a manager the link: it opens this case on their phone.')
    // Said once: the staff rule ("needs a staff member") would contradict it.
    expect(html).not.toContain('Moving money back needs a staff member.')
    expect(html).toContain('>Copy link for a manager<')
    expect(html).toContain('I’ll handle it')
    expect(html).not.toContain('>Approve<')
  })

  it('an example is never "above the limit": there is nothing to approve on it', () => {
    const r = request(caseFile(), { example: true })
    expect(withStore({ session: OFFICER, requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))).not.toContain('Needs a manager')
  })

  it('the phone page, opened by a staff member: for a manager, with the link to pass on and no Approve', () => {
    const summary = { requestId: 'AR-1', ticket: 'CMP-1001', customer: 'Kehinde', branch: 'Yaba Branch', caseFile: caseFile(), expiresIn: 900 }
    const run = { approve: async () => undefined, decline: async () => undefined }
    const html = renderToStaticMarkup(createElement(ApproveView, { state: { kind: 'summary', summary }, run, onRetry: () => {}, now: T0, managerAbove: 100_000 }))
    expect(html).toContain('Needs a manager')
    expect(html).toContain('Above the ₦100,000 you can approve.')
    expect(html).toContain('Pass this link on to a manager: it still works.')
    expect(html).toContain('Hand back to the branch')
    expect(html).not.toContain('>Approve<')
  })

  it('says why, if the server refuses anyway', () => {
    expect(REFUSAL['over-limit']).toBe('This is above what you can approve. A manager must approve it.')
  })
})
