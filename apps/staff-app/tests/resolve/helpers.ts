// Building confirmed complaints and running an investigation to its end, for the resolve tests.
import type { AssistedRequest, CaseFile, FieldValue } from '../../src/types'
import { investigate, type InvestigateOptions } from '../../src/features/resolve/investigate'
import type { BankSystem, Txn } from '../../src/features/bank/bankSystem'

/** Wed 11 Nov 2026, 2:30 pm, local time. */
export const NOW = new Date(2026, 10, 11, 14, 30).getTime()
export const at = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m).getTime()

const v = (value: string): FieldValue => ({ value, source: 'customer', at: 1 })

let serial = 0

/** A confirmed complaint on the built-in form. */
export function complaint(values: Record<string, string>, extra: Partial<AssistedRequest> = {}): AssistedRequest {
  serial += 1
  return {
    id: `AR-T${serial}`,
    workflowId: 'txn-complaint',
    branch: 'Ikoyi Branch',
    staffName: 'A. Johnson',
    createdAt: 1,
    status: 'pending',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: 'voice-or-text', at: 1 },
    identity: { state: 'verified' },
    narrative: '',
    quarantined: 0,
    values: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, v(value)])),
    version: 3,
    confirmedVersion: 3,
    handoff: 'sandbox',
    idempotencyKey: `test-key-${serial}-${Math.random().toString(36).slice(2)}`,
    audit: [],
    ...extra,
  }
}

/** The demo's four situations (features/guest/scenarios.ts), as the customer would confirm them. */
export const TRANSFER = { customerName: 'Kehinde Ogundeyi', complaintType: 'Transfer not received', amount: '250000', txnDate: '2026-11-10', txnType: 'Transfer', channel: 'Mobile app', resolution: 'Refund or reverse it', accountNumber: '0123456789' }
export const TWICE = { customerName: 'Adaeze Okafor', complaintType: 'Debited twice', amount: '18500', txnDate: '2026-11-09', txnType: 'Card payment', channel: 'POS terminal', resolution: 'Refund or reverse it', accountNumber: '2034567891' }
export const ATM = { customerName: 'Musa Bello', complaintType: 'ATM debited, no cash', amount: '20000', txnDate: '2026-11-11', txnType: 'ATM withdrawal', channel: 'ATM', resolution: 'Refund or reverse it', accountNumber: '3019283746' }
export const PIDGIN = { customerName: 'Chinedu Eze', complaintType: 'Unrecognised debit', amount: '45000', txnDate: '2026-11-10', txnType: 'Other', channel: 'Not sure', resolution: 'Investigate and explain', accountNumber: '4021938475' }

/** Every case file yielded, in order. */
export async function run(r: AssistedRequest, options: InvestigateOptions = {}): Promise<CaseFile[]> {
  const all: CaseFile[] = []
  for await (const c of investigate(r, { pace: 0, now: () => NOW, ...options })) all.push(c)
  return all
}

export async function final(r: AssistedRequest, options: InvestigateOptions = {}): Promise<CaseFile> {
  const all = await run(r, options)
  return all[all.length - 1]
}

/** A hand-made bank with a fixed statement, for the cases the pretend bank rarely gives. */
export function fixedBank(lines: Txn[], overrides: Partial<BankSystem> = {}): BankSystem & { refunds: string[] } {
  const refunds: string[] = []
  const paid = new Map<string, string>()
  return {
    refunds,
    account: async (n) => (n.length === 10 ? { last4: n.slice(-4), name: 'TEST CUSTOMER', card: { last4: '4421', blocked: false } } : null),
    statement: async (_n, from, to) => lines.filter((l) => l.at >= from && l.at <= to).sort((a, b) => b.at - a.at),
    network: async () => ({ status: 'failed', code: '91' }),
    atmJournal: async () => ({ dispensed: false, atm: 'IKJ-ATM-04' }),
    blockCard: async () => ({ last4: '4421' }),
    refund: async (_n, txnId, _amount, key) => {
      if (!paid.has(key)) {
        paid.set(key, `RFD-SBX-${paid.size + 1}`)
        refunds.push(txnId)
      }
      return { ref: paid.get(key)! }
    },
    openTicket: async () => ({ ticket: 'CMP-SBX-000001' }),
    raiseDispute: async () => ({ ref: 'DSP-SBX-000001' }),
    ...overrides,
  }
}
