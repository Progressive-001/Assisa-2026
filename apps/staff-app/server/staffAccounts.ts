// Staff accounts for a pilot: email and password, for the bank's own email domains only. The bank's
// single sign-in (SSO or Active Directory, with its roles) replaces this later (PRD v1.2 §8, §11).
//
// Accounts are provisioned by the Assisa team, never self-registered. They live in one setting,
// STAFF_ACCOUNTS: a JSON list, one entry per person, which `npm run staff:add` writes for you:
//
//   [{ "email": "a.johnson@examplebank.com", "name": "A. Johnson", "branch": "Ikoyi Branch",
//      "role": "staff", "password": "scrypt$32768$8$1$<salt>$<hash>" }]
//
// The password is never kept, only its scrypt hash (Node's own crypto) with a salt of its own, so
// the same password gives a different hash for each person. ALLOWED_STAFF_DOMAINS (for example
// examplebank.com) lists the email domains that may sign in; an account outside them is ignored.

import { randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import { STAFF_ROLES, type StaffRole } from '../src/features/staff/access.ts'

export type StaffAccount = {
  email: string
  name: string
  branch: string
  role: StaffRole
  /** "scrypt$N$r$p$salt$hash" (salt and hash in base64). Never the password itself. */
  password: string
}

/** A person as the browser may see them: never the password hash. */
export type StaffPublic = Omit<StaffAccount, 'password'>

export const publicOf = ({ email, name, branch, role }: StaffAccount): StaffPublic => ({ email, name, branch, role })

// ── Passwords ──

// scrypt's cost: 2^15 × 8 needs 32 MB and about a tenth of a second, which slows guessing without
// slowing a person signing in. The settings are kept in each hash, so they can be raised later.
const COST = { N: 2 ** 15, r: 8, p: 1 }
const KEY_LENGTH = 32
const SALT_LENGTH = 16
/** Refuse settings in a stored hash that would take too much memory (a mistyped or hostile value). */
const MAX_N = 2 ** 17

export const MIN_PASSWORD = 12
export const MAX_PASSWORD = 256

const derive = (password: string, salt: Buffer, length: number, cost: { N: number; r: number; p: number }) =>
  new Promise<Buffer>((resolve, reject) => {
    const options: ScryptOptions = { ...cost, maxmem: 256 * cost.N * cost.r }
    scrypt(password.normalize('NFKC'), salt, length, options, (e, key) => (e ? reject(e) : resolve(key)))
  })

/** A new hash of `password`, with a fresh random salt. */
export async function hashPassword(password: string, salt: Buffer = randomBytes(SALT_LENGTH)): Promise<string> {
  const key = await derive(password, salt, KEY_LENGTH, COST)
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$')
}

type Parsed = { N: number; r: number; p: number; salt: Buffer; key: Buffer }

function parseHash(stored: string): Parsed | undefined {
  const [kind, n, r, p, salt, key] = stored.split('$')
  if (kind !== 'scrypt' || !salt || !key) return undefined
  const cost = { N: Number(n), r: Number(r), p: Number(p) }
  if (!Number.isInteger(cost.N) || cost.N < 2 ** 10 || cost.N > MAX_N || (cost.N & (cost.N - 1)) !== 0) return undefined
  if (!Number.isInteger(cost.r) || cost.r < 1 || cost.r > 16 || !Number.isInteger(cost.p) || cost.p < 1 || cost.p > 4) return undefined
  const parsed = { ...cost, salt: Buffer.from(salt, 'base64'), key: Buffer.from(key, 'base64') }
  return parsed.salt.length >= 8 && parsed.key.length >= 16 ? parsed : undefined
}

export const isPasswordHash = (stored: string) => !!parseHash(stored)

/** Does `password` match the stored hash? Compared in constant time. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseHash(stored)
  if (!parsed || password.length > MAX_PASSWORD) return false
  const key = await derive(password, parsed.salt, parsed.key.length, parsed)
  return timingSafeEqual(key, parsed.key)
}

/** Checked when nobody has that email, so a wrong email takes as long as a wrong password. */
let decoy: Promise<string> | undefined
export const decoyHash = () => (decoy ??= hashPassword(randomBytes(18).toString('base64')))

// ── Emails and domains ──

export const normalEmail = (email: string) => email.trim().toLowerCase()

const EMAIL = /^[^\s@]{1,64}@([a-z0-9-]+(\.[a-z0-9-]+)+)$/

/** The email's domain, or '' when it isn't an email address. */
export function domainOf(email: string) {
  const m = normalEmail(email).match(EMAIL)
  return m && email.length <= 254 ? m[1] : ''
}

/** "examplebank.com, staff.examplebank.com" → the domains, lower case. */
export const parseDomains = (value: string | undefined) =>
  (value ?? '')
    .split(/[\s,;]+/)
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean)

/** Only the bank's own domains (exactly; a lookalike such as examplebank.com.evil.io is not one). */
export function domainAllowed(email: string, domains: string[]) {
  const domain = domainOf(email)
  return !!domain && domains.includes(domain)
}

// ── The STAFF_ACCOUNTS setting ──

/** Problems found reading STAFF_ACCOUNTS, for the server's log (never a hash or a password). */
export type AccountProblem = string

/** The accounts in STAFF_ACCOUNTS. Entries that are incomplete, or outside the allowed domains, are
 *  left out and reported. The same email twice: the later entry wins. No `domains`: any domain
 *  (for the staff:add script reading its own file). */
export function parseAccounts(value: string | undefined, domains?: string[]): { accounts: StaffAccount[]; problems: AccountProblem[] } {
  const problems: AccountProblem[] = []
  if (!value?.trim()) return { accounts: [], problems }
  let list: unknown
  try {
    list = JSON.parse(value)
  } catch {
    return { accounts: [], problems: ['STAFF_ACCOUNTS is not valid JSON'] }
  }
  if (!Array.isArray(list)) return { accounts: [], problems: ['STAFF_ACCOUNTS must be a JSON list'] }
  const byEmail = new Map<string, StaffAccount>()
  list.forEach((entry, i) => {
    const e = (entry ?? {}) as Record<string, unknown>
    const text = (k: string) => (typeof e[k] === 'string' ? (e[k] as string).trim() : '')
    const account = { email: normalEmail(text('email')), name: text('name'), branch: text('branch'), role: text('role') as StaffRole, password: text('password') }
    const where = `STAFF_ACCOUNTS entry ${i + 1}`
    if (!domainOf(account.email)) return void problems.push(`${where}: no valid email`)
    if (!account.name || !account.branch) return void problems.push(`${where}: needs a name and a branch`)
    if (!STAFF_ROLES.includes(account.role)) return void problems.push(`${where}: role must be staff or manager`)
    if (!isPasswordHash(account.password)) return void problems.push(`${where}: password must be a hash from npm run staff:add`)
    if (domains && !domainAllowed(account.email, domains)) return void problems.push(`${where}: ${domainOf(account.email)} is not in ALLOWED_STAFF_DOMAINS`)
    byEmail.set(account.email, account)
  })
  return { accounts: [...byEmail.values()], problems }
}

/** The list without the account for `email`. */
export const removeAccount = (list: StaffAccount[], email: string) => list.filter((a) => normalEmail(a.email) !== normalEmail(email))

/** A strong password that is easy to read out or type: 4 groups of 5 letters and digits, with no
 *  look-alikes (no 0/O, 1/l/I). About 100 bits of randomness. */
export function generatePassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const group = () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
  return [group(), group(), group(), group()].join('-')
}

/** The list with `account` added, or replacing the entry with the same email. */
export function upsertAccount(list: StaffAccount[], account: StaffAccount): StaffAccount[] {
  const email = normalEmail(account.email)
  const rest = list.filter((a) => normalEmail(a.email) !== email)
  return [...rest, { ...account, email }]
}
