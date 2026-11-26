// A customer's right to their data, on the request's page: a manager at the request's own branch
// sees two small controls (take a copy, delete), and deleting asks first, saying what goes. The
// server is never called here.
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AssistedRequest, FieldValue, Staff } from '../../src/types'
import { StoreContext, type Store } from '../../src/app/store'
import { historyTitle, mayHandleData, type HistoryEntry } from '../../src/features/request/saved'
import { COPY_TROUBLE, NOT_DELETED, pressData, type DataRun, type DataStep } from '../../src/ui/molecules/dataFlow'
import { CustomerDataView } from '../../src/ui/molecules/CustomerData'
import RequestDetailScreen from '../../src/ui/screens/RequestDetailScreen'

// The case panel prints through a portal on <body>, which a page rendered in Node doesn't have.
vi.mock('react-dom', async (actual) => ({ ...(await actual<typeof import('react-dom')>()), createPortal: () => null }))

const MANAGER: Staff = { id: 'fo', name: 'F. Okafor', role: 'Branch manager', branch: 'Ikoyi Branch', access: 'manager' }
const OFFICER: Staff = { id: 'aj', name: 'A. Johnson', role: 'Customer service officer', branch: 'Ikoyi Branch', access: 'staff' }
const ELSEWHERE: Staff = { ...MANAGER, id: 'ym', name: 'Y. Manager', branch: 'Yaba Branch' }
const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

const request: AssistedRequest = {
  id: 'AR-DATA01',
  workflowId: 'txn-complaint',
  branch: 'Ikoyi Branch',
  staffName: 'A. Johnson',
  createdAt: 1,
  status: 'submitted',
  phase: 'confirmed',
  asking: null,
  chat: [],
  notice: { choice: 'text-touch', at: 1 },
  identity: { state: 'verified' },
  narrative: '',
  quarantined: 0,
  values: { customerName: v('Kehinde Ade'), amount: v('250000') },
  version: 3,
  confirmedVersion: 3,
  handoff: 'sandbox',
  idempotencyKey: 'k-data',
  audit: [],
}

const COPY = 'Download a copy of everything held'
const DELETE = 'Delete Kehinde A'

function page(session: Staff, r: AssistedRequest = request, saved = true) {
  const store = { session, requests: [r], go: () => {}, erase: async () => undefined, approveCase: async () => undefined, declineCase: async () => undefined, saving: { state: 'saved', savedIds: new Set(saved ? [r.id] : []), confirmedIds: new Set(), unsaved: 0, savedAt: 0 } } as unknown as Store
  const child: ReactNode = createElement(RequestDetailScreen, { id: r.id })
  return renderToStaticMarkup(createElement(StoreContext.Provider, { value: store }, child))
}

/** Presses in a row, as the screen does them; every step shown on the way. */
async function presses(buttons: Parameters<typeof pressData>[1][], run: DataRun) {
  let now: DataStep = { step: 'idle' }
  const seen: DataStep[] = []
  for (const button of buttons) {
    await pressData(now, button, run, (s) => {
      now = s
      seen.push(s)
    })
  }
  return { now: now as DataStep, seen }
}

describe('who is offered them', () => {
  it('a manager at the request’s own branch, and nobody else', () => {
    expect(mayHandleData(MANAGER, request)).toBe(true)
    expect(mayHandleData(OFFICER, request)).toBe(false)
    expect(mayHandleData(ELSEWHERE, request)).toBe(false)
    expect(mayHandleData(null, request)).toBe(false)
    expect(mayHandleData(MANAGER, { ...request, example: true })).toBe(false)
  })

  it('the request’s page shows the two controls to that manager, each with its name', () => {
    const html = page(MANAGER)
    expect(html).toContain(`data-tip="${COPY}"`)
    expect(html).toContain(`aria-label="${COPY} on this request"`)
    expect(html).toContain(DELETE)
    // Nothing is asked, and nothing explained, until "delete" is pressed.
    expect(html).not.toContain('Delete for good')
    expect(html).toContain('← Requests')
  })

  it('and to nobody else: staff, a manager of another branch, or before the request is saved', () => {
    for (const html of [page(OFFICER), page(ELSEWHERE), page(MANAGER, request, false), page(MANAGER, { ...request, example: true })]) {
      expect(html).not.toContain(COPY)
      expect(html).not.toContain('rq-data')
      expect(html).toContain('← Requests')
    }
  })
})

describe('deleting asks first', () => {
  const view = (now: DataStep, name = 'Kehinde A.') => renderToStaticMarkup(createElement(CustomerDataView, { name, id: 'AR-DATA01', now, press: () => {} }))

  it('the question names whose details go and what goes, with "Keep" under the finger', () => {
    const html = view({ step: 'confirm' })
    expect(html).toContain('Delete Kehinde A.’s details?')
    expect(html).toContain('The form, the conversation and the case on AR-DATA01 are removed for good.')
    expect(html).toMatch(/<button[^>]*autofocus[^>]*>Keep<\/button>/i)
    expect(html).toMatch(/<button[^>]*>Delete for good<\/button>/)
    expect(html).not.toMatch(/<button[^>]*autofocus[^>]*>Delete for good/i)
    // The two icons give way to the question.
    expect(html).not.toContain(COPY)
  })

  it('a form with no name yet is "this request"', () => {
    expect(view({ step: 'confirm' }, '')).toContain('Delete this request?')
  })

  it('"delete" only asks; nothing is deleted until "Delete for good"', async () => {
    const run = { copy: vi.fn(async () => {}), erase: vi.fn(async () => undefined) }
    expect((await presses(['delete'], run)).now).toEqual({ step: 'confirm' })
    expect(run.erase).not.toHaveBeenCalled()
    expect((await presses(['delete', 'keep'], run)).now).toEqual({ step: 'idle' })
    expect(run.erase).not.toHaveBeenCalled()
    // "Yes" with no question on screen is nothing.
    await presses(['yes'], run)
    expect(run.erase).not.toHaveBeenCalled()
    const done = await presses(['delete', 'yes'], run)
    expect(run.erase).toHaveBeenCalledTimes(1)
    expect(done.seen).toEqual([{ step: 'confirm' }, { step: 'busy', what: 'delete' }])
  })

  it('a refusal is said in words, and nothing is lost', async () => {
    const refused = await presses(['delete', 'yes'], { copy: async () => {}, erase: async () => 'A refund on this request is waiting for a decision. Decide it first' })
    expect(refused.now).toEqual({ step: 'trouble', message: 'A refund on this request is waiting for a decision. Decide it first' })
    expect(view(refused.now)).toContain('Decide it first')
    const offline = await presses(['delete', 'yes'], { copy: async () => {}, erase: () => Promise.reject(new Error('offline')) })
    expect(offline.now).toEqual({ step: 'trouble', message: NOT_DELETED })
  })

  it('while it is deleting, a second press does nothing', async () => {
    const run = { copy: vi.fn(async () => {}), erase: vi.fn(async () => undefined) }
    await pressData({ step: 'busy', what: 'delete' }, 'yes', run, () => {})
    expect(run.erase).not.toHaveBeenCalled()
    expect(view({ step: 'busy', what: 'delete' })).toMatch(/disabled[^>]*>Deleting…/)
  })
})

describe('taking a copy', () => {
  it('fetches it at once (nothing to confirm), and says so if it couldn’t', async () => {
    const run = { copy: vi.fn(async () => {}), erase: vi.fn(async () => undefined) }
    const ok = await presses(['copy'], run)
    expect(run.copy).toHaveBeenCalledTimes(1)
    expect(ok.seen).toEqual([{ step: 'busy', what: 'copy' }, { step: 'idle' }])
    const failed = await presses(['copy'], { copy: () => Promise.reject(new Error('offline')), erase: async () => undefined })
    expect(failed.now).toEqual({ step: 'trouble', message: COPY_TROUBLE })
  })
})

describe('the history, in words', () => {
  it('names a copy taken and a deletion', () => {
    const entry = (action: HistoryEntry['action']): HistoryEntry => ({ at: 1, requestId: 'AR-DATA01', actor: { id: 'fo', name: 'F. Okafor' }, action })
    expect(historyTitle(entry('exported'))).toBe('Downloaded a copy')
    expect(historyTitle({ ...entry('erased'), status: { from: 'submitted', to: 'erased' } })).toBe('Deleted the customer’s details')
  })
})
