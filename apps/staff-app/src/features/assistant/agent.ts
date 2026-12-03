// The Assisa assistant: an on-device conversation engine. It talks like a polite member of staff
// helping someone fill in a form: it greets the customer, asks their name, uses it, asks one
// question at a time, checks anything it is unsure of, and reads everything back. It never
// invents a value. Every input is redacted FIRST, so a BVN/NIN, card number, PIN or OTP never
// reaches the rest of this file.
//
// Understanding: with AI understanding on, an OpenAI model first says what the message means
// (interpret.ts); `respond()` checks every value it returns against what was said and still
// decides what Assisa says. Without it (switched off, offline, practice mode) its own rules do
// the understanding, as before. It returns a `Turn` (what to say and what changed).

import { fieldDef, LOW_CONFIDENCE, WORKFLOW } from '../../data/workflow'
import { askOrder, field, formOf, isComplaint, notNeeded, reviewOrder, storyBefore } from '../../data/forms'
import type { AssistedRequest, Asking, FieldDef, FieldValue, IdentityState, NoticeChoice, Phase, Workflow } from '../../types'
import { display, needsCheck, withCorrection } from '../request/fields'
import { formatDate } from '../../lib/format'
import { isGuest } from '../guest/guest'
import type { Heard } from '../voice/focus/turn'
import { amountIn, complaintTypeIn, date, dayWithin, declines, digitWords, emailNumberWords, impossibleDate, otherService, outcomeUnclear, redact, understand, vagueDay, type Guess, type Understanding, type VagueDay } from './understand'
import type { Interpretation } from './interpret'

import { doubts, freeText, hedged, hint, isStall, LOST, nameFrom, norm, OPTION_WORDS, plainYes, present, toCustomer, UNSURE, parseAnswer, sayValue, spellEmail, wantsChange, yesNo, type Values, type ValueUpdate } from './answers'
import {
  changeLine,
  answerPart,
  askLine,
  CORRECTING,
  correctionIn,
  correctionLines,
  digitSwap,
  removedWord,
  swapPair,
  applySwap,
  mentionsIn,
  looksLikeStory,
  statedDetails,
  withoutStatements,
  type Correction,
} from './corrections'
import { aiChanges, GUESSABLE, readAI, safeReply, STORY_FIELDS, UNCONFIRMED } from './evidence'
import { agreeing, clashChoices, clashIn, clashQuestion, described, pickSide, settle, type Clash } from './agree'
import { blessingGiven, helloThere, kindWords, offTopic } from './offTopic'
import { fitsBoxes } from '../forms/cells'
import { likelyFullName, mergeName, readName, sameName, spellOut, splitTitle, TITLES } from '../language/names'
import { currentLanguage, LANGUAGES, lines, linesFor, speaking, type Lines } from '../language/lines'
import { removedKindly } from '../language/removed'
import { distressed, lastSaid, natural, naturally } from './natural'
import { directsElsewhere, withoutDirections } from './elsewhere'

/** A complaint Assisa looks into herself once confirmed (features/resolve): anything but "Something else". */
const looksInto = (r: AssistedRequest) => isComplaint(formOf(r)) && !!r.values.complaintType?.value && r.values.complaintType.value !== 'Something else'

/** Every line Assisa says. */
const L = lines

// The engine's parts, for code that already imports them from here.
export type { ValueUpdate } from './answers'
export { matchOption, yesNo } from './answers'
export { correctionIn, looksLikeStory, statedDetails, swapPair } from './corrections'
export { readAI, safeReply, UNCONFIRMED } from './evidence'

export type Turn = {
  /** The customer's words, after redaction, to show in the chat. */
  customerText?: string
  /** What the assistant says, in order. */
  say: string[]
  phase: Phase
  asking?: Asking | null
  values?: ValueUpdate[]
  narrative?: string
  removed?: { count: number; kinds: string[] }
  notice?: NoticeChoice
  confirm?: boolean
  /** The last message is the read-back card. */
  readback?: boolean
  /** The customer asked for a service this workflow doesn't cover. */
  otherService?: string
  /** A detail the staff member must check (a name that differs from the verified one). */
  staffCheck?: { key: string; said?: string }
  /** Spoken answers in a row too unclear to use; 0 once one is understood. */
  unclear?: number
  /** The customer's name is settled: how many times it was put right first, and whether it was typed.
   *  Recorded in the audit trail without the name, to check names come out right within two tries. */
  nameConfirmed?: { tries: number; typed?: boolean }
}

export const partOfDay = (now = new Date()) => {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

/** How to address the customer: "Emmanuel", or "Mrs Okafor" when they give a title. */
export function callName(values: Values): string {
  const name = values.customerName?.value?.trim()
  if (!name) return ''
  const parts = name.split(/\s+/)
  const title = values.customerName?.title
  if (title) return `${title} ${parts[parts.length - 1]}`
  if (parts.length > 1 && TITLES.test(parts[0])) return `${parts[0]} ${parts[parts.length - 1]}`
  return parts[0]
}

/** How Assisa addresses the customer inside a line: ", Emmanuel", or nothing when the name is not
 *  known yet ("Thank you, Emmanuel." or "Thank you."). */
const to = (values: Values) => {
  const name = callName(values)
  return name ? `, ${name}` : ''
}

// ── Script ────────────────────────────────────────────────────────────

export function opening(): Turn {
  return {
    say: [
      // One short, warm opening. It still says plainly that Assisa is a digital assistant.
      L.greeting({ partOfDay: partOfDay(), guest: isGuest() }),
    ],
    phase: 'greet',
  }
}

function afterChoice(choice: NoticeChoice): Pick<Turn, 'say' | 'phase'> {
  const how =
    choice === 'voice-or-text' ? L.choseVoice :
    choice === 'text-touch' ? L.choseText :
    L.choseStaff
  // The safety notice, once the customer has chosen how to continue.
  return { say: [how, L.safety, L.askName], phase: 'name' }
}

/**
 * The start at the branch kiosk: the customer already chose the form on the kiosk's screens, and its
 * name is on the screen beside her. So she wastes no time on a preamble: one short line, the safety
 * notice (the kiosk's own: the ID is checked at the desk), and straight to the name — three short
 * messages to their first question, not five long ones. What the longer opening used to say, the
 * screen already says: the form's name is on the paper, the microphone beside the typing box is
 * labelled, and the box says they can type. `met`: nothing different now that she has introduced
 * herself on the screens — the opening no longer introduces her at all.
 * Who is attending to them is asked at the end.
 */
export function kioskStart(choice: 'voice-or-text' | 'text-touch', _form?: Workflow, _met = false): Turn {
  return { say: [L.kioskHello(), L.kioskSafety, L.askName], phase: 'name', notice: choice }
}

/** After the name: the bank's identity check with the staff member, then the form. At the kiosk there
 *  is no staff member beside the customer: the ID is checked at the desk afterwards, so straight on. */
function afterName(values: Values, form: Workflow, atKiosk = false): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  const hello = L.niceToMeet({ to: to(values) })
  if (form.identityRequired && !atKiosk) {
    return { say: [hello, L.identityCheck], phase: 'identity', asking: null }
  }
  return startForm([hello], values, form)
}

/** Every form goes through its questions one at a time, from the top of the form down. (On the
 *  complaint form, the customer's own account of what happened comes when the questions reach the
 *  complaint details: see nextStep.) */
function startForm(lead: string[], values: Values, form: Workflow): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  const next = nextStep(values, form)
  return { ...next, say: [...lead, L.letsFillIn({ form: formTitle(form) }), ...next.say] }
}

/** "Same as my account name", "the same as the telephone number": the detail already given that the
 *  answer points to, and its value. A name for any "… name"; otherwise the one detail whose label has
 *  every word said (a phone for a phone, an email for an email). */
function sameAs(text: string, def: FieldDef, form: Workflow, values: Values): { label: string; value: string } | undefined {
  // Also Pidgin: "na the same thing with my phone number", "e be same one like my phone number".
  const m = text.match(/\bsame\s+(?:thing\s+|one\s+)?(?:as|with|like)\s+(?:my|the|your|our)?\s*(.+?)[\s.!]*$/i)
  if (!m) return undefined
  const has = (f: FieldDef) => f.key !== def.key && !!values[f.key]?.value && !values[f.key]?.skipped
  const fits = (f: FieldDef) => f.kind === def.kind || (f.kind === 'text' && def.kind === 'text')
  // "Same as my phone number, my mobile number": each one named is tried; they must agree.
  const found: FieldDef[] = []
  for (const part of m[1].toLowerCase().split(/,|\bor\b|\band\b/)) {
    const said = part.replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w && !['the', 'my', 'your', 'our', 'one', 'above', 'i', 'gave', 'is', 'it'].includes(w))
    if (!said.length) continue
    if (said.includes('name') && def.key !== 'customerName') {
      const name = form.fields.find((f) => f.key === 'customerName')
      if (name && has(name)) found.push(name)
      continue
    }
    found.push(...form.fields.filter((f) => has(f) && fits(f) && said.every((w) => f.label.toLowerCase().split(/[^a-z]+/).some((l) => l.includes(w)))))
  }
  const answers = new Set(found.map((f) => values[f.key].value))
  return found.length && answers.size === 1 ? { label: found[0].label, value: values[found[0].key].value } : undefined
}

/** A name or label inside a sentence: "Main account type" → "main account type", but a name in
 *  capitals throughout ("Debit Card Application Form") or starting with letters like "US" as it is. */
export function inSentence(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w))
  const titled = words.length > 1 && words.slice(1).every((w) => /^\p{Lu}/u.test(w))
  return !titled && /^\p{Lu}\p{Ll}/u.test(name) ? name[0].toLowerCase() + name.slice(1) : name
}

/** The form's name as said in a sentence: "Account opening" → "account opening form". */
export function formTitle(form: Workflow) {
  const name = form.name.trim().replace(/[.!?]+$/, '')
  const lower = inSentence(name)
  return /\bform$/i.test(lower) ? lower : L.formTitle({ name: lower })
}

export function afterIdentity(state: IdentityState, values: Values, form: Workflow = WORKFLOW): Turn {
  if (state === 'verified') return startForm([L.thankYou({ to: to(values) })], values, form)
  return { say: [L.cantContinue({ to: to(values) })], phase: 'closed' }
}

/** A message with nothing to do with the form: "that isn't related to the form", then the question
 *  Assisa was asking, again. From the third time, that the staff member is there to help. */
function offTheForm(request: AssistedRequest, form: Workflow): Pick<Turn, 'say' | 'phase' | 'asking'> {
  // (In any language: the customer may have changed it part-way.)
  const times = request.chat.filter((m) => m.from === 'assistant' && LANGUAGES.some((l) => m.text.startsWith(linesFor(l).offTopic))).length
  const help = request.channel === 'kiosk' ? L.kioskOffTopicStaff : L.offTopicStaff
  return { say: [times >= 2 ? `${L.offTopic} ${help}` : L.offTopic, openQuestion(request, form)].filter(Boolean), phase: request.phase, asking: request.asking }
}

/** The question that is open now, as she would ask it again, in the conversation's language. Nothing
 *  when it is not the customer's turn. */
function openQuestion(request: AssistedRequest, form: Workflow): string {
  const asking = request.asking
  const def = asking && field(form, asking.key)
  const clash = asking?.clash && { key: asking.key, with: asking.clash }
  return (
    request.phase === 'ask' && clash ? clashQuestion(L, request.values, clash)
    : request.phase === 'ask' && def && asking.detail ? L.whichWriteIn({ label: def.label.toLowerCase() })
    : request.phase === 'ask' && def ? (asking.mode === 'check' && request.values[def.key] ? checkQuestion(def, request.values[def.key]) : (worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })))
    : request.phase === 'name' ? L.askName
    : request.phase === 'story' ? L.tellWhatHappened
    : request.phase === 'readback' ? L.isEverythingCorrect
    : request.phase === 'correct' ? L.whichToCorrect
    : ''
  )
}

/**
 * A draft opened again with NO conversation (a reload, another screen: what was said is never kept on the
 * server). The step it is at, rebuilt from the request alone: the open question, or the read-back card
 * (never "All correct" on a card nobody has seen). It goes through the same gate as a hand-back to the
 * read-back: if something is still missing, that is asked instead. Nothing when there is no step to show
 * (not started, waiting for the bank's check, confirmed or closed). Run inside `speaking(language, …)`.
 */
export function reopenedStep(request: AssistedRequest): Turn | undefined {
  const form = formOf(request)
  switch (request.phase) {
    case 'readback':
    case 'correct': {
      const step = nextStep(request.values, form)
      if (!step.readback) return step
      // The card shows the whole read-back (and, while correcting, asks what else); `phase` stays as it was.
      return { ...readback(request.values, form), phase: request.phase, asking: request.asking }
    }
    case 'other':
      return { say: [isComplaint(form) ? L.haveComplaint : L.carryOnForm({ form: formTitle(form) })], phase: request.phase, asking: request.asking }
    case 'name':
    case 'story':
    case 'ask': {
      const question = openQuestion(request, form)
      return question ? { say: [question], phase: request.phase, asking: request.asking } : undefined
    }
    default:
      return undefined
  }
}

/**
 * The customer changed the language part-way through (the kiosk's menu): from here on she speaks
 * it. One short line saying so, then the question that is open, asked again in the language they
 * chose — it was last asked in the one they are leaving. At the read-back she reads everything
 * again: it is what they are about to confirm. Run inside `speaking(newLanguage, …)`.
 * Nothing once the conversation is over (confirmed or closed): there is no question to ask again.
 */
export function inNewLanguage(request: AssistedRequest): Turn | undefined {
  const form = formOf(request)
  const keep = { phase: request.phase, asking: request.asking }
  switch (request.phase) {
    case 'confirmed':
    case 'closed':
      return undefined
    case 'greet':
      return { ...keep, say: [L.languageNow, L.chooseHow] }
    case 'readback':
      return { ...keep, say: [L.languageNow, ...readback(request.values, form).say], readback: true }
    case 'other':
      return { ...keep, say: [L.languageNow, isComplaint(form) ? L.haveComplaint : L.carryOnForm({ form: formTitle(form) })] }
    case 'identity':
      return { ...keep, say: [L.languageNow, L.identityConfirming] }
    default:
      return { ...keep, say: [L.languageNow, openQuestion(request, form)].filter(Boolean) }
  }
}

/** A question as asked in the conversation's language: the complaint form's own questions have a
 *  wording in each language (lines `complaintQuestions`). An uploaded form's question has the bank's
 *  English wording, and a Pidgin one if it was written (`pcm`); without it, the English is used. */
function worded(def: FieldDef): FieldDef {
  if (WORKFLOW.fields.includes(def)) {
    const own = L.complaintQuestions[def.key]
    return own ? { ...def, ...own } : def
  }
  const pcm = currentLanguage() === 'pcm' ? def.pcm : undefined
  if (!pcm?.question) return def
  // All in Pidgin: the simpler words fall back to the Pidgin question, never to the English.
  const askFor = def.askFor ? (pcm.askFor ?? L.whatIsThe({ label: def.label.toLowerCase() })) : undefined
  return { ...def, question: pcm.question, simpler: pcm.simpler ?? pcm.question, askFor }
}

function checkQuestion(def: FieldDef, v: FieldValue) {
  if (v.source === 'system') {
    const said = sayValue(def, v.value)
    const what = def.key === 'customerName' ? L.nameLabel : def.label.toLowerCase()
    return L.fromRecords({ label: what, said })
  }
  // Numbers in an email said as words ("thirty seventeen") could be written more than one way.
  if (def.kind === 'email' && v.heard && emailNumberWords(v.heard)) {
    return L.spellEmailCheck({ spelled: spellEmail(v.value) })
  }
  if (def.kind === 'date') return v.heard ? L.dateHeardCheck({ heard: v.heard, date: formatDate(v.value) }) : L.dateCheck({ date: formatDate(v.value) })
  // An amount said in words, or in a short form that could be read two ways ("twelve five"): her
  // reading beside their own words, "Do you mean ₦12,500?". (Digits said as digits need no echo.)
  if (def.kind === 'money' && v.heard && v.heard.replace(/\D/g, '') !== v.value) return L.amountHeardCheck({ heard: v.heard, amount: display(def, v) })
  if (def.key === 'complaintType') return L.means[v.value] ? L.meansCheck({ means: L.means[v.value] }) : L.aboutCheck({ what: v.value.toLowerCase() })
  if (def.kind === 'choice') return L.choiceCheck({ value: v.value })
  if (def.spoken === 'masked') return L.endsInCheck({ label: def.label.toLowerCase(), digits: v.value.replace(/\D/g, '').slice(-4) })
  if (def.spoken === 'omit') return L.onScreenCheck({ label: def.label.toLowerCase() })
  return L.valueCheck({ label: def.key === 'customerName' ? L.nameLabel : def.label.toLowerCase(), value: display(def, v) })
}

/** A guess as she says it back: an option in a sentence ("transfer", "mobile app", but "ATM
 *  withdrawal"), anything else as the screen shows it. */
export function guessWords(def: Pick<FieldDef, 'kind'>, v: FieldValue): string {
  if (def.kind !== 'choice') return display(def as FieldDef, v)
  return /^\p{Lu}\p{Ll}/u.test(v.value) ? v.value[0].toLowerCase() + v.value.slice(1) : v.value
}

/** The next thing to ask, or the read-back once everything is there. */
const stepFor = (values: Values, form: Workflow) => nextStep(values, form)
export function nextStep(values: Values, form: Workflow = WORKFLOW): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  // Two answers that can't both be right ("ATM debited, no cash", but a transfer on the app): ask
  // which one is right first. Nothing is read back while they disagree.
  const clash = clashIn(values, form)
  if (clash) return { say: [clashQuestion(L, values, clash)], phase: 'ask', asking: { key: clash.key, mode: 'ask', clash: clash.with } }
  const gate = storyBefore(form)
  const order = askOrder(form)
  // Told already, or some of its details are in (a detail cleared later is asked again, not the story).
  const told = !gate || !!values.description?.value || order.slice(order.indexOf(gate)).some((k) => values[k]?.value)
  for (const key of order) {
    const def = field(form, key)!
    const v = values[key]
    // The complaint details begin with the customer's own account of what happened.
    if (key === gate && !told) return { say: [natural('transition', { filler: true })], phase: 'story', asking: null }
    if (def.inferred) continue // filled only from what the customer says
    if (def.route === 'staff-only') continue // from the bank's records: the staff member adds it
    if (notNeeded(def, values)) continue // only for another answer ("the account number", but no such account)
    // From the bank's records (after the identity check): confirm it, don't ask for it again.
    if (v?.value && v.source === 'system' && !v.checked) return { say: [checkQuestion(def, v)], phase: 'ask', asking: { key, mode: 'check' } }
    // Optional details are asked once; "I don't have one" is a fine answer.
    if (!v?.value && !v?.skipped) return { say: [worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })], phase: 'ask', asking: { key, mode: 'ask' } }
    if (needsCheck(def, v)) return { say: [checkQuestion(def, v)], phase: 'ask', asking: { key, mode: 'check' } }
  }
  // The customer has given everything; details from the bank's records are still to come.
  if (form.fields.some((f) => f.route === 'staff-only' && f.required && !values[f.key]?.value)) {
    return { say: [L.staffAddsRecords({ to: to(values) })], phase: 'staff', asking: null }
  }
  const back = readback(values, form)
  return { say: [L.thatsEverything({ to: to(values) }), ...back.say], phase: 'readback', asking: null, readback: true }
}

/** The read-back card on the customer's screen: every detail, private ones masked by policy
 *  (`display`), and corrected critical details marked for the customer to check. `full` is the same
 *  detail unmasked, for the kiosk's "Show my details" (features/kiosk/reveal.ts): it differs from
 *  `display` only for a private detail. */
export type CardRow = { key: string; label: string; display: string; full: string; corrected: boolean; part: 'customer' | 'complaint' }

/** The details that belong to the customer rather than to what happened: the paper form's
 *  "A. Customer details". */
const CUSTOMER_DETAILS = new Set(['customerName', 'phone', 'email', 'address', 'accountNumber'])

/** The details Assisa asks that are on this form, in the order they were asked (the paper form's
 *  own order: A. Customer details, then B. Complaint details). */
const askedOnForm = (form: Workflow): string[] => form.fields.map((f) => f.key)

/** `T`: the language the card is shown in (the conversation's own, by default). The complaint form's
 *  labels come from its lines (cardLabels); another form's labels stay as the bank wrote them. */
export function readbackCard(values: Values, form: Workflow = WORKFLOW, T: Pick<Lines, 'cardLabels'> = lines): CardRow[] {
  const labelOf = (f: FieldDef) => (isComplaint(form) && T.cardLabels[f.key]) || f.label
  return reviewOrder(form)
    .map((key) => field(form, key)!)
    // A detail only for another answer (the account number of an account they don't have): not shown.
    .filter((f) => !notNeeded(f, values))
    .map((f) => {
      const v = values[f.key]
      const full = display(f, v)
      const shown = v?.value && !v.skipped ? present(f, v.value).display : full
      return { key: f.key, label: labelOf(f), display: shown, full, corrected: !!(f.critical && v?.corrected), part: CUSTOMER_DETAILS.has(f.key) ? ('customer' as const) : ('complaint' as const) }
    })
    // The customer's own details first, in the order the form asks them (name, account, phone,
    // email, address), then what happened. The REVIEW_ORDER above runs name → story → contact, which
    // buried the address and the account number under four complaint details: the details people
    // most want to check were the ones they had to scroll to (seen on /try, 15 Nov 2026). The form's
    // own order, and the form's own two parts, are what the card now follows. Forms other than the
    // complaint form keep their own review order exactly.
    .sort((a, b) =>
      isComplaint(form)
        ? a.part === b.part
          ? askedOnForm(form).indexOf(a.key) - askedOnForm(form).indexOf(b.key)
          : a.part === 'customer'
            ? -1
            : 1
        : 0,
    )
}

export function readback(values: Values, form: Workflow = WORKFLOW): Turn {
  if (!isComplaint(form)) return readbackOf(values, form)
  const v = (key: string) => display(fieldDef(key), values[key])
  // Said aloud in a branch, so private details follow the read-back policy: masked, or left on the
  // screen card (which shows everything in full for the customer to check).
  const about = ['phone', 'accountNumber']
    .map((key) => {
      const def = fieldDef(key)
      const said = values[key]?.value ? sayValue(def, values[key].value) : undefined
      const label = def.label.toLowerCase()
      return said ? (def.spoken === 'masked' ? L.yourDetailEndsIn({ label, digits: said.replace(/\D/g, '') }) : L.yourDetailIs({ label, value: said })) : undefined
    })
    .filter((s): s is string => !!s)
  const onScreen = form.fields.filter((f) => f.spoken === 'omit' && values[f.key]?.value).map((f) => L.yourDetail({ label: f.label.toLowerCase() }))
  // Critical details that were corrected are named, so the customer confirms them explicitly.
  const corrected = form.fields
    .filter((f) => f.critical && values[f.key]?.corrected && values[f.key]?.value)
    .map((f) => L.correctedItem({ label: f.label.toLowerCase(), said: sayValue(f, values[f.key].value) }))
  const checks = [
    onScreen.length ? L.checkOnScreen({ details: L.both({ items: onScreen }) }) : '',
    corrected.length ? L.youCorrected({ details: L.both({ items: corrected }) }) : '',
  ].filter(Boolean).join(' ')
  return {
    say: [
      L.complaintReadback({
        type: v('complaintType'),
        amount: v('amount'),
        date: v('txnDate'),
        channel: v('channel').toLowerCase(),
        resolution: toCustomer(v('resolution')).toLowerCase(),
        name: v('customerName'),
        about: L.both({ items: about }),
        checks,
      }),
    ],
    phase: 'readback',
    readback: true,
  }
}

/** The read-back for any form other than the complaint: each detail in the card's order, said the
 *  way the form's policy allows (in full, masked, or left on the screen). */
/** A date as said aloud: "10 October 2026" (not "Sat, 10 Oct 2026"). */
function spokenDate(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return value
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m[2]) - 1]
  return month ? `${Number(m[3])} ${month} ${m[1]}` : value
}

function readbackOf(values: Values, form: Workflow): Turn {
  const onScreen: string[] = []
  // Each detail said once; details with the same answer said together ("your first and second
  // signatory dates are both 10 October 2026"), not one after another like a loop.
  const said: { labels: string[]; how: 'is' | 'ends in'; value: string }[] = []
  for (const key of reviewOrder(form)) {
    const def = field(form, key)!
    const v = values[key]
    if (!v?.value || v.skipped || def.route === 'staff-only' || notNeeded(def, values)) continue
    const label = inSentence(def.label)
    if (def.spoken === 'omit') {
      onScreen.push(L.yourDetail({ label }))
      continue
    }
    const how = def.spoken === 'masked' ? 'ends in' : 'is'
    const value = def.spoken === 'masked' ? v.value.replace(/\D/g, '').slice(-4) : def.kind === 'date' ? spokenDate(v.value) : def.kind === 'choice' ? toCustomer(display(def, v)) : display(def, v)
    const same = said.find((s) => s.how === how && s.value === value)
    if (same) same.labels.push(label)
    else said.push({ labels: [label], how, value })
  }
  const lines = said.map((s) => {
    if (s.labels.length === 1) return s.how === 'is' ? L.readbackIs({ label: s.labels[0], value: s.value }) : L.readbackEndsIn({ label: s.labels[0], digits: s.value })
    const all = L.series({ items: s.labels })
    return s.how === 'is' ? L.readbackAllAre({ labels: all, value: s.value }) : L.readbackAllEndIn({ labels: all, digits: s.value })
  })
  const corrected = form.fields
    .filter((f) => f.critical && values[f.key]?.corrected && values[f.key]?.value)
    .map((f) => L.correctedItem({ label: f.label.toLowerCase(), said: sayValue(f, values[f.key].value) }))
  const parts = [
    ...lines,
    onScreen.length ? L.checkOnScreen({ details: L.both({ items: onScreen }) }) : '',
    corrected.length ? L.youCorrected({ details: L.both({ items: corrected }) }) : '',
    L.isEverythingCorrect,
  ]
  return { say: [parts.filter(Boolean).join(' ')], phase: 'readback', readback: true }
}

/** Words for the end of the conversation, used after the bank has the request. */
export const goodbye = (values: Values) => L.goodbye({ to: to(values) })

// ── Understanding answers ─────────────────────────────────────────────

/** A short, varied acknowledgement, so it does not sound like a machine. */
function echo(def: FieldDef, value: string, form: Workflow) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  // One steady style ("… I’ve noted …"), with a little variation in how it starts (natural.ts). A
  // filler ("Mm-hmm.") may open an ordinary choice; never a value that must be heard precisely.
  const opener = natural('noted', { filler: def.kind === 'choice' })
  const label = inSentence(def.label)
  // An option in the customer's own words ("Block my card…") is said from her side ("your card").
  if (def.key === 'resolution') return L.notedResolution({ opener, shown: toCustomer(shown).toLowerCase() })
  if (def.spoken === 'masked') return L.notedField({ opener, label, shown: `${sayValue(def, value)}` })
  // Not said aloud because it is private, but not omitted for nothing: an address is on the screen in
  // full, and saying only "I've noted your home address" sounds like it was filed and forgotten. The
  // customer is told where to check it, and "Your details" is one tap away for them to read it back.
  if (def.spoken === 'omit') return def.kind === 'address' ? L.notedAddressOnScreen({ where: L.yourDetails }) : L.notedFieldOnScreen({ opener, label })
  // Another form's details are named, so a short answer makes sense: "your gender, Female". A date
  // in plain words ("10 September 2026", not "Thu, 10 Sept 2026").
  const said = def.kind === 'choice' ? toCustomer(shown) : shown
  if (!isComplaint(form)) return L.notedField({ opener, label, shown: def.kind === 'date' ? spokenDate(value) : said })
  return L.noted({ opener, shown: said })
}

function guessesToUpdates(g: Understanding, keep: (key: string) => boolean): ValueUpdate[] {
  return Object.entries(g)
    .filter(([key]) => keep(key))
    .map(([key, guess]) => ({ key, value: { value: guess.value, source: 'ai-inferred' as const, confidence: guess.confidence, heard: guess.heard } }))
}

function mergeInto(values: Values, updates: ValueUpdate[], form: Workflow) {
  const out = { ...values }
  for (const u of updates) {
    // Only details on this form: a guess about another form's detail is never kept.
    const def = field(form, u.key)
    if (def) out[u.key] = { ...withCorrection(def, values[u.key], u.value), at: 0 }
  }
  return out
}

/** Acknowledge the customer's account (natural.ts): with care if they are upset, else plainly that
 *  she understands. Then repeat back only what she is sure of (anything unsure is asked about next
 *  anyway), including the channel, so nothing they said clearly is asked for again. */
function acknowledge(g: Understanding, said: string) {
  const sure = (guess?: { confidence: number }) => !!guess && guess.confidence >= LOW_CONFIDENCE
  const parts: string[] = []
  if (sure(g.complaintType)) parts.push(g.complaintType!.value.toLowerCase())
  if (sure(g.amount)) parts.push(display(fieldDef('amount'), { value: g.amount!.value, source: 'ai-inferred', at: 0 }))
  if (sure(g.txnDate)) parts.push(L.onDate({ date: formatDate(g.txnDate!.value) }))
  if (sure(g.channel)) parts.push(L.saidAs[g.channel!.value] ?? g.channel!.value)
  const care = distressed(said) ? natural('empathy') : natural('understood', { filler: true })
  return parts.length ? `${care} ${L.soFar({ parts: parts.join(', ') })}` : care
}

/** How strongly the customer's words support the rules' reading of an answer: a day that could be
 *  more than one date ("last Tuesday") or a complaint type from a bare keyword ("transfer") is
 *  checked with the customer before it counts. */
function ruleEvidence(def: FieldDef, said: string, value: string): number {
  if (def.kind === 'date') return date(said)?.confidence ?? 1
  // An amount that could be read two ways ("twelve five", "one million two") is asked about first.
  if (def.kind === 'money') return amountIn(said, true)?.confidence ?? 1
  if (def.kind === 'email') return emailNumberWords(said) ? UNCONFIRMED : 1
  if (def.key === 'complaintType') {
    if (said.trim().replace(/[.!]+$/, '').toLowerCase() === value.toLowerCase()) return 1
    return complaintTypeIn(said)?.value === value ? 1 : UNCONFIRMED
  }
  return 1
}

/** "Which day last week was it?", in the conversation's language. */
const whichDay = (period: VagueDay) => (period === 'last-week' ? L.dateWhichDayLastWeek : period === 'last-month' ? L.dateWhichDayLastMonth : L.dateWhichDay)

/** The answer to "Which day last week was it?" (her last line, in any language): the day it names
 *  within that week or month. Nothing if she asked something else, or the answer names its own date. */
function dayAskedWithin(request: AssistedRequest, text: string): Guess | undefined {
  const asked = request.chat.findLast((m) => m.from === 'assistant')?.text
  if (!asked) return undefined
  const period = (['last-week', 'last-month'] as const).find((p) =>
    LANGUAGES.some((l) => asked === (p === 'last-week' ? linesFor(l).dateWhichDayLastWeek : linesFor(l).dateWhichDayLastMonth)),
  )
  return period && dayWithin(period, text)
}

/** What `redact` calls a PIN, an OTP, a card's security code or a password. */
const SECRET_KIND = 'PIN or code'

/** That she never needs a PIN, OTP or card security code, as said in any language so far. */
const saidNeverNeeded = (request: AssistedRequest) => {
  const said = LANGUAGES.map((l) => linesFor(l).secretNeverNeeded)
  return request.chat.some((m) => m.from === 'assistant' && said.includes(m.text))
}

/** Her own line about a number she removed (either one), at the start of a turn. */
const removedLine = (line: string | undefined) => !!line && LANGUAGES.some((l) => line === linesFor(l).sensitive || line === linesFor(l).secretNeverNeeded)

/** A guess from the customer's story that Assisa checks with them before it counts. */
const UNSURE_GUESS = 0.6

/** A story told before the questions reach it: kept as their account, with what it plainly says
 *  (what happened, how much, when, where), never over a detail already given. Guesses only: each
 *  is checked and confirmed like any other value. */
function storyValues(story: string, said: string, form: Workflow, values: Values): ValueUpdate[] {
  const g = understand(story)
  const guessed: ValueUpdate[] = (['complaintType', 'txnType', 'amount', 'txnDate', 'channel', 'resolution'] as const)
    .filter((k) => g[k]?.value && field(form, k) && !values[k]?.value)
    .map((k) => ({ key: k, value: { value: g[k]!.value!, source: 'ai-inferred' as const, confidence: g[k]!.confidence, heard: story.slice(0, 300) } }))
  return [{ key: 'description', value: { value: story, source: 'customer', heard: said.trim().slice(0, 300) } }, ...guessed]
}

/** What else the customer said in the turn that gave their name, if it is an account of what
 *  happened ("My name is Ada Eze, and I was debited twice"). */
function storyBesideName(text: string, form: Workflow, values: Values): { story: string; values: ValueUpdate[]; heard: string } | undefined {
  if (!isComplaint(form) || values.description?.value) return undefined
  const rest = withoutStatements(text, statedDetails(text, form))
    .replace(/^[\s,.;:-]*((and|but|so)\b)?[\s,]*/i, '')
    .trim()
  if (!rest || rest.split(/\s+/).length < 4 || !looksLikeStory(rest)) return undefined
  const story = rest[0].toUpperCase() + rest.slice(1)
  return { story, values: storyValues(story, text, form, values), heard: acknowledge(understand(story), story) }
}

/**
 * The name to keep, and any title said with it ("Chief Nwaeze" → Nwaeze, "Chief"): the title is
 * kept apart to address the customer by, never written on the form as part of the name.
 * The name is kept exactly as the customer gave it: never "corrected" into a more familiar name.
 * A heard name that listening often gets wrong (a sound dropped, "Waeze" for "Nwaeze"; a name heard
 * as two words, "Ade Bayo") is `unsure`: she shows it and asks the customer to spell or type it.
 */
function cleanName(name: string | undefined, heard: boolean | undefined): { name?: string; title?: string; unsure?: boolean } {
  if (!name) return {}
  const split = splitTitle(name)
  return { name: split.name, title: split.title, unsure: !!heard && unsureName(split.name) }
}

/** A heard name she can't be sure of: one listening is known to get wrong, or with something in it
 *  that isn't a name (a digit, a lone letter). */
export function unsureName(name: string): boolean {
  if (/\d/.test(name)) return true
  if (name.split(/\s+/).some((part) => part.replace(/[^\p{L}]/gu, '').length < 2)) return true
  return likelyFullName(name) !== name
}

/** After this many misses (the customer said the name read back was wrong), the name goes in the
 *  typing box for the customer to correct, instead of another round of listening. */
const NAME_MISSES = 2

/** A name said back with its letters, so the customer can check the spelling by ear:
 *  "Nwaeze David, spelled N, W, A, E, Z, E". */
function nameWithLetters(name: string) {
  const letters = spellOut(name)
  return letters ? L.nameWithLetters({ name, letters }) : name
}

/**
 * Checking and putting right the customer's name, until it is exactly right:
 * - a spoken name (or a spoken correction) is always said back before it counts;
 * - "No" asks for a spelling; a spelled part replaces only that part ("my surname is N-W-A-E-Z-E");
 * - after two misses the name goes in the typing box for the customer to correct, so nobody goes
 *   round in circles;
 * - a typed name is taken as it is.
 * Returns nothing for anything else ("yes", a question…), which the usual steps handle.
 */
function nameTurn(request: AssistedRequest, asking: Asking, text: string, read: ReturnType<typeof readAI>, how: How): Pick<Turn, 'say' | 'phase' | 'asking' | 'values' | 'readback' | 'nameConfirmed'> | undefined {
  const current = request.values.customerName?.value
  // "Not Oluwatoyin, Oluwatosin" (letters after it, or not): that one part of the name put right.
  // (A stray letter before it, "O, not …", is the start of the spelling, not the right name.)
  const swap = swapPair(text.replace(/^\s*\p{L}[,.]\s+/u, ''))
  const swapped = swap && current && swap.good.length > 1 ? applySwap(current, swap, false, true) : undefined
  const said = swapped ? undefined : nameFrom(text) ? readName(text) : undefined
  const spelled = !!said?.spelled.length
  const merged = swapped ? swapped : said ? mergeName(current, said) : read?.values.get('customerName')
  // The message turned out to say nothing the name doesn't already say ("my name is Okafor" while
  // checking "Adaeze Okafor"): a slip, not a correction — she asks again rather than dropping a part.
  // Unless they spelled it: a customer typing or spelling the letters back while she checks means the
  // name she has is right, and she must not refuse the very spelling she offered them.
  const spelledBack = spelled && !!current && !!merged && sameName(merged, current)
  const repeatsOnly = !swapped && !spelledBack && !!said && !!current && !!merged && sameName(merged, current) && !sameName(text, current)
  const { name, title } = cleanName(repeatsOnly ? undefined : merged, how.spoken && !spelled)

  const answer = read?.intent === 'yes' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
  const misses = asking.tries ?? 0
  const keepTitle = title ?? request.values.customerName?.title
  const keep = (value: string): ValueUpdate => ({ key: 'customerName', value: { value, source: 'customer', heard: text.trim().slice(0, 200), ...(keepTitle && { title: keepTitle }) } })

  if (repeatsOnly && current) {
    // Only a part of the name, already there: nothing put right, and nothing dropped either. She
    // says the name she has, and how to put it right if it isn't.
    const def = field(formOf(request), 'customerName')
    return {
      say: [`${L.stillHave({ value: current })} ${L.tellRight({ label: def?.label.toLowerCase() ?? 'customer name' })} ${def ? hint(def) : ''}`.trim()],
      phase: 'ask',
      asking,
    }
  }

  if (spelledBack && current) {
    // They spelled it back the way she said it: that is the customer checking their own name, not a
    // repeat. Confirm it and move on, instead of refusing the spelling she just offered.
    const form = formOf(request)
    const merged = mergeInto(request.values, [{ key: 'customerName', value: { ...request.values.customerName!, checked: true } }], form)
    const after = afterName(merged, form, request.channel === 'kiosk')
    return {
      values: [{ key: 'customerName', value: { ...request.values.customerName!, checked: true } }],
      say: [L.nameSpelledRight({ name: current }), ...after.say],
      phase: after.phase,
      asking: after.asking ?? null,
      readback: after.readback,
      nameConfirmed: { tries: misses, typed: true },
    }
  }

  if (name && name !== current && answer !== 'yes') {
    // Correcting a name that was said back counts as a miss.
    const missed = asking.mode === 'check' ? misses + 1 : misses
    if (how.spoken) {
      const box = missed >= NAME_MISSES
      return {
        values: [keep(name)],
        say: [box ? L.nameHeardBox({ name: nameWithLetters(name) }) : L.nameHeardAgain({ name: nameWithLetters(name) })],
        phase: 'ask',
        asking: { key: 'customerName', mode: 'check', resume: asking.resume, tries: missed, prefill: box ? name : undefined },
      }
    }
    // Typed: the customer's own spelling, taken as it is.
    const form = formOf(request)
    const merged = mergeInto(request.values, [keep(name)], form)
    const lead = asking.mode === 'check' ? L.nameTypedCorrected({ name }) : L.thanks
    const nameConfirmed = { tries: missed, typed: true }
    if (asking.resume === 'name') {
      const after = afterName(merged, form, request.channel === 'kiosk')
      return { values: [keep(name)], say: [lead, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback, nameConfirmed }
    }
    const next = nextStep(merged, form)
    return { values: [keep(name)], say: [lead, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback, nameConfirmed }
  }

  if (answer === 'no' && asking.mode === 'check') {
    const missed = misses + 1
    if (missed >= NAME_MISSES && current) {
      return { say: [L.nameInBox], phase: 'ask', asking: { key: 'customerName', mode: 'ask', resume: asking.resume, tries: missed, prefill: current } }
    }
    return {
      say: [L.spellName],
      phase: 'ask',
      asking: { key: 'customerName', mode: 'ask', resume: asking.resume, tries: missed },
    }
  }
  return undefined
}

/** How a turn reached Assisa: spoken (and what listening knew about the voice) or typed. */
export type How = { spoken?: boolean; heard?: Heard }

/**
 * One customer turn. `ai`: what the AI understood the message to mean (optional; checked here).
 *
 * Heard speech is not automatically the customer's answer (Focused Listening Plan §2, §6): when
 * listening wasn't sure the voice was the customer's, or two voices overlapped, the words count
 * only if they really answer what Assisa asked. If they don't ("Please go to counter four" when
 * asked for the amount), Assisa asks the customer to say it again instead of guessing, and after
 * two unclear tries offers typing (or the staff member). The unclear words are not added to the
 * conversation or the form: they may be someone else's.
 */
export function respond(request: AssistedRequest, raw: string, ai?: Interpretation, how: How = {}): Turn {
  // Her small words vary from turn to turn, never opening the way her last message did (natural.ts).
  return naturally(lastSaid(request), () => respondNaturally(request, raw, ai, how))
}

function respondNaturally(request: AssistedRequest, raw: string, ai: Interpretation | undefined, how: How): Turn {
  const turn = respondTo(request, raw, ai, how)
  const doubtful = how.spoken && !!how.heard && (how.heard.focus === 'unsure' || how.heard.overlap)
  const tookNothing =
    !turn.values?.length && turn.phase === request.phase && !turn.notice && !turn.otherService && !turn.confirm && !turn.removed && !turn.staffCheck && !turn.narrative
  // From a voice that may not be the customer's, a number in passing ("counter four") is not an amount.
  const passing = doubtful && (turn.values ?? []).some((u) => field(formOf(request), u.key)?.kind === 'money' && !plainAmount(raw))
  // Whoever said it, words directing people in the branch ("Please go to counter three") are not an
  // answer: nothing in them is taken (elsewhere.ts), and she asks again.
  // (Only for a short answer to a question about a number or a day: a story may well mention a counter.)
  const askedKind = request.phase === 'ask' && request.asking ? field(formOf(request), request.asking.key)?.kind : undefined
  const numeric = !!askedKind && ['money', 'date', 'phone', 'account', 'reference'].includes(askedKind)
  const elsewhere = how.spoken && numeric && !!turn.values?.length && raw.split(/\s+/).length <= 12 && directsElsewhere(raw)
  if (elsewhere) {
    // What is left once the directions are taken out may still be their answer ("two hundred
    // thousand naira at counter three"); if not, nothing is taken.
    const rest = withoutDirections(raw)
    const again = /[\p{L}\d]{2,}/u.test(rest) ? respondTo(request, rest, undefined, how) : undefined
    if (again?.values?.length && !doubtful) return spellBack(request, { ...again, unclear: 0 }, how)
  } else if (!doubtful || (!tookNothing && !passing)) return spellBack(request, { ...turn, unclear: 0 }, how)
  const unclear = (request.unclearHeard ?? 0) + 1
  return { say: [unclear >= 2 ? L.unclearOffer({ guest: isGuest() || request.channel === 'kiosk' }) : L.unclear], phase: request.phase, asking: request.asking, unclear }
}

/**
 * Heard while listening wasn't sure the voice was the customer's, only a word or two, and no
 * answer to Assisa's question: most likely noise or her own voice from the speaker, just after she
 * asked ("Thank you." is a common mishearing of a quiet room). Not worth "Sorry, I didn't catch
 * that" before the customer has said anything: the chat quietly listens again instead. A yes or
 * a no, or anything that answers her, is never ignored.
 */
export function heardNothing(request: AssistedRequest, raw: string, how: How): boolean {
  const doubtful = how.spoken && !!how.heard && (how.heard.focus === 'unsure' || how.heard.overlap)
  if (!doubtful) return false
  const words = raw.match(/[\p{L}\d]+/gu) ?? []
  if (words.length > 2 || yesNo(raw)) return false
  return !!speaking(request.language, () => respond(request, raw, undefined, how)).unclear
}

/** After this many misses, a spoken email also goes in the typing box to correct. */
const EMAIL_MISSES = 2

/**
 * A spoken email is spelled back before it counts, so a customer who can't read the screen can
 * check it by ear: "Let me spell it back: A, D, E, 2, 2, 1, at gmail dot com. Is that right?"
 * (The rest of the form shows it masked, and the read-back never says it.) This catches a new
 * email however it came (an answer, a correction, a "no, it's …"), and asks before moving on;
 * "yes" then carries on exactly where Assisa was. A typed email is the customer's own: not spelled.
 */
function spellBack(request: AssistedRequest, turn: Turn, how: How): Turn {
  if (!how.spoken || !['ask', 'readback', 'correct'].includes(request.phase)) return turn
  const update = turn.values?.find((u) => u.key === 'email')
  const value = update?.value.value
  if (!value || update.value.skipped || update.value.checked || value === request.values.email?.value) return turn
  if (turn.asking?.key === 'email' && turn.asking.mode === 'check') return turn // already being checked
  const was = request.asking?.key === 'email' ? request.asking : undefined
  const misses = (was?.misses ?? 0) + (was?.mode === 'check' ? 1 : 0)
  const fix = !!was?.fix || request.phase !== 'ask' || !!request.asking?.fix
  const box = misses >= EMAIL_MISSES
  const lead = request.values.email?.value ? L.emailChanged : L.thanks
  const ask = L.spellBack({ spelled: spellEmail(value), box })
  const pre = removedLine(turn.say[0]) ? [turn.say[0]] : []
  return {
    ...turn,
    say: [...pre, `${lead} ${ask}`],
    phase: 'ask',
    asking: { key: 'email', mode: 'check', fix: fix || undefined, resume: was?.resume, misses, prefill: box ? value : undefined },
    readback: undefined,
  }
}

/** An amount said as an amount: with naira or a size word, or as (nearly) the whole answer. */
function plainAmount(text: string) {
  if (/naira|₦|\bngn\b|\bn\s?\d|\d\s?k\b|hundred|thousand|million|billion/i.test(text)) return true
  const words = text.toLowerCase().match(/[a-z]+|\d[\d,.]*/g) ?? []
  const numberish = words.filter((w) => /^\d/.test(w) || NUMBER_WORDS.has(w)).length
  return words.length > 0 && numberish / words.length >= 0.6
}
const NUMBER_WORDS = new Set('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety and it is was point half na'.split(' '))

function respondTo(request: AssistedRequest, raw: string, ai: Interpretation | undefined, how: How): Turn {
  const clean = redact(raw)
  const text = clean.text
  const base: Partial<Turn> = { customerText: text, removed: clean.removed ? { count: clean.removed, kinds: clean.kinds } : undefined }
  // Asked for a phone number, and an 11-digit number starting with 0 was removed: most likely the
  // phone number, misheard by a digit (a mobile number is kept; a BVN or NIN is not, so it stays removed).
  const askedPhone = request.phase === 'ask' && !!request.asking && formOf(request).fields.find((f) => f.key === request.asking!.key)?.kind === 'phone'
  const misheardPhone = askedPhone && clean.kinds.length === 1 && clean.kinds[0] === 'possible BVN/NIN' && /(?:^|\D)0\d{10}(?:\D|$)/.test(digitWords(raw).replace(/[\s-]/g, ''))
  if (misheardPhone) return { ...base, say: [L.misheardPhone], phase: 'ask', asking: request.asking }
  // A PIN, an OTP or a card's security code: taken out every time, and she says once, kindly, that
  // she never needs it (not again each time: the customer's own message shows it was left out).
  // A BVN, NIN or card number keeps its own line.
  const secret = clean.kinds.includes(SECRET_KIND)
  const pre = secret && !saidNeverNeeded(request) ? [L.secretNeverNeeded] : clean.kinds.some((k) => k !== SECRET_KIND) ? [L.sensitive] : []
  const t = norm(text)
  // At the kiosk nobody is beside the customer: she never offers a staff member "to fill it in".
  // What she can't read is left for the staff at the desk, who go through the form afterwards.
  const kiosk = request.channel === 'kiosk'
  const troubleTap = kiosk ? L.kioskTroubleTap : L.troubleTap
  const staffAddsMissing = kiosk ? L.kioskStaffAddsMissing : L.staffAddsMissing
  // Everything below asks, checks and reads back the details of this request's own form.
  const form = formOf(request)
  const complaint = isComplaint(form)
  const merge = (values: Values, updates: ValueUpdate[]) => mergeInto(values, updates, form)
  const nextStep = (values: Values) => stepFor(values, form)
  const read = readAI(ai, request.values, text, form)
  // The AI's suggested words for an off-script moment, if they pass the safety checks.
  const aiReply = safeReply(ai?.reply)
  /** The AI's reply, ending on the question (added if the reply doesn't already ask one). */
  const replyThen = (question: string) => (aiReply!.includes('?') ? aiReply! : `${aiReply} ${question}`)

  // Romantic, sexual or abusive, or anything else off the form: never played along with. Said
  // politely, then the question again; nothing in it is kept on the form.
  if (request.phase !== 'greet' && (offTopic(text) || read?.intent === 'off_topic')) return { ...base, ...offTheForm(request, form) }

  /** A correction, from the AI's reading when there is one, otherwise from the rules. */
  const fixFor = (current: string | undefined, includeNew: boolean): Correction | undefined => {
    if (!read) return guardVerified(correctionIn(request.values, text, current, { form }))
    const fix = aiChanges(read, request.values, current, includeNew, form)
    if (fix) return guardVerified(fix)
    // The AI saw a correction but nothing usable came of it (a letter swap, say): the rules may.
    // So may the customer's own words, when they put a word or digits right outright ("it is
    // Olumore, not Olumoro", "remove the word Number"), even if the AI read the message as an answer.
    const plain = !!(swapPair(text) || removedWord(text) || digitSwap(text))
    return read.intent === 'correction' || read.intent === 'add_detail' || plain ? guardVerified(correctionIn(request.values, text, current, { form })) : undefined
  }
  /** A detail confirmed against the bank's identity record is never changed by what the customer
   *  says: a different version is held for the staff member to check. */
  const guardVerified = (fix: Correction | undefined): Correction | undefined => {
    if (!fix || 'held' in fix && !('update' in fix)) return fix
    const locked = (key: string) => !!request.values[key]?.verified
    if ('ask' in fix) return locked(fix.ask.key) ? { held: { def: fix.ask } } : fix
    const all = [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c)
    const hit = all.find((c) => locked(c.def.key))
    if (!hit) return fix
    const held = { def: hit.def, said: hit.update.value.value }
    const rest = all.filter((c) => !locked(c.def.key))
    return rest.length ? { ...rest[0], also: rest.slice(1), then: fix.then, held } : { held, then: fix.then }
  }
  /** What Assisa says when the customer disputes the name on the bank's record: once in full, once
   *  briefly, then nothing more (the staff member is already reviewing it; no loop). */
  const heldLine = (h: { def: FieldDef; said?: string }) => {
    if (h.def.key !== 'customerName') return L.heldDetail({ label: h.def.label.toLowerCase() })
    const before = request.identity?.disputes ?? 0
    if (before === 0) return L.heldName
    if (before === 1) return L.heldNameAgain
    return ''
  }
  /** During the review, a question about one detail ("What about the type of transaction?"): say
   *  what it is (masked if private), or ask for it if it's missing. Never stored as a value. */
  const aboutDetail = (): Turn | undefined => {
    const named = mentionsIn(text, undefined, form)
    if (named.length !== 1 || !ABOUT.test(t) || CORRECTING.test(t)) return undefined
    const def = named[0].def
    const v = request.values[def.key]
    if (!v?.value) return { ...base, ...nextStep(request.values) }
    const said = sayValue(def, v.value)
    const what = def.label.toLowerCase()
    const line = said ? (def.spoken === 'masked' ? L.aboutDetailEndsIn({ label: what, said }) : L.aboutDetailIs({ label: what, value: said })) : L.aboutDetailOnScreen({ label: what })
    return { ...base, say: [...pre, `${line} ${L.anythingElseToChange}`], phase: 'correct' }
  }
  /** After a change during the review: ask for anything still missing or unsure (the gate);
   *  otherwise update the card on screen and ask about other changes, without reading it all again. */
  const reviewAfter = (merged: Values): Pick<Turn, 'say' | 'phase'> & Partial<Turn> => {
    const step = nextStep(merged)
    if (!step.readback) return step
    return { say: [L.reviewUpdated], phase: 'correct', asking: null, readback: true }
  }
  /** The AI's fuller account of what happened, if this message added to it. */
  const storyUpdate = (): ValueUpdate[] =>
    complaint && read?.story && read.story !== request.values.description?.value
      ? [{ key: 'description', value: { value: read.story, source: 'ai-inferred', heard: [request.values.description?.heard ?? request.values.description?.value, text].filter(Boolean).join(' ') } }]
      : []

  /** Fix a detail the customer corrected, then carry on with `after`; or ask for the right value. */
  const applyCorrection = (fix: Correction, after: (merged: Values) => Pick<Turn, 'say' | 'phase'> & Partial<Turn>, askAs: Partial<Asking>): Turn => {
    if ('ask' in fix) {
      return { ...base, say: [...pre, askLine(fix.ask, !!fix.adding), hint(fix.ask)].filter(Boolean), phase: 'ask', asking: { key: fix.ask.key, mode: 'ask', ...askAs } }
    }
    const all = 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
    const updates = all.map((c) => c.update)
    // A change to a verified detail is held for the staff member, not applied.
    const held = fix.held
    const staffCheck = held ? { key: held.def.key, said: held.said } : undefined
    const lines = [all.length ? correctionLines(all) : '', held ? heldLine(held) : ''].filter(Boolean)
    // Another detail they said is wrong, with no new value yet: ask for it next, then carry on.
    if (fix.then) {
      return { ...base, values: updates, staffCheck, say: [...pre, ...lines, askLine(fix.then, false), hint(fix.then)].filter(Boolean), phase: 'ask', asking: { key: fix.then.key, mode: 'ask', ...askAs } }
    }
    const next = after(merge(request.values, updates))
    return { ...base, values: updates, staffCheck, ...next, say: [...pre, ...lines, ...next.say] }
  }

  /** Asked which of two answers is right ("ATM debited, no cash", or a transfer on the app): the
   *  one the customer says wins. The other is put right when only one answer fits it, or asked
   *  again. Nothing clear: asked again, then the buttons and the staff member. */
  const settleClash = (asking: Asking): Omit<Turn, 'customerText'> => {
    const clash: Clash | undefined = clashIn(request.values, form)
    // Already settled some other way (the staff member changed one): carry on.
    if (!clash) return nextStep(request.values)
    const side = pickSide(L, request.values, form, clash, text, read?.values)
    if (!side) {
      const tries = (asking.tries ?? 0) + 1
      const again = aiReply && tries < 3 ? replyThen(clashQuestion(L, request.values, clash)) : tries >= 2 ? troubleTap : L.clashAgain
      return { say: [...pre, again], phase: 'ask', asking: { ...asking, key: clash.key, clash: clash.with, tries } }
    }
    // Another answer named in full ("Transfer not received") or said plainly ("it never reached
    // him") instead: that is the answer for what happened. A word in passing ("transfer") is not.
    const options = field(form, clash.key)?.options ?? []
    const named = side !== 'known' ? undefined
      : options.find((o) => norm(text).includes(norm(o))) ?? (clash.key === 'complaintType' ? complaintTypeIn(text)?.value : undefined)
    const fits = (value: string) => !clashIn({ ...request.values, [clash.key]: { value, source: 'customer', at: 0 } }, form)
    const instead = named && named !== request.values[clash.key]?.value && fits(named) ? named : undefined
    const { updates, changed } = settle(request.values, form, clash, side, instead)
    // What happened was cleared: a failed transfer in their own story is offered as a check (once;
    // never if Assisa already asked it).
    if (complaint && side === 'known' && clash.key === 'complaintType' && !instead) {
      const guess = understand(request.values.description?.value ?? '').complaintType
      const asked = !!guess && !!L.means[guess.value] && request.chat.some((m) => m.from === 'assistant' && m.text.includes(L.means[guess.value]))
      if (guess && guess.value !== request.values[clash.key]?.value && fits(guess.value) && !asked) {
        const at = updates.findIndex((u) => u.key === clash.key)
        updates[at] = { key: clash.key, value: { value: guess.value, source: 'ai-inferred', confidence: Math.min(guess.confidence, UNSURE_GUESS), heard: request.values.description?.value?.slice(0, 300) } }
      }
    }
    const merged = merge(request.values, updates)
    // What it was now, all of it ("an ATM withdrawal at an ATM").
    const what = described(L, merged, agreeing(form))
    const next = asking.fix ? reviewAfter(merged) : nextStep(merged)
    return { values: updates, ...next, say: [...pre, L.clashSettled({ what, changed }), ...next.say] }
  }

  switch (request.phase) {
    case 'greet': {
      if (/paper/.test(t)) return { ...base, say: [...pre, L.chosePaper], phase: 'closed' }
      const choice: NoticeChoice | undefined =
        /staff|help me|you fill|fill it|someone|type for me|una help me|make (dem|una|you) (help|fill)/.test(t) ? 'staff-assisted' :
        /type|write|text|tap/.test(t) ? 'text-touch' :
        /speak|talk|voice|say|mic|i wan talk|make i talk/.test(t) ? 'voice-or-text' : undefined
      if (!choice) return { ...base, say: [...pre, L.chooseHow], phase: 'greet' }
      const next = afterChoice(choice)
      return { ...base, notice: choice, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'name': {
      const said = statedDetails(text, form).find((s) => s.def.key === 'customerName')?.value ?? parseAnswer(fieldDef('customerName'), text)
      const fromAI = read?.values.get('customerName')
      // Never a shorter or different-looking name than the customer said: the AI's reading counts only
      // if it keeps every part ("Ogunde Ìkẹyìn" is not "Ogunde"). A spelled name is the customer's
      // own: it always wins.
      const spelled = !!readName(text)?.spelled.length
      const { name, title, unsure } = cleanName(!spelled && fromAI && (!said || fromAI.split(/\s+/).length >= said.split(/\s+/).length) ? fromAI : said, how.spoken && !spelled)
      if (!name) {
        /*
         * Not a name — but they came here for something, and they have just said it. The name is
         * only the first question, not a gate: what they said is kept as their story (so the
         * questions that follow already know it), and she asks for the name once more, gently.
         * Before this, a customer who opened with "I was charged twice" was told she hadn't caught
         * their name, and the words they said were dropped.
         */
        const kept = withoutStatements(text, statedDetails(text, form)).trim()
        // Only words of their own: their voice heard back ("Sorry, would you like to …" is what
        // Assisa just said), or a manners word, is not an account of anything.
        const echo = /^(sorry|excuse me|pardon|please|thanks?|thank you)\b/i.test(kept)
        // A few words of their own at this point are what they came for far more often than not
        // ("My ATM swallowed my card" is a story the story-words list doesn't know), so anything of
        // three words or more that isn't manners or her own voice is kept.
        const enough = kept.split(/\s+/).filter(Boolean).length >= 3
        const story = !isStall(text) && !echo && kept && (looksLikeStory(kept) || enough) ? kept : undefined
        if (story) {
          // Keep it as their account of what happened, and whatever it plainly says (what happened,
          // how much, when), so the questions that follow know it. Without this the words were
          // stored and never used, and the customer was asked to tell it all again.
          return {
            ...base,
            narrative: story,
            values: storyValues(story, text, form, request.values),
            // (Said back in plain words where a secret was taken out of it, not with the record's marker.)
            say: [...pre, L.nameButFirst({ story: removedKindly(story, L) }), L.askName],
            phase: 'name',
          }
        }
        // Just a hesitation ("erm", "sorry", "pardon"): listening, not a failure. No scolding.
        if (isStall(text)) return { ...base, say: [...pre, L.nameWhenever()], phase: 'name' }
        return { ...base, say: [...pre, aiReply ? replyThen(L.askName) : L.nameNotCaught], phase: 'name' }
      }
      const updates: ValueUpdate[] = [{ key: 'customerName', value: { value: name, source: 'customer', heard: text.trim().slice(0, 200), ...(title && { title }) } }]
      // One turn can hold the name AND what happened ("My name is …, I transferred two million
      // naira yesterday through the app, but …"): the rest is kept as their story, with whatever it
      // plainly says, so nothing is asked twice.
      const told = storyBesideName(text, form, request.values)
      if (told) updates.push(...told.values)
      const heard = told ? [told.heard] : []
      const narrative = told ? { narrative: told.story } : {}
      // A spoken name can be misheard, especially a Yoruba, Igbo or Hausa one: say it back first. One
      // she can't be sure of is shown in the box, and she asks for it spelled or typed.
      if (how.spoken) {
        if (unsure) return { ...base, ...narrative, values: updates, say: [...pre, ...heard, L.nameSpellOrType], phase: 'ask', asking: { key: 'customerName', mode: 'check', resume: 'name', prefill: name } }
        return { ...base, ...narrative, values: updates, say: [...pre, ...heard, L.nameCheck({ name: nameWithLetters(name) })], phase: 'ask', asking: { key: 'customerName', mode: 'check', resume: 'name' } }
      }
      const next = afterName(merge(request.values, updates), form, request.channel === 'kiosk')
      return { ...base, ...narrative, values: updates, say: [...pre, ...heard, ...next.say], phase: next.phase, asking: next.asking ?? null, readback: next.readback, nameConfirmed: { tries: 0, typed: true } }
    }

    case 'identity': {
      const fix = fixFor(undefined, true)
      if (fix) return applyCorrection(fix, () => ({ say: [L.identityConfirming], phase: 'identity' }), { resume: complaint ? 'story' : undefined })
      return { ...base, say: [...pre, L.identityBearWithMe], phase: 'identity' }
    }

    case 'story': {
      if (!complaint) return { ...base, ...nextStep(request.values) }
      // Corrections come first: "that name is not correct, my name is …" is not a request for
      // another service ("update my details").
      const fix = fixFor(undefined, false)
      const other = fix ? undefined : read ? read.other : otherService(text)
      if (other) return { ...base, ...offerOther(other, request.values, form, kiosk) }
      // Take out "my name is …" and the like first: only what's left can be their story.
      const stated = statedDetails(text, form)
      const story = read?.story ?? withoutStatements(text, stated)
      // Details from the story itself (amount, date…) are guesses below; only changes to details
      // already given are corrections here.
      const isStory = read ? read.intent === 'story' || !!read.story : looksLikeStory(story)
      if (fix && !('update' in fix && isStory)) return applyCorrection(fix, () => ({ say: [L.tellWhatHappened], phase: 'story' }), { resume: 'story' })
      if (!isStory) {
        // Not a story: they repeated a detail we have, said something short, or something unrelated.
        if (aiReply && !stated.length) return { ...base, say: [...pre, replyThen(L.whatHelp)], phase: 'story' }
        const lead = stated.length ? L.haveThat : L.didntFollow
        return { ...base, say: [...pre, `${lead} ${L.storyPrompt}`], phase: 'story' }
      }
      // A correction and a story in one breath: fix the detail, then take the story.
      const fixed = fix && 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
      const before = merge(request.values, fixed.map((c) => c.update))
      const g = understand(story)
      // The AI's checked values for this story take the place of the rules' guesses.
      for (const [key, value] of read?.values ?? []) {
        if (key in GUESSABLE) g[key as keyof Understanding] = { value, confidence: read?.evidence.get(key) ?? UNCONFIRMED, heard: read?.heard.get(key) }
      }
      // What happened to the money is unclear ("it went through, but my balance didn't change"):
      // no complaint type is kept, not even the AI's; Assisa asks (below).
      if (outcomeUnclear(text) || outcomeUnclear(story)) delete g.complaintType
      const updates = [...fixed.map((c) => c.update), ...guessesToUpdates(g, (key) => !fixed.some((c) => c.def.key === key) && (!before[key] || before[key].source === 'ai-inferred'))]
      // Anything else they said outright in the story (an email, say), for details still empty.
      for (const [key, value] of read?.values ?? []) {
        if (!(key in GUESSABLE) && !before[key]?.value && !updates.some((u) => u.key === key) && (read?.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
      }
      // The AI's tidied account is marked as AI; the customer's exact words are kept beside it.
      updates.push({ key: 'description', value: read?.story ? { value: story, source: 'ai-inferred', heard: text } : { value: story, source: 'customer' } })
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      // What happened to the money is unclear: ask, with the options, instead of choosing one.
      if (outcomeUnclear(story) && next.asking?.key === 'complaintType' && next.asking.mode === 'ask') {
        next.say = [L.clarifyOutcome]
        next.asking = { ...next.asking, tries: 1 } // asked once: not again in the same words
      }
      const fixedSay = fixed.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
      return { ...base, narrative: story, values: updates, say: [...pre, ...fixedSay, acknowledge(g, text), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'ask': {
      const asking = request.asking
      if (!asking) return { ...base, ...nextStep(request.values) }
      const def = field(form, asking.key)
      if (!def) return { ...base, ...nextStep(request.values) }
      if (asking.clash) return { ...base, ...settleClash(asking) }
      if (def.key === 'customerName' && !asking.fix) {
        const named = nameTurn(request, asking, text, read, how)
        if (named) return { ...base, ...named, say: [...pre, ...named.say] }
      }
      // "Same as my account name", "the same as the telephone number": that detail's answer.
      const same = asking.mode === 'ask' && !asking.detail ? sameAs(text, def, form, request.values) : undefined
      if (same) {
        const updates: ValueUpdate[] = [{ key: def.key, value: { value: same.value, source: 'customer', heard: text.trim().slice(0, 300) } }]
        const next = nextStep(merge(request.values, updates))
        // Too long for the boxes on the form (an email in 24 boxes): written whole there, smaller.
        const small = fitsBoxes(def, same.value) ? '' : ` ${L.writtenSmaller}`
        return { ...base, values: updates, say: [...pre, `${L.sameAs({ from: inSentence(same.label), label: inSentence(def.label) })}${small}`, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      if (asking.detail) {
        // What goes in the space beside the option they chose ("Others (Specify)"): kept with it.
        const detail = freeText(text, 120)
        if (!detail && (asking.tries ?? 0) < 1) return { ...base, say: [...pre, L.whichWriteInAgain({ label: def.label.toLowerCase() })], phase: 'ask', asking: { ...asking, tries: 1 } }
        const updates: ValueUpdate[] = detail ? [{ key: def.key, value: { value: `${asking.detail}: ${detail}`, source: 'customer', heard: text.trim().slice(0, 300) } }] : []
        const next = nextStep(merge(request.values, updates))
        const said = detail ? L.notedWriteIn({ detail }) : kiosk ? L.kioskStaffWritesIn : L.staffWritesIn
        return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      // The answer to this question: the AI's checked value, or the rules' own reading (unless the
      // AI is sure the message is something else, like a correction or a story).
      // She has just asked "Which day last week was it?": a bare "Tuesday" is last week's Tuesday,
      // not the latest one (so nobody's reading of the word alone is used).
      const within = def.kind === 'date' && asking.mode === 'ask' ? dayAskedWithin(request, text) : undefined
      const fromAI = within ? undefined : read?.values.get(def.key)
      const whole = within?.value ?? fromAI ?? (read && read.intent !== 'answer' && read.intent !== 'yes' && read.intent !== 'no' ? undefined : parseAnswer(def, text))
      // Corrections come first: the customer may be putting an earlier detail right, whatever was
      // asked. (If they answered this question too, details never given are noted with the answer.)
      const fix = fixFor(def.key, !whole)
      // Another service only when it isn't a correction.
      const other = fix ? undefined : read ? read.other : def.key === 'complaintType' ? otherService(text) : undefined
      if (other) return { ...base, ...offerOther(other, request.values, form, kiosk) }
      // With a correction in the message, only the part before it can answer this question:
      // "123 Main Street. Also, my phone number is wrong." → the address is "123 Main Street".
      // Only a real answer counts: talk about the mistake ("Oh, I think there's a mistake.") is not
      // an answer to this question, and neither is anything the AI says isn't an answer.
      const split = !fromAI && !!fix && mentionsIn(text, def.key, form).length > 0
      const own = split ? answerPart(text, def.key, form) : text
      const ownIsAnswer = !split || ((!read || read.intent === 'answer') && !!own && !CORRECTING.test(norm(own)) && !/\b(mistake|mistaken|wrong|i think)\b/i.test(own))
      const direct = split ? (ownIsAnswer ? parseAnswer(def, own) : undefined) : whole
      if (fix && direct && (fromAI || split) && asking.mode === 'ask' && !asking.fix && asking.resume !== 'story' && !('held' in fix && 'update' in fix)) {
        // A correction and this question's answer in one breath: take both, then carry on.
        const all = 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
        const updates = [...all.map((c) => c.update), { key: def.key, value: { value: direct, source: 'customer' as const } }, ...storyUpdate()]
        const lines = [echo(def, direct, form), all.length ? correctionLines(all) : ''].filter(Boolean)
        if ('held' in fix && !('update' in fix)) lines.push(heldLine(fix.held))
        const then = 'ask' in fix ? fix.ask : fix.then
        if (then) return { ...base, values: updates, say: [...pre, ...lines, askLine(then, false), hint(then)].filter(Boolean), phase: 'ask', asking: { key: then.key, mode: 'ask' } }
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, ...lines, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
      if (fix) {
        return applyCorrection(
          fix,
          (merged) =>
            asking.fix ? reviewAfter(merged)
            : asking.mode === 'check' && merged[def.key] ? { say: [checkQuestion(def, merged[def.key])], phase: 'ask', asking }
            : { say: [worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })], phase: 'ask', asking: { ...asking, tries: 0 } },
          { resume: asking.resume, fix: asking.fix },
        )
      }
      const updates: ValueUpdate[] = []
      let said = L.thanks
      let nameConfirmed: Turn['nameConfirmed']

      // An optional detail the customer doesn't have.
      // "I don't have one" needs the customer's own words saying so; the AI's reading alone isn't
      // enough (a phone number given to the email question is not "no email").
      const saysNo = declines(text) || /\b(no|not|none|nothing|don(?:'|’)?t|haven(?:'|’)?t|without|no get|i no)\b/.test(t)
      const declined = (read ? read.declined.has(def.key) || read.intent === 'decline' : declines(text)) && saysNo
      if (!def.required && asking.mode === 'ask' && !direct && declined) {
        updates.push({ key: def.key, value: { value: '', source: 'customer', skipped: true } })
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, natural('declined', { filler: true }), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }

      if (asking.mode === 'check') {
        const answer = read?.intent === 'yes' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
        const have = request.values[def.key]
        if (direct && answer !== 'yes' && have?.value === direct) {
          // What they said still comes to the same value: nothing was corrected, so don't say it was.
          // Ask plainly, and how to say it differently if it's wrong.
          const now = sayValue(def, direct)
          const ask = now ? L.stillHave({ value: now }) : L.isOnScreenRight({ label: def.label.toLowerCase() })
          return { ...base, say: [...pre, `${ask} ${L.tellRight({ label: def.label.toLowerCase() })} ${hint(def)}`.trim()], phase: 'ask', asking }
        }
        if (direct && answer !== 'yes') {
          updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
          const now = sayValue(def, direct)
          said = now ? L.sorryCorrectedTo({ value: now }) : L.sorryCorrectedOnScreen
        } else if (answer === 'yes') {
          updates.push({ key: def.key, value: { ...request.values[def.key], checked: true } })
          said = L.thanks
          if (def.key === 'customerName' && !asking.fix) nameConfirmed = { tries: asking.tries ?? 0 }
        } else if (answer === 'no' && asking.guess) {
          // Not their guess after all: "Not sure" where the question has it, or the question again.
          if (def.options?.includes('Not sure')) {
            const unsure: ValueUpdate[] = [{ key: def.key, value: { value: 'Not sure', source: 'customer', heard: text.trim().slice(0, 300) } }]
            const next = nextStep(merge(request.values, unsure))
            return { ...base, values: unsure, say: [...pre, echo(def, 'Not sure', form), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
          }
          const clear: ValueUpdate[] = [{ key: def.key, value: { value: '', source: 'customer' } }]
          return { ...base, values: clear, say: [...pre, `${L.thatsOkay} ${worded(def).simpler ?? worded(def).question ?? ''}`.trim()], phase: 'ask', asking: { key: def.key, mode: 'ask', unsure: true, tries: 0, resume: asking.resume, fix: asking.fix } }
        } else if (answer === 'no') {
          const again =
            def.key === 'customerName' ? L.spellOrTypeName
            : def.options ? `${L.sorryAboutThat} ${worded(def).simpler ?? worded(def).question}`
            : L.whatsTheRight({ label: def.label.toLowerCase() })
          return { ...base, say: [...pre, again, def.options || def.key === 'customerName' ? '' : hint(def)].filter(Boolean), phase: 'ask', asking: { key: def.key, mode: 'ask', resume: asking.resume, fix: asking.fix, misses: (asking.misses ?? 0) + 1 } }
        } else {
          return { ...base, say: [...pre, aiReply ? replyThen(checkQuestion(def, request.values[def.key])) : L.yesOrNo], phase: 'ask', asking }
        }
      } else {
        // Asked what happened, and the answer leaves it unclear: ask, don't pick a type.
        // "So I think it is something else" is a plain answer, even with the unclear part before it.
        // Asked once already: don't repeat the same question; offer the buttons and the staff member.
        if (def.key === 'complaintType' && outcomeUnclear(text) && !OPTION_WORDS['Something else'].test(t)) {
          if (asking.tries) return { ...base, say: [...pre, troubleTap], phase: 'ask', asking: { ...asking, tries: asking.tries + 1 } }
          return { ...base, say: [...pre, L.clarifyOutcome], phase: 'ask', asking: { ...asking, tries: 1 } }
        }
        if (def.key === 'complaintType' && outcomeUnclear(text)) {
          updates.push({ key: def.key, value: { value: 'Something else', source: 'customer', heard: text.trim().slice(0, 300) } })
          const next = nextStep(merge(request.values, updates))
          return { ...base, values: updates, say: [...pre, echo(def, 'Something else', form), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
        }
        if (!direct) {
          // Only thanks or a kind word ("thank you", "you're very helpful"): thanked politely, then
          // the question again (the AI's own polite reply, when there is one).
          if (kindWords(text) && !aiReply) return { ...base, say: [...pre, `${L.kindOfYou} ${worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })}`], phase: 'ask', asking }
          // "Good morning": greeted back, warmly, then the question again — not written into the form.
          if (blessingGiven(text) && !aiReply) return { ...base, say: [...pre, `${L.blessingBack} ${worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })}`], phase: 'ask', asking }
          if (helloThere(text) && !aiReply) return { ...base, say: [...pre, `${L.goodToSeeYou} ${worded(def).question ?? L.whatIsThe({ label: def.label.toLowerCase() })}`], phase: 'ask', asking }
          // "Yes, I have it": they have it, so ask them to say it, like a person would.
          const saysYes = read ? read.intent === 'yes' : yesNo(text) === 'yes'
          const askFor = worded(def).askFor
          if (saysYes && askFor) return { ...base, say: [...pre, askFor], phase: 'ask', asking: { ...asking, tries: 0 } }
          const tries = (asking.tries ?? 0) + 1
          // "I don't have it" for a detail an uploaded form needs: move on, and leave it for the staff
          // member (the form can't be sent without it). Asking again would only go round in circles.
          if (!complaint && def.required && asking.mode === 'ask' && /\b(?:don'?t|do not|dont|no)\s+(?:have|get|know)\b|\bhaven'?t got\b/.test(t)) {
            const skipped: ValueUpdate[] = [{ key: def.key, value: { value: '', source: 'customer', skipped: true, heard: text.trim().slice(0, 300) } }]
            const next = nextStep(merge(request.values, skipped))
            return { ...base, values: skipped, say: [...pre, staffAddsMissing, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
          }
          if (def.kind === 'date' && tries <= 2) {
            // A day the calendar doesn't have ("31 February"): said kindly, and asked again. It is
            // never rolled over to the next real day (it used to become 3 March on the form).
            const noSuchDay = impossibleDate(own)
            if (noSuchDay) {
              return { ...base, say: [...pre, `${L.dateNotReal({ heard: noSuchDay })} ${worded(def).simpler ?? worded(def).question ?? L.dateWhichDay}`], phase: 'ask', asking: { ...asking, tries } }
            }
            // "Last week", "last month", "a few days ago": a week or a month is not a day, and she
            // does not choose one for them. She asks which day.
            const vague = vagueDay(own)
            if (vague) return { ...base, say: [...pre, whichDay(vague)], phase: 'ask', asking: { ...asking, tries } }
          }
          // "Not sure" / "I don't know" for a detail the form needs: help, don't pretend it was noted.
          if (UNSURE.test(t) && !aiReply) {
            return { ...base, say: [...pre, L.thatsOkayUnsure({ question: worded(def).simpler ?? worded(def).question ?? '', kiosk }).replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
          }
          // Something off-script (a question, "why do you need that?", an aside): the AI's checked reply.
          if (aiReply && tries <= 3) return { ...base, say: [...pre, replyThen(worded(def).simpler ?? worded(def).question ?? '')], phase: 'ask', asking: { ...asking, tries } }
          // They didn't understand, or it didn't work the first time: ask again in simpler words.
          // Don't repeat the same thing after that: offer the buttons and the staff member.
          const lost = LOST.test(t)
          // Still nothing after asking twice: stop going round in circles on the same question and
          // let it go to the counter. Without this the conversation had no way out of a question it
          // could not read — the customer repeated themselves, and Assisa repeated that she was
          // having trouble, for as long as they were willing to type (seen on the home address at
          // /try, where a one-word answer never passes the bar and the question never moves on).
          if (tries > 2) {
            const skipped: ValueUpdate[] = [{ key: def.key, value: { value: '', source: 'customer', skipped: true, heard: text.trim().slice(0, 300) } }]
            const next = nextStep(merge(request.values, skipped))
            // (At the kiosk the question's answers are no longer on the screen once she has moved
            // on, so she doesn't say to tap one of them.)
            return { ...base, values: skipped, say: [...pre, kiosk ? staffAddsMissing : def.options ? L.troubleTap : L.staffAddsMissing, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
          }
          const again =
            tries === 1 || lost
              ? `${lost ? L.putAnotherWay : natural('clarify', { filler: true })} ${worded(def).simpler ?? worded(def).question ?? ''} ${worded(def).askFor ? '' : hint(def)}`
              : def.options ? troubleTap : kiosk ? L.kioskTroubleType : L.troubleType
          return { ...base, say: [...pre, again.replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
        }
        // "I don't know, but I think they transferred it": a guess, not an answer. Never written as
        // fact: she asks once ("Shall I put transfer?"), and only a yes puts it on the form.
        if (asking.mode === 'ask' && UNSURE.test(t) && direct !== 'Not sure') {
          const v: FieldValue = { value: direct, source: 'ai-inferred', confidence: 0, heard: own.trim().slice(0, 300), at: 0 }
          return { ...base, values: [{ key: def.key, value: v }], say: [...pre, def.key === 'complaintType' ? checkQuestion(def, v) : L.guessCheck({ value: guessWords(def, v) })], phase: 'ask', asking: { ...asking, mode: 'check', guess: true, tries: 0 } }
        }
        const evidence = within && direct === within.value ? within.confidence : fromAI && direct === fromAI ? (read?.evidence.get(def.key) ?? UNCONFIRMED) : ruleEvidence(def, own, direct)
        if (evidence < LOW_CONFIDENCE) {
          // Only the AI reads it this way, or the words could be read two ways: ask the customer
          // before it counts, with their own words beside her reading of them.
          const heard =
            (within && direct === within.value ? within.heard : undefined) ??
            (def.kind === 'money' ? amountIn(own, true)?.heard : undefined) ??
            read?.heard.get(def.key) ??
            date(own)?.heard ??
            own
          const v: FieldValue = { value: direct, source: 'ai-inferred', confidence: evidence, heard, at: 0 }
          return { ...base, values: [{ key: def.key, value: v }], say: [...pre, checkQuestion(def, v)], phase: 'ask', asking: { ...asking, mode: 'check', tries: 0 } }
        }
        // Written one letter to a box on the form, and too long for its boxes: ask for a shorter one
        // (twice at most; then the staff member helps shorten it on the form).
        const tooLong = !fitsBoxes(def, direct)
        if (tooLong) {
          const room = def.place?.cells?.length ?? 0
          if ((asking.tries ?? 0) < 2) {
            return { ...base, say: [...pre, L.tooLong({ room, address: def.kind === 'address' })], phase: 'ask', asking: { ...asking, tries: (asking.tries ?? 0) + 1 } }
          }
        }
        // "Not sure" is an answer only after the options were offered once.
        if (direct === 'Not sure' && !asking.unsure) {
          return { ...base, say: [...pre, `${L.thatsOkay} ${worded(def).simpler ?? worded(def).question ?? ''}`.trim()], phase: 'ask', asking: { ...asking, unsure: true, tries: 0 } }
        }
        updates.push({ key: def.key, value: { value: direct, source: 'customer', heard: own.trim().slice(0, 300) } })
        said =
          direct === 'Not sure' ? L.markNotKnown
          : tooLong ? (kiosk ? L.kioskStaffShortens : L.staffShortens)
          : echo(def, direct, form)
      }

      // Keep anything else the customer volunteered for details still missing.
      if (read) {
        for (const [key, value] of read.values) {
          if (key !== def.key && !request.values[key]?.value && (read.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
        }
        updates.push(...storyUpdate())
      } else {
        updates.push(...guessesToUpdates(understand(text), (key) => key !== def.key && !request.values[key] && !!field(form, key)))
        // They explained more about what happened while answering: add it to their own words.
        const story = request.values.description?.value ?? ''
        if (complaint && STORY_FIELDS.has(def.key) && text.split(/\s+/).length >= 10 && looksLikeStory(text) && !story.includes(text)) {
          updates.push({ key: 'description', value: { value: story ? `${story} ${text}` : text, source: 'customer' } })
        }
      }
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      // This answer doesn't fit one already given: not noted as if all were well. Only the answer
      // itself is kept (nothing guessed from it), and Assisa asks which one is right.
      const clashes = (step: typeof next) => !!step.asking?.clash && [step.asking.key, ...step.asking.clash].includes(def.key)
      if (clashes(next) && !asking.resume) {
        const answer = updates.filter((u) => u.key === def.key)
        const step = nextStep(merge(request.values, answer))
        if (clashes(step)) return { ...base, values: answer, say: [...pre, ...step.say], phase: step.phase, asking: step.asking, readback: step.readback }
      }
      if (asking.resume === 'name') {
        // The name is settled (confirmed, corrected or spelled): on to the identity check.
        const after = afterName(merged, form, request.channel === 'kiosk')
        return { ...base, values: updates, say: [...pre, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback, nameConfirmed }
      }
      if (asking.resume === 'story' && complaint) {
        // Asked because the customer corrected it before telling their story: back to the story.
        return { ...base, values: updates, say: [...pre, said, L.tellWhatHappened], phase: 'story', asking: null, nameConfirmed }
      }
      if (asking.fix) {
        // A correction during the review: say what changed, update the card, ask about more changes.
        const after = reviewAfter(merged)
        const line = updates[0] && updates[0].key === def.key ? correctionLines([{ def, update: updates[0] }]) : L.correctedThat
        return { ...base, values: updates, say: [...pre, line, ...after.say], phase: after.phase, asking: after.asking ?? null, readback: after.readback }
      }
      // An option with a space to write in beside it ("Others (Specify) ______"): which one?
      const chosen = updates.find((u) => u.key === def.key)?.value.value
      if (chosen && def.place?.writeIn?.[chosen] && !request.values[def.key]?.value?.startsWith(`${chosen}:`)) {
        return { ...base, values: updates, say: [...pre, said, L.whichWriteIn({ label: def.label.toLowerCase() })], phase: 'ask', asking: { key: def.key, mode: 'ask', detail: chosen } }
      }
      return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback, nameConfirmed }
    }

    case 'other': {
      const answer = read?.intent === 'yes' || read?.intent === 'story' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
      if (answer === 'yes' || (complaint && /complain|transaction|debit|transfer|atm/.test(t))) {
        if (!complaint) {
          const next = nextStep(request.values)
          return { ...base, ...next, say: [...pre, L.carryOn, ...next.say] }
        }
        return { ...base, say: [...pre, L.tellInOwnWords], phase: 'story' }
      }
      if (answer === 'no' || /that'?s all|nothing/.test(t)) {
        return { ...base, say: [...pre, (kiosk ? L.kioskStaffHelpsOther : L.staffHelpsOther)({ to: to(request.values) })], phase: 'closed' }
      }
      const carryOn = complaint ? L.haveComplaint : L.carryOnForm({ form: formTitle(form) })
      return { ...base, say: [...pre, aiReply ? replyThen(carryOn) : `${carryOn} ${L.sayYesOrNo}`], phase: 'other' }
    }

    case 'readback': {
      // "That's all", "I'm done": ask plainly, never take it as the confirmation.
      if (DONE.test(t) && !/\b(yes|correct|right|confirm)\b/.test(t)) return { ...base, say: [...pre, L.justToConfirm], phase: 'readback' }
      // "What about the type of transaction?": answer about that detail, don't store it as a value.
      const about = aboutDetail()
      if (about) return about
      // A correction comes before any yes: "Okay, change the amount to 5000" changes the amount and
      // shows the review again; it never confirms the form with the old amount. The customer's own
      // words can ask for a change the usual signs miss ("change the amount…", "make it 5000", a
      // new number after "okay"), so those are read as a correction here too.
      const asksChange = wantsChange(text)
      const newValue = saysNewValue(text, request.values, form)
      const fix = fixFor(undefined, true) ?? (asksChange || newValue ? guardVerified(correctionIn(request.values, text, undefined, { assume: true, form })) : undefined)
      if (fix) return applyCorrection(fix, reviewAfter, { fix: true })
      // What the AI understood is honoured: a correction, a question or a no is never the yes,
      // whatever words are in it. Its yes still has to survive the customer's own words (no doubt,
      // question, "not" or change in them); without it, only a plain yes counts.
      const aiCorrects = !!read && (read.intent === 'correction' || read.intent === 'add_detail' || read.correcting.size > 0 || read.askFor.length > 0 || !!ai?.details.some((d) => d.is_correction) || !!ai?.ask_for.length)
      const aiNotYes = aiCorrects || (!!read && ['question', 'no', 'decline', 'other_service'].includes(read.intent))
      const yes = !aiNotYes && !newValue && (read?.intent === 'yes' ? !hedged(text) : plainYes(text))
      if (yes && request.identity?.state === 'needs-review') {
        return { ...base, say: [...pre, L.reviewNameFirst], phase: 'readback' }
      }
      // Nothing is confirmed while a required detail is missing or unsure: ask for it first.
      const gap = yes ? nextStep(request.values) : undefined
      if (gap && !gap.readback) return { ...base, ...gap, say: [...pre, ...gap.say] }
      if (yes) {
        return { ...base, say: [...pre, request.channel === 'kiosk' ? L.kioskConfirmed({ to: to(request.values), guest: isGuest() }) : L.confirmed({ to: to(request.values), guest: isGuest(), looking: looksInto(request) })], phase: 'confirmed', confirm: true }
      }
      // Something is wrong or to be changed, but not which detail or what to: ask which one.
      if (read?.intent === 'no' || yesNo(text) === 'no' || asksChange || newValue || aiCorrects) return { ...base, say: [...pre, L.noProblemWhichToCorrect], phase: 'correct' }
      if (aiReply) return { ...base, say: [...pre, replyThen(L.isEverythingCorrect)], phase: 'readback' }
      // Not sure, or wants a moment: no hurry, and what to do next.
      return { ...base, say: [...pre, doubts(text) ? L.takeYourTimeCheck : L.sayYesIfCorrect], phase: 'readback' }
    }

    case 'correct': {
      // After "something is wrong": find which detail(s) from what they say (the AI's reading
      // first), and the new value if they gave it. Never guess the detail.
      const fix = guardVerified((read && aiChanges(read, request.values, undefined, true, form)) || correctionIn(request.values, text, undefined, { assume: true, form }))
      if (fix) return applyCorrection(fix, reviewAfter, { fix: true })
      const about = aboutDetail()
      if (about) return about
      // "No, that's all" (or "yes, that's correct") to "anything else?": now the final confirmation
      // (or what's still missing). A bare "yes" means there is more to change.
      if (DONE.test(t) || yesNo(text) === 'no' || /\b(correct|right|fine|all good|okay now)\b/.test(t)) {
        const step = nextStep(request.values)
        if (!step.readback) return { ...base, ...step }
        // A corrected critical detail is named, so the customer confirms it explicitly.
        const corrected = readbackCard(request.values, form).filter((row) => row.corrected).map((row) => {
          const def = field(form, row.key)!
          return L.correctedItem({ label: row.label.toLowerCase(), said: sayValue(def, request.values[row.key].value) })
        })
        return { ...base, say: [...pre, L.correctNow({ corrected: corrected.length ? L.both({ items: corrected }) : '' })], phase: 'readback' }
      }
      if (yesNo(text) === 'yes') return { ...base, say: [...pre, L.ofCourseWhichToCorrect], phase: 'correct' }
      if (aiReply) return { ...base, say: [...pre, replyThen(L.whichToCorrect)], phase: 'correct' }
      return { ...base, say: [...pre, L.whichToCorrectHow], phase: 'correct' }
    }

    default:
      return { ...base, say: [...pre, L.bearWithMeStep], phase: request.phase, asking: request.asking }
  }
}

/**
 * A number, an amount, a day or an email in the reply that is not on the form as it stands: "Okay,
 * 5000", "Yes, five thousand", "Okay, it was yesterday". That is a new value, so the reply is not a
 * plain yes. Saying a detail again as it is ("Yes, 200,000 is correct", "my number ending 5004") is not.
 */
function saysNewValue(text: string, values: Values, form: Workflow): boolean {
  const onForm = new Set<string>()
  const days = new Set<string>()
  for (const f of form.fields) {
    const value = values[f.key]?.value
    if (!value || values[f.key].skipped) continue
    if (f.kind === 'date') {
      days.add(value.slice(0, 10))
      for (const part of value.slice(0, 10).split('-')) onForm.add(part).add(String(Number(part)))
      continue
    }
    const runs = value.match(/\d+/g) ?? []
    for (const run of runs) onForm.add(run)
    const all = runs.join('')
    if (all) onForm.add(all)
    // As she says them aloud: "ending in 5004".
    if (['phone', 'account', 'reference'].includes(f.kind)) onForm.add(all.slice(-4))
    if (f.kind === 'money' && Number(all) % 1000 === 0) onForm.add(String(Number(all) / 1000))
  }
  const flat = (s: string) => s.replace(/(\d)[,\s-]+(?=\d)/g, '$1')
  const written = flat(text.replace(/\d+\s*(?:%|per ?cent)/gi, ' ')).match(/\d+/g) ?? []
  if (written.some((n) => !onForm.has(n))) return true
  const amount = amountIn(text)?.value
  if (amount && !onForm.has(amount)) return true
  const day = date(text)
  if (day && day.confidence >= 0.5 && !days.has(day.value)) return true
  const email = values.email?.value?.toLowerCase()
  return text.includes('@') && !(email && text.toLowerCase().includes(email))
}

/** "That's all", "I'm done", "nothing else". */
const DONE = /\b(that(?:'|’)?s all|that is all|i(?:'|’)?m done|i am done|that(?:'|’)?s it|nothing else|no more|no other|no changes?|finished)\b/
/** A question about a detail: "What about …?", "Did you add …?", "… ?". */
const ABOUT = /^\s*(what about|how about|and the|did you (get|add|include|put)|have you (got|added))\b|\?\s*$/

/** Buttons offered when the customer says something is wrong. Tapping one says its label. */
const CORRECTABLE: { label: string }[] = [
  { label: 'Name' },
  { label: 'Phone number' },
  { label: 'Account number' },
  { label: 'Amount' },
  { label: 'Date' },
  { label: 'Address' },
  { label: 'Email' },
  { label: 'What happened' },
]

/** The buttons for "something is wrong": the complaint form's own, or the first details of any other form. */
function correctable(form: Workflow): string[] {
  if (isComplaint(form)) return CORRECTABLE.map((c) => c.label)
  return form.fields.filter((f) => f.route !== 'staff-only' && !f.inferred).slice(0, 8).map((f) => f.label)
}

/** What the customer is about to say, so listening can be patient (spelled details) and well primed. */
export type Expect = 'email' | 'phone' | 'account' | 'name' | 'address' | 'reference' | 'general'
export type ListenHint = { expect: Expect; patient: boolean; names: string[]; topic: 'complaint' | 'form' }

const EXPECT_FOR: Record<string, Expect> = {
  email: 'email',
  phone: 'phone',
  accountNumber: 'account',
  customerName: 'name',
  address: 'address',
  txnRef: 'reference',
}

/** For details on other forms, by kind. */
const EXPECT_BY_KIND: Partial<Record<FieldDef['kind'], Expect>> = {
  email: 'email',
  phone: 'phone',
  account: 'account',
  address: 'address',
  reference: 'reference',
}

export function listeningHint(request: AssistedRequest): ListenHint {
  const key = request.phase === 'name' ? 'customerName' : request.phase === 'ask' ? request.asking?.key : undefined
  const def = key ? field(formOf(request), key) : undefined
  const expect = (key && EXPECT_FOR[key]) || (def && EXPECT_BY_KIND[def.kind]) || 'general'
  return {
    expect,
    // People pause while spelling an email or a name, or reading out digits: wait longer before
    // stopping. (The first time a name is asked, people just say it.)
    patient: expect !== 'general' && !(expect === 'name' && request.phase === 'name'),
    // Emails often contain the customer's name, and the name helps the transcriber spell it.
    names: request.values.customerName?.value ? [request.values.customerName.value] : [],
    // What the conversation is about, so listening is primed for it.
    topic: isComplaint(formOf(request)) ? 'complaint' : 'form',
  }
}

/** Quick replies the customer can tap, for the current question, in the conversation's language. */
export function quickReplies(request: AssistedRequest): string[] {
  const T = linesFor(request.language)
  switch (request.phase) {
    case 'greet':
      return [T.tapSpeak, T.tapType, T.tapStaff, T.tapPaper]
    case 'readback':
      return [T.tapAllCorrect, T.tapSomethingWrong]
    case 'correct':
      return [T.tapThatsAll, ...correctable(formOf(request))]
    case 'other':
      return [isComplaint(formOf(request)) ? T.tapHaveComplaint : T.tapCarryOn, T.tapThatsAll]
    case 'ask': {
      if (!request.asking) return []
      // Two answers that don't fit: the two to choose between.
      if (request.asking.clash) return clashChoices(T, request.values, { key: request.asking.key, with: request.asking.clash })
      if (request.asking.mode === 'check') return [T.tapYes, T.tapNo]
      const def = field(formOf(request), request.asking.key)
      if (!def) return []
      if (def.options) return def.options
      return def.required ? [] : [T.tapNoneToGive]
    }
    default:
      return []
  }
}

/** The customer's turn is expected (so the input is enabled). */
export const awaitingCustomer = (phase: Phase) => ['greet', 'name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'].includes(phase)

/** The microphone may listen. Never during the bank's identity check: that is the bank's secure
 *  process, and nothing said at the counter then should be recorded. The customer can still type. */
export const micAllowed = (phase: Phase) => awaitingCustomer(phase) && phase !== 'identity'

/** The customer wants something this form doesn't cover: say so kindly, and offer to carry on. */
function offerOther(label: string, values: Values, form: Workflow, kiosk = false): Pick<Turn, 'say' | 'phase' | 'otherService' | 'asking'> {
  if (!isComplaint(form)) {
    return {
      say: [
        L.otherForm({ what: label, to: to(values), form: formTitle(form), kiosk }),
        L.carryOnForm({ form: formTitle(form) }),
      ],
      phase: 'other',
      asking: null,
      otherService: label,
    }
  }
  return {
    say: [
      L.otherComplaint({ what: label, to: to(values), kiosk }),
      L.alsoComplaint,
    ],
    phase: 'other',
    asking: null,
    otherService: label,
  }
}
