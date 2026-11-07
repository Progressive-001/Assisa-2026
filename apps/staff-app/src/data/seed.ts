import type { AssistedRequest, FieldValue, Status } from '../types.ts'
import { todayIso } from '../lib/format.ts'

// Synthetic example requests, so the console isn't empty on a laptop with no storage connected
// (server/requestStore.ts starts with them). Names and numbers are invented; each is marked `example`.
const HOUR = 3_600_000

function daysAgo(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type Seed = {
  id: string
  branch: string
  staffName: string
  hoursAgo: number
  status: Status
  type: string
  amount: string
  date: string
  channel: string
  resolution: string
  name: string
  reference?: string
  reason?: string
  handoff?: 'sandbox' | 'print'
}

const SEEDS: Seed[] = [
  { id: 'AR-1041', branch: 'Ikoyi Branch', staffName: 'A. Johnson', hoursAgo: 0.6, status: 'pending', type: 'Transfer not received', amount: '30000', date: daysAgo(1), channel: 'Mobile app', resolution: 'Investigate and explain', name: 'Chidi O. (synthetic)' },
  { id: 'AR-1039', branch: 'Ikoyi Branch', staffName: 'A. Johnson', hoursAgo: 1.4, status: 'submitted', type: 'Unrecognised debit', amount: '18500', date: daysAgo(2), channel: 'POS terminal', resolution: 'Refund or reverse it', name: 'Bisi A. (synthetic)', reference: 'SBX-40189' },
  { id: 'AR-1037', branch: 'Ikoyi Branch', staffName: 'K. Musa', hoursAgo: 2.2, status: 'printed', type: 'ATM debited, no cash', amount: '20000', date: todayIso(), channel: 'ATM', resolution: 'Refund or reverse it', name: 'Ngozi E. (synthetic)', handoff: 'print' },
  { id: 'AR-1034', branch: 'Ikoyi Branch', staffName: 'A. Johnson', hoursAgo: 3.1, status: 'failed', type: 'Debited twice', amount: '7200', date: daysAgo(1), channel: 'POS terminal', resolution: 'Refund or reverse it', name: 'Tunde B. (synthetic)' },
  { id: 'AR-1031', branch: 'Ikoyi Branch', staffName: 'K. Musa', hoursAgo: 5.5, status: 'rejected', type: 'Unrecognised debit', amount: '95000', date: daysAgo(70), channel: 'Internet banking', resolution: 'Investigate and explain', name: 'Amaka I. (synthetic)', reason: 'Transaction date is outside the dispute window for this channel (sandbox rule).' },
  // Another branch: hidden from Ikoyi staff, to show branch scoping (PRD v1.2 §11).
  { id: 'AR-1040', branch: 'Yaba Branch', staffName: 'T. Bello', hoursAgo: 1, status: 'submitted', type: 'Transfer not received', amount: '4000', date: daysAgo(3), channel: 'Mobile app', resolution: 'Investigate and explain', name: 'Femi K. (synthetic)', reference: 'SBX-40196' },
]

export function seedRequests(): AssistedRequest[] {
  const now = Date.now()
  return SEEDS.map((s) => {
    const at = now - s.hoursAgo * HOUR
    const v = (value: string, source: FieldValue['source'] = 'customer'): FieldValue => ({ value, source, at, by: s.staffName })
    const sent = s.status !== 'draft'
    return {
      id: s.id,
      workflowId: 'txn-complaint',
      branch: s.branch,
      staffName: s.staffName,
      createdAt: at,
      status: s.status,
      phase: sent ? 'confirmed' : 'greet',
      asking: null,
      chat: [],
      notice: { choice: 'voice-or-text', at },
      identity: { state: 'verified', ref: 'IDV-mock-' + s.id.slice(3), at },
      narrative: 'Synthetic example request.',
      quarantined: 0,
      values: {
        complaintType: v(s.type, 'ai-inferred'),
        amount: v(s.amount),
        txnDate: v(s.date),
        channel: v(s.channel, 'ai-inferred'),
        resolution: v(s.resolution),
        description: v('Synthetic example request.'),
        customerName: v(s.name, 'staff'),
        phone: v('0800 000 0000', 'staff'),
        accountNumber: v('0123456789', 'customer'),
      },
      version: 1,
      confirmedVersion: sent ? 1 : null,
      handoff: s.handoff ?? 'sandbox',
      idempotencyKey: `seed-${s.id}`,
      reference: s.reference,
      referenceSource: s.reference ? 'sandbox' : undefined,
      reason: s.reason,
      example: true,
      audit: [
        { at, actor: s.staffName, action: 'Request started' },
        { at: at + 60_000, actor: 'Customer', action: 'Confirmed the read-back' },
        { at: at + 90_000, actor: 'System', action: `Status: ${s.status}` },
      ],
    }
  })
}
