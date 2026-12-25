// A staff member's session: a small signed note in an httpOnly cookie, so the server keeps no
// session table and every copy of the Vercel Function can check it.
//
//   assisa_staff=<note>.<signature>    note = who, when signed in, when last active (base64url JSON)
//                                       signature = HMAC-SHA256 of the note with STAFF_SESSION_SECRET
//
// The browser can't read it (HttpOnly), it travels only over HTTPS (Secure, except on localhost), and
// not with requests from other sites (SameSite=Lax). A changed note fails its signature. It ends
// after IDLE_MS without activity (the console's own inactivity timeout) and after MAX_SESSION_MS
// however active. Rotating the secret ends every session; STAFF_SESSION_SECRET_PREVIOUS keeps the
// old one valid while sessions move across (see the README).

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { IDLE_MS, MAX_SESSION_MS } from '../src/features/staff/access.ts'

export const SESSION_COOKIE = 'assisa_staff'

/** A secret shorter than this is refused (fail closed): `openssl rand -base64 48` gives 64. */
export const MIN_SECRET = 32

export type SessionNote = {
  /** This session's own id, so signing out can end it on every copy of the server. */
  sid: string
  /** The account's email. */
  e: string
  /** A fingerprint of the account's password hash: a new password ends older sessions. */
  pw: string
  /** Signed in at (ms). */
  iat: number
  /** Last active at (ms). */
  seen: number
  /** The branch kiosk's tablet: a limited session. It can only work on the form it is filling in,
   *  never read the branch's requests, approve, or use the staff pages (staffAuth.ts, requests.ts).
   *  Part of the signed note, so the tablet can't drop it; only a new sign-in with the password
   *  gives a full session. */
  k?: true
  /** The kiosk's tablet has a private headset in use. Set only at a kiosk sign-in with the staff
   *  password. Part of the signed note, so the tablet can't add it. */
  h?: true
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url')
const mac = (body: string, secret: string) => createHmac('sha256', secret).update(body).digest()

/** A short fingerprint of a password hash (not reversible, and not the hash). */
export const passwordFingerprint = (hash: string) => createHash('sha256').update(hash).digest('base64url').slice(0, 12)

export function newSession(email: string, passwordHash: string, now = Date.now(), kiosk = false, headset = false): SessionNote {
  return {
    sid: randomBytes(16).toString('base64url'),
    e: email,
    pw: passwordFingerprint(passwordHash),
    iat: now,
    seen: now,
    ...(kiosk ? { k: true as const } : {}),
    ...(kiosk && headset ? { h: true as const } : {}),
  }
}

/** What a kiosk session's requests are marked with: its own session, without giving the session's id away. */
export const kioskKeyOf = (note: SessionNote) => createHash('sha256').update(`kiosk:${note.sid}`).digest('base64url').slice(0, 22)

/** The cookie's value: the note and its signature. */
export function signSession(note: SessionNote, secret: string): string {
  const body = b64(JSON.stringify(note))
  return `${body}.${b64(mac(body, secret))}`
}

export type SessionCheck = { ok: true; note: SessionNote } | { ok: false; reason: 'missing' | 'tampered' | 'idle' | 'expired' }

/** Is this cookie value genuine (signed with one of `secrets`) and still in time? */
export function readSession(token: string | undefined, secrets: string[], now = Date.now()): SessionCheck {
  if (!token) return { ok: false, reason: 'missing' }
  const [body, signature, extra] = token.split('.')
  if (!body || !signature || extra !== undefined) return { ok: false, reason: 'tampered' }
  const given = Buffer.from(signature, 'base64url')
  const genuine = secrets.some((s) => {
    const expected = mac(body, s)
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
  if (!genuine) return { ok: false, reason: 'tampered' }
  let note: SessionNote
  try {
    note = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionNote
  } catch {
    return { ok: false, reason: 'tampered' }
  }
  if (typeof note.e !== 'string' || typeof note.sid !== 'string' || !Number.isFinite(note.iat) || !Number.isFinite(note.seen)) return { ok: false, reason: 'tampered' }
  if (note.k !== undefined && note.k !== true) return { ok: false, reason: 'tampered' }
  if (note.h !== undefined && (note.h !== true || note.k !== true)) return { ok: false, reason: 'tampered' }
  if (now - note.iat > MAX_SESSION_MS || note.iat > now + 60_000) return { ok: false, reason: 'expired' }
  if (now - note.seen > IDLE_MS) return { ok: false, reason: 'idle' }
  return { ok: true, note }
}

/** The same session, active now (sent back on activity so the idle clock restarts). */
export const touched = (note: SessionNote, now = Date.now()): SessionNote => ({ ...note, seen: now })

/** Seconds the cookie should last: until the idle timeout, and never past the session's end. */
export const cookieSeconds = (note: SessionNote, now = Date.now()) =>
  Math.max(0, Math.floor(Math.min(IDLE_MS, note.iat + MAX_SESSION_MS - now) / 1000))

/** localhost and 127.0.0.1 are plain http in development, where a Secure cookie wouldn't be kept. */
export function isLocalHost(req: IncomingMessage) {
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase()
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0]
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]'
}

const attributes = (req: IncomingMessage, seconds: number) =>
  ['Path=/', 'HttpOnly', 'SameSite=Lax', ...(isLocalHost(req) ? [] : ['Secure']), `Max-Age=${seconds}`].join('; ')

export const sessionCookie = (req: IncomingMessage, value: string, seconds: number) => `${SESSION_COOKIE}=${value}; ${attributes(req, seconds)}`

export const clearedCookie = (req: IncomingMessage) => `${SESSION_COOKIE}=; ${attributes(req, 0)}`

/** The session cookie's value in this request, if any. */
export function sessionToken(req: IncomingMessage): string | undefined {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=')
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim() || undefined
  }
  return undefined
}
