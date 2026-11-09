// The console's side of saved requests: only what changed is sent, the message Assisa is still
// reading is never saved, and the history reads in the console's words. Synthetic data only.
import { describe, expect, it } from 'vitest'
import { changeBetween, changedLabels, historyTitle, mergeSaved, newRequestId, savedForm, type HistoryEntry } from '../../src/features/request/saved'
import { seedRequests } from '../../src/data/seed'

describe('saving a request', () => {
  const base = seedRequests()[0]

  it('never saves the message Assisa is still reading', () => {
    expect(savedForm({ ...base, pending: 'still reading this' })).not.toHaveProperty('pending')
  })

  it('sends only the parts that changed, and clears a part that is gone', () => {
    const before = savedForm({ ...base, reason: 'A reason' })
    const after = savedForm({ ...base, status: 'submitted', reason: undefined })
    expect(changeBetween(before, after)).toEqual({ status: 'submitted', reason: null })
    expect(changeBetween(after, after)).toEqual({})
  })

  it('new draft IDs are random and easy to read out', () => {
    const ids = new Set(Array.from({ length: 200 }, newRequestId))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(id).toMatch(/^AR-[A-HJ-NP-Z2-9]{6}$/)
  })
})

describe('a request’s history, in words', () => {
  const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({ at: 1, requestId: 'AR-TEST01', actor: { id: 'aj', name: 'A. Johnson' }, action: 'changed', ...over })

  it('names what changed by its label, each once', () => {
    expect(changedLabels(['values.amount', 'values.txnDate', 'chat', 'phase', 'asking', 'reference', 'referenceSource'])).toEqual(['Amount', 'Transaction date', 'Conversation', 'Bank reference'])
  })

  it('says what happened', () => {
    expect(historyTitle(entry({ action: 'created', status: { to: 'draft' } }))).toBe('Started')
    expect(historyTitle(entry({ status: { from: 'draft', to: 'pending' } }))).toBe('Draft → Pending')
    expect(historyTitle(entry({ fields: ['values.amount'] }))).toBe('Changed')
    expect(historyTitle(entry({ action: 'discarded' }))).toBe('Discarded the draft')
  })

  it('the example requests are marked as examples', () => {
    expect(seedRequests().every((r) => r.example)).toBe(true)
  })
})

describe('reading the saved requests again (a form finished at the kiosk arrives by itself)', () => {
  const [a, b] = seedRequests().map((r) => ({ ...r, example: undefined }))
  const onServer = (...rs: (typeof a)[]) => new Map(rs.map((r) => [r.id, savedForm(r)]))

  it('brings up to date what this screen hasn’t changed, and adds what is new', () => {
    const newer = { ...a, phase: 'confirmed' as const, version: a.version + 1 }
    const { requests, saved } = mergeSaved([a], [newer, b], onServer(a), true)
    expect(requests).toEqual([newer, b])
    // What the server has moves with it: nothing is sent back that it didn't change.
    expect(changeBetween(saved.get(a.id)!, savedForm(requests[0]))).toEqual({})
    expect(saved.get(b.id)).toEqual(savedForm(b))
  })

  it('keeps changes not saved yet, as they are, to be saved against what the server last had', () => {
    const mine = { ...a, assignedTo: 'T. Bello' }
    const theirs = { ...a, version: a.version + 5 }
    const { requests, saved } = mergeSaved([mine], [theirs], onServer(a), true)
    expect(requests).toEqual([mine])
    expect(saved.get(a.id)).toEqual(savedForm(a))
  })

  it('removes one gone from the server (a draft discarded at the kiosk), unless the list was cut short', () => {
    expect(mergeSaved([a, b], [b], onServer(a, b), true).requests).toEqual([b])
    expect(mergeSaved([a, b], [b], onServer(a, b), true).saved.has(a.id)).toBe(false)
    expect(mergeSaved([a, b], [b], onServer(a, b), false).requests).toEqual([a, b])
  })

  it('a request not saved yet stays; one being discarded here never comes back', () => {
    const fresh = { ...a, id: 'AR-NEW001' }
    expect(mergeSaved([fresh], [], new Map(), true).requests).toEqual([fresh])
    expect(mergeSaved([], [b], new Map(), true, new Set([b.id])).requests).toEqual([])
  })
})
