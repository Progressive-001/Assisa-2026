// Shared types for the staff prototype. Everything here is synthetic (PRD v1.2 §11).
import type { StaffRole } from './features/staff/access.ts'

/** Where a value came from. Shown next to every field (PRD v1.2 §11, assisted intake). */
export type Source = 'customer' | 'ai-inferred' | 'staff' | 'system'

/**
 * How a field may be processed.
 * - `ai`: ordinary complaint detail, may be understood from the customer's words.
 * - `staff-only`: typed by staff from bank records, never sent to AI processing.
 */
export type Route = 'ai' | 'staff-only'

export type FieldKind = 'choice' | 'money' | 'date' | 'text' | 'longtext' | 'phone' | 'account' | 'email' | 'address' | 'reference'

export type FieldDef = {
  key: string
  label: string
  kind: FieldKind
  route: Route
  required: boolean
  /** Critical fields need explicit customer confirmation (PRD v1.2 §8 step 5). */
  critical: boolean
  /** Plain-language follow-up question, asked only when the value is missing. */
  question?: string
  options?: string[]
  hint?: string
  /** How Assisa says this detail aloud and in her lines, in a public branch: in full (default),
   *  masked to its last 4 digits, or not at all. The read-back card and the staff form show it in
   *  full, on screen, for checking. Set by the bank's read-back policy. */
  spoken?: 'full' | 'masked' | 'omit'
  /** How the customer's screen shows it in the read-back: in full (default) or masked
   *  ("••••••4884", "emmanueltosin••••@gmail.com"). The stored value stays exact for submission. */
  shown?: 'full' | 'masked'
  /** Filled only from what the customer says (e.g. the type of transaction); never asked. */
  inferred?: boolean
  /** For a "Do you have …?" question: what to say when the customer says yes but not the value yet. */
  askFor?: string
  /** The same question in simpler words, for when the customer didn't understand it. */
  simpler?: string
  /** Asked only when an earlier detail has a certain answer (the account number for an account
   *  the customer said they have); otherwise skipped. `is`: the answer must contain these words.
   *  `filled`: the earlier detail must have been answered (the next row of a table is asked only
   *  when the row before it was filled in). */
  when?: { key: string; is?: string; filled?: true }
  /** The first box of a later row of a table ("Any other item?"): the word that names a row, and whether it
   *  is a person ("child"). A no to it ends the table. */
  another?: { head: string; person: boolean }
  /** Where it is written on the real form (an uploaded form kept as page images). */
  place?: Place
  /** An uploaded form's question in Nigerian Pidgin, for a conversation in Pidgin (written after the
   *  form is read, checked by staff). Missing: the English wording is used. */
  pcm?: FieldWording
}

/** How a question is put: the question, simpler words, and what to say after "yes, I have it". */
export type FieldWording = { question?: string; simpler?: string; askFor?: string }

/** A box on a page of the real form, as fractions of the page's width and height from its top left. */
export type Box = { x: number; y: number; w: number; h: number }

/** Where a detail is written on the real (uploaded) form: its box on a page, the tick box for each
 *  option, or, for a name asked as one, the box for each part (surname, first name, other names). */
export type Place = {
  /** The page, counted from 1. */
  page: number
  box: Box
  /** A row (or rows) of letter cells: the answer is written one letter to a cell. */
  cells?: Box[]
  ticks?: Record<string, Box>
  /** A space to write in beside an option ("Others (Specify) ______"): what was specified goes there. */
  writeIn?: Record<string, Box>
  /** The same answer written again elsewhere (the customer's name on a later page). */
  also?: { page: number; box: Box }[]
  parts?: { part: 'surname' | 'first' | 'other'; box: Box }[]
}

export type Workflow = {
  id: string
  name: string
  summary: string
  /** Set by the bank's service definition (PRD v1.2 §8 step 1). */
  identityRequired: boolean
  identityReason: string
  fields: FieldDef[]
  /** The institution the form belongs to, as printed on it. */
  institution?: string
  /** A published form's version, counted from 1. */
  version?: number
  /** The read-back card's order, when it differs from the form's own order. */
  reviewOrder?: string[]
  /** The form's sections, as printed, for the paper layout. */
  sections?: { title: string; keys: string[] }[]
  /** Boxes on the form the customer fills in by hand at the counter (a signature, a PIN box…):
   *  never asked for, listed on the printout. */
  handwritten?: string[]
  /** The real form's pages, kept as images (their size in pixels), in order. Absent: the form is
   *  shown in Assisa's own layout (a Word document, or the built-in complaint form). */
  pages?: { w: number; h: number }[]
  /** The form says to write in CAPITAL LETTERS: the customer's names are written that way on it. */
  capitalLetters?: boolean
}

export type FieldValue = {
  value: string
  source: Source
  /** 0–1, only for AI-inferred values. */
  confidence?: number
  /** The customer's own words the value came from, e.g. "yesterday". */
  heard?: string
  /** Staff confirmed a low-confidence value with the customer. */
  checked?: boolean
  /** An optional detail the customer chose not to give. */
  skipped?: boolean
  /** Confirmed against the bank's identity record: what the customer says later never changes it;
   *  a different version goes to the staff member to check. */
  verified?: boolean
  /** A critical detail changed after it was first given (by the customer or staff): the read-back
   *  names it and the customer must confirm it before anything is sent. */
  corrected?: boolean
  /** The customer's name only: the title they gave with it ("Chief", "Mrs"), to address them by.
   *  Kept apart, so the form's name field holds the name alone. */
  title?: string
  by?: string
  at: number
}

export type Status = 'draft' | 'pending' | 'submitted' | 'rejected' | 'failed' | 'printed'

/** The bank's identity check, as recorded from the staff member's action (the demo stands in for the
 *  bank's system). `needs-review`: verified, but the customer disputes the name on the bank's record. */
export type IdentityState = 'not-checked' | 'verified' | 'not-verified' | 'unavailable' | 'needs-review'

export type NoticeChoice = 'voice-or-text' | 'text-touch' | 'staff-assisted'

export type Handoff = 'sandbox' | 'print'

/** One line of a request's audit trail. `by` and `saved` are written by the server when the line is
 *  saved: who was signed in on the screen it came from ("Kiosk" for the kiosk's tablet), and when
 *  the server received it. A screen can't set or change them. */
export type AuditEvent = { at: number; actor: string; action: string; detail?: string; by?: string; saved?: number }

/**
 * The conversation, start to finish:
 * greet (notice and choice) → name → identity (bank's own check) → story (customer explains) →
 * ask (one question at a time) → staff (bank-record details) → readback → correct? → confirmed.
 * `other` = the customer asked for a different service; `closed` = staff take over with the bank's usual process.
 */
export type Phase = 'greet' | 'name' | 'identity' | 'other' | 'story' | 'ask' | 'staff' | 'readback' | 'correct' | 'confirmed' | 'closed'

/** `ask` = the value is missing. `check` = the assistant is unsure and asks the customer to confirm it. */
/** `fix`: asked while correcting the read-back, so the answer goes straight back to the read-back. */
export type Asking = { key: string; mode: 'ask' | 'check'; tries?: number; fix?: boolean; /** Asked because the customer cut in to correct it: go back to the story afterwards. */ resume?: 'story' | 'name'
  /** The customer said they're not sure; the options were offered once. */
  unsure?: boolean
  /** Checking a guess: they said they don't know, but suggested this answer. */
  guess?: boolean
  /** Put in the typing box for the customer to correct (after listening missed their name twice). */
  prefill?: string
  /** How many times the customer has said the value read back to them was wrong. */
  misses?: number
  /** Asked what goes in the space beside this chosen option ("Others (Specify)"). */
  detail?: string
  /** This detail's answer doesn't fit these details' answers: asked which one is right. */
  clash?: string[] }

export type ChatMessage = {
  id: number
  from: 'assistant' | 'customer'
  text: string
  at: number
  /** The read-back card. */
  readback?: boolean
  /** Rebuilt after a reload from the request alone (the conversation itself is never kept). */
  restored?: boolean
  /** The case card: what Assisa is checking and doing about the complaint, live (request.caseFile). */
  caseCard?: boolean
}

// ── After the form: Assisa looks into the complaint, like a customer care representative ─────────
// She checks the bank's systems, works out what went wrong, does what the bank lets her do alone,
// and prepares the rest for a staff member to approve. features/resolve/ does it; in the demo the
// bank's systems are a pretend bank with made-up accounts (features/bank/pretendBank.ts).

/** What the payment network (NIBSS) says about a transfer. */
export type NetworkStatus = 'credited' | 'failed' | 'failed-refunded' | 'no-answer'

/** One thing Assisa checks or does in the bank's systems, in order. */
export type CaseCheckKind = 'account' | 'statement' | 'network' | 'atm-log' | 'duplicate' | 'card' | 'refund' | 'ticket'

export type CaseCheck = {
  kind: CaseCheckKind
  /** `checking` while it runs; `problem` when it found something wrong or couldn't be done. */
  state: 'checking' | 'done' | 'problem'
  /** For staff: the plain fact found ("NIBSS: not credited (response 91)"). Never a full account number. */
  fact?: string
  at: number
}

/** How the complaint ends, as far as Assisa can take it. */
export type CaseOutcome =
  /** A refund is prepared: a staff member approves it (failed transfer, ATM that didn't pay). */
  | 'refund-ready'
  /** The money is back in the customer's account (approved by staff, or reversed by Assisa alone). */
  | 'refunded'
  /** The bank's system had already given it back before the customer came in. */
  | 'already-back'
  /** The payment network says the other bank received it: its session ID, for the person's bank. */
  | 'went-through'
  /** No clear answer from the other bank: Assisa asked them, and the answer comes by the due time. */
  | 'dispute-raised'
  /** A debit the customer doesn't recognise: Assisa blocked the card at once; the fraud team looks into it. */
  | 'card-blocked'
  /** No matching transaction on the statement: a staff member takes over. */
  | 'not-found'
  /** Anything else Assisa can't do, or the staff member chose to handle it: a staff member takes over. */
  | 'with-staff'

export type CaseFile = {
  /** The complaint's ticket in the bank's complaints system (pretend: "CMP-…"). The customer's reference. */
  ticket?: string
  /** checking → approval (a staff member must approve the money move) → done; or staff (a person takes over). */
  state: 'checking' | 'approval' | 'done' | 'staff'
  checks: CaseCheck[]
  outcome?: CaseOutcome
  /** The transaction Assisa found on the statement. */
  txn?: {
    id: string
    amount: number
    at: number
    channel: string
    /** Who it was sent to, or the shop, as the statement names them. */
    to?: string
    toBank?: string
    sessionId?: string
    network?: NetworkStatus
    atm?: string
  }
  /** What Assisa did, or prepared for a staff member to approve. */
  action?: {
    kind: 'refund' | 'reverse-duplicate' | 'block-card' | 'dispute'
    amount?: number
    /** Done by Assisa alone, as the bank's rules allow (features/resolve/policy.ts). */
    byAssisa: boolean
    approvedBy?: string
    declinedBy?: string
    at?: number
    /** The bank system's reference for the refund or reversal. */
    ref?: string
    /** The card's last 4 digits, for a blocked card. */
    card?: string
  }
  /** When the customer can expect the outcome (ms since epoch), by the bank's own service times. */
  due?: number
  /** For staff: why a person takes over. */
  reason?: string
  startedAt: number
  doneAt?: number
}

export type Staff = {
  id: string
  name: string
  /** How the role reads on screen ("Customer service officer", "Manager"). */
  role: string
  branch: string
  /** What they may see: staff their own branch, managers every branch (features/staff/access.ts). */
  access?: StaffRole
  /** Signed in with a staff account (email and password); absent for the demo sign-in. */
  email?: string
}

export type AssistedRequest = {
  /** Assisa's own draft ID. Never shown as, or mistaken for, a bank reference. */
  id: string
  workflowId: string
  /** The language Assisa speaks in this conversation: English (default) or Nigerian Pidgin. */
  language?: 'en' | 'pcm'
  /** Filled in by the customer alone at the branch kiosk (no staff beside them): the bank's ID check
   *  happens at the desk afterwards. Absent: with a staff member, in the console. */
  channel?: 'kiosk'
  /** At the kiosk: the staff member the customer chose to attend to them (their form goes to them). */
  assignedTo?: string
  branch: string
  staffName: string
  createdAt: number
  status: Status
  /** Where the conversation is. */
  phase: Phase
  /** The question the assistant is waiting on, if any. */
  asking: Asking | null
  /** The conversation, with sensitive values already removed. */
  chat: ChatMessage[]
  /** Something the customer asked for that isn't a transaction complaint (handed to staff). */
  otherService?: string
  /** Things the staff member must check, e.g. a name that differs from the verified one. */
  staffChecks?: { key: string; said?: string; at: number }[]
  notice: { choice: NoticeChoice; at: number } | null
  identity: {
    state: IdentityState
    ref?: string
    at?: number
    /** The name on the bank's record, only when the bank's check returns one. Never the customer's words. */
    bankName?: string
    /** A name the customer says instead of the bank's, kept for the staff member; never applied. */
    disputedName?: string
    /** How many times the customer has disputed it (so Assisa doesn't repeat herself). */
    disputes?: number
  }
  /** The customer's words, after sensitive values were removed. */
  narrative: string
  /** The customer's latest message while Assisa works out what it means (AI understanding). */
  pending?: string
  /** Spoken answers in a row that were too unclear to use (another voice, overlapping speech). */
  unclearHeard?: number
  quarantined: number
  values: Record<string, FieldValue>
  /** Bumped on every change to a value. */
  version: number
  /** The version the customer confirmed. Cleared when a critical field changes. */
  confirmedVersion: number | null
  handoff: Handoff
  idempotencyKey: string
  /** Reference issued by the receiving system, or recorded by staff from the paper process. */
  reference?: string
  referenceSource?: 'sandbox' | 'staff'
  reason?: string
  audit: AuditEvent[]
  /** A synthetic example (local use, nothing saved yet): shown as an example, never changed. */
  example?: boolean
  /** After the customer confirmed a complaint: what Assisa checked and did about it (features/resolve). */
  caseFile?: CaseFile
}
