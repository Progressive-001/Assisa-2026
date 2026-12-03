// The spending guard for the paid step (read.mjs). The only thing in the form test that costs money is
// a real reading, and this decides, before each one, whether it may go ahead. Pure functions: the
// numbers come in, a yes or a plain reason comes out, so every rule is tested without spending anything.

/** What all runs together may spend, unless --budget says otherwise (US dollars). */
export const DEFAULT_BUDGET = 1.5
/** The most one reading can cost: its answer is cut off at 24,000 tokens (formReader.ts) at the
 *  default model's price (about 11 cents), plus the pages going in (about 2 cents). Kept in reserve before
 *  each reading, so the total can never pass the budget. */
export const WORST_CASE_READING = 0.15
/** A reading whose cost can't be worked out (no price for its model) counts as this, never as free. */
export const UNKNOWN_COST = 0.25

export type Ledger = { total: number; readings: { at: string; form: string; dollars: number; counted: number }[] }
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

/** Whether one more real reading fits: what is spent, plus the most it could cost, stays within budget. */
export function mayRead(spent: number, budget: number): Decision {
  if (spent + WORST_CASE_READING > budget) {
    return { ok: false, reason: `Budget: $${spent.toFixed(2)} spent of $${budget.toFixed(2)}, and one more reading could cost up to $${WORST_CASE_READING.toFixed(2)}. Raise --budget to go on.` }
  }
  return { ok: true }
}

/** What to count against the budget for a reading: its cost, or the flat charge when it is unknown. */
export const chargeFor = (dollars: number | undefined) => (dollars === undefined ? UNKNOWN_COST : dollars)

/** The ledger after one more real reading (a new object; the old one is untouched). */
export function charged(ledger: Ledger, form: string, dollars: number | undefined, at: string): Ledger {
  const counted = chargeFor(dollars)
  return { total: Math.round((ledger.total + counted) * 1e6) / 1e6, readings: [...ledger.readings, { at, form, dollars: dollars ?? 0, counted }] }
}
