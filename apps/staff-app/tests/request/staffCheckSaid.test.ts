// What a staff check says the customer said (`said`) stays in this browser for the live session: the console never
// sends it (the server keeps none: server/conversation.ts), and a request taken back from the server keeps it on screen.
import { describe, expect, it } from 'vitest'
import { mergeSaved, savedForm } from '../../src/features/request/saved'
import type { AssistedRequest } from '../../src/types'

const SAID = 'Adaeze Okafor-Synthetic, that is how I spell it'
const at = 1_000
const live = {
  id: 'AR-SAID01', workflowId: 'txn-complaint', branch: 'Ikoyi Branch', staffName: 'A. Johnson', createdAt: at, status: 'draft', phase: 'story', asking: null, chat: [],
  notice: null, identity: { state: 'needs-review', disputedName: 'Adaeze Okafor' }, narrative: '', quarantined: 0, values: {}, version: 1, confirmedVersion: null, handoff: 'sandbox', idempotencyKey: 'k',
  audit: [], staffChecks: [{ key: 'customerName', said: SAID, at }],
} as unknown as AssistedRequest

describe('a staff check’s `said`', () => {
  it('is never sent: the console saves what was checked and when', () => {
    expect(savedForm(live).staffChecks).toEqual([{ key: 'customerName', at }])
    expect(JSON.stringify(savedForm(live))).not.toContain(SAID)
    // The request in memory is untouched.
    expect(live.staffChecks?.[0].said).toBe(SAID)
  })

  it('stays on screen when the request comes back from the server without it, and is not sent back', () => {
    const onServer = new Map([[live.id, savedForm(live)]])
    const fromServer = { ...live, staffChecks: [{ key: 'customerName', at }] } as AssistedRequest
    const { requests, saved } = mergeSaved([live], [fromServer], onServer, true)
    expect(requests[0].staffChecks?.[0].said).toBe(SAID)
    expect(JSON.stringify(savedForm(requests[0]))).toBe(JSON.stringify(saved.get(live.id)))
  })
})
