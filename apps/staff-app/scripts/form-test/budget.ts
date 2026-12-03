// The spending guard for the paid step (read.mjs). The only thing in the form test that costs money is
// a real reading, and this decides, before each one, whether it may go ahead. Pure functions: the
// numbers come in, a yes or a plain reason comes out, so every rule is tested without spending anything.

/** What all runs together may spend, unless --budget says otherwise (US dollars). */
export const DEFAULT_BUDGET = 1.5
/** The most one reading can cost: its answer is cut off at 24,000 tokens (formReader.ts) at the
 *  default model's price (about 11 cents), plus the pages going in (about 2 cents). */
export const WORST_CASE_READING = 0.15
/** A reading whose cost can't be worked out (no price for its model) counts as this, never as free. */
export const UNKNOWN_COST = 0.25
/** What is booked in the ledger before each reading, and kept free in the budget for it: the larger of
 *  the two figures above, so the total can never pass the budget whichever way the reading ends. */
export const RESERVE = Math.max(WORST_CASE_READING, UNKNOWN_COST)

export type LedgerEntry = { at: string; form: string; dollars: number; counted: number; /** Booked before the reading, not yet settled: the worst case is still counted. */ pending?: boolean }
export type Ledger = { total: number; readings: LedgerEntry[] }
export const emptyLedger = (): Ledger => ({ total: 0, readings: [] })

export type Start = { spend: boolean; mock: boolean; max: number | undefined; budget: number; spent: number; chosen: number }
export type Decision = { ok: true } | { ok: false; reason: string }

/** Whether the run may begin at all. A practice run (--mock) costs nothing but still needs --max. */
export function mayStart(s: Start): Decision {
  if (!Number.isInteger(s.max) || (s.max as number) < 1) return { ok: false, reason: 'Give --max N, the most readings this run may make (a whole number, 1 or more).' }
  if (s.chosen < 1) return { ok: false, reason: 'Choose the forms to read, for example: 11 13' }
  if (s.chosen > (s.max as number)) return { ok: false, reason: `${s.chosen} forms chosen, but --max is ${s.max}. Choose fewer forms or raise --max.` }
  if (s.mock) return { ok: true }
  if (!s.spend) return { ok: false, reason: 'This would spend real money. Add --spend to go ahead, or --mock to practise for free.' }
  if (!Number.isFinite(s.budget) || s.budget <= 0) return { ok: false, reason: '--budget must be a number of dollars above 0.' }
  return mayRead(s.spent, s.budget)
}

/** Whether one more real reading fits: what is spent, plus the reserve for it, stays within budget.
 *  A total that is not a number of 0 or more means the ledger is damaged: stop, never start again from 0. */
export function mayRead(spent: number, budget: number): Decision {
  if (typeof spent !== 'number' || !Number.isFinite(spent) || spent < 0) {
    return { ok: false, reason: 'The ledger (readings/ledger.json) does not hold a sensible total, so nothing can be spent. Fix or remove it by hand once you know what has been spent.' }
  }
  if (spent + RESERVE > budget) {
    return { ok: false, reason: `Budget: $${spent.toFixed(2)} spent of $${budget.toFixed(2)}, and one more reading is kept in reserve at $${RESERVE.toFixed(2)}. Raise --budget to go on.` }
  }
  return { ok: true }
}

/** What is wrong with a ledger read from disk, in plain words, or undefined when it is sound. */
export function ledgerProblem(ledger: unknown): string | undefined {
  const l = ledger as Partial<Ledger> | null
  if (!l || typeof l !== 'object') return 'The ledger (readings/ledger.json) is not a ledger.'
  if (typeof l.total !== 'number' || !Number.isFinite(l.total) || l.total < 0) return 'The ledger (readings/ledger.json) has no sensible total.'
  if (!Array.isArray(l.readings)) return 'The ledger (readings/ledger.json) has no list of readings.'
  return undefined
}

/** What to count against the budget for a reading: its cost, or the flat charge when it is unknown. */
export const chargeFor = (dollars: number | undefined) => (dollars === undefined ? UNKNOWN_COST : dollars)

const round = (n: number) => Math.round(n * 1e6) / 1e6

/** The ledger with the worst case booked for a reading about to be made (a new object). Write it to
 *  disk before the paid call: a crash or Ctrl+C afterwards leaves the reserve counted. */
export function book(ledger: Ledger, form: string, at: string): Ledger {
  return { total: round(ledger.total + RESERVE), readings: [...ledger.readings, { at, form, dollars: 0, counted: RESERVE, pending: true }] }
}

/** The ledger once the reading is over: the booked worst case becomes its real cost, or the flat
 *  charge when the cost is unknown (a new object). Without a booking for it, nothing changes. */
export function settle(ledger: Ledger, form: string, at: string, dollars: number | undefined): Ledger {
  const i = ledger.readings.findIndex((r) => r.pending && r.form === form && r.at === at)
  if (i < 0) return ledger
  const counted = chargeFor(dollars)
  const readings = ledger.readings.map((r, n) => (n === i ? { at, form, dollars: dollars ?? 0, counted } : r))
  return { total: round(ledger.total - ledger.readings[i].counted + counted), readings }
}
