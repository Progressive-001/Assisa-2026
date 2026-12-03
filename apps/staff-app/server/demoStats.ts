// "Try the demo": how many people use it, how far their demos get (hello → explain → check → done),
// and what their feedback says, so we can see whether Assisa solves the problem.
//
// Counts only. A demo is known by a random id made in the visitor's browser for that one demo, and a
// person by a short keyed one-way code of their address (as for the limits): never an address, a name, or
// anything said. Kept in the shared counters (Upstash), so restarts don't lose them; without Upstash,
// in memory. Counts from this machine (a laptop) are kept apart from the live site's.
//
// The owner reads them at /api/demo/stats (the page is statsPage.ts; JSON for anything but a
// browser), with the feedback itself (feedbackStore.ts): on this machine, or with the STATS_KEY (statsKey.ts).

import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'

export const DEMO_STEPS = ['hello', 'explain', 'check', 'done'] as const
export type DemoStep = (typeof DEMO_STEPS)[number]

const DAY = 24 * 60 * 60
const KEEP_DAYS = 400 * DAY // daily counts: over a year
const ALWAYS = 3 * 365 * DAY // all-time totals: numbers only, nothing about a person
// The keyed one-way code that counts each person once. (Codes made before the key were kept as
// "person:"; scripts/tidy-visitor-codes.mjs removes them.)
const PERSON = 365 * DAY

/** Where a count lives: the live site's counts, or this machine's (kept apart). */
export type Space = 'demo' | 'demo-local'

/** The day in Lagos (UTC+1, no summer time): days roll over at midnight in Nigeria. */
const LAGOS_MS = 60 * 60 * 1000
const today = (now: number) => new Date(now + LAGOS_MS).toISOString().slice(0, 10)

/** Note that a demo reached a step. Each demo counts once per step; the first step ("hello", the
 *  demo started) also counts the person, once a day and once ever. False if not a valid step or id. */
export async function noteStep(counters: Counters, space: Space, demo: unknown, step: unknown, visitor: string, now = Date.now()): Promise<boolean> {
  if (typeof demo !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(demo)) return false
  if (typeof step !== 'string' || !(DEMO_STEPS as readonly string[]).includes(step)) return false
  if ((await counters.add(`assisa:${space}:seen:${demo}:${step}`, 2 * DAY)) > 1) return true // counted already
  const date = today(now)
  const counts = [counters.add(`assisa:${space}:day:${date}:${step}`, KEEP_DAYS), counters.add(`assisa:${space}:all:${step}`, ALWAYS)]
  if (step === 'hello') {
    const person = visitorKey(visitor)
    counts.push(
      counters.add(`assisa:${space}:visitor-day:${date}:${person}`, 2 * DAY).then((n) => (n === 1 ? counters.add(`assisa:${space}:day:${date}:people`, KEEP_DAYS) : n)),
      counters.add(`assisa:${space}:visitor:${person}`, PERSON).then((n) => (n === 1 ? counters.add(`assisa:${space}:all:people`, ALWAYS) : n)),
    )
  }
  await Promise.all(counts)
  return true
}

/** Count one piece of feedback: its two answers (never what they wrote). */
export async function noteFeedback(counters: Counters, space: Space, f: { worked: string; helps?: string }, now = Date.now()) {
  const date = today(now)
  const names = ['feedback', `worked:${f.worked}`, ...(f.helps ? [`helps:${f.helps}`] : [])]
  await Promise.all(names.flatMap((name) => [counters.add(`assisa:${space}:day:${date}:${name}`, KEEP_DAYS), counters.add(`assisa:${space}:all:${name}`, ALWAYS)]))
}

const TOTALS = ['people', 'hello', 'explain', 'check', 'done', 'feedback', 'worked:yes', 'worked:partly', 'worked:no', 'helps:yes', 'helps:maybe', 'helps:no'] as const
const DAILY = ['people', 'hello', 'explain', 'check', 'done', 'feedback'] as const

export type DayCounts = { date: string; people: number; started: number; explained: number; checked: number; finished: number; feedback: number }
export type DemoStats = {
  space: Space
  allTime: Omit<DayCounts, 'date'> & { worked: { yes: number; partly: number; no: number }; helps: { yes: number; maybe: number; no: number } }
  days: DayCounts[]
}

const named = (n: Record<string, number>) => ({ people: n.people, started: n.hello, explained: n.explain, checked: n.check, finished: n.done, feedback: n.feedback })

/** All-time totals, and each of the last `days` days (newest first). */
export async function demoStats(counters: Counters, space: Space, now = Date.now(), days = 14): Promise<DemoStats> {
  const dates = Array.from({ length: days }, (_, i) => today(now - i * DAY * 1000))
  const keys = [...TOTALS.map((t) => `assisa:${space}:all:${t}`), ...dates.flatMap((d) => DAILY.map((t) => `assisa:${space}:day:${d}:${t}`))]
  const values = await counters.read(keys)
  const all = Object.fromEntries(TOTALS.map((t, i) => [t, values[i]]))
  return {
    space,
    allTime: {
      ...named(all),
      worked: { yes: all['worked:yes'], partly: all['worked:partly'], no: all['worked:no'] },
      helps: { yes: all['helps:yes'], maybe: all['helps:maybe'], no: all['helps:no'] },
    },
    days: dates.map((date, d) => {
      const at = TOTALS.length + d * DAILY.length
      return { date, ...named(Object.fromEntries(DAILY.map((t, i) => [t, values[at + i]]))) }
    }),
  }
}
