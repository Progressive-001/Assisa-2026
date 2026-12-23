// Staff sign-in for a pilot: the bank's staff sign in with their work email and a password; the
// staff console's paid services (understanding, voice, listening) then need that session.
//
//   POST /api/staff/sign-in   { email, password } → { staff, idleMs } and the session cookie
//   POST /api/staff/sign-out  → ends the session (on every copy of the server) and clears the cookie
//   GET  /api/staff/me        → who is signed in (and restarts the idle clock), or 401; and the most
//                               a staff member may approve (approvalLimit), for the screens
//
// Signing in counts as being on duty today (staffDuty.ts), except on the branch kiosk's tablet.
//
// The kiosk's tablet ({ kiosk: true } at sign-in) gets a limited session: it can start a form, save
// and look into the form it is filling in, and nothing else. It can't list or open the branch's
// requests, approve or decline, publish forms or use any staff page; the server refuses each of
// those for a kiosk session (requests.ts, cases.ts, forms.ts, staffDuty.ts). "Who am I" says so
// (`kiosk: true`), and keeping the session alive never widens it. A kiosk sign-in may also say a
// private headset is in use ({ kiosk: true, headset: true }); "who am I" then says `headset: true`.
// It is part of the signed session, and never set for a console sign-in.
//
// Settings (Vercel's Environment Variables, or .env.local on a laptop):
//   STAFF_ACCOUNTS          the accounts (see staffAccounts.ts; `npm run staff:add` writes it)
//   ALLOWED_STAFF_DOMAINS   the bank's email domains, e.g. examplebank.com
//   STAFF_SESSION_SECRET    signs the session cookie (32+ characters; see staffSession.ts)
//   STAFF_SESSION_SECRET_PREVIOUS  optional: the old secret, while rotating it
//
// Without STAFF_ACCOUNTS (a laptop, the current demo deployment) none of this is used: the console
// keeps its demo sign-in, behind STAFF_PASSCODE when that is set. With STAFF_ACCOUNTS but no valid
// secret or domains, nobody can sign in (it fails closed) and the log says what is missing.
//
// Every refusal says the same thing ("That email and password don't match"), whether the email is
// unknown, outside the bank's domains or the password is wrong, and takes about as long. Failed tries
// are counted per email and address (5 per 15 minutes) and per address (30), in the shared counters.
//
// When the shared counters can't be reached, this fails CLOSED (counters.ts: readSure, addSure): nobody
// is let in on a count that can't be checked ("Please try again shortly"), and a session is not taken
// for a live one when whether it was signed out can't be checked. That is NOT the same as "signed out":
// the check throws SessionCheckUnavailable, and the server answers 503 "can't check right now" (never
// 401), so a screen keeps what it has and asks again. Signing out always clears the cookie, whatever the
// counters do; if the sign-out can't be recorded for every copy of the server (after a few quick tries),
// the answer says so honestly.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { IDLE_MS, MAX_SESSION_MS } from '../src/features/staff/access.ts'
import type { Counters } from './counters.ts'
import { visitorKey } from './guestLimits.ts'
import { json, readBody, visitorOf } from './http.ts'
import { decoyHash, domainAllowed, MAX_PASSWORD, normalEmail, parseAccounts, parseDomains, publicOf, verifyPassword, type StaffAccount } from './staffAccounts.ts'
import { clearedCookie, cookieSeconds, MIN_SECRET, newSession, passwordFingerprint, readSession, sessionCookie, sessionToken, signSession, touched, type SessionNote } from './staffSession.ts'

export type StaffAuth = {
  accounts: StaffAccount[]
  domains: string[]
  /** The current secret first, then the previous one while rotating. */
  secrets: string[]
  /** Everyone can sign in: accounts, domains and a secret are all there. */
  ready: boolean
  /** What is missing or wrong in the settings, for the server's log. */
  problems: string[]
}

/** Staff accounts from the settings, or undefined when STAFF_ACCOUNTS isn't set (demo sign-in). */
export function staffAuthFromEnv(env: Record<string, string | undefined>, warn = (m: string) => console.warn(m)): StaffAuth | undefined {
  if (!env.STAFF_ACCOUNTS?.trim()) return undefined
  const domains = parseDomains(env.ALLOWED_STAFF_DOMAINS)
  const { accounts, problems } = parseAccounts(env.STAFF_ACCOUNTS, domains)
  const secret = env.STAFF_SESSION_SECRET ?? ''
  const previous = env.STAFF_SESSION_SECRET_PREVIOUS ?? ''
  if (!domains.length) problems.push('ALLOWED_STAFF_DOMAINS is not set: nobody can sign in')
  if (secret.length < MIN_SECRET) problems.push(`STAFF_SESSION_SECRET is missing or shorter than ${MIN_SECRET} characters: nobody can sign in`)
  if (!accounts.length) problems.push('STAFF_ACCOUNTS has no usable accounts: nobody can sign in')
  const ready = domains.length > 0 && secret.length >= MIN_SECRET && accounts.length > 0
  for (const p of problems) warn(`[staff] ${p}`)
  return { accounts, domains, secrets: [secret, ...(previous.length >= MIN_SECRET ? [previous] : [])], ready, problems }
}

export const MISMATCH = 'That email and password don’t match. Please check them and try again.'
export const TOO_MANY = 'Too many tries. Please wait 15 minutes, then try again.'
/** Said when the lockout count can't be checked: nobody is let in on a guess. */
export const TRY_SHORTLY = 'Sign-in is paused for a moment. Please try again shortly.'
const NOT_READY = 'Staff sign-in isn’t ready on this server yet. Please tell the Assisa team.'

const FAIL_WINDOW = 15 * 60 // seconds
export const MAX_FAILS = 5 // per email and address
export const MAX_FAILS_ADDRESS = 30 // per address, across emails

const failKeys = (email: string, visitor: string) => [`assisa:staff:fail:${visitorKey(`${email}|${visitor}`)}`, `assisa:staff:fail-ip:${visitorKey(visitor)}`]
const endedKey = (sid: string) => `assisa:staff:ended:${sid}`

/** Said (with a 503) when whether a session was signed out can't be checked: not "signed out", only "not now". */
export const CANT_CHECK = 'Assisa can’t check your sign-in right now. Please wait a moment.'
/** Said when a sign-out could not be recorded on every copy of the server. */
/** Said when a sign-out could not be recorded for the other devices. (The cookie here is already cleared.) */
export const SIGN_OUT_PARTLY = 'You are signed out on this device. We could not confirm the sign-out on other devices just now. If this device was shared, change the passcode or tell your manager.'
/** The marker in a 503 body that says only "the session could not be checked right now" (a temporary error). */
export const SESSION_CHECK_CODE = 'session-check-unavailable'

/** The shared store could not be read, so whether this session was signed out is not known. */
export class SessionCheckUnavailable extends Error {
  constructor() {
    super(CANT_CHECK)
    this.name = 'SessionCheckUnavailable'
  }
}

/** The signed-in staff member behind this request, or undefined (no cookie, tampered, timed out,
 *  signed out, or the account was removed or its password changed). THROWS SessionCheckUnavailable when
 *  the rest is fine but whether it was signed out can't be read: the caller says 503, never 401. */
export async function staffOf(auth: StaffAuth, counters: Counters, req: IncomingMessage, now = Date.now()): Promise<{ account: StaffAccount; note: SessionNote } | undefined> {
  if (!auth.ready) return undefined
  const check = readSession(sessionToken(req), auth.secrets, now)
  if (!check.ok) return undefined
  const account = auth.accounts.find((a) => a.email === check.note.e)
  if (!account || passwordFingerprint(account.password) !== check.note.pw) return undefined
  // Signed out? If that can't be checked, the session isn't trusted for now (a signed-out one must never
  // come back to life), and nobody is told they are signed out either.
  const ended = await counters.readSure([endedKey(check.note.sid)]).then(
    ([n]) => n,
    (e: unknown) => {
      console.warn(`[staff] couldn’t check whether a session was signed out, so it is not accepted for now: ${e instanceof Error ? e.message : String(e)}`)
      throw new SessionCheckUnavailable()
    },
  )
  return ended ? undefined : { account, note: check.note }
}

/** A POST from a page on another site: refused (on top of SameSite=Lax). */
function crossSite(req: IncomingMessage) {
  const origin = req.headers.origin
  if (!origin) return false
  try {
    return new URL(origin).host !== String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim()
  } catch {
    return true
  }
}

const noStore = (res: ServerResponse) => res.setHeader('Cache-Control', 'no-store')

/** Pauses between the tries at recording a sign-out (a blip in the shared store is usually over in a moment). */
export const SIGN_OUT_RETRY_MS = [120, 300, 600]
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Records that this session is over, on every copy of the server. Tried a few times; true when it held. */
async function recordSignOut(counters: Counters, sid: string): Promise<boolean> {
  const ttl = Math.ceil(MAX_SESSION_MS / 1000)
  for (let attempt = 0; ; attempt += 1) {
    try {
      await counters.addSure(endedKey(sid), ttl)
      return true
    } catch (e) {
      if (attempt >= SIGN_OUT_RETRY_MS.length) {
        console.warn(`[staff] sign-out couldn't be shared with the other copies of the server: ${e instanceof Error ? e.message : String(e)}`)
        return false
      }
      await pause(SIGN_OUT_RETRY_MS[attempt])
    }
  }
}

/** Told of each sign-in (not the kiosk's): the staff member is on duty today (staffDuty.ts). */
export type OnSignIn = (account: StaffAccount) => Promise<void>

async function signIn(auth: StaffAuth, counters: Counters, req: IncomingMessage, res: ServerResponse, onSignIn?: OnSignIn) {
  if (!auth.ready) return json(res, 503, { error: NOT_READY })
  if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) return json(res, 415, { error: 'Send JSON' })
  let input: { email?: unknown; password?: unknown; kiosk?: unknown; headset?: unknown }
  try {
    input = JSON.parse((await readBody(req, 4096)).toString('utf8') || '{}')
  } catch {
    return json(res, 400, { error: 'Please enter your email and password.' })
  }
  const email = typeof input.email === 'string' ? normalEmail(input.email) : ''
  const password = typeof input.password === 'string' ? input.password : ''
  if (!email || !password) return json(res, 400, { error: 'Please enter your email and password.' })

  const visitor = visitorOf(req)
  const keys = failKeys(email, visitor)
  // The tries so far, from the shared counters: if they can't be read, nobody is let in (a lockout that can't be checked is no lockout).
  const tries = await counters.readSure(keys).catch((e: unknown) => {
    console.warn(`[staff] sign-in paused, the try counts can't be read: ${e instanceof Error ? e.message : String(e)}`)
    return undefined
  })
  if (!tries) {
    res.setHeader('Retry-After', '30')
    return json(res, 503, { error: TRY_SHORTLY })
  }
  const [mine, address] = tries
  if (mine >= MAX_FAILS || address >= MAX_FAILS_ADDRESS) {
    console.info('[staff] sign-in paused: too many tries')
    res.setHeader('Retry-After', String(FAIL_WINDOW))
    return json(res, 429, { error: TOO_MANY })
  }
  // The same work whether or not the account exists, so the answer and its timing give nothing away.
  const account = domainAllowed(email, auth.domains) ? auth.accounts.find((a) => a.email === email) : undefined
  const matches = await verifyPassword(password.slice(0, MAX_PASSWORD + 1), account?.password ?? (await decoyHash()))
  if (!account || !matches) {
    // Counted for every copy of the server. If it can't be, this try is refused all the same, and the next
    // one finds the counters unreachable and is paused (above).
    await Promise.all(keys.map((k) => counters.addSure(k, FAIL_WINDOW))).catch((e: unknown) => console.warn(`[staff] a failed try couldn't be counted: ${e instanceof Error ? e.message : String(e)}`))
    console.info('[staff] sign-in refused')
    return json(res, 401, { error: MISMATCH })
  }
  // Signing in on the kiosk's tablet isn't being at the desk, and gives a limited session.
  const kiosk = input.kiosk === true
  // A headset only counts on the kiosk's tablet, and only when the sign-in says exactly `true`.
  const headset = kiosk && input.headset === true
  if (!kiosk) await onSignIn?.(account).catch(() => console.warn('[staff] couldn’t note who is on duty'))
  const note = newSession(account.email, account.password, Date.now(), kiosk, headset)
  res.setHeader('Set-Cookie', sessionCookie(req, signSession(note, auth.secrets[0]), cookieSeconds(note)))
  console.info(`[staff] signed in (${kiosk ? (headset ? 'kiosk, headset' : 'kiosk') : account.role})`)
  return json(res, 200, { staff: publicOf(account), idleMs: IDLE_MS, ...(kiosk ? { kiosk: true } : {}), ...(headset ? { headset: true } : {}) })
}

/** Handles /api/staff/sign-in, /sign-out and /me. False: not one of these (or demo sign-in).
 *  `approvalLimit`: the most a staff member may approve, told to the screens with "who am I". */
export function handleStaffAuth(auth: StaffAuth | undefined, counters: Counters, url: string, req: IncomingMessage, res: ServerResponse, onSignIn?: OnSignIn, approvalLimit?: number): Promise<void> | false {
  if (url !== '/api/staff/sign-in' && url !== '/api/staff/sign-out' && url !== '/api/staff/me') return false
  return (async () => {
    noStore(res)
    if (url === '/api/staff/me') {
      if (req.method !== 'GET') return json(res, 405, { error: 'GET only' })
      if (!auth) return json(res, 200, { mode: 'demo', approvalLimit })
      const who = await staffOf(auth, counters, req).catch((e: unknown) => {
        if (e instanceof SessionCheckUnavailable) return null
        throw e
      })
      // Can't tell right now: the screen keeps its session and asks again (never "signed out").
      if (who === null) {
        res.setHeader('Retry-After', '5')
        return json(res, 503, { mode: 'accounts', ready: auth.ready, unavailable: true, error: CANT_CHECK, approvalLimit })
      }
      if (!who) return json(res, 401, { mode: 'accounts', ready: auth.ready, signedIn: false, approvalLimit })
      // Activity: the idle clock starts again.
      const note = touched(who.note)
      res.setHeader('Set-Cookie', sessionCookie(req, signSession(note, auth.secrets[0]), cookieSeconds(note)))
      return json(res, 200, { mode: 'accounts', ready: true, signedIn: true, staff: publicOf(who.account), idleMs: IDLE_MS, approvalLimit, ...(who.note.k ? { kiosk: true } : {}), ...(who.note.k && who.note.h ? { headset: true } : {}) })
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
    if (crossSite(req)) return json(res, 403, { error: 'Not allowed' })
    if (!auth) return json(res, 404, { error: 'Staff accounts are not set up on this server.' })
    if (url === '/api/staff/sign-in') return signIn(auth, counters, req, res, onSignIn)
    // Signing out ends this session everywhere (it's remembered until it would have run out anyway), and
    // always clears the cookie, even when the counters can't be reached: this browser is signed out
    // whatever happens. The mark is tried a few times; if it still can't be recorded, the answer says so
    // (a copy of the cookie on another device could still work, so the message tells the person to change the
    // passcode or tell their manager: signing out here again would record nothing).
    let everywhere = true
    try {
      const note = readSession(sessionToken(req), auth.secrets, Date.now())
      if (note.ok) everywhere = await recordSignOut(counters, note.note.sid)
    } catch (e) {
      console.warn(`[staff] sign-out: ${e instanceof Error ? e.message : String(e)}`)
    }
    res.setHeader('Set-Cookie', clearedCookie(req))
    return json(res, 200, everywhere ? { ok: true } : { ok: true, everywhere: false, message: SIGN_OUT_PARTLY })
  })()
}
