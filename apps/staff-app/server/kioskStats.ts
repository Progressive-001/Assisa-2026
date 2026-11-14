// The branch kiosk, measured: how many customers start and finish, where the others stop, how long it
// takes them, speak or type, which language, and how easy they found it.
//
// The kiosk has one design. Two were tried side by side with real customers, taking turns: A (separate
// screens) and B (one conversation). B is the kiosk now, and Design A was retired. Every event is for
// 'B', and the counters keep that letter in their names, so B's counts carry on from the comparison.
// Design A's counts from then stay where they are, under 'A': nothing here reads them or adds to them,
// and an event that says 'A' (a tablet still showing the old screens) is refused like any other.
//
// Counts and times only. A customer's visit is known by a random id made on the tablet for that one
// visit. Nothing they said or typed, no name, no reference and no staff member's name ever comes here:
// every value is one of a few known words or a whole number, and anything else is refused. Kept in
// the shared counters (Upstash; in memory without it), with this machine's (a laptop) and practice
// mode's (VOICE_MOCK=1) kept apart from the live branch's.
//
// The tablet sends three small events for each visit (POST /api/kiosk/event, staff signed in):
//   { kind: 'start', visit, design }                         the customer tapped to start
//   { kind: 'end', visit, design, outcome, at, furthest,     finished, walked away, started over,
//     lang?, how?, seconds? }                                 or staff left the kiosk
//   { kind: 'rating', visit, design, rating }                "How easy was this?" on the last screen

import type { Counters } from './counters.ts'
import type { Space } from './demoStats.ts'

/** The kiosk's one design, by the letter its events carry and its counts are kept under. */
const KIOSK_DESIGN = 'B' as const
/** The steps, in order ("check" is Assisa's read-back; who is attending to them is asked after it).
 *  The same as the tablet's (src/features/kiosk/measure.ts). */
export const KIOSK_STEPS = ['form', 'chat', 'check', 'staff', 'finish'] as const
/** How a visit ended: the reference shown, walked away, started over, or staff left the kiosk. */
export const KIOSK_OUTCOMES = ['finished', 'away', 'over', 'left'] as const
export const KIOSK_RATINGS = ['easy', 'okay', 'hard'] as const
const LANGS = ['en', 'pcm'] as const
const HOWS = ['speak', 'type'] as const
/** Start to reference, in bands (seconds, up to and including). */
export const TIME_BANDS = [
  { name: 'under-3-min', upTo: 180 },
  { name: '3-6-min', upTo: 360 },
  { name: '6-10-min', upTo: 600 },
  { name: 'over-10-min', upTo: Infinity },
] as const
/** Longer than this from start to reference is not one customer's visit. */
const MAX_SECONDS = 4 * 60 * 60
/** An event is a few short words: anything bigger is refused before it is read. */
export const MAX_KIOSK_EVENT = 512

type KioskDesign = typeof KIOSK_DESIGN
export type KioskStep = (typeof KIOSK_STEPS)[number]
export type KioskOutcome = (typeof KIOSK_OUTCOMES)[number]
export type KioskRating = (typeof KIOSK_RATINGS)[number]

export type KioskEvent =
  | { kind: 'start'; visit: string; design: KioskDesign }
  | { kind: 'end'; visit: string; design: KioskDesign; outcome: KioskOutcome; at: KioskStep; furthest: KioskStep; lang?: (typeof LANGS)[number]; how?: (typeof HOWS)[number]; seconds?: number }
  | { kind: 'rating'; visit: string; design: KioskDesign; rating: KioskRating }

const one = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)
const ALLOWED: Record<KioskEvent['kind'], string[]> = {
  start: ['kind', 'visit', 'design'],
  end: ['kind', 'visit', 'design', 'outcome', 'at', 'furthest', 'lang', 'how', 'seconds'],
  rating: ['kind', 'visit', 'design', 'rating'],
}

/** The event, if it is one: known words and a whole number only. Anything else (an extra part, free
 *  text, a name or number where a word belongs) is refused whole, so no personal detail is kept. */
export function checkKioskEvent(data: unknown): KioskEvent | undefined {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined
  const d = data as Record<string, unknown>
  if (!one(['start', 'end', 'rating'] as const, d.kind)) return undefined
  if (Object.keys(d).some((k) => !ALLOWED[d.kind as KioskEvent['kind']].includes(k))) return undefined
  if (typeof d.visit !== 'string' || !/^[a-z0-9-]{8,40}$/i.test(d.visit) || d.design !== KIOSK_DESIGN) return undefined
  const base = { visit: d.visit, design: KIOSK_DESIGN }
  if (d.kind === 'start') return { kind: 'start', ...base }
  if (d.kind === 'rating') return one(KIOSK_RATINGS, d.rating) ? { kind: 'rating', ...base, rating: d.rating } : undefined
  if (!one(KIOSK_OUTCOMES, d.outcome) || !one(KIOSK_STEPS, d.at) || !one(KIOSK_STEPS, d.furthest)) return undefined
  if (d.lang !== undefined && !one(LANGS, d.lang)) return undefined
  if (d.how !== undefined && !one(HOWS, d.how)) return undefined
  if (d.seconds !== undefined && (d.outcome !== 'finished' || !Number.isInteger(d.seconds) || (d.seconds as number) < 0 || (d.seconds as number) > MAX_SECONDS)) return undefined
  return {
    kind: 'end',
    ...base,
    outcome: d.outcome,
    at: d.at,
    furthest: d.furthest,
    ...(d.lang !== undefined && { lang: d.lang }),
    ...(d.how !== undefined && { how: d.how }),
    ...(d.seconds !== undefined && { seconds: d.seconds as number }),
  }
}

/** Where the counts go: the dashboard's space (the live site, or this machine), and practice mode apart. */
export type KioskPlace = { space: Space; practice?: boolean }

const DAY = 24 * 60 * 60
const KEEP_DAYS = 400 * DAY // daily counts: over a year
const ALWAYS = 3 * 365 * DAY // all-time totals: numbers only
const LAGOS_MS = 60 * 60 * 1000
/** The day in Lagos (UTC+1): days roll over at midnight in Nigeria. */
const today = (now: number) => new Date(now + LAGOS_MS).toISOString().slice(0, 10)
const prefix = (place: KioskPlace) => `assisa:${place.space}:kiosk${place.practice ? '-practice' : ''}`
const bandOf = (seconds: number) => TIME_BANDS.find((b) => seconds <= b.upTo)!.name

/** Count one event. Each visit counts once for each kind of event. */
export async function noteKioskEvent(counters: Counters, place: KioskPlace, event: KioskEvent, now = Date.now()): Promise<void> {
  const p = prefix(place)
  if ((await counters.add(`${p}:seen:${event.visit}:${event.kind}`, 2 * DAY)) > 1) return // counted already
  const names: string[] = []
  let seconds: number | undefined
  if (event.kind === 'start') names.push('started')
  if (event.kind === 'rating') names.push(`rating:${event.rating}`)
  if (event.kind === 'end') {
    names.push(event.outcome, `furthest:${event.furthest}`)
    if (event.outcome !== 'finished') names.push(`${event.outcome}-at:${event.at}`)
    if (event.lang) names.push(`lang:${event.lang}`)
    if (event.how) names.push(`how:${event.how}`)
    if (event.outcome === 'finished' && event.seconds !== undefined) {
      seconds = event.seconds
      names.push('timed', `time:${bandOf(seconds)}`)
    }
  }
  const date = today(now)
  const at = (name: string) => [`${p}:day:${date}:${event.design}:${name}`, `${p}:all:${event.design}:${name}`] as const
  await Promise.all([
    ...names.flatMap((name) => {
      const [day, all] = at(name)
      return [counters.add(day, KEEP_DAYS), counters.add(all, ALWAYS)]
    }),
    // The time itself, added up, for the average.
    ...(seconds ? (() => {
      const [day, all] = at('seconds')
      return [counters.add(day, KEEP_DAYS, seconds), counters.add(all, ALWAYS, seconds)]
    })() : []),
  ])
}

type PerStep = Record<KioskStep, number>
/** The kiosk's totals. */
export type KioskTotals = {
  /** Customers who tapped to start. */
  started: number
  finished: number
  /** Walked away (the form was hidden, then wiped). */
  away: number
  /** Started over, or went back to the welcome. */
  over: number
  /** Staff left the kiosk while a customer was on it. */
  left: number
  /** How far each visit got, the furthest step once per visit. */
  furthest: PerStep
  /** Where customers walked away, started over, or were on when staff left. */
  awayAt: PerStep
  overAt: PerStep
  leftAt: PerStep
  language: { en: number; pcm: number }
  how: { speak: number; type: number }
  /** Start to reference, for those who finished: how many were timed, the seconds added up, the
   *  average (none until one is timed), and how many in each band. */
  time: { timed: number; seconds: number; average?: number; bands: Record<(typeof TIME_BANDS)[number]['name'], number> }
  rating: { easy: number; okay: number; hard: number }
}

const NAMES = [
  'started',
  ...KIOSK_OUTCOMES,
  ...KIOSK_STEPS.map((s) => `furthest:${s}`),
  ...(['away', 'over', 'left'] as const).flatMap((o) => KIOSK_STEPS.map((s) => `${o}-at:${s}`)),
  ...LANGS.map((l) => `lang:${l}`),
  ...HOWS.map((h) => `how:${h}`),
  'timed',
  'seconds',
  ...TIME_BANDS.map((b) => `time:${b.name}`),
  ...KIOSK_RATINGS.map((r) => `rating:${r}`),
]

const perStep = (n: Record<string, number>, lead: string) => Object.fromEntries(KIOSK_STEPS.map((s) => [s, n[`${lead}${s}`]])) as PerStep

function totalsOf(n: Record<string, number>): KioskTotals {
  return {
    started: n.started,
    finished: n.finished,
    away: n.away,
    over: n.over,
    left: n.left,
    furthest: perStep(n, 'furthest:'),
    awayAt: perStep(n, 'away-at:'),
    overAt: perStep(n, 'over-at:'),
    leftAt: perStep(n, 'left-at:'),
    language: { en: n['lang:en'], pcm: n['lang:pcm'] },
    how: { speak: n['how:speak'], type: n['how:type'] },
    time: {
      timed: n.timed,
      seconds: n.seconds,
      ...(n.timed > 0 && { average: Math.round(n.seconds / n.timed) }),
      bands: Object.fromEntries(TIME_BANDS.map((b) => [b.name, n[`time:${b.name}`]])) as KioskTotals['time']['bands'],
    },
    rating: { easy: n['rating:easy'], okay: n['rating:okay'], hard: n['rating:hard'] },
  }
}

/** The kiosk's totals: all time, or over the last `days` days (today included, in Lagos). */
export async function kioskTotals(counters: Counters, place: KioskPlace, options: { now?: number; days?: number } = {}): Promise<KioskTotals> {
  const p = prefix(place)
  const now = options.now ?? Date.now()
  const dates = options.days ? Array.from({ length: options.days }, (_, i) => today(now - i * DAY * 1000)) : undefined
  const keysFor = (name: string) => (dates ? dates.map((d) => `${p}:day:${d}:${KIOSK_DESIGN}:${name}`) : [`${p}:all:${KIOSK_DESIGN}:${name}`])
  const values = await counters.read(NAMES.flatMap(keysFor))
  const per = dates?.length ?? 1
  const n: Record<string, number> = {}
  NAMES.forEach((name, i) => {
    n[name] = values.slice(i * per, (i + 1) * per).reduce((a, b) => a + b, 0)
  })
  return totalsOf(n)
}
