// The console's lists of cases: the dashboard's "Needs you", today's impact, the hour chart, the
// day's activity log, and the requests list's filters. Pure: nothing here touches React.

import type { AssistedRequest, CaseCheck, CaseFile, Status } from '../../types'
import { DESK_STAGE, deskStage, idQueue, type QueueGroup } from '../kiosk/desk'
import { STATUS } from '../../lib/format'
import { CASE_STATE, caseSolved, medianSolve, naira, outcomeShort, spanWords, unverifiedAtKiosk, withTeam } from './caseWords'

/** The requests list's filters: by status, or by where Assisa's case is. */
export type Filter = Status | 'all' | 'id-check' | 'approval' | 'solved' | 'team'
export const FILTERS: Filter[] = ['all', 'approval', 'solved', 'team', 'id-check', 'draft', 'pending', 'printed', 'failed', 'rejected', 'submitted']

export const filterLabel = (f: Filter) => {
  if (f === 'all') return 'All'
  if (f === 'id-check') return DESK_STAGE['waiting-id'].label
  if (f === 'approval') return 'Needs approval'
  if (f === 'solved') return 'Solved'
  if (f === 'team') return 'With a team'
  return STATUS[f].label
}

/** "Waiting for ID check": kiosk forms on their way to the desk; "Draft": the rest of the drafts. */
export function fits(r: AssistedRequest, f: Filter): boolean {
  if (f === 'all') return true
  if (f === 'id-check') return deskStage(r) === 'waiting-id'
  if (f === 'approval') return r.caseFile?.state === 'approval'
  if (f === 'solved') return caseSolved(r.caseFile)
  if (f === 'team') return withTeam(r.caseFile)
  // A kiosk complaint Assisa looked into is logged already, but still waits for the ID check.
  return r.status === f && deskStage(r) !== 'waiting-id'
}

// The filter the dashboard's tiles open the list on, kept for this page only (never saved), so
// coming back from a request shows the same list.
let chosen: Filter = 'all'
export const chooseFilter = (f: Filter) => {
  chosen = f
}
export const chosenFilter = () => chosen

/** A row of "Needs your approval". `idFirst`: at the kiosk, the desk hasn't checked their ID yet. */
export type ApprovalRow = { request: AssistedRequest; since: number; idFirst: boolean }

/** Every case waiting for a staff member to approve, the longest wait first. Ready ones before
 *  those still waiting for the ID check. */
export function approvalRows(requests: AssistedRequest[], examples = false): ApprovalRow[] {
  return requests
    .filter((r) => (examples || !r.example) && r.caseFile?.state === 'approval')
    .map((request): ApprovalRow => {
      const c = request.caseFile!
      return { request, since: c.checks[c.checks.length - 1]?.at ?? c.startedAt, idFirst: unverifiedAtKiosk(request) }
    })
    .sort((a, b) => Number(a.idFirst) - Number(b.idFirst) || a.since - b.since)
}

/** How many customers wait on a person: an ID check at the desk, or a refund to approve (one customer
 *  counted once, even when both). */
export function needingYou(requests: AssistedRequest[], examples = false): number {
  return requests.filter((r) => (examples || !r.example) && (deskStage(r) === 'waiting-id' || r.caseFile?.state === 'approval')).length
}

/** Cases Assisa finished on her own today (no person needed): fixed, found, or a card blocked ("handled":
 *  a blocked card still goes to the fraud team). */
export function solvedAloneToday(requests: AssistedRequest[], now = Date.now(), examples = false): number {
  const day = new Date(now).toDateString()
  return requests.filter((r) => {
    const c = r.caseFile
    return (examples || !r.example) && c?.state === 'done' && !!c.doneAt && new Date(c.doneAt).toDateString() === day && (!c.action || c.action.byAssisa)
  }).length
}

/** The dashboard's headline: what needs this staff member, then what Assisa did without them. */
export function headline(requests: AssistedRequest[], now = Date.now(), examples = false): string {
  const needs = needingYou(requests, examples)
  const alone = solvedAloneToday(requests, now, examples)
  const first = needs === 0 ? 'Nothing needs you right now.' : needs === 1 ? 'One customer needs you.' : `${needs} customers need you.`
  return alone ? `${first} Assisa handled ${alone === 1 ? 'one case' : `${alone} cases`} on her own today.` : first
}

/** The dashboard's tiles: what Assisa solved, what waits on a person, and how fast. Each opens the
 *  requests list on its filter. */
export type Tile = { label: string; note: string; filter: Filter; value: (requests: AssistedRequest[]) => number | string }

export const TILES: Tile[] = [
  { label: 'Solved by Assisa', note: 'Fixed, found or paid back. A refund counts once approved.', filter: 'solved', value: (rs) => rs.filter((r) => fits(r, 'solved')).length },
  { label: CASE_STATE.approval.label, note: 'Refunds Assisa prepared, waiting for a staff member.', filter: 'approval', value: (rs) => rs.filter((r) => fits(r, 'approval')).length },
  { label: 'With the fraud team or staff', note: 'A blocked card, a dispute, or a case a person carries on.', filter: 'team', value: (rs) => rs.filter((r) => fits(r, 'team')).length },
  {
    label: 'Median time to solve',
    note: 'From Assisa starting to look into it to done.',
    filter: 'solved',
    value: (rs) => {
      const ms = medianSolve(rs.map((r) => r.caseFile))
      return ms === undefined ? '—' : spanWords(ms)
    },
  },
]

// ── The dashboard's inbox: who needs a person, what Assisa did today, what happened lately ──

/** "just now", "4 min", "1 h 5 min": how long a customer has waited. */
export function waitWords(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000))
  if (min < 1) return 'just now'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
}

/** What a customer needs from a staff member: an approval, an ID check, or the ID check and then the approval. */
export type NeedKind = 'approve' | 'check-id' | 'check-then-approve'

/** One customer in "Needs you". `group`: whose they are (an ID check for another staff member is "others"). */
export type NeedRow = { request: AssistedRequest; kind: NeedKind; group: QueueGroup; since: number; amount?: number }

/** The money in a case, or the amount the customer gave. */
export function amountOf(r: AssistedRequest): number | undefined {
  const c = r.caseFile
  const n = c?.action?.amount ?? c?.txn?.amount ?? Number(r.values.amount?.value ?? NaN)
  return Number.isFinite(n) ? n : undefined
}

/** "Needs you": the ID checks and the approvals in one list, one row per customer. The longest wait
 *  first; customers waiting for another staff member last. `examples`: count the example requests too
 *  (the demo sign-in). */
export function needsYou(requests: AssistedRequest[], me: { name: string } | null, examples = false): NeedRow[] {
  // The desk's queue leaves examples out; for the demo it is asked as if they were real.
  const own = new Map(requests.map((r) => [r.id, r]))
  const pool = examples ? requests.map((r) => (r.example ? { ...r, example: undefined } : r)) : requests
  const ids = new Map(idQueue(pool, me).map((q) => [q.request.id, { ...q, request: own.get(q.request.id) ?? q.request }]))
  const rows: NeedRow[] = approvalRows(requests, examples).map((a) => {
    const q = ids.get(a.request.id)
    ids.delete(a.request.id)
    return { request: a.request, kind: a.idFirst ? 'check-then-approve' : 'approve', group: q?.group ?? 'anyone', since: Math.min(a.since, q?.since ?? a.since), amount: amountOf(a.request) }
  })
  for (const q of ids.values()) rows.push({ request: q.request, kind: 'check-id', group: q.group, since: q.since, amount: amountOf(q.request) })
  return rows.sort((a, b) => Number(a.group === 'others') - Number(b.group === 'others') || a.since - b.since)
}

/** "Take this one" is offered for a kiosk customer no one has taken yet. */
export const takeable = (row: NeedRow) => row.kind !== 'approve' && row.group === 'anyone' && row.request.channel === 'kiosk' && !row.request.assignedTo && !row.request.example

/** The row's state in a few words: "Refund ready", "Check ID at the desk", "Check ID, then approve ₦20,000". */
export function needState(row: NeedRow): string {
  const c = row.request.caseFile
  const money = row.amount !== undefined ? ` ${naira(row.amount)}` : ''
  if (row.kind === 'approve') return c?.action?.kind === 'reverse-duplicate' ? 'Reversal ready' : 'Refund ready'
  if (row.kind === 'check-then-approve') return `Check ID, then approve${money}`
  if (!c) return 'Check ID at the desk'
  return `Check ID at the desk · ${c.state === 'checking' ? 'Assisa is checking' : outcomeShort(c)}`
}

/** How many customers need this staff member (not those waiting for someone else). */
export const needCount = (rows: NeedRow[]) => rows.filter((r) => r.group !== 'others').length

/** The dashboard's line under the greeting. */
export const needsLine = (n: number) => (n === 0 ? 'All clear' : n === 1 ? 'One customer needs you' : `${n} customers need you`)

const sameDay = (at: number | undefined, now: number) => at !== undefined && new Date(at).toDateString() === new Date(now).toDateString()

/** "Assisa today": handled on her own, money back to customers, the median time to solve, and how many
 *  went to a team. */
export type Today = { handled: number; returned: number; median?: number; team: number }

export function assisaToday(requests: AssistedRequest[], now = Date.now(), examples = false): Today {
  const cases = requests.filter((r) => examples || !r.example).map((r) => r.caseFile)
  const doneToday = cases.filter((c) => c?.state === 'done' && sameDay(c.doneAt, now))
  return {
    handled: solvedAloneToday(requests, now, examples),
    returned: doneToday.reduce((sum, c) => sum + (c?.outcome === 'refunded' ? (c.action?.amount ?? c.txn?.amount ?? 0) : 0), 0),
    median: medianSolve(doneToday),
    team: cases.filter((c) => withTeam(c) && sameDay(c?.startedAt, now)).length,
  }
}

/** "₦950", "₦250k", "₦1.2m": money in a few characters. */
export function nairaShort(n: number): string {
  const one = (x: number) => (Math.round(x * 10) / 10).toString()
  if (n < 1000) return naira(n)
  if (n < 1_000_000) return `₦${one(n / 1000)}k`
  return `₦${one(n / 1_000_000)}m`
}

/** A kiosk form the customer started and never confirmed: not worth a line in "Recent". */
export const unfinishedAtKiosk = (r: AssistedRequest) => deskStage(r) === 'at-kiosk' && r.confirmedVersion === null

/** When anything last happened on a request. */
export const lastActivity = (r: AssistedRequest) => Math.max(r.createdAt, r.audit[r.audit.length - 1]?.at ?? 0, r.caseFile?.doneAt ?? 0)

/** "Recent": the latest requests, without examples or kiosk forms the customer never finished. */
export function recentFeed(requests: AssistedRequest[], n = 6, examples = false): AssistedRequest[] {
  return requests
    .filter((r) => (examples || !r.example) && !unfinishedAtKiosk(r))
    .sort((a, b) => lastActivity(b) - lastActivity(a))
    .slice(0, n)
}

/** "Kehinde O.": first name and last initial, or nothing yet ("(synthetic)" left out). */
export function shortName(r: AssistedRequest): string {
  const words = (r.values.customerName?.value ?? '').replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  return words.length === 1 ? words[0] : `${words[0]} ${words[words.length - 1][0].toUpperCase()}.`
}

// ── The dashboard's pulse: what Assisa is doing now, today's impact, and her day in sentences ──

/** With the demo sign-in (no staff account) the example requests are the demo's day, so they count.
 *  With a staff account they never do. */
export const countsExamples = (session: { email?: string } | null | undefined) => !!session && !session.email

const counts = (r: AssistedRequest, examples: boolean) => examples || !r.example

/** Who a case needed: Assisa alone, a person (an approval, a staff member), or not known yet. */
export type CaseWho = 'alone' | 'person' | 'open'
export function caseWho(c: CaseFile): CaseWho {
  if (c.state === 'checking') return 'open'
  return c.state === 'done' && (!c.action || c.action.byAssisa) ? 'alone' : 'person'
}

/** "Kehinde", or nothing. */
const firstOf = (r: AssistedRequest) => shortName(r).split(' ')[0] ?? ''
/** "Kehinde’s", or "a customer’s". */
const whoseOf = (r: AssistedRequest) => (firstOf(r) ? `${firstOf(r)}’s` : 'a customer’s')

/** The payment network asked a second time: a dispute with the other bank. */
const disputeAt = (c: CaseFile, i: number) => c.checks[i]?.kind === 'network' && c.checks.slice(0, i).some((k) => k.kind === 'network')

/** What Assisa is doing on one case right now, from the check in progress. */
export function liveLine(r: AssistedRequest): string {
  const c = r.caseFile
  if (!c) return ''
  let i = c.checks.length - 1
  while (i >= 0 && c.checks[i].state !== 'checking') i--
  const amount = c.txn?.amount ?? amountOf(r)
  const money = amount !== undefined ? `${naira(amount)} ` : ''
  const whose = whoseOf(r)
  const name = firstOf(r) || 'a customer'
  switch (i >= 0 ? c.checks[i].kind : undefined) {
    case 'account':
      return `Finding ${whose} account…`
    case 'statement':
      return `Reading ${whose} statement for the ${money}debit…`
    case 'network':
      return disputeAt(c, i) ? `Raising a dispute with ${c.txn?.toBank ?? 'the other bank'} for ${name}…` : `Asking NIBSS about ${whose} ${money}transfer…`
    case 'atm-log':
      return `Checking the ATM’s record for ${name}…`
    case 'duplicate':
      return `Looking for the second ${money}charge on ${whose} statement…`
    case 'card':
      return `Blocking ${whose} card to keep the money safe…`
    case 'refund':
      return `Reversing ${whose} ${money}double charge…`
    case 'ticket':
      return `Logging ${whose} complaint…`
    default:
      return `Starting to look into ${whose} complaint…`
  }
}

/** Said when no case is being looked into. */
export const LIVE_IDLE = 'Ready. Every new complaint is looked into the moment the customer confirms.'

/** The cases Assisa is looking into right now, the latest step first. */
export function liveCases(requests: AssistedRequest[], examples = false): AssistedRequest[] {
  const lastAt = (c: CaseFile) => c.checks[c.checks.length - 1]?.at ?? c.startedAt
  return requests.filter((r) => counts(r, examples) && r.caseFile?.state === 'checking').sort((a, b) => lastAt(b.caseFile!) - lastAt(a.caseFile!))
}

/** "Assisa, live": a line for each case she is looking into right now. */
export const liveLines = (requests: AssistedRequest[], examples = false): string[] => liveCases(requests, examples).map(liveLine)

/** Each bank system in a word or two, for the live trail. */
const STEP_WORD: Record<CaseCheck['kind'], string> = {
  account: 'Account',
  statement: 'Statement',
  network: 'NIBSS',
  'atm-log': 'ATM journal',
  duplicate: 'Second charge',
  card: 'Card',
  refund: 'Reversal',
  ticket: 'Ticket',
}

/** A case's steps so far, for the live trail: Account, Statement, NIBSS… each with its state. */
export const liveSteps = (c: CaseFile): { word: string; state: CaseCheck['state'] }[] =>
  c.checks.map((k, i) => ({ word: disputeAt(c, i) ? 'Dispute' : STEP_WORD[k.kind], state: k.state }))

/** Today's impact: money back to customers, the cases Assisa started today and who they needed, the
 *  median time to solve, and the share solved without a person (of those that are settled). */
export type Impact = { returned: number; cases: number; alone: number; person: number; open: number; median?: number; share?: number }

/** Today's cases, by when Assisa started them. */
const casesToday = (requests: AssistedRequest[], now: number, examples: boolean) =>
  requests.flatMap((r) => (counts(r, examples) && r.caseFile && sameDay(r.caseFile.startedAt, now) ? [r.caseFile] : []))

export function todayImpact(requests: AssistedRequest[], now = Date.now(), examples = false): Impact {
  const cases = casesToday(requests, now, examples)
  const who = cases.map(caseWho)
  const alone = who.filter((w) => w === 'alone').length
  const person = who.filter((w) => w === 'person').length
  const t = assisaToday(requests, now, examples)
  const share = alone + person ? Math.round((alone * 100) / (alone + person)) : undefined
  return { returned: t.returned, cases: cases.length, alone, person, open: cases.length - alone - person, median: t.median, share }
}

/** One hour of today: the cases Assisa started in it, by who they needed. */
export type HourBucket = { hour: number; alone: number; person: number; open: number; now: boolean }

/** Today hour by hour, from the first case to this hour, and the eight hours to now at least (fewer
 *  just after midnight). */
export function hourlyToday(requests: AssistedRequest[], now = Date.now(), examples = false): HourBucket[] {
  const at = new Date(now).getHours()
  const cases = casesToday(requests, now, examples)
  const hours = cases.map((c) => new Date(c.startedAt).getHours())
  // Never an hour still to come: early in the day the chart is shorter.
  const to = at
  const from = Math.max(0, Math.min(to - 7, ...hours.filter((h) => h <= at)))
  const buckets: HourBucket[] = []
  for (let hour = from; hour <= to; hour++) buckets.push({ hour, alone: 0, person: 0, open: 0, now: hour === at })
  cases.forEach((c, i) => {
    const b = buckets[hours[i] - from]
    if (b) b[caseWho(c)] += 1
  })
  return buckets
}

/** A sentence of the day's story: plain words, with the name and the money in bold. */
export type StoryPart = string | { b: string }
export type StoryIcon = 'reversed' | 'refunded' | 'blocked' | 'found' | 'back' | 'dispute' | 'approval' | 'staff' | 'checking' | 'sent' | 'form' | 'problem'
export type StoryTone = 'good' | 'protect' | 'wait' | 'staff' | 'checking' | 'stop'
export type Story = { request: AssistedRequest; parts: StoryPart[]; icon: StoryIcon; tone: StoryTone; at: number }

/** The sentence as plain text. */
export const storyText = (s: Pick<Story, 'parts'>) => s.parts.map((p) => (typeof p === 'string' ? p : p.b)).join('')

/** What happened on a request, in one sentence: "Reversed a ₦18,500 double charge for Adaeze". */
export function storyOf(r: AssistedRequest): Story {
  const c = r.caseFile
  const name = firstOf(r)
  const who: StoryPart = name ? { b: name } : 'a customer'
  const whose: StoryPart = name ? { b: `${name}’s` } : 'a customer’s'
  const amount = c ? (c.action?.amount ?? c.txn?.amount ?? amountOf(r)) : amountOf(r)
  const money: StoryPart[] = amount !== undefined ? [{ b: naira(amount) }, ' '] : []
  const say = (icon: StoryIcon, tone: StoryTone, ...parts: (StoryPart | StoryPart[])[]): Story => {
    // Words next to each other are one part.
    const flat = parts.flat().reduce<StoryPart[]>((all, p) => {
      const last = all[all.length - 1]
      if (p === '') return all
      if (typeof p === 'string' && typeof last === 'string') all[all.length - 1] = last + p
      else all.push(p)
      return all
    }, [])
    // "a customer’s …" at the start takes a capital.
    if (typeof flat[0] === 'string') flat[0] = flat[0][0].toUpperCase() + flat[0].slice(1)
    return { request: r, parts: flat, icon, tone, at: lastActivity(r) }
  }
  if (!c) {
    const what = r.values.complaintType?.value ? 'complaint' : 'form'
    switch (r.status) {
      case 'submitted':
        return say('sent', 'good', 'Sent ', whose, ` ${what} to the bank`)
      case 'printed':
        return say('form', 'wait', 'Printed ', whose, ` ${what} for them to sign`)
      case 'pending':
        return say('form', 'checking', whose, ` ${what} is on its way to the bank`)
      case 'failed':
        return say('problem', 'stop', 'Couldn’t send ', whose, ` ${what}: try again`)
      case 'rejected':
        return say('problem', 'stop', 'The bank returned ', whose, ` ${what}`)
      default:
        return deskStage(r) === 'waiting-id' ? say('form', 'wait', who, ' finished at the kiosk: the ID check is next') : say('form', 'staff', `Started a ${what} with `, who)
    }
  }
  if (c.state === 'checking') return say('checking', 'checking', 'Looking into ', whose, ' complaint now')
  if (c.state === 'approval') return say('approval', 'wait', 'Prepared a ', money, `${c.action?.kind === 'reverse-duplicate' ? 'reversal' : 'refund'} for `, who, ', waiting for approval')
  switch (c.outcome) {
    case 'refunded':
      return c.action?.approvedBy ? say('refunded', 'good', 'Refunded ', money, 'to ', who, `, approved by ${c.action.approvedBy}`) : say('reversed', 'good', 'Reversed a ', money, 'double charge for ', who)
    case 'card-blocked':
      return say('blocked', 'protect', 'Blocked ', whose, ` card${c.action?.card ? ` ending ${c.action.card}` : ''} and alerted the fraud team`)
    case 'went-through':
      return say('found', 'good', 'Found ', whose, ' transfer went through')
    case 'already-back':
      return say('back', 'good', 'Found ', whose, ' ', money, 'was already back in the account')
    case 'dispute-raised':
      return say('dispute', 'wait', `Raised a dispute with ${c.txn?.toBank ?? 'the other bank'} over `, whose, ' ', money, 'transfer')
    case 'not-found':
      return say('staff', 'staff', 'Couldn’t find ', whose, ' ', money, 'debit, so a staff member takes it')
    default:
      if (c.action?.declinedBy) return say('staff', 'staff', `${c.action.declinedBy} chose to handle `, whose, ' case')
      return say('staff', 'staff', 'Passed ', whose, ' case to a staff member, with everything she found')
  }
}

/** "What Assisa did today": the day's requests as sentences, the newest first. With nothing today,
 *  the latest ones (`today` false). */
export function storyFeed(requests: AssistedRequest[], now = Date.now(), examples = false, n = 8): { today: boolean; stories: Story[] } {
  const all = requests.filter((r) => counts(r, examples) && !unfinishedAtKiosk(r)).sort((a, b) => lastActivity(b) - lastActivity(a))
  const today = all.filter((r) => sameDay(lastActivity(r), now))
  return { today: today.length > 0 || !all.length, stories: (today.length ? today : all).slice(0, n).map(storyOf) }
}

/** The activity log's filters, by how each story ended. */
export type StoryFilter = 'all' | 'solved' | 'protected' | 'waiting' | 'staff'
export const STORY_FILTERS: { id: StoryFilter; label: string; tones: StoryTone[] }[] = [
  { id: 'all', label: 'All', tones: [] },
  { id: 'solved', label: 'Solved', tones: ['good'] },
  { id: 'protected', label: 'Protected', tones: ['protect'] },
  { id: 'waiting', label: 'Waiting', tones: ['wait', 'checking'] },
  { id: 'staff', label: 'With staff', tones: ['staff', 'stop'] },
]
export const storyFits = (s: Story, f: StoryFilter) => f === 'all' || !!STORY_FILTERS.find((x) => x.id === f)?.tones.includes(s.tone)

/** The log grouped by the hour ("15:00"), the newest hour first; the stories keep their order. */
export function byHour(stories: Story[]): { hour: string; stories: Story[] }[] {
  const groups: { hour: string; stories: Story[] }[] = []
  for (const s of stories) {
    const hour = `${String(new Date(s.at).getHours()).padStart(2, '0')}:00`
    const last = groups[groups.length - 1]
    if (last?.hour === hour) last.stories.push(s)
    else groups.push({ hour, stories: [s] })
  }
  return groups
}

/** Today's cases by how they ended, the most first, with who each needed: "Reversed a double charge"
 *  (Assisa alone), "Refunded, approved by staff" (a person)… Kinds with none today are left out. */
export function outcomesToday(requests: AssistedRequest[], now = Date.now(), examples = false): { label: string; count: number; who: Exclude<CaseWho, 'open'> }[] {
  const kinds: { label: string; who: Exclude<CaseWho, 'open'>; is: (c: CaseFile) => boolean }[] = [
    { label: 'Reversed a double charge', who: 'alone', is: (c) => c.outcome === 'refunded' && !!c.action?.byAssisa },
    { label: 'Found it went through', who: 'alone', is: (c) => c.outcome === 'went-through' },
    { label: 'Card blocked', who: 'alone', is: (c) => c.outcome === 'card-blocked' },
    { label: 'Already back', who: 'alone', is: (c) => c.outcome === 'already-back' },
    { label: 'Dispute raised', who: 'alone', is: (c) => c.outcome === 'dispute-raised' },
    { label: 'Refunded with approval', who: 'person', is: (c) => c.outcome === 'refunded' && !c.action?.byAssisa },
    { label: 'Waiting for approval', who: 'person', is: (c) => c.state === 'approval' },
    { label: 'With staff', who: 'person', is: (c) => c.state === 'staff' },
  ]
  const cases = casesToday(requests, now, examples)
  return kinds
    .map((k) => ({ label: k.label, who: k.who, count: cases.filter(k.is).length }))
    .filter((k) => k.count > 0)
    .sort((a, b) => b.count - a.count)
}
