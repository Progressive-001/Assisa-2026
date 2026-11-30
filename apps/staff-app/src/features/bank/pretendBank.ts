// A pretend bank for the demo: made-up accounts, statements and answers from its systems, so Assisa
// can look into a complaint the way a representative does without any real bank. Nothing leaves the
// browser and nothing is real. It is deterministic: the same account number always gives the same
// name, card, statement and answers. Every reference it issues carries "SBX" (sandbox), so it can
// never be mistaken for a real bank reference.

import type { NetworkStatus } from '../../types.ts'
import type { DemoAnswer } from '../resolve/investigate.ts'
import { SCENARIOS } from '../guest/scenarios.ts'
import type { Account, BankSystem, Txn } from './bankSystem.ts'

/** What the customer told Assisa, from the confirmed form. The pretend bank puts that transaction on
 *  the statement, so the demo always finds it (except when the demo answer is "not found"). */
export type CaseStory = {
  complaintType?: string
  /** In naira. */
  amount?: number
  /** 'YYYY-MM-DD', the customer's local date. */
  date?: string
  txnType?: string
  channel?: string
  resolution?: string
  /** The session ID or reference the customer read out, if any. */
  txnRef?: string
}

export type PretendBankOptions = { story?: CaseStory; demo?: DemoAnswer; now?: () => number }

const MINUTE = 60_000
const HOUR = 60 * MINUTE

// ── Made-up but plausible names ───────────────────────────────────────────────────────────────────
const FIRST = ['TUNDE', 'NGOZI', 'CHIOMA', 'EMEKA', 'AISHA', 'IBRAHIM', 'FUNMILAYO', 'SEGUN', 'HALIMA', 'UCHE', 'BOLA', 'YETUNDE', 'OBINNA', 'ZAINAB', 'FEMI', 'AMAKA', 'KELECHI', 'HAUWA', 'TOBI', 'NKECHI']
const LAST = ['ADEYEMI', 'OKONKWO', 'BALOGUN', 'NWOSU', 'ABUBAKAR', 'OLAWALE', 'EZE', 'OKAFOR', 'ADELEKE', 'DANJUMA', 'OBI', 'AKANDE', 'IBEKWE', 'SULE', 'OYELARAN', 'NWACHUKWU']
const PEOPLE = ['ADEBAYO K.', 'OKORO C.', 'BELLO A.', 'NWANKWO E.', 'OLADIPO S.', 'YUSUF M.', 'IKE J.', 'ADEWALE T.']
// Every bank, shop and biller is invented, like "Sandbox Bank": never a real company's name
// (tests/bank/madeUpNames.test.ts fails on one).
const BANKS = ['Lagoon Bank', 'Harmattan Bank', 'Kolanut Bank', 'Dunes Bank', 'Ember Pay', 'Rainy Day MFB', 'Sandbox Bank']
const SHOPS = ['GOODLIFE MART LEKKI', 'MAMA TEE PROVISIONS IKEJA', 'OGBA FRESH STORES', 'BUKA NINE VI', 'SUNRISE FILLING STN YABA', 'CRISPY HOUSE AJAH', 'LEKKI PANTRY', 'IKOYI CORNER MART']
const WEB_SHOPS = ['WEB*QUICKCART NG', 'WEB*SANDBOXSHOP ONLINE', 'WEB*SHOPNOW NG']
const BILLS = ['SANDTEL AIRTIME', 'LAGOONTEL AIRTIME', 'HARMATTAN DATA', 'SANDBOX POWER PREPAID', 'STARVIEW TV SUBSCRIPTION', 'SANDBOX POWER POSTPAID']
const ATMS = ['IKJ-ATM-04', 'LEK-ATM-02', 'VI-ATM-07', 'YAB-ATM-01', 'ABJ-ATM-03', 'PHC-ATM-05', 'ENU-ATM-02']
const EMPLOYERS = ['SALARY - BRIGHTPATH LTD', 'SALARY - OKEKE FOODS LTD', 'SALARY - LAGOON LOGISTICS']

// ── Deterministic randomness: a hash of the account number seeds everything ──────────────────────
export function hashOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function prng(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Rng = () => number
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)]
const between = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1))
/** A round-ish naira amount, like real spending. */
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step)
const digitsOnly = (s: string) => s.replace(/\D/g, '')
const sixDigits = (s: string) => String(100000 + (hashOf(s) % 900000))
const idOf = (s: string) => `T${hashOf(s).toString(36).toUpperCase()}${hashOf(s + '#').toString(36).toUpperCase().slice(0, 3)}`

const localMidnight = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
const isoOf = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dateStart = (iso: string | undefined): number | undefined => {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : undefined
}

/** A NIBSS-style 30-digit session ID: the sending bank's code, the date and time, then a serial. */
function sessionIdFor(at: number, rng: Rng) {
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  const stamp = `${two(d.getFullYear() % 100)}${two(d.getMonth() + 1)}${two(d.getDate())}${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`
  let serial = ''
  for (let i = 0; i < 12; i++) serial += String(Math.floor(rng() * 10))
  return `999014${stamp}${serial}`
}

// ── What each account's systems will answer ───────────────────────────────────────────────────────
type Truth = {
  name: string
  card: string
  /** What NIBSS says about the customer's transfer. */
  network: NetworkStatus
  /** Whether the ATM's journal says the cash came out. */
  dispensed: boolean
  /** An unrecognised debit, when the customer didn't say how: by card (true) or an app transfer. */
  byCard: boolean
  /** A double debit: the shop collected one (a clear duplicate), both, or there's only one on the statement. */
  twice: 'one-settled' | 'both-settled' | 'single'
  /** Fixed details for the demo's own situations. */
  to?: string
  toBank?: string
  shop?: string
  atm?: string
  /** The demo's "money comot" debit is always a card payment on the web. */
  forced?: { type: string; channel: string; to: string }
}

// The public demo's made-up situations give fixed, interesting answers (features/guest/scenarios.ts).
const SCENARIO_TRUTH: Record<string, Partial<Truth>> = {
  // The transfer never reached the brother: NIBSS says it failed and nothing came back.
  transfer: { network: 'failed', to: 'OGUNDEYI T.', toBank: 'Lagoon Bank' },
  // Charged twice at the supermarket: the shop settled one, so Assisa reverses the other.
  twice: { twice: 'one-settled', shop: 'GOODLIFE MART POLO PARK ENUGU' },
  // The ATM's journal says no cash came out.
  atm: { dispensed: false, atm: 'KAD-ATM-02' },
  // "Money comot": a card payment on the web the customer didn't make, so the card gets blocked.
  unknown: { byCard: true, forced: { type: 'Card payment', channel: 'Internet banking', to: 'WEB*QUICKCART NG' } },
}

const SCENARIO_ACCOUNTS = new Map<string, string>(
  SCENARIOS.flatMap((s) => {
    const number = s.details.find((d) => d.label === 'Account')?.value
    return number ? [[digitsOnly(number), s.id] as [string, string]] : []
  }),
)

const nameFromScenario = (id: string) => {
  const name = SCENARIOS.find((s) => s.id === id)?.details.find((d) => d.label === 'Name')?.value
  return name?.toUpperCase()
}

function truthOf(accountNumber: string, demo: DemoAnswer | undefined): Truth {
  const rng = prng(hashOf(`truth:${accountNumber}`))
  const roll = { name: rng(), last: rng(), card: rng(), network: rng(), atm: rng(), card2: rng(), twice: rng() }
  const network: NetworkStatus = roll.network < 0.45 ? 'failed' : roll.network < 0.65 ? 'failed-refunded' : roll.network < 0.85 ? 'credited' : 'no-answer'
  const base: Truth = {
    name: `${FIRST[Math.floor(roll.name * FIRST.length)]} ${LAST[Math.floor(roll.last * LAST.length)]}`,
    card: String(1000 + Math.floor(roll.card * 9000)),
    network,
    dispensed: roll.atm < 0.25,
    byCard: roll.card2 < 0.7,
    twice: roll.twice < 0.8 ? 'one-settled' : roll.twice < 0.9 ? 'single' : 'both-settled',
  }
  const scenario = SCENARIO_ACCOUNTS.get(accountNumber)
  const truth: Truth = scenario
    ? { ...base, network: 'failed', dispensed: false, byCard: true, twice: 'one-settled', name: nameFromScenario(scenario) ?? base.name, ...SCENARIO_TRUTH[scenario] }
    : base
  // The staff member's demo choice overrides what the account holds.
  if (demo === 'credited' || demo === 'failed' || demo === 'failed-refunded' || demo === 'no-answer') truth.network = demo
  if (demo === 'atm-dispensed') truth.dispensed = true
  if (demo === 'atm-not-dispensed') truth.dispensed = false
  return truth
}

// ── The statement ─────────────────────────────────────────────────────────────────────────────────
const SPECIFIC_TYPES = ['Transfer', 'Card payment', 'ATM withdrawal', 'Bill or airtime payment']
const SPECIFIC_CHANNELS = ['Mobile app', 'Internet banking', 'USSD', 'ATM', 'POS terminal', 'Branch']
const DEFAULT_CHANNEL: Record<string, string> = { Transfer: 'Mobile app', 'Card payment': 'POS terminal', 'ATM withdrawal': 'ATM', 'Bill or airtime payment': 'Mobile app' }

const said = (value: string | undefined, allowed: string[]) => (value && allowed.includes(value) ? value : undefined)

/** The type and channel of the customer's transaction, as the bank's statement records it. */
function kindOf(story: CaseStory, truth: Truth): { type: string; channel: string } {
  const type = said(story.txnType, SPECIFIC_TYPES)
  const channel = said(story.channel, SPECIFIC_CHANNELS)
  switch (story.complaintType) {
    case 'Transfer not received':
      return { type: 'Transfer', channel: said(channel, ['Mobile app', 'Internet banking', 'USSD', 'Branch']) ?? 'Mobile app' }
    case 'ATM debited, no cash':
      return { type: 'ATM withdrawal', channel: 'ATM' }
    case 'Debited twice': {
      const t = said(type, ['Card payment', 'Transfer', 'Bill or airtime payment']) ?? 'Card payment'
      return { type: t, channel: channel ?? DEFAULT_CHANNEL[t] }
    }
    case 'Unrecognised debit': {
      if (truth.forced) return { type: truth.forced.type, channel: truth.forced.channel }
      const t = type ?? (truth.byCard ? 'Card payment' : 'Transfer')
      return { type: t, channel: channel ?? DEFAULT_CHANNEL[t] }
    }
    default: {
      const t = type ?? 'Transfer'
      return { type: t, channel: channel ?? DEFAULT_CHANNEL[t] }
    }
  }
}

/** The customer's transaction, planted on the statement so it looks like any other line. */
function plantedLines(accountNumber: string, story: CaseStory, truth: Truth, now: number, demo: DemoAnswer | undefined): Txn[] {
  if (demo === 'not-found' || !story.amount || story.amount <= 0) return []
  const day = dateStart(story.date) ?? localMidnight(now) - 24 * HOUR
  if (day > now) return []
  const seed = `${accountNumber}|${isoOf(day)}|${story.amount}`
  const rng = prng(hashOf(`plant:${seed}`))
  // A time of day between 7 am and 10 pm; today, always a little before now.
  let at = day + between(rng, 7, 21) * HOUR + between(rng, 0, 59) * MINUTE + between(rng, 0, 59) * 1000
  if (at > now - 5 * MINUTE) at = Math.max(day + MINUTE, now - between(rng, 10, 90) * MINUTE)
  const { type, channel } = kindOf(story, truth)
  const line: Txn = { id: idOf(`${seed}|p`), amount: story.amount, direction: 'debit', at, channel, type }
  if (type === 'Transfer') {
    line.to = truth.to ?? pick(rng, PEOPLE)
    line.toBank = truth.toBank ?? pick(rng, BANKS)
    const ref = story.txnRef ? digitsOnly(story.txnRef) : ''
    line.sessionId = ref.length === 30 ? ref : sessionIdFor(at, rng)
  } else if (type === 'ATM withdrawal') {
    line.atm = truth.atm ?? pick(rng, ATMS)
  } else if (type === 'Bill or airtime payment') {
    line.to = pick(rng, BILLS)
  } else {
    line.to = truth.forced?.to ?? truth.shop ?? (channel === 'Internet banking' ? pick(rng, WEB_SHOPS) : pick(rng, SHOPS))
  }
  const lines = [line]
  if (story.complaintType === 'Debited twice' && truth.twice !== 'single') {
    // The same payment again, 1–3 minutes later.
    const gap = between(rng, 60, 175) * 1000
    if (line.at + gap > now) line.at = now - gap - MINUTE
    lines.push({ ...line, id: idOf(`${seed}|d`), at: line.at + gap, sessionId: line.sessionId ? sessionIdFor(line.at + gap, rng) : undefined })
  }
  if (type === 'Transfer' && truth.network === 'failed-refunded') {
    // The bank's system gave it back on its own: a reversal credit, a little later.
    const back = Math.min(line.at + between(rng, 20, 360) * MINUTE, line.at + Math.max(MINUTE, Math.floor((now - line.at) / 2)))
    lines.push({ id: idOf(`${seed}|r`), amount: line.amount, direction: 'credit', at: back, channel, type: 'Reversal', to: `REVERSAL ${line.to}`, reverses: line.id })
  }
  return lines
}

/** About a month of ordinary banking: salary, airtime, shops, transfers in and out. */
function everydayLines(accountNumber: string, now: number, avoid: number | undefined): Txn[] {
  const lines: Txn[] = []
  const today = localMidnight(now)
  for (let back = 0; back <= 30; back++) {
    const d = new Date(today)
    d.setDate(d.getDate() - back)
    const day = d.getTime()
    const iso = isoOf(day)
    const rng = prng(hashOf(`day:${accountNumber}|${iso}`))
    const add = (n: number, line: Omit<Txn, 'id' | 'at'>) => {
      const at = day + between(rng, 7, 21) * HOUR + between(rng, 0, 59) * MINUTE + between(rng, 0, 59) * 1000
      // Never the customer's own amount, so only the planted line can match it.
      if (at > now || (avoid !== undefined && line.amount === avoid)) return
      lines.push({ ...line, id: idOf(`${accountNumber}|${iso}|${n}`), at })
    }
    if (d.getDate() === 25) add(9, { amount: roundTo(between(rng, 150_000, 650_000), 5_000), direction: 'credit', channel: 'Branch', type: 'Transfer', to: pick(rng, EMPLOYERS) })
    const count = Math.floor(rng() * rng() * 4)
    for (let n = 0; n < count; n++) {
      const kind = rng()
      if (kind < 0.3) {
        const bill = pick(rng, BILLS)
        add(n, { amount: roundTo(between(rng, 500, bill.includes('AIRTIME') || bill.includes('DATA') ? 5_000 : 25_000), 100), direction: 'debit', channel: rng() < 0.5 ? 'Mobile app' : 'USSD', type: 'Bill or airtime payment', to: bill })
      } else if (kind < 0.6) {
        add(n, { amount: roundTo(between(rng, 1_500, 40_000), 50), direction: 'debit', channel: 'POS terminal', type: 'Card payment', to: pick(rng, SHOPS) })
      } else if (kind < 0.85) {
        add(n, { amount: roundTo(between(rng, 2_000, 100_000), 500), direction: 'debit', channel: 'Mobile app', type: 'Transfer', to: pick(rng, PEOPLE), toBank: pick(rng, BANKS) })
      } else {
        add(n, { amount: roundTo(between(rng, 5_000, 80_000), 500), direction: 'credit', channel: 'Mobile app', type: 'Transfer', to: pick(rng, PEOPLE), toBank: pick(rng, BANKS) })
      }
    }
  }
  return lines
}

// ── Money paid back, shared by every pretend bank (like mockBank's ledger), so one key never pays twice
type Payment = { key: string; ref: string; txnId: string; amount: number; at: number }
const paid = new Map<string, Payment>()

/** Every refund the pretend bank has paid (for tests and the demo). */
export const pretendPayments = (): Payment[] => [...paid.values()]

export function createPretendBank(options: PretendBankOptions = {}): BankSystem {
  const now = options.now ?? Date.now
  const story = options.story ?? {}
  type Book = { truth: Truth; lines: Txn[] }
  const books = new Map<string, Book>()
  const blocked = new Set<string>()
  const sessions = new Map<string, NetworkStatus>()
  const atmLines = new Map<string, { dispensed: boolean; atm: string }>()
  const twins = new Map<string, Truth['twice']>()

  /** The account's books, made the first time they're looked at. */
  function bookOf(accountNumber: string): Book | null {
    const number = digitsOnly(accountNumber)
    if (number.length !== 10) return null
    const known = books.get(number)
    if (known) return known
    const truth = truthOf(number, options.demo)
    const at = now()
    const planted = plantedLines(number, story, truth, at, options.demo)
    for (const line of planted) {
      if (line.sessionId) sessions.set(line.sessionId, truth.network)
      if (line.atm) atmLines.set(line.id, { dispensed: truth.dispensed, atm: line.atm })
      if (line.direction === 'debit') twins.set(line.id, truth.twice)
    }
    const book = { truth, lines: [...everydayLines(number, at, story.amount), ...planted] }
    books.set(number, book)
    return book
  }

  return {
    async account(accountNumber): Promise<Account | null> {
      const book = bookOf(accountNumber)
      if (!book) return null
      const number = digitsOnly(accountNumber)
      return { last4: number.slice(-4), name: book.truth.name, card: { last4: book.truth.card, blocked: blocked.has(number) } }
    },

    async statement(accountNumber, from, to) {
      const book = bookOf(accountNumber)
      if (!book) return []
      return book.lines.filter((l) => l.at >= from && l.at <= to).sort((a, b) => b.at - a.at)
    },

    async network(sessionId) {
      const status: NetworkStatus = sessions.get(sessionId) ?? (['failed', 'credited', 'failed-refunded', 'no-answer'] as const)[hashOf(sessionId) % 4]
      const code = status === 'credited' ? '00' : status === 'no-answer' ? '09' : '91'
      return { status, code }
    },

    async atmJournal(txnId) {
      return atmLines.get(txnId) ?? { dispensed: hashOf(txnId) % 4 === 0, atm: ATMS[hashOf(txnId) % ATMS.length] }
    },

    async settled(txnIds) {
      // The shop collected the first payment; a clear duplicate is the one it never collected.
      const how = txnIds.map((id) => twins.get(id)).find(Boolean)
      return how === 'one-settled' ? txnIds.slice(0, 1) : txnIds
    },

    async blockCard(accountNumber) {
      const book = bookOf(accountNumber)
      if (!book) throw new Error('No such account')
      blocked.add(digitsOnly(accountNumber))
      return { last4: book.truth.card }
    },

    async refund(accountNumber, txnId, amount, key) {
      const seen = paid.get(key)
      if (seen) return { ref: seen.ref }
      const payment: Payment = { key, ref: `RFD-SBX-${sixDigits(key)}`, txnId, amount, at: now() }
      paid.set(key, payment)
      // The money shows on the statement as a credit against the line it pays back.
      bookOf(accountNumber)?.lines.push({ id: idOf(`refund|${key}`), amount, direction: 'credit', at: payment.at, channel: 'Branch', type: 'Refund', to: `REFUND ${payment.ref}`, reverses: txnId })
      return { ref: payment.ref }
    },

    async openTicket(requestId, summary) {
      void summary
      return { ticket: `CMP-SBX-${sixDigits(`ticket:${requestId}`)}` }
    },

    async raiseDispute(sessionId, key) {
      void sessionId
      return { ref: `DSP-SBX-${sixDigits(`dispute:${key}`)}` }
    },
  }
}
