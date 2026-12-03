// Assisa's casework, on the server: looking into a confirmed complaint, and approving or declining
// what she prepared. A real bank's systems are only ever called from here, never from a browser, and
// a case can be decided from anywhere (any console, a one-tap link on a supervisor's phone, later the
// bank's own complaints system). The screens only show it (src/features/case/casesApi.ts).
//
//   POST /api/cases/investigate          { request: { id }, demo? } → { steps }  looks into the saved request
//   GET  /api/cases/:id                  → { caseFile, audit }  the case as it is now
//   POST /api/cases/:id/approve|decline  { channel: 'console', demo? } → { ok, caseFile, audit } or { ok: false, refusal }
//   POST /api/cases/:id/link             → { url, expiresAt }  a one-tap approval link (caseLinks.ts)
//   GET  /api/cases/link/:token          → what the link is for, or { refusal }
//   POST /api/cases/link/:token          { decision } → as approve/decline; the link works once
//
// This is the only writer of a request's case file: a save from a screen never changes it
// (requests.ts). A decision adds its own line to the request's audit trail here. Who decides is the
// signed-in staff member, never what the body says. The bank's limit: a staff member approves up to
// APPROVAL_LIMIT_STAFF naira, and above it only a manager can (src/features/case/approvalLimit.ts);
// "I'll handle it" pays nothing, so anyone may. Maker-checker: nobody who made or prepared a request
// approves its refund (with real staff accounts; with the demo sign-in one person demos everything,
// so it is allowed and noted). The makers are whoever started it, whoever recorded its ID check, and
// whoever changed its details: all of them, by the account they were signed in with, as the server
// recorded it (never from what a screen says). A kiosk form is no exception: "from the kiosk" and
// "ID verified" are only ever set by the server (requests.ts), so marking a request that way is no
// way round the second person.
//
// The branch kiosk's limited session (staffAuth.ts) may have Assisa look into the form it is filling
// in, and read that one case (to tell the customer what was decided). It can never approve, decline,
// make or use a one-tap link, or open any other case.
//
// No real bank system connected (`bank` unset): a signed-in staff member's request is never looked
// into, and its refund never approved, with the pretend bank: both are refused ("no bank system is
// connected"). The pretend bank is only for the public demo (guests, nothing stored) and for practice
// mode (VOICE_MOCK=1: a laptop, the tests), where nothing is real. "I'll handle it" pays nothing and
// stays open.
//
// "Try the demo" (guests): the whole request comes in the body, nothing is stored, only the pretend
// bank is used, and each visitor can do it a limited number of times a day.

// The bank's own clock: 'yesterday, 8:36 am' means Nigerian time, even on a server that runs on UTC
// (Vercel). BANK_TIME_ZONE changes it for a bank elsewhere.
process.env.TZ = process.env.BANK_TIME_ZONE || 'Africa/Lagos'

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AssistedRequest, AuditEvent, CaseFile } from '../src/types.ts'
import type { BankSystem } from '../src/features/bank/bankSystem.ts'
import { approveCase, canInvestigate, declineCase, investigate, naira, type DemoAnswer } from '../src/features/resolve/investigate.ts'
import { DEMO_APPROVER, unverifiedAtKiosk } from '../src/features/case/caseRules.ts'
import { needsManager, STAFF_APPROVAL_LIMIT } from '../src/features/case/approvalLimit.ts'
import type { StaffRole } from '../src/features/staff/access.ts'
import { readLink, signLink, type UsedLinks } from './caseLinks.ts'
import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'
import { checkNew, KIOSK_ONLY, MAX_BODY, mayOpen, preparing, type Access } from './requests.ts'
import type { RequestStore, SavedRequest } from './requestStore.ts'
import { memoryLocks, update, type Locks } from './requestWrites.ts'

export type CaseDeps = {
  store: RequestStore
  counters: Counters
  /** Real staff accounts are set up (STAFF_ACCOUNTS): maker-checker is enforced. */
  accounts: boolean
  /** The most a staff member may approve, in naira; above it, a manager (approvalLimit.ts). Unset: the default. */
  staffLimit?: number
  /** Signs the one-tap links (linkKeyFrom in caseLinks.ts). */
  linkKey: Buffer
  usedLinks: UsedLinks
  /** GUEST_LIMITS=off: no daily cap for guests. */
  guestUnlimited?: boolean
  /** "Being looked into or decided right now", so it never happens twice at once: shared by every
   *  copy of the server when Upstash is connected, in this copy's memory otherwise (requestWrites.ts). */
  locks?: Locks
  /** The bank's systems for this request. Unset: no real bank is connected, so signed-in staff's
   *  requests are refused unless `practice`. Never used for guests (theirs is the pretend bank). */
  bank?: (r: AssistedRequest, demo?: DemoAnswer) => BankSystem | undefined
  /** Practice mode (VOICE_MOCK=1): nothing is real, so the pretend bank stands in for staff too. */
  practice?: boolean
  now?: () => number
}

export type DecisionRefusal = 'already-decided' | 'id-not-checked' | 'over-limit' | 'same-person' | 'link-not-valid' | 'bank-down' | 'no-bank'

/** What a signed-in screen is told when it asks Assisa to look into a request with no bank connected. */
export const NO_BANK = 'No bank system is connected, so Assisa can’t look into this one'
/** Signed-in staff's requests only ever go to a real bank system, or to the pretend one in practice mode. */
const noBank = (deps: CaseDeps) => !deps.bank && !deps.practice
export type Decision = { ok: true; caseFile: CaseFile; audit: AuditEvent } | { ok: false; refusal: DecisionRefusal; caseFile?: CaseFile }
type Channel = 'console' | 'link' | 'bank-system'

/** What a signed-in screen is told when it sends a "demo" answer while real staff accounts are on. */
export const NO_DEMO_ANSWERS = 'Demo answers aren’t used with real staff accounts'

/** Per visitor, per day: plenty to try every situation more than once. */
const GUEST_INVESTIGATIONS = 30
const GUEST_DECISIONS = 60
const DAY_SECONDS = 24 * 60 * 60

const CHANNEL_WORDS: Record<Channel, string> = { console: 'from the console', link: 'from a one-tap link', 'bank-system': 'from the bank’s system' }
const DEMO_ANSWERS = new Set<string>(['bank', 'credited', 'failed', 'failed-refunded', 'no-answer', 'atm-dispensed', 'atm-not-dispensed', 'not-found'])

const ROUTE = /^\/api\/cases\/(?:(investigate)|link\/([^/]+)|([^/]+?)(?:\/(approve|decline|link))?)\/?$/

export const isCasesPath = (url: string) => ROUTE.test(url)

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const demoOf = (v: unknown): DemoAnswer | undefined => (typeof v === 'string' && DEMO_ANSWERS.has(v) ? (v as DemoAnswer) : undefined)
/** The body names a demo answer (what the pretend bank should say). */
const demoSent = (given: unknown) => plain(given) && given.demo !== undefined && given.demo !== null
const asRequest = (r: SavedRequest) => r as unknown as AssistedRequest
const amountOf = (c: CaseFile) => c.action?.amount ?? c.txn?.amount ?? 0

/** Without shared locks (a laptop, practice mode): in this copy of the server's memory. */
const localLocks = memoryLocks()
/** How long a case stays "busy" at most, if the server looking into it or deciding it dies midway. */
const BUSY_SECONDS = 120
const busyKey = (id: string) => `case:${id}`

/** The customer's first name only, for a link's page. */
function firstName(r: AssistedRequest): string {
  const words = (r.values.customerName?.value ?? '').trim().split(/\s+/).filter(Boolean)
  const name = words.find((w) => !/^(mr|mrs|ms|miss|dr|chief|alhaji|alhaja|prof|pastor|engr)\.?$/i.test(w))
  return name ?? 'The customer'
}

/** Everyone who made or prepared the request (the makers), by account: whoever started it, whoever
 *  recorded its ID check, and whoever changed its details. From the server's own records, never from
 *  what a screen says: the list the server keeps in the request with every write (requests.ts), and
 *  the request's history too (which also covers requests saved before that list was kept: there the
 *  ID check was a save that changed `identity`). */
export async function makersOf(store: RequestStore, r: Pick<SavedRequest, 'id'> & { makers?: unknown }): Promise<Set<string>> {
  const makers = new Set<string>(Array.isArray(r.makers) ? r.makers.filter((m): m is string => typeof m === 'string') : [])
  for (const e of await store.history(r.id)) {
    if (e.action === 'created' || e.action === 'id-checked' || (e.action === 'changed' && preparing(e.fields))) makers.add(e.actor.id)
  }
  return makers
}

/** Look into it with no pause between steps; every step as it happened. */
async function stepsOf(r: AssistedRequest, demo: DemoAnswer | undefined, bank: BankSystem | undefined, now: () => number): Promise<CaseFile[]> {
  const steps: CaseFile[] = []
  for await (const c of investigate(r, { demo, bank, pace: 0, now })) steps.push(c)
  return steps
}

/** Not looked into yet: no case, or only the one a screen shows while it waits ("checking"). */
const notStarted = (r: AssistedRequest) => !r.caseFile || r.caseFile.state === 'checking'

type DecideHow = {
  demo?: DemoAnswer
  /** The guest demo: nothing is stored, and only the pretend bank is used. */
  guest?: boolean
  /** A one-tap link: marks it used just before the bank is asked; false when it was used already. */
  claim?: () => Promise<boolean>
  /** Gives the link back when nothing was decided (the bank didn't answer). */
  release?: () => Promise<void>
}

/** Approve or decline what Assisa prepared, as `by`, with every check first. */
async function decide(deps: CaseDeps, r: AssistedRequest, decision: 'approve' | 'decline', by: { id: string; name: string; access?: StaffRole }, channel: Channel, how: DecideHow = {}): Promise<Decision> {
  const now = deps.now ?? Date.now
  const c = r.caseFile
  if (!c || c.state !== 'approval') return { ok: false, refusal: 'already-decided', ...(c ? { caseFile: c } : {}) }
  // No real bank connected: a staff member's approval never "pays" through the pretend bank.
  if (decision === 'approve' && !how.guest && noBank(deps)) return { ok: false, refusal: 'no-bank', caseFile: c }
  if (decision === 'approve' && unverifiedAtKiosk(r)) return { ok: false, refusal: 'id-not-checked', caseFile: c }
  // The bank's limit: above it, only a manager approves (whichever screen or link it came from).
  const limit = deps.staffLimit ?? STAFF_APPROVAL_LIMIT
  const above = amountOf(c) > limit
  if (decision === 'approve' && !how.guest && needsManager(by.access, amountOf(c), limit)) return { ok: false, refusal: 'over-limit', caseFile: c }
  // Maker-checker: nobody who started the request, checked the ID or changed its details approves its refund.
  let note = above && !how.guest ? ` · above the staff limit of ${naira(limit)}, approved by a manager` : ''
  if (decision === 'approve' && !how.guest && (await makersOf(deps.store, r as unknown as SavedRequest)).has(by.id)) {
    if (deps.accounts) return { ok: false, refusal: 'same-person', caseFile: c }
    note += ' · same person (demo sign-in)'
  }
  // One decision at a time for a case, on every copy of the server. The guest demo stores nothing
  // and only ever uses the pretend bank, so it needs no lock.
  const release = how.guest ? async () => {} : await (deps.locks ?? localLocks).take(busyKey(r.id), BUSY_SECONDS)
  if (!release) return { ok: false, refusal: 'already-decided', caseFile: c }
  try {
    if (how.claim && !(await how.claim())) return { ok: false, refusal: 'link-not-valid' }
    let next: CaseFile
    if (decision === 'approve') {
      try {
        next = await approveCase(r, by.name, { demo: how.demo, bank: how.guest ? undefined : deps.bank?.(r, how.demo), now })
      } catch {
        next = c
      }
      // The bank didn't answer: nothing was paid, and trying again is safe (it never pays twice).
      if (next.state === 'approval') {
        await how.release?.()
        return { ok: false, refusal: 'bank-down', caseFile: c }
      }
    } else next = declineCase(c, by.name, now())
    const audit: AuditEvent =
      decision === 'approve'
        ? { at: next.action?.at ?? now(), actor: by.name, action: 'Approved the refund', detail: `${naira(amountOf(next))}${next.action?.ref ? ` · ${next.action.ref}` : ''} · ${CHANNEL_WORDS[channel]}${note}` }
        : { at: next.doneAt ?? now(), actor: by.name, action: 'Chose to handle it', detail: `The refund Assisa prepared was not paid · ${CHANNEL_WORDS[channel]}` }
    if (!how.guest) {
      // Saved into the request as it is at that moment (a save from a screen may have come meanwhile),
      // and only if nobody saved in between: otherwise it is put on top of what they saved.
      const refused = await update<Decision | undefined>(deps.store, r.id, (latest) => {
        const was = latest && asRequest(latest).caseFile
        if (!latest || was?.state !== 'approval') return { stop: { ok: false, refusal: 'already-decided', ...(was ? { caseFile: was } : {}) } }
        const audits = Array.isArray(latest.audit) ? (latest.audit as AuditEvent[]) : []
        return {
          write: { ...latest, caseFile: next, audit: [...audits, audit] },
          entry: { at: now(), requestId: r.id, branch: latest.branch, actor: { id: by.id, name: by.name }, action: 'changed', fields: ['caseFile'] },
          done: () => undefined,
        }
      })
      if (refused) return refused
    }
    return { ok: true, caseFile: next, audit }
  } finally {
    await release()
  }
}

class BadInput extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (Number(req.headers['content-length']) > MAX_BODY) throw new BadInput(413, 'Too large')
  const raw = await readBody(req, MAX_BODY).catch(() => undefined)
  if (raw === undefined) throw new BadInput(413, 'Too large')
  try {
    return JSON.parse(raw.toString('utf8') || 'null')
  } catch {
    throw new BadInput(400, 'Not valid JSON')
  }
}

/** Count one of a guest's tries today; false when they are over the cap. */
async function guestMay(deps: CaseDeps, req: IncomingMessage, what: 'look' | 'decide', cap: number) {
  if (deps.guestUnlimited) return true
  const date = new Date((deps.now ?? Date.now)()).toISOString().slice(0, 10)
  return (await deps.counters.add(`assisa:guest:cases:${what}:${visitorKey(visitorOf(req))}:${date}`, 2 * DAY_SECONDS)) <= cap
}

/** The guest demo's request, from the body: checked like any saved request. */
function guestRequest(given: unknown): AssistedRequest {
  const checked = checkNew(plain(given) ? given.request : undefined)
  if (!checked.ok) throw new BadInput(400, checked.error)
  return asRequest(checked.value)
}

async function asGuest(deps: CaseDeps, req: IncomingMessage, res: ServerResponse, route: RegExpMatchArray) {
  const [, look, , id, act] = route
  const now = deps.now ?? Date.now
  if (req.method !== 'POST' || !(look || act === 'approve' || act === 'decline')) return json(res, 403, { error: 'The demo doesn’t use saved requests' })
  const given = await readJson(req)
  const demo = demoOf(plain(given) ? given.demo : undefined)
  const r = guestRequest(given)
  if (look) {
    if (!(await guestMay(deps, req, 'look', GUEST_INVESTIGATIONS))) return json(res, 429, { error: 'That’s enough for today: please try again tomorrow' })
    if (!notStarted(r) || !canInvestigate({ ...r, caseFile: undefined })) return json(res, 409, { error: 'Assisa can’t look into this one' })
    return json(res, 200, { steps: await stepsOf({ ...r, caseFile: undefined }, demo, undefined, now) })
  }
  if (decodeURIComponent(id) !== r.id) return json(res, 400, { error: 'The request doesn’t match the address' })
  if (!(await guestMay(deps, req, 'decide', GUEST_DECISIONS))) return json(res, 429, { error: 'That’s enough for today: please try again tomorrow' })
  if (!r.caseFile) return json(res, 404, { error: 'No case to decide' })
  return json(res, 200, await decide(deps, r, act as 'approve' | 'decline', { id: 'guest', name: DEMO_APPROVER }, 'console', { guest: true, demo }))
}

export async function handleCases(deps: CaseDeps, access: Access, req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
  res.setHeader('Cache-Control', 'no-store')
  const route = url.match(ROUTE)
  if (!route) return json(res, 404, { error: 'Not found' })
  const method = req.method ?? 'GET'
  const now = deps.now ?? Date.now
  try {
    if (access.guest) return await asGuest(deps, req, res, route)
    if (!access.allowed) return json(res, 401, { error: access.needed ?? 'Staff sign-in needed' })
    const actor = access.actor
    if (!actor) return json(res, 401, { error: 'Sign in to the staff console first' })
    const who = { id: actor.id, name: actor.name }
    /** Who decides, with their role: the limit on what they may approve goes by it. */
    const decider = { ...who, access: actor.access }
    /** A request this person may see (another branch's is "not found", not "forbidden"); for the
     *  kiosk's limited session, only the form it started itself. */
    const own = async (id: string) => {
      const r = await deps.store.get(id)
      return r && mayOpen(access, r, now()) ? asRequest(r) : undefined
    }
    const [, look, token, rawId, act] = route
    // The kiosk never decides anything, and never sees an approval link.
    if (access.kiosk && (token || act)) return json(res, 403, { error: KIOSK_ONLY })

    // ── Look into a saved request ──
    if (look) {
      if (method !== 'POST') return json(res, 405, { error: 'POST only' })
      const given = await readJson(req)
      const id = plain(given) && plain(given.request) && typeof given.request.id === 'string' ? given.request.id : undefined
      if (!id) return json(res, 400, { error: 'Which request? Send { request: { id } }' })
      const r = await own(id)
      if (!r) return json(res, 404, { error: 'Not found: save the request first' })
      // No real bank connected: a saved request is never looked into with the pretend bank.
      if (noBank(deps)) return json(res, 409, { error: NO_BANK, bank: 'not-connected' })
      // Never looked into twice.
      const looked = { error: 'Assisa has looked into this one already' }
      if (!notStarted(r)) return json(res, 409, { ...looked, ...(r.caseFile ? { caseFile: r.caseFile } : {}) })
      const fresh = { ...r, caseFile: undefined }
      if (!canInvestigate(fresh)) return json(res, 409, { error: 'Assisa can’t look into this one' })
      // With real staff accounts the bank answers, never a screen: a demo answer is refused, not ignored.
      if (deps.accounts && demoSent(given)) return json(res, 400, { error: NO_DEMO_ANSWERS })
      const demo = demoOf(plain(given) ? given.demo : undefined)
      const release = await (deps.locks ?? localLocks).take(busyKey(id), BUSY_SECONDS)
      if (!release) return json(res, 409, looked)
      try {
        const steps = await stepsOf(fresh, demo, deps.bank?.(fresh, demo), now)
        // Saved into the request as it is now (the screen may have saved meanwhile), never over it.
        const done = await update<{ status: number; body: Record<string, unknown> }>(deps.store, id, (latest) => {
          if (!latest) return { stop: { status: 404, body: { error: 'Not found' } } }
          if (!notStarted(asRequest(latest))) return { stop: { status: 409, body: { ...looked, caseFile: asRequest(latest).caseFile } } }
          return {
            write: { ...latest, caseFile: steps[steps.length - 1] },
            entry: { at: now(), requestId: id, branch: latest.branch, actor: who, ...(access.kiosk ? { kiosk: true } : {}), action: 'changed', fields: ['caseFile'] },
            done: () => ({ status: 200, body: { steps } }),
          }
        })
        return json(res, done.status, done.body)
      } finally {
        await release()
      }
    }

    // ── One-tap links ──
    if (token) {
      const note = readLink(deps.linkKey, decodeURIComponent(token), now())
      const r = note && (await own(note.id))
      const c = r?.caseFile
      const matches = !!note && !!c?.action && c.action.kind === note.kind && amountOf(c) === note.amount
      const refused = () => json(res, 200, method === 'GET' ? { refusal: 'link-not-valid' } : { ok: false, refusal: 'link-not-valid' })
      if (method === 'GET') {
        if (!note || !r || !c || !matches || (await deps.usedLinks.used(note.nonce))) return refused()
        return json(res, 200, { requestId: r.id, ...(c.ticket ? { ticket: c.ticket } : {}), customer: firstName(r), branch: r.branch, caseFile: c, expiresIn: Math.max(0, Math.round((note.exp - now()) / 1000)) })
      }
      if (method !== 'POST') return json(res, 405, { error: 'GET or POST only' })
      const given = await readJson(req)
      const decision = plain(given) ? given.decision : undefined
      if (decision !== 'approve' && decision !== 'decline') return json(res, 400, { error: 'decision must be approve or decline' })
      if (!note || !r || !matches || (await deps.usedLinks.used(note.nonce))) return refused()
      const nonce = note.nonce
      return json(res, 200, await decide(deps, r, decision, decider, 'link', { claim: () => deps.usedLinks.claim(nonce), release: () => deps.usedLinks.release(nonce) }))
    }

    const id = decodeURIComponent(rawId)
    const r = await own(id)
    if (!r) return json(res, 404, { error: 'Not found' })

    // ── The case as it is now ──
    if (!act) {
      if (method !== 'GET') return json(res, 405, { error: 'GET only' })
      return json(res, 200, { ...(r.caseFile ? { caseFile: r.caseFile } : {}), audit: r.audit ?? [] })
    }
    if (method !== 'POST') return json(res, 405, { error: 'POST only' })
    if (!r.caseFile) return json(res, 404, { error: 'No case for this request' })

    // ── A one-tap link for it ──
    if (act === 'link') {
      const c = r.caseFile
      if (c.state !== 'approval' || !c.action) return json(res, 409, { error: 'This case isn’t waiting for approval' })
      const { token: made, note } = signLink(deps.linkKey, { id: r.id, kind: c.action.kind, amount: amountOf(c) }, now())
      return json(res, 200, { url: `/approve/${made}`, expiresAt: note.exp })
    }

    // ── Approve or decline, from the console ──
    const given = await readJson(req)
    if (deps.accounts && demoSent(given)) return json(res, 400, { error: NO_DEMO_ANSWERS })
    const demo = demoOf(plain(given) ? given.demo : undefined)
    return json(res, 200, await decide(deps, r, act as 'approve' | 'decline', decider, 'console', { demo }))
  } catch (e) {
    if (e instanceof BadInput) return json(res, e.status, { error: e.message })
    // The storage couldn't be reached: say so, so the screen can try again.
    console.error(`[cases] unavailable: ${e instanceof Error ? e.message : String(e)}`)
    return json(res, 503, { error: 'Casework is unavailable right now' })
  }
}
