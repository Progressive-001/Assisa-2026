// "Try the demo": how many demos reach each step today (hello → explain → check → done), so we
// can see where visitors stop. Counts only. A demo is known by a random id made in the visitor's
// browser for that one demo: never an address, a name, or anything said. In memory: a restart
// starts the count again (a hosted version would keep the daily totals in shared storage).

export const DEMO_STEPS = ['hello', 'explain', 'check', 'done'] as const
export type DemoStep = (typeof DEMO_STEPS)[number]

let day = ''
const reached = new Map<DemoStep, Set<string>>()

const today = (now: number) => new Date(now).toISOString().slice(0, 10)

/** Note that a demo reached a step. False if the request isn't a valid step or demo id. */
export function noteStep(demo: unknown, step: unknown, now = Date.now()): boolean {
  if (typeof demo !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(demo)) return false
  if (typeof step !== 'string' || !(DEMO_STEPS as readonly string[]).includes(step)) return false
  const date = today(now)
  if (date !== day) {
    day = date
    reached.clear()
  }
  const set = reached.get(step as DemoStep) ?? new Set<string>()
  // Keep it small: a busy day caps each step at 50,000 demos.
  if (set.size < 50000) set.add(demo)
  reached.set(step as DemoStep, set)
  return true
}

/** Today's counts: how many demos reached each step. */
export function demoStats(now = Date.now()) {
  const date = today(now)
  const counts = Object.fromEntries(DEMO_STEPS.map((s) => [s, date === day ? (reached.get(s)?.size ?? 0) : 0])) as Record<DemoStep, number>
  return { date, ...counts }
}

/** For tests: start counting afresh. */
export function resetDemoStats() {
  day = ''
  reached.clear()
}
