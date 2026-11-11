import type { AssistedRequest, AuditEvent, CaseCheck, CaseFile, FieldValue, Status } from '../types.ts'

// Synthetic example requests, so the console isn't empty on a laptop with no storage connected
// (server/requestStore.ts starts with them). Names and numbers are invented; each is marked `example`
// and every name says "(synthetic)". Today: a day of complaints Assisa looked into at two branches,
// spread over the last eight hours, shaped like the case files features/resolve/investigate.ts makes.
// Yesterday: a few older forms, without a case.
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

// ── Words, as investigate.ts writes them ──
const naira = (n: number) => `₦${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`
const pad = (n: number) => String(n).padStart(2, '0')
const midnight = (ms: number) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
const isoDay = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const clock = (ms: number) => {
  const d = new Date(ms)
  return `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'am' : 'pm'}`
}
const when = (ms: number, now: number) => {
  const days = Math.round((midnight(now) - midnight(ms)) / DAY)
  return days === 0 ? `today ${clock(ms)}` : days === 1 ? `yesterday ${clock(ms)}` : `${new Date(ms).toDateString().slice(0, 10)}, ${clock(ms)}`
}
/** Six steady digits from a word, for made-up references. */
const six = (s: string) => {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return String(h % 1_000_000).padStart(6, '0')
}
/** Long numbers cut to their last 4, as the audit trail keeps them. */
const mask = (s: string) => s.replace(/\d{8,}/g, (d) => `••••${d.slice(-4)}`)
/** "ADAEZE N.": the name on the bank's record, as the statement prints it. */
const onRecord = (name: string) => {
  const words = name.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/)
  return `${words[0]} ${words[words.length - 1][0]}.`.toUpperCase()
}

type Complaint = 'Transfer not received' | 'ATM debited, no cash' | 'Debited twice' | 'Unrecognised debit'
/** How the bank's systems answer, and so how the case ends. */
type Ending =
  | 'credited'
  | 'failed'
  | 'failed-refunded'
  | 'no-answer'
  | 'not-dispensed'
  | 'dispensed'
  | 'duplicate'
  | 'blocked'
  | 'not-found'
  /** Still being looked into: the check named in `running` is in progress. */
  | 'checking'

type CaseSeed = {
  id: string
  branch: string
  staff: string
  /** When Assisa started, in minutes before now (on an eight-hour day). */
  ago: number
  name: string
  type: Complaint
  amount: number
  /** The customer's account and card, by their last 4 digits. */
  acct: string
  card: string
  ending: Ending
  /** At the kiosk: the customer on their own; the desk checked their ID. */
  kiosk?: boolean
  assignedTo?: string
  /** Who it was sent to, and their bank; or the shop. */
  to?: string
  toBank?: string
  atm?: string
  /** How long before the complaint the transaction happened, in hours. */
  txnAgo?: number
  /** A refund Assisa prepared, approved by this staff member some minutes later. */
  approvedBy?: string
  approvedAfter?: number
  running?: CaseCheck['kind']
}

const IKOYI = 'Ikoyi Branch'
const YABA = 'Yaba Branch'

const CASES: CaseSeed[] = [
  // Ikoyi Branch: A. Johnson and K. Musa.
  { id: 'AR-2106', branch: IKOYI, staff: 'K. Musa', ago: 12, kiosk: true, assignedTo: 'K. Musa', name: 'Musa Abdullahi (synthetic)', type: 'ATM debited, no cash', amount: 40000, acct: '3365', card: '7742', atm: 'IKY-ATM-01', txnAgo: 3, ending: 'not-dispensed' },
  { id: 'AR-2101', branch: IKOYI, staff: 'A. Johnson', ago: 25, kiosk: true, assignedTo: 'A. Johnson', name: 'Adaeze Nwosu (synthetic)', type: 'Debited twice', amount: 18500, acct: '6789', card: '5512', to: 'SHOPRITE LEKKI', txnAgo: 18, ending: 'duplicate' },
  { id: 'AR-2107', branch: IKOYI, staff: 'K. Musa', ago: 38, name: 'Funmilayo Adeyemi (synthetic)', type: 'Debited twice', amount: 210000, acct: '1043', card: '6630', to: 'SLOT IKOYI', txnAgo: 26, ending: 'duplicate' },
  { id: 'AR-2113', branch: IKOYI, staff: 'A. Johnson', ago: 70, name: 'Halima Yusuf (synthetic)', type: 'Transfer not received', amount: 30000, acct: '5508', card: '9014', to: 'YUSUF A.', toBank: 'UBA', txnAgo: 5, ending: 'credited' },
  { id: 'AR-2114', branch: IKOYI, staff: 'A. Johnson', ago: 100, kiosk: true, name: 'Oluwaseun Afolabi (synthetic)', type: 'Debited twice', amount: 9800, acct: '2271', card: '4408', to: 'CHICKEN REPUBLIC VI', txnAgo: 21, ending: 'duplicate' },
  { id: 'AR-2102', branch: IKOYI, staff: 'K. Musa', ago: 140, name: 'Kehinde Oladipo (synthetic)', type: 'Transfer not received', amount: 250000, acct: '6120', card: '3317', to: 'ADEBAYO K.', toBank: 'GTBank', txnAgo: 22, ending: 'failed', approvedBy: 'A. Johnson', approvedAfter: 6 },
  { id: 'AR-2103', branch: IKOYI, staff: 'K. Musa', ago: 190, name: 'Chinedu Eze (synthetic)', type: 'Unrecognised debit', amount: 45000, acct: '7781', card: '3801', to: 'JUMIA PAY', txnAgo: 9, ending: 'blocked' },
  { id: 'AR-2108', branch: IKOYI, staff: 'A. Johnson', ago: 230, name: 'Emeka Obi (synthetic)', type: 'Transfer not received', amount: 480000, acct: '9902', card: '1185', to: 'NWANKWO AND SONS LTD', toBank: 'First Bank', txnAgo: 27, ending: 'failed', approvedBy: 'K. Musa', approvedAfter: 9 },
  { id: 'AR-2116', branch: IKOYI, staff: 'K. Musa', ago: 265, name: 'Ibrahim Musa (synthetic)', type: 'Transfer not received', amount: 65000, acct: '3054', card: '8870', to: 'OKORO T.', toBank: 'Access Bank', txnAgo: 30, ending: 'no-answer' },
  { id: 'AR-2104', branch: IKOYI, staff: 'A. Johnson', ago: 290, kiosk: true, name: 'Ifeoma Okafor (synthetic)', type: 'Transfer not received', amount: 12000, acct: '4826', card: '2203', to: 'OBI C.', toBank: 'Access Bank', txnAgo: 19, ending: 'credited' },
  { id: 'AR-2105', branch: IKOYI, staff: 'A. Johnson', ago: 330, name: 'Babatunde Ajayi (synthetic)', type: 'Transfer not received', amount: 75000, acct: '1657', card: '6091', to: 'BELLO R.', toBank: 'Zenith Bank', txnAgo: 23, ending: 'failed-refunded' },
  { id: 'AR-2111', branch: IKOYI, staff: 'K. Musa', ago: 380, name: 'Tunde Bakare (synthetic)', type: 'Debited twice', amount: 7200, acct: '8340', card: '7725', to: 'MED-PLUS PHARMACY', txnAgo: 16, ending: 'duplicate' },
  { id: 'AR-2109', branch: IKOYI, staff: 'K. Musa', ago: 410, kiosk: true, name: 'Aisha Bello (synthetic)', type: 'ATM debited, no cash', amount: 20000, acct: '2918', card: '4467', atm: 'VI-ATM-07', txnAgo: 15, ending: 'dispensed' },
  { id: 'AR-2112', branch: IKOYI, staff: 'A. Johnson', ago: 455, kiosk: true, name: 'Segun Adewale (synthetic)', type: 'Unrecognised debit', amount: 3500, acct: '6402', card: '5521', to: 'QUICKMART ONLINE', txnAgo: 11, ending: 'blocked' },
  // Yaba Branch: T. Bello (hidden from Ikoyi staff, to show branch scoping).
  { id: 'AR-2207', branch: YABA, staff: 'T. Bello', ago: 22, name: 'Rukayat Salami (synthetic)', type: 'ATM debited, no cash', amount: 30000, acct: '5129', card: '6614', atm: 'YAB-ATM-01', txnAgo: 4, ending: 'not-dispensed' },
  { id: 'AR-2202', branch: YABA, staff: 'T. Bello', ago: 64, kiosk: true, name: 'Grace Etim (synthetic)', type: 'Debited twice', amount: 15000, acct: '3381', card: '9920', to: 'SPAR YABA', txnAgo: 20, ending: 'duplicate' },
  { id: 'AR-2201', branch: YABA, staff: 'T. Bello', ago: 118, name: 'Femi Kolawole (synthetic)', type: 'Transfer not received', amount: 4000, acct: '6045', card: '1139', to: 'KOLAWOLE B.', toBank: 'Opay', txnAgo: 8, ending: 'credited' },
  { id: 'AR-2205', branch: YABA, staff: 'T. Bello', ago: 175, kiosk: true, name: 'Zainab Lawal (synthetic)', type: 'Unrecognised debit', amount: 22500, acct: '8452', card: '7194', to: 'BETKING ONLINE', txnAgo: 7, ending: 'blocked' },
  { id: 'AR-2204', branch: YABA, staff: 'T. Bello', ago: 240, name: 'Kunle Adebayo (synthetic)', type: 'Transfer not received', amount: 120000, acct: '2764', card: '3358', to: 'ADEBAYO T.', toBank: 'Wema Bank', txnAgo: 25, ending: 'failed', approvedBy: 'T. Bello', approvedAfter: 4 },
  { id: 'AR-2206', branch: YABA, staff: 'T. Bello', ago: 300, name: 'Obinna Nwachukwu (synthetic)', type: 'Transfer not received', amount: 60000, acct: '9173', card: '4081', to: 'NWACHUKWU C.', toBank: 'Union Bank', txnAgo: 28, ending: 'failed-refunded' },
  { id: 'AR-2208', branch: YABA, staff: 'T. Bello', ago: 350, kiosk: true, name: 'Damilola Ogun (synthetic)', type: 'Debited twice', amount: 4500, acct: '1590', card: '8803', to: 'BUKKA HUT YABA', txnAgo: 17, ending: 'duplicate' },
  { id: 'AR-2209', branch: YABA, staff: 'T. Bello', ago: 420, name: 'Uche Okeke (synthetic)', type: 'Unrecognised debit', amount: 95000, acct: '4736', card: '5267', to: 'PAYSTACK *GLOBALMART', txnAgo: 30, ending: 'not-found' },
]

/** The customer's story, as the complaint form holds it. */
const FORM: Record<Complaint, { txnType: string; channel: string; resolution: string; said: (s: CaseSeed) => string }> = {
  'Transfer not received': { txnType: 'Transfer', channel: 'Mobile app', resolution: 'Refund or reverse it', said: (s) => `I sent ${naira(s.amount)} to ${s.to} on ${s.toBank} but they never got it.` },
  'ATM debited, no cash': { txnType: 'ATM withdrawal', channel: 'ATM', resolution: 'Refund or reverse it', said: (s) => `The ATM debited me ${naira(s.amount)} but no cash came out.` },
  'Debited twice': { txnType: 'Card payment', channel: 'POS terminal', resolution: 'Refund or reverse it', said: (s) => `I paid ${naira(s.amount)} at ${s.to} once, but I was charged twice.` },
  'Unrecognised debit': { txnType: 'Card payment', channel: 'Internet banking', resolution: 'Block my card and investigate', said: (s) => `There is a ${naira(s.amount)} debit from ${s.to} that I didn’t make.` },
}

/** The checks Assisa makes, in order, and how the case ends: as investigate.ts would leave it. */
/** `pace`: milliseconds a step takes (about a second, as the bank's systems answer). */
function caseOf(s: CaseSeed, startedAt: number, now: number, pace = 900): CaseFile {
  const checks: CaseCheck[] = []
  let t = startedAt
  const step = (kind: CaseCheck['kind'], fact: string, state: CaseCheck['state'] = 'done') => {
    t += pace + (checks.length % 3) * 250
    checks.push({ kind, state, fact, at: t })
  }
  const txnAt = startedAt - (s.txnAgo ?? 6) * HOUR
  const txnId = `SBX-T${six(`txn:${s.id}`)}`
  const ticket = `CMP-SBX-${six(`ticket:${s.id}`)}`
  const ref = `RFD-SBX-${six(`refund:${s.id}`)}`
  const session = `000013${isoDay(txnAt).slice(2).replace(/-/g, '')}${pad(new Date(txnAt).getHours())}${pad(new Date(txnAt).getMinutes())}00${six(`session:${s.id}`)}${six(`s2:${s.id}`)}`
  const form = FORM[s.type]
  const txn: NonNullable<CaseFile['txn']> = { id: txnId, amount: s.amount, at: txnAt, channel: form.channel }
  if (s.to && s.type !== 'ATM debited, no cash') txn.to = s.to
  if (s.toBank) txn.toBank = s.toBank
  if (s.type === 'Transfer not received') txn.sessionId = session
  if (s.atm) txn.atm = s.atm
  const line =
    s.type === 'Transfer not received'
      ? `${naira(s.amount)} transfer to ${s.to} (${s.toBank})`
      : s.type === 'ATM debited, no cash'
        ? `${naira(s.amount)} ATM withdrawal at ${s.atm}`
        : `${naira(s.amount)} card payment at ${s.to}`
  const c: CaseFile = { state: 'checking', checks, startedAt }
  const set = (patch: Partial<CaseFile>) => Object.assign(c, patch)
  const running = (kind: CaseCheck['kind']) => {
    t += 900
    checks.push({ kind, state: 'checking', at: t })
    return c
  }

  // Every complaint: the account, then the debit on the statement.
  step('account', `Account ••••${s.acct} · ${onRecord(s.name)} · card ••••${s.card}`)
  if (s.running === 'statement') return running('statement')
  if (s.ending === 'not-found') {
    step('statement', `No ${naira(s.amount)} debit within a day of ${new Date(txnAt).toDateString().slice(0, 10)} on the statement`, 'problem')
    set({ outcome: 'not-found', state: 'staff', reason: `No ${naira(s.amount)} debit near that day: a staff member goes through the statement with the customer` })
  } else {
    step('statement', `${line}, ${when(txnAt, startedAt)}`)
    c.txn = txn
  }
  if (s.running) return running(s.running)

  const prepare = (kind: 'refund' | 'reverse-duplicate') => set({ outcome: 'refund-ready', state: 'approval', action: { kind, amount: s.amount, byAssisa: false }, due: t + 24 * HOUR })
  switch (s.ending) {
    case 'credited':
      step('network', `NIBSS: ${s.toBank} received it (response 00), session ${session}`)
      txn.network = 'credited'
      set({ outcome: 'went-through', state: 'done' })
      break
    case 'failed-refunded':
      step('network', `NIBSS: not credited (response 91); reversed to the account ${when(txnAt + 40 * MIN, startedAt)}`)
      txn.network = 'failed-refunded'
      set({ outcome: 'already-back', state: 'done' })
      break
    case 'failed':
      step('network', 'NIBSS: not credited (response 91), not reversed')
      txn.network = 'failed'
      prepare('refund')
      break
    case 'no-answer': {
      step('network', `NIBSS: no clear answer from ${s.toBank} (status 09)`, 'problem')
      txn.network = 'no-answer'
      const dispute = `DSP-SBX-${six(`dispute:${s.id}`)}`
      step('network', `Dispute raised with ${s.toBank} through NIBSS · ${dispute}`)
      set({ outcome: 'dispute-raised', state: 'done', action: { kind: 'dispute', amount: s.amount, byAssisa: true, ref: dispute, at: t }, due: t + 72 * HOUR })
      break
    }
    case 'not-dispensed':
      step('atm-log', `ATM ${s.atm} journal: no cash given out`)
      prepare('refund')
      break
    case 'dispensed':
      step('atm-log', `ATM ${s.atm} journal: cash given out`, 'problem')
      set({ outcome: 'with-staff', state: 'staff', reason: 'The ATM’s journal says it gave out the cash: a staff member reviews it with the customer (camera footage)' })
      break
    case 'duplicate': {
      step('duplicate', `Two ${naira(s.amount)} card payments to ${s.to}, ${2 + (s.amount % 3)} min apart; the shop settled one`)
      txn.id = `SBX-T${six(`twin:${s.id}`)}`
      txn.at = txnAt + 2 * MIN
      if (s.amount > 20_000) {
        prepare('reverse-duplicate')
        break
      }
      step('refund', `${naira(s.amount)} reversed to the account · ${ref}`)
      set({ outcome: 'refunded', state: 'done', action: { kind: 'reverse-duplicate', amount: s.amount, byAssisa: true, ref, at: t } })
      break
    }
    case 'blocked':
      step('card', `Card ••••${s.card} blocked: no more payments can go through on it`)
      set({ outcome: 'card-blocked', state: 'done', action: { kind: 'block-card', amount: s.amount, byAssisa: true, card: s.card, at: t }, due: t + 120 * HOUR })
      break
  }

  // Always: the complaint is logged, so the customer leaves with a reference.
  step('ticket', `Complaint logged · ${ticket}`)
  c.ticket = ticket
  if (c.state === 'done' || c.state === 'staff') c.doneAt = t

  // A refund she prepared, approved by a staff member a few minutes later.
  if (s.approvedBy && c.state === 'approval' && c.action) {
    const at = Math.min(now - MIN, t + (s.approvedAfter ?? 5) * MIN)
    c.checks = [...checks, { kind: 'refund', state: 'done', fact: `${naira(s.amount)} paid back to the account · approved by ${s.approvedBy} · ${ref}`, at }]
    set({ outcome: 'refunded', state: 'done', action: { ...c.action, approvedBy: s.approvedBy, ref, at }, doneAt: at })
  }
  return c
}

/** The audit trail's words for each finished check (features/case/caseOps.ts). */
function checkAction(c: CaseFile, i: number): string {
  const k = c.checks[i]
  const ok = k.state === 'done'
  if (k.kind === 'network' && c.checks.slice(0, i).some((x) => x.kind === 'network')) return 'Raised a dispute with the other bank'
  const words: Record<CaseCheck['kind'], [string, string]> = {
    account: ['Found the account', 'Account not found'],
    statement: ['Found the transaction', 'Transaction not found on the statement'],
    network: ['Payment network answered', 'No clear answer from the payment network'],
    'atm-log': ['Read the ATM journal', 'ATM journal: cash given out'],
    duplicate: ['Found the duplicate debit', 'No clear duplicate'],
    card: ['Blocked the card', 'Couldn’t block the card'],
    refund: [c.action?.approvedBy ? 'Paid the refund back' : 'Reversed the duplicate', 'The refund didn’t go through'],
    ticket: ['Opened a complaint ticket', 'Couldn’t open a complaint ticket'],
  }
  return words[k.kind][ok ? 0 : 1]
}

function caseRequest(s: CaseSeed, now: number, at: (ago: number) => number, pace?: number): AssistedRequest {
  const startedAt = at(s.ago)
  // The conversation before it: a few minutes with Assisa (at the kiosk, the customer on their own).
  const createdAt = startedAt - (4 + (s.amount % 4)) * MIN
  const c = caseOf(s, startedAt, now, pace)
  const form = FORM[s.type]
  const who = s.kiosk ? 'Customer' : s.staff
  const v = (value: string, source: FieldValue['source'] = 'customer'): FieldValue => ({ value, source, at: createdAt + 2 * MIN, by: who })
  const digits = `${six(`acct:${s.id}`)}${s.acct}`
  const audit: AuditEvent[] = [
    { at: createdAt, actor: s.kiosk ? 'Customer' : s.staff, action: s.kiosk ? 'Started at the kiosk' : 'Request started' },
    { at: startedAt - 2000, actor: 'Customer', action: 'Confirmed the read-back' },
    { at: startedAt, actor: 'Assisa', action: 'Started looking into the complaint', detail: 'In the bank’s systems (pretend bank in the demo)' },
  ]
  c.checks.forEach((k, i) => {
    if (k.state !== 'checking' && !(k.kind === 'refund' && c.action?.approvedBy)) audit.push({ at: k.at, actor: 'Assisa', action: checkAction(c, i), ...(k.fact ? { detail: mask(k.fact) } : {}) })
    if (k.kind === 'ticket') audit.push({ at: k.at, actor: 'Complaints system (pretend bank)', action: 'Acknowledged', detail: `Ticket ${c.ticket}` })
  })
  const prepared = c.action && !c.action.byAssisa
  if (prepared) audit.push({ at: c.checks.find((k) => k.kind === 'ticket')!.at, actor: 'Assisa', action: 'Prepared a refund for approval', detail: naira(s.amount) })
  if (c.state === 'staff') audit.push({ at: c.doneAt ?? startedAt, actor: 'Assisa', action: 'Handed to a staff member', ...(c.reason ? { detail: c.reason } : {}) })
  if (c.action?.approvedBy) audit.push({ at: c.action.at ?? startedAt, actor: c.action.approvedBy, action: 'Approved the refund', detail: `${naira(s.amount)} · ${c.action.ref} · in the console` })
  // At the kiosk, the desk checked the customer's ID once they came over.
  if (s.kiosk) audit.push({ at: startedAt + 2 * MIN, actor: s.assignedTo ?? s.staff, action: 'Identity check: verified', detail: 'The bank’s own check (pretend bank in the demo)' })
  const logged = !!c.ticket
  return {
    id: s.id,
    workflowId: 'txn-complaint',
    ...(s.kiosk ? { channel: 'kiosk' as const } : {}),
    ...(s.assignedTo ? { assignedTo: s.assignedTo } : {}),
    branch: s.branch,
    staffName: s.staff,
    createdAt,
    status: logged ? 'submitted' : 'draft',
    phase: 'confirmed',
    asking: null,
    chat: [],
    notice: { choice: s.kiosk ? 'text-touch' : 'voice-or-text', at: createdAt },
    identity: { state: 'verified', ref: `IDV-mock-${s.id.slice(3)}`, at: s.kiosk ? startedAt + 2 * MIN : createdAt + MIN, bankName: onRecord(s.name) },
    narrative: form.said(s),
    quarantined: 0,
    values: {
      customerName: v(s.name),
      complaintType: v(s.type, 'ai-inferred'),
      amount: v(String(s.amount)),
      txnDate: v(isoDay(c.txn?.at ?? startedAt - (s.txnAgo ?? 6) * HOUR)),
      txnType: v(form.txnType, 'ai-inferred'),
      channel: v(form.channel, 'ai-inferred'),
      resolution: v(form.resolution),
      description: v(form.said(s)),
      phone: v('0800 000 0000'),
      accountNumber: v(digits),
    },
    version: 4,
    confirmedVersion: 4,
    handoff: s.kiosk ? 'print' : 'sandbox',
    idempotencyKey: `seed-${s.id}`,
    ...(logged ? { reference: c.ticket, referenceSource: 'sandbox' as const } : {}),
    example: true,
    audit: audit.sort((a, b) => a.at - b.at),
    caseFile: c,
  }
}

// ── Yesterday: forms with no case, for the requests list ──
type FormSeed = {
  id: string
  branch: string
  staffName: string
  /** The hour of yesterday it was started. */
  hour: number
  status: Status
  type: string
  amount: string
  channel: string
  resolution: string
  name: string
  reference?: string
  reason?: string
  handoff?: 'sandbox' | 'print'
  daysBack?: number
}

const FORMS: FormSeed[] = [
  { id: 'AR-1041', branch: IKOYI, staffName: 'A. Johnson', hour: 16.5, status: 'pending', type: 'Transfer not received', amount: '30000', channel: 'Mobile app', resolution: 'Investigate and explain', name: 'Chidi Okonkwo (synthetic)' },
  { id: 'AR-1037', branch: IKOYI, staffName: 'K. Musa', hour: 14.2, status: 'printed', type: 'ATM debited, no cash', amount: '20000', channel: 'ATM', resolution: 'Refund or reverse it', name: 'Ngozi Eke (synthetic)', handoff: 'print' },
  { id: 'AR-1034', branch: IKOYI, staffName: 'A. Johnson', hour: 11.4, status: 'failed', type: 'Debited twice', amount: '7200', channel: 'POS terminal', resolution: 'Refund or reverse it', name: 'Tobi Bankole (synthetic)' },
  { id: 'AR-1031', branch: IKOYI, staffName: 'K. Musa', hour: 10, status: 'rejected', type: 'Unrecognised debit', amount: '95000', channel: 'Internet banking', resolution: 'Investigate and explain', name: 'Amaka Ibe (synthetic)', reason: 'Transaction date is outside the dispute window for this channel (sandbox rule).', daysBack: 70 },
  { id: 'AR-1040', branch: YABA, staffName: 'T. Bello', hour: 15, status: 'submitted', type: 'Transfer not received', amount: '4000', channel: 'Mobile app', resolution: 'Investigate and explain', name: 'Femi Kayode (synthetic)', reference: 'SBX-40196' },
]

function formRequest(s: FormSeed, now: number): AssistedRequest {
  const at = midnight(now) - DAY + s.hour * HOUR
  const v = (value: string, source: FieldValue['source'] = 'customer'): FieldValue => ({ value, source, at, by: s.staffName })
  const sent = s.status !== 'draft'
  return {
    id: s.id,
    workflowId: 'txn-complaint',
    branch: s.branch,
    staffName: s.staffName,
    createdAt: at,
    status: s.status,
    phase: sent ? 'confirmed' : 'greet',
    asking: null,
    chat: [],
    notice: { choice: 'voice-or-text', at },
    identity: { state: 'verified', ref: 'IDV-mock-' + s.id.slice(3), at },
    narrative: 'Synthetic example request.',
    quarantined: 0,
    values: {
      complaintType: v(s.type, 'ai-inferred'),
      amount: v(s.amount),
      txnDate: v(isoDay(at - (s.daysBack ?? 1) * DAY)),
      channel: v(s.channel, 'ai-inferred'),
      resolution: v(s.resolution),
      description: v('Synthetic example request.'),
      customerName: v(s.name, 'staff'),
      phone: v('0800 000 0000', 'staff'),
      accountNumber: v('0123456789', 'customer'),
    },
    version: 1,
    confirmedVersion: sent ? 1 : null,
    handoff: s.handoff ?? 'sandbox',
    idempotencyKey: `seed-${s.id}`,
    reference: s.reference,
    referenceSource: s.reference ? 'sandbox' : undefined,
    reason: s.reason,
    example: true,
    audit: [
      { at, actor: s.staffName, action: 'Request started' },
      { at: at + 60_000, actor: 'Customer', action: 'Confirmed the read-back' },
      { at: at + 90_000, actor: 'System', action: `Status: ${s.status}` },
    ],
  }
}

export function seedRequests(now = Date.now()): AssistedRequest[] {
  // The day: up to eight hours, from 8:00 when the branch opens (before 9:00, from midnight), so
  // every case stays today.
  const opened = now - midnight(now) > 9 * HOUR ? midnight(now) + 8 * HOUR : midnight(now)
  const room = Math.max(0, now - opened - 15 * MIN)
  const scale = Math.min(1, room / (8 * HOUR))
  const at = (ago: number) => now - ago * MIN * scale - 20_000
  return [...FORMS.map((s) => formRequest(s, now)), ...CASES.map((s) => caseRequest(s, now, at))]
}

// ── The demo's replay: an example run the dashboard plays, step by step, on a demo sign-in ──
const REPLAYS: Omit<CaseSeed, 'id' | 'branch' | 'staff' | 'ago'>[] = [
  { name: 'Bola Akinwale (synthetic)', type: 'Debited twice', amount: 12500, acct: '5084', card: '6127', to: 'SHOPRITE IKEJA', txnAgo: 3, ending: 'duplicate', kiosk: true },
  { name: 'Kemi Adeola (synthetic)', type: 'Transfer not received', amount: 85000, acct: '2209', card: '7731', to: 'ADEOLA F.', toBank: 'GTBank', txnAgo: 5, ending: 'credited' },
  { name: 'Yusuf Garba (synthetic)', type: 'Unrecognised debit', amount: 27000, acct: '6612', card: '4590', to: 'NETFLIX.COM', txnAgo: 8, ending: 'blocked', kiosk: true },
  { name: 'Ada Nnamdi (synthetic)', type: 'ATM debited, no cash', amount: 10000, acct: '1348', card: '2865', atm: 'IKY-ATM-02', txnAgo: 1, ending: 'not-dispensed' },
]

/** The n-th example run, starting at `startedAt`: a whole case file, a step about every 1.2 s. Never
 *  saved: the dashboard plays it in its own state (features/case/liveRuns.ts, replayAt). */
export function replayRun(n: number, startedAt: number, branch: string, staff: string): AssistedRequest {
  const s: CaseSeed = { ...REPLAYS[n % REPLAYS.length], id: `AR-RPL${n}`, branch, staff, ago: 0 }
  return { ...caseRequest(s, startedAt + HOUR, () => startedAt, 1200), idempotencyKey: `replay-${n}` }
}
