// Mock bank adapter (PRD v1.2 §8 step 7, "Prototype: mock/sandbox submission using synthetic data only").
// It shows the honest-status rules: nothing is Submitted without an acknowledgement,
// and the same idempotency key is never processed twice.

export type BankBehaviour = 'acknowledge' | 'reject' | 'no-reply' | 'unreachable'

export const BEHAVIOURS: { id: BankBehaviour; label: string }[] = [
  { id: 'acknowledge', label: 'Acknowledges it' },
  { id: 'reject', label: 'Declines it' },
  { id: 'no-reply', label: 'Does not reply' },
  { id: 'unreachable', label: 'Is unreachable' },
]

export type BankResult =
  | { kind: 'acknowledged'; reference: string; duplicate: boolean }
  | { kind: 'rejected'; reason: string; duplicate: boolean }
  | { kind: 'no-reply' }
  | { kind: 'unreachable' }

type Entry = { kind: 'acknowledged'; reference: string } | { kind: 'rejected'; reason: string } | { kind: 'waiting' }

// The "bank's" own record of what it has received, keyed by idempotency key. In memory only.
const ledger = new Map<string, Entry>()
let counter = 40210

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
// "SBX" marks a sandbox reference, so it can never be mistaken for a real bank reference.
const newReference = () => `SBX-${(counter += 7)}`

/** `payload`: the request's exact values (request/payload.ts). The mock only acknowledges; a real
 *  bank integration sends these. */
export async function submit(key: string, behaviour: BankBehaviour, payload?: Record<string, string>): Promise<BankResult> {
  void payload
  await wait(1200)
  const seen = ledger.get(key)
  if (seen?.kind === 'acknowledged') return { ...seen, duplicate: true }
  if (seen?.kind === 'rejected') return { ...seen, duplicate: true }

  switch (behaviour) {
    case 'unreachable':
      return { kind: 'unreachable' } // never reached the bank, so nothing is recorded
    case 'no-reply':
      ledger.set(key, { kind: 'waiting' }) // the bank has it, but has not answered
      return { kind: 'no-reply' }
    case 'reject': {
      const entry = { kind: 'rejected' as const, reason: 'Transaction date is outside the dispute window for this channel (sandbox rule).' }
      ledger.set(key, entry)
      return { ...entry, duplicate: false }
    }
    default: {
      const entry = { kind: 'acknowledged' as const, reference: newReference() }
      ledger.set(key, entry)
      return { ...entry, duplicate: false }
    }
  }
}

/** Ask the bank about a request that is still Pending. In the sandbox it answers on the next check. */
export async function check(key: string): Promise<BankResult> {
  await wait(900)
  const seen = ledger.get(key)
  if (!seen) return { kind: 'unreachable' }
  if (seen.kind === 'waiting') {
    const entry = { kind: 'acknowledged' as const, reference: newReference() }
    ledger.set(key, entry)
    return { ...entry, duplicate: false }
  }
  return { ...seen, duplicate: true }
}
