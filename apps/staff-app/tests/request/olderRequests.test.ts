// The console's list comes a page at a time, newest first (server/requests.ts). The Requests
// screen keeps working on what is loaded, and one button under the rows brings the page of older
// requests. The server is never called here.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { goneFrom, loadRequests, mergeSaved, savedForm } from '../../src/features/request/saved'
import RequestsScreen from '../../src/ui/screens/RequestsScreen'

afterEach(() => vi.unstubAllGlobals())

const STAFF: Staff = { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch', access: 'staff' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })
const request = (id: string, createdAt: number, name = 'Kehinde Ade'): AssistedRequest => ({
  id,
  workflowId: 'txn-complaint',
  branch: 'Ikoyi Branch',
  staffName: 'A. Johnson',
  createdAt,
  status: 'submitted',
  phase: 'confirmed',
  asking: null,
  chat: [],
  notice: { choice: 'text-touch', at: 1 },
  identity: { state: 'verified' },
  narrative: '',
  quarantined: 0,
  values: { customerName: v(name), amount: v('250000') },
  version: 3,
  confirmedVersion: 3,
  handoff: 'sandbox',
  idempotencyKey: `k-${id}`,
  audit: [],
})
const onServer = (...list: AssistedRequest[]) => new Map(list.map((r) => [r.id, savedForm(r)]))

function screen(older: Store['older'] | undefined, requests: AssistedRequest[]) {
  const store = { session: STAFF, requests, go: () => {}, refresh: async () => true, showOlder: async () => {}, saving: { state: 'saved', savedIds: new Set(requests.map((r) => r.id)), confirmedIds: new Set(), unsaved: 0, savedAt: 0 }, ...(older ? { older } : {}) } as unknown as Store
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: store }, createElement(RequestsScreen)))
}

describe('asking the server for a page', () => {
  it('the newest by default; the page after by its mark; a larger page by its size', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      return Response.json({ requests: [], storage: 'shared', next: '1762765200000-1' })
    })
    const first = await loadRequests(STAFF)
    expect(first.next).toBe('1762765200000-1')
    await loadRequests(STAFF, { from: first.next })
    await loadRequests(STAFF, { limit: 350 })
    expect(asked).toEqual(['/api/requests', '/api/requests?from=1762765200000-1', '/api/requests?limit=350'])
  })
})

describe('reading the newest page again', () => {
  const [a, b, c, d] = [request('AR-AAAA01', 400), request('AR-BBBB02', 300), request('AR-CCCC03', 200), request('AR-DDDD04', 100)]

  it('when it is the whole list, anything missing from it is gone from the server', () => {
    expect(goneFrom({ requests: [a, b] })).toBe(true)
    expect(mergeSaved([a, b, c], [a, b], onServer(a, b, c), goneFrom({ requests: [a, b] })).requests.map((r) => r.id)).toEqual([a.id, b.id])
  })

  it('when there are older pages, an older request on screen stays; a newer one that is missing is gone', () => {
    // The page holds a and c (b was discarded at the kiosk meanwhile); d is on an older page, loaded earlier.
    const page = { requests: [a, c], next: '200-1' }
    const merged = mergeSaved([a, b, c, d], page.requests, onServer(a, b, c, d), goneFrom(page))
    expect(merged.requests.map((r) => r.id)).toEqual([a.id, c.id, d.id])
    expect(merged.saved.has(b.id)).toBe(false)
    expect(merged.saved.has(d.id)).toBe(true)
  })

  it('a request started on this screen and not saved yet is never taken away', () => {
    const mine = request('AR-MINE05', 500)
    expect(mergeSaved([mine, a], [a], onServer(a), goneFrom({ requests: [a], next: '400-1' })).requests.map((r) => r.id)).toEqual([mine.id, a.id])
  })
})

describe('the Requests screen', () => {
  const rows = [request('AR-AAAA01', 400, 'Kehinde Ade'), request('AR-BBBB02', 300, 'Bola Akin')]

  it('offers the older requests with one button under the rows, when the server has more', () => {
    const html = screen({ more: true, loading: false }, rows)
    expect(html).toMatch(/<div class="ib-older"><button[^>]*>Show older requests<\/button><\/div>/)
    // The rows, the views and their counts are as before.
    expect(html).toContain('Kehinde')
    expect(html).toContain('Bola')
    expect(html).toContain('ib-count')
    expect(html.indexOf('ib-older')).toBeGreaterThan(html.indexOf('Bola'))
  })

  it('says so while they are on their way, and can’t be pressed twice', () => {
    expect(screen({ more: true, loading: true }, rows)).toMatch(/<button[^>]*disabled[^>]*>Loading…<\/button>/)
  })

  it('shows no such button when everything is loaded', () => {
    expect(screen({ more: false, loading: false }, rows)).not.toContain('ib-older')
    expect(screen(undefined, rows)).not.toContain('ib-older')
  })
})
