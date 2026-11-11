// The requests list as an inbox (led by the customer, its views, search, forms left at the kiosk)
// and a request's own page (the customer's name and ticket at the top, nothing said twice). The
// server is mocked: nothing here calls a service.
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, CaseFile, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { chooseFilter } from '../../src/features/case/caseList'
import { chipOf, inView, leftAtKiosk, listed, matches, needsYouNow, shortName, viewOf } from '../../src/features/case/caseView'
import RequestTable from '../../src/ui/organisms/RequestTable'
import RequestsScreen from '../../src/ui/screens/RequestsScreen'
import RequestDetailScreen from '../../src/ui/screens/RequestDetailScreen'
import CasePanel from '../../src/ui/organisms/CasePanel'

vi.mock('../../src/features/case/casesApi', () => ({ CaseError: class extends Error {}, linkSummary: vi.fn(), decideByLink: vi.fn(), approvalLink: vi.fn(), decideCase: vi.fn(), caseNow: vi.fn(), investigateOnServer: vi.fn() }))
// The case panel prints through a portal on <body>, which a page rendered in Node doesn't have.
vi.mock('react-dom', async (actual) => ({ ...(await actual<typeof import('react-dom')>()), createPortal: () => null }))

const MIN = 60_000
const T0 = new Date(2026, 10, 11, 10, 0).getTime()
const STAFF: Staff = { id: 's1', name: 'T. Bello', role: 'Customer service officer', branch: 'Yaba Branch' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
let serial = 0

const refund = (extra: Partial<CaseFile> = {}): CaseFile => ({
  ticket: 'CMP-1001',
  state: 'approval',
  outcome: 'refund-ready',
  checks: [{ kind: 'network', state: 'done', fact: 'NIBSS: not credited', at: T0 + MIN }],
  txn: { id: 't1', amount: 250000, at: T0 - 60 * MIN, channel: 'transfer', to: 'ADA O.', toBank: 'Zenith Bank' },
  action: { kind: 'refund', amount: 250000, byAssisa: false },
  startedAt: T0,
  ...extra,
})
const solved = (): CaseFile => refund({ ticket: 'CMP-2002', state: 'done', outcome: 'refunded', doneAt: T0 + 2 * MIN, action: { kind: 'reverse-duplicate', amount: 5000, byAssisa: true } })

function request(extra: Partial<AssistedRequest> = {}, name = 'Kehinde Ade Okafor'): AssistedRequest {
  serial += 1
  return {
    id: `AR-B${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Yaba Branch',
    staffName: 'T. Bello',
    createdAt: T0 + serial * MIN,
    status: 'submitted',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'text-touch', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: { ...(name ? { customerName: v(name) } : {}), complaintType: v('Failed transfer'), amount: v('250000'), accountNumber: v('0123456789') },
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `k-${serial}`,
    audit: [],
    ...extra,
  }
}

/** A kiosk form the customer walked away from: never confirmed, no complaint yet. */
const abandoned = () => request({ channel: 'kiosk', status: 'draft', phase: 'story', confirmedVersion: null, values: {} }, '')

function withStore(store: Partial<Store>, child: ReactNode) {
  const full = { session: STAFF, requests: [], go: () => {}, refresh: async () => {}, approveCase: async () => undefined, declineCase: async () => undefined, saving: { state: 'saved', savedIds: new Set(), unsaved: 0, savedAt: 0 }, ...store } as unknown as Store
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: full }, child))
}

describe('the requests list', () => {
  afterEach(() => chooseFilter('all'))

  it('shortens the customer to a first name and last initial', () => {
    expect(shortName(request())).toBe('Kehinde O.')
    expect(shortName(request({}, 'Chidi O. (synthetic)'))).toBe('Chidi O.')
    expect(shortName(request({}, 'Ada'))).toBe('Ada')
    expect(shortName(abandoned())).toBe('')
  })

  it('“Needs you” holds the refunds to approve and the IDs to check, nothing else', () => {
    const approve = request({ caseFile: refund() })
    const idCheck = request({ channel: 'kiosk', status: 'draft', identity: { state: 'not-checked' } })
    const done = request({ caseFile: solved() })
    const plain = request()
    const rs = [approve, idCheck, done, plain]
    expect(rs.filter(needsYouNow)).toEqual([approve, idCheck])
    expect(rs.filter((r) => inView(r, 'needs'))).toEqual([approve, idCheck])
    // The dashboard's "Needs your approval" and "Waiting for ID check" both open on it.
    expect(viewOf('approval')).toBe('needs')
    expect(viewOf('id-check')).toBe('needs')
    expect(viewOf('solved')).toBe('solved')
  })

  it('hides forms left at the kiosk, except under Draft, where they say so', () => {
    const left = abandoned()
    const draft = request({ status: 'draft', phase: 'story' })
    expect(leftAtKiosk(left)).toBe(true)
    expect(leftAtKiosk(draft)).toBe(false)
    expect(listed([left, draft], 'all')).toEqual([draft])
    expect(listed([left, draft], 'draft').map((r) => r.id).sort()).toEqual([left.id, draft.id].sort())
    expect(chipOf(left).label).toBe('Left at the kiosk')

    const all = withStore({ requests: [left, draft] }, createElement(RequestsScreen))
    expect(all).not.toContain(left.id)
    expect(all).toContain(draft.id)
    chooseFilter('draft')
    const drafts = withStore({ requests: [left, draft] }, createElement(RequestsScreen))
    expect(drafts).toContain(left.id)
    expect(drafts).toContain('Left at the kiosk')
  })

  it('leads each row with the customer, the draft ID small under the name, and one chip', () => {
    const r = request({ caseFile: solved() })
    const html = withStore({}, createElement(RequestTable, { requests: [r] }))
    const row = html.slice(html.indexOf('<li'))
    expect(row.indexOf('Kehinde O.')).toBeGreaterThan(-1)
    expect(row.indexOf('Kehinde O.')).toBeLessThan(row.indexOf(r.id))
    expect(row).toMatch(/<small><span class="mono-ref">AR-B\d+<\/span>/)
    expect(row).toContain('ib-chip is-good')
    expect(row.match(/ib-chip/g)).toHaveLength(1)
    expect(row).toContain('CMP-2002')
    // The whole row is one button.
    expect(row.startsWith('<li><button type="button" class="ib-row">')).toBe(true)
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('shows the views with their counts, and the statuses under More', () => {
    const html = withStore({ requests: [request({ caseFile: refund() }), request({ caseFile: solved() }), request()] }, createElement(RequestsScreen))
    expect(html).toMatch(/Needs you<span class="ib-count">1<\/span>/)
    expect(html).toMatch(/Solved<span class="ib-count">1<\/span>/)
    expect(html).toMatch(/All<span class="ib-count">3<\/span>/)
    expect(html).toContain('>More<')
    expect(html).toContain('Search by name, ticket or draft ID')
  })

  it('searches by name, ticket or draft ID, across every view', () => {
    const kehinde = request({ caseFile: refund() })
    const ada = request({ caseFile: solved() }, 'Ada Obi')
    const rs = [kehinde, ada]
    expect(matches(kehinde, 'kehinde')).toBe(true)
    expect(matches(ada, 'cmp-2002')).toBe(true)
    expect(matches(ada, ada.id.toLowerCase())).toBe(true)
    expect(matches(ada, 'kehinde')).toBe(false)
    // "Needs you" holds only Kehinde, but a search finds Ada too.
    expect(listed(rs, 'needs')).toEqual([kehinde])
    expect(listed(rs, 'needs', 'Ada')).toEqual([ada])
    expect(listed(rs, 'needs', ' ')).toEqual([kehinde])
  })

  it('says so, centred and calm, when nothing needs you', () => {
    chooseFilter('approval')
    expect(withStore({ requests: [request()] }, createElement(RequestsScreen))).toContain('Nothing needs you right now.')
  })
})

describe('a request’s page', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { body: {} })
    return () => vi.unstubAllGlobals()
  })

  it('is titled with the customer’s name, with the ticket to copy under it', () => {
    const r = request({ caseFile: solved() })
    const html = withStore({ requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))
    expect(html).toMatch(/<h1>Kehinde O\.<\/h1>/)
    const meta = html.slice(html.indexOf('rq-meta'), html.indexOf('</header>'))
    expect(meta).toContain('CMP-2002')
    expect(meta).toContain(r.id)
    expect(meta).toContain('Yaba Branch')
    expect(meta).toContain('aria-label="Copy the ticket"')
    expect(meta).toContain('data-tip="Copy the ticket"')
    expect(meta).toContain('ib-chip')
    expect(html).toContain('← Requests')
    expect(html).not.toMatch(/\bAI\b/)
  })

  it('doesn’t say what Assisa prepared twice when the decision bar shows it', () => {
    const r = request({ caseFile: refund() })
    const page = withStore({ requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))
    expect(page).toContain('class="db is-sticky')
    expect(page).toContain('Refund ₦250,000 to ••••6789')
    expect(page).not.toContain('What Assisa prepared for you')
    // Without the bar (the live screen's own panel), the case panel says it.
    expect(withStore({ requests: [r] }, createElement(CasePanel, { request: r }))).toContain('What Assisa prepared for you')
  })

  it('tells the story: each check, then how it ends', () => {
    const r = request({ caseFile: solved() })
    const html = withStore({ requests: [r] }, createElement(RequestDetailScreen, { id: r.id }))
    const story = html.slice(html.indexOf('cp-checks'))
    expect(story.indexOf('NIBSS: not credited')).toBeLessThan(story.indexOf('Money paid back to the customer'))
    expect(html).toContain('Assisa did this alone')
    expect(html).toContain('<h2 id="rq-details">Details</h2>')
  })
})
