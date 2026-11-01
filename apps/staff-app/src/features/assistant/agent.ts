// The Assisa assistant: a free, on-device conversation engine (no AI service, no API key).
// It talks like a polite member of staff helping someone fill in a form: it greets the
// customer, asks their name, uses it, asks one question at a time, checks anything it is
// unsure of, and reads everything back. It never invents a value.
// Every input is redacted FIRST, so a BVN/NIN, card number, PIN or OTP never reaches the rest
// of this file.
//
// It returns a `Turn` (what to say and what changed), so a real AI service could replace
// `respond()` later without touching the screens.

import { fieldDef, LOW_CONFIDENCE, WORKFLOW } from '../../data/workflow'
import type { AssistedRequest, Asking, FieldDef, FieldValue, IdentityState, NoticeChoice, Phase } from '../../types'
import { display, needsCheck } from '../request/fields'
import { formatDate } from '../../lib/format'
import {
  accountIn,
  addressIn,
  amountIn,
  date,
  declines,
  emailIn,
  nameIn,
  otherService,
  phoneIn,
  redact,
  referenceIn,
  understand,
  type Understanding,
} from './understand'

export type ValueUpdate = { key: string; value: Omit<FieldValue, 'at' | 'by'> }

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
}

type Values = AssistedRequest['values']

/** The details the assistant asks for after the customer's story, in this order. */
const ORDER = ['customerName', 'complaintType', 'amount', 'txnDate', 'channel', 'txnRef', 'resolution', 'phone', 'email', 'address', 'accountNumber']

const norm = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").trim()

// ── Manners ───────────────────────────────────────────────────────────

export const partOfDay = (now = new Date()) => {
  const h = now.getHours()
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
}

const TITLES = /^(mr|mrs|miss|ms|dr|chief|alhaji|alhaja|pastor|prof|engr|barr|madam|sir|hajia|mallam|evangelist|deacon|deaconess|rev)\.?$/i

/** How to address the customer: "Emmanuel", or "Mrs Okafor" when they give a title. */
export function callName(values: Values): string {
  const name = values.customerName?.value?.trim()
  if (!name) return ''
  const parts = name.split(/\s+/)
  if (parts.length > 1 && TITLES.test(parts[0])) return `${parts[0]} ${parts[parts.length - 1]}`
  return parts[0]
}

/** "Thank you, Emmanuel." or "Thank you." when the name is not known yet. */
const named = (text: string, values: Values) => {
  const name = callName(values)
  return name ? text.replace('{name}', `, ${name}`) : text.replace('{name}', '')
}

// ── Script ────────────────────────────────────────────────────────────

export function opening(): Turn {
  return {
    say: [
      // One short, warm opening. It still says plainly that Assisa is a digital assistant.
      `Good ${partOfDay()}. I’m Assisa, the bank’s digital assistant, and I’m here to make this easier. You can speak, type, or have a staff member help. How would you like to continue?`,
    ],
    phase: 'greet',
  }
}

/** The safety notice, once the customer has chosen how to continue. */
const SAFETY = 'Before we begin, never share your PIN, password, OTP, BVN or NIN with me. If the bank needs to confirm who you are, the staff member will do it securely.'

function afterChoice(choice: NoticeChoice): Pick<Turn, 'say' | 'phase'> {
  const how =
    choice === 'voice-or-text' ? 'Alright, just talk to me. You can cut in any time.' :
    choice === 'text-touch' ? 'Okay, type your answers, or tap one I suggest.' :
    'No problem. Just tell the staff member, and they’ll type it.'
  return { say: [how, SAFETY, 'May I know your name, please?'], phase: 'name' }
}

function afterName(values: Values): Pick<Turn, 'say' | 'phase'> {
  const hello = named(`Nice to meet you{name}.`, values)
  if (WORKFLOW.identityRequired) {
    return { say: [hello, 'The staff member will quickly confirm your details on the bank’s system.'], phase: 'identity' }
  }
  return { say: [hello, 'What can I help you with today?'], phase: 'story' }
}

export function afterIdentity(state: IdentityState, values: Values): Turn {
  if (state === 'verified') {
    return { say: [named('Thank you{name}. What can I help you with today?', values)], phase: 'story' }
  }
  return { say: [named('I’m so sorry{name}, we can’t continue here today. The staff member will help you the usual way.', values)], phase: 'closed' }
}

function checkQuestion(def: FieldDef, v: FieldValue) {
  if (def.kind === 'date') return v.heard ? `Just to be sure, you said “${v.heard}”. Do you mean ${formatDate(v.value)}?` : `Just to be sure, was it on ${formatDate(v.value)}?`
  if (def.key === 'complaintType') return `Just to be sure, is this about ${v.value.toLowerCase()}?`
  return `Just to be sure, is the ${def.label.toLowerCase()} ${display(def, v)}?`
}

/** The next thing to ask, or the read-back once everything is there. */
export function nextStep(values: Values): Pick<Turn, 'say' | 'phase' | 'asking' | 'readback'> {
  for (const key of ORDER) {
    const def = fieldDef(key)
    const v = values[key]
    // Optional details are asked once; "I don't have one" is a fine answer.
    if (!v?.value && !(v?.skipped && !def.required)) return { say: [def.question ?? `What is the ${def.label.toLowerCase()}?`], phase: 'ask', asking: { key, mode: 'ask' } }
    if (needsCheck(def, v)) return { say: [checkQuestion(def, v)], phase: 'ask', asking: { key, mode: 'check' } }
  }
  const back = readback(values)
  return { say: [named('Thank you{name}, that’s everything. Let me read it back.', values), ...back.say], phase: 'readback', asking: null, readback: true }
}

export function readback(values: Values): Turn {
  const v = (key: string) => display(fieldDef(key), values[key])
  return {
    say: [
      `${v('complaintType')}: ${v('amount')}, on ${v('txnDate')}, ${v('channel').toLowerCase()}. You’d like the bank to ${v('resolution').toLowerCase()}. Your name is ${v('customerName')}, your phone number is ${v('phone')}, your address is ${v('address')}, and your account number is ${v('accountNumber')}. Is everything correct?`,
    ],
    phase: 'readback',
    readback: true,
  }
}

/** Words for the end of the conversation, used after the bank has the request. */
export const goodbye = (values: Values) => named('Thank you so much for your patience{name}. Have a lovely day!', values)

// ── Understanding answers ─────────────────────────────────────────────

const OPTION_WORDS: Record<string, RegExp> = {
  'Unrecognised debit': /unrecogni[sz]|don'?t recogni[sz]e|unauthori[sz]|didn'?t (authori[sz]e|make|do)|not me|strange|unknown|fraud/,
  'Debited twice': /twice|two times|double/,
  'Transfer not received': /transfer|not received|didn'?t (receive|arrive|get)|never (received|arrived|got)/,
  'ATM debited, no cash': /\batm\b|no cash|didn'?t (pay|dispense)/,
  'Something else': /something else|\bother\b|none of (these|them)/,
  ATM: /\batm\b|cash machine/,
  'POS terminal': /\bpos\b|shop|store|terminal|card machine|supermarket/,
  Transfer: /transfer|\bsent\b/,
  'Mobile or online banking': /\bapp\b|online|mobile|internet/,
  USSD: /ussd|\bcode\b|\*\d+#/,
  'Not sure': /not sure|don'?t know|no idea|unsure|can'?t remember/,
  'Refund or reverse it': /refund|reverse|reversal|money back|return|give me (back )?my money|make (dem|una|you) (return|give me|send back)/,
  'Investigate and explain': /investigat|explain|find out|look into|check (it|what)/,
  'Block my card and investigate': /block|freeze|cancel (the|my) card|stop (the|my) card/,
}

export function matchOption(def: FieldDef, text: string): string | undefined {
  const t = norm(text)
  const options = def.options ?? []
  return options.find((o) => norm(o) === t) ?? options.find((o) => OPTION_WORDS[o]?.test(t))
}

export function yesNo(text: string): 'yes' | 'no' | undefined {
  const t = norm(text)
  // Also Nigerian Pidgin: "no be so", "e no correct" / "na so", "e correct", "yes o", "oya".
  if (/^(no|nope|nah)\b|\b(not (right|correct)|wrong|incorrect|that'?s not|no be so|no be am|e no (correct|right))\b/.test(t)) return 'no'
  if (/\b(yes|yeah|yep|yup|correct|right|exactly|sure|ok|okay|that'?s it|true|confirm|na so|na am|e (dey )?correct|yes o|oya)\b/.test(t)) return 'yes'
  return undefined
}

const NOT_A_NAME = /^(hi|hello|hey|yes|no|ok|okay|good (morning|afternoon|evening)|thank you|thanks|speak|type)$/i
/** Words that describe a name rather than being one: "my name is wrong" must not become "Wrong". */
const NAME_TALK = /^(name|my|the|is|it|wrong|incorrect|correct|not|please|change|fix|check|spelt|spelled|misspelt|misspelled|to|be|should|actually)$/i

/** A person's name from an answer, or nothing if the answer only talks about the name. */
function nameFrom(text: string): string | undefined {
  const name = nameIn(text)
  if (!name || NOT_A_NAME.test(name)) return undefined
  return name.split(/\s+/).every((w) => NAME_TALK.test(w)) ? undefined : name
}

function parseAnswer(def: FieldDef, text: string): string | undefined {
  if (def.kind === 'money') return amountIn(text, true)?.value
  if (def.kind === 'date') {
    const d = date(text)
    return d && d.confidence >= 0.5 ? d.value : undefined
  }
  if (def.kind === 'choice') return matchOption(def, text)
  if (def.kind === 'phone') return phoneIn(text)
  if (def.kind === 'account') return accountIn(text)
  if (def.kind === 'email') return emailIn(text)
  if (def.kind === 'address') return addressIn(text)
  if (def.kind === 'reference') return referenceIn(text)
  if (def.key === 'customerName') return nameFrom(text)
  return undefined
}

function hint(def: FieldDef) {
  if (def.kind === 'money') return 'For example, “50,000 naira”.'
  if (def.kind === 'date') return 'For example, “yesterday” or “3 October”.'
  if (def.kind === 'phone') return 'For example, “0803 123 4567”.'
  if (def.kind === 'account') return 'It’s the 10-digit number for your account.'
  if (def.kind === 'email') return 'For example, “ada at gmail dot com”, or just say no.'
  if (def.kind === 'address') return 'For example, “12 Allen Avenue, Ikeja, Lagos”.'
  if (def.kind === 'reference') return 'It’s on your receipt or alert, for example “FT2345678”. Or just say you don’t have one.'
  if (def.key === 'customerName') return 'For example, “Ada Eze”.'
  if (def.options) return `You can say: ${def.options.join(', ')}.`
  return ''
}

/** A short, varied acknowledgement, so it does not sound like a machine. */
function echo(def: FieldDef, value: string, turnNo: number) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  if (def.key === 'resolution') return `Of course. I’ll note that you’d like the bank to ${shown.toLowerCase()}.`
  if (def.kind === 'phone' || def.kind === 'account' || def.kind === 'email' || def.kind === 'reference') return `Okay, I’ve noted ${shown}.`
  if (def.kind === 'address') return 'Okay, I’ve noted your address. Thank you.'
  const lines = [`Okay, ${shown}.`, `Alright, got it: ${shown}.`, `Noted, ${shown}. Thank you.`]
  return lines[turnNo % lines.length]
}

function guessesToUpdates(g: Understanding, keep: (key: string) => boolean): ValueUpdate[] {
  return Object.entries(g)
    .filter(([key]) => keep(key))
    .map(([key, guess]) => ({ key, value: { value: guess.value, source: 'ai-inferred' as const, confidence: guess.confidence, heard: guess.heard } }))
}

function merge(values: Values, updates: ValueUpdate[]) {
  const out = { ...values }
  for (const u of updates) out[u.key] = { ...u.value, at: 0 }
  return out
}

/** Repeat back only what the assistant is sure of; anything unsure is asked about next anyway. */
function acknowledge(g: Understanding, values: Values) {
  const sure = (guess?: { confidence: number }) => !!guess && guess.confidence >= LOW_CONFIDENCE
  const parts: string[] = []
  if (sure(g.complaintType)) parts.push(g.complaintType!.value.toLowerCase())
  if (sure(g.amount)) parts.push(display(fieldDef('amount'), { value: g.amount!.value, source: 'ai-inferred', at: 0 }))
  if (sure(g.txnDate)) parts.push(`on ${formatDate(g.txnDate!.value)}`)
  if (parts.length) return named(`Oh, I’m sorry to hear that{name}. Okay, so far I have: ${parts.join(', ')}.`, values)
  return named('I’m sorry you’re going through this{name}. Let’s sort it out.', values)
}

const SENSITIVE_REPLY = 'Please don’t share numbers like that with me. I’ve removed it to keep you safe.'

/** One customer turn. */
export function respond(request: AssistedRequest, raw: string): Turn {
  const clean = redact(raw)
  const text = clean.text
  const base: Partial<Turn> = { customerText: text, removed: clean.removed ? { count: clean.removed, kinds: clean.kinds } : undefined }
  const pre = clean.removed ? [SENSITIVE_REPLY] : []
  const t = norm(text)
  const turnNo = request.chat.length

  /** Fix a detail the customer corrected, then carry on with `after`; or ask for the right value. */
  const applyCorrection = (fix: Correction, after: (merged: Values) => Pick<Turn, 'say' | 'phase'> & Partial<Turn>, askAs: Partial<Asking>): Turn => {
    if ('ask' in fix) {
      const what = fix.ask.key === 'customerName' ? 'name' : fix.ask.label.toLowerCase()
      const line = fix.adding ? `Oh, sorry about that. Of course, what’s your ${what}?` : `Sorry about that. What’s the correct ${what}?`
      return { ...base, say: [...pre, line, hint(fix.ask)].filter(Boolean), phase: 'ask', asking: { key: fix.ask.key, mode: 'ask', ...askAs } }
    }
    const all = [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c)
    const updates = all.map((c) => c.update)
    const next = after(merge(request.values, updates))
    const lines = all.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
    return { ...base, values: updates, ...next, say: [...pre, lines.join(' '), ...next.say] }
  }

  switch (request.phase) {
    case 'greet': {
      if (/paper/.test(t)) return { ...base, say: [...pre, 'No problem at all. The staff member will give you the paper form.'], phase: 'closed' }
      const choice: NoticeChoice | undefined =
        /staff|help me|you fill|fill it|someone|type for me|una help me|make (dem|una|you) (help|fill)/.test(t) ? 'staff-assisted' :
        /type|write|text|tap/.test(t) ? 'text-touch' :
        /speak|talk|voice|say|mic|i wan talk|make i talk/.test(t) ? 'voice-or-text' : undefined
      if (!choice) return { ...base, say: [...pre, 'Sorry, would you like to talk to me, type, or have the staff member type for you?'], phase: 'greet' }
      const next = afterChoice(choice)
      return { ...base, notice: choice, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'name': {
      const name = statedDetails(text).find((s) => s.def.key === 'customerName')?.value ?? parseAnswer(fieldDef('customerName'), text)
      if (!name) return { ...base, say: [...pre, 'Sorry, I didn’t quite catch your name. Could you say it again for me?'], phase: 'name' }
      const updates: ValueUpdate[] = [{ key: 'customerName', value: { value: name, source: 'customer' } }]
      const next = afterName(merge(request.values, updates))
      return { ...base, values: updates, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'identity': {
      const fix = correctionIn(request.values, text)
      if (fix) return applyCorrection(fix, () => ({ say: ['The staff member is just confirming your details.'], phase: 'identity' }), { resume: 'story' })
      return { ...base, say: [...pre, 'Please bear with me a moment. The staff member is just confirming your details.'], phase: 'identity' }
    }

    case 'story': {
      const other = otherService(text)
      if (other) return { ...base, ...offerOther(other, request.values) }
      // Take out "my name is …" and the like first: only what's left can be their story.
      const stated = statedDetails(text)
      const story = withoutStatements(text, stated)
      const fix = correctionIn(request.values, text)
      const isStory = looksLikeStory(story)
      if (fix && !('update' in fix && isStory)) return applyCorrection(fix, () => ({ say: ['Now, tell me what happened.'], phase: 'story' }), { resume: 'story' })
      if (!isStory) {
        // Not a story: they repeated a detail we have, said something short, or something unrelated.
        const lead = stated.length ? 'Thank you, I have that.' : 'Sorry, I didn’t quite follow.'
        return { ...base, say: [...pre, `${lead} Please tell me what happened with your money or account. For example, “I sent 20,000 naira and it didn’t arrive.”`], phase: 'story' }
      }
      // A correction and a story in one breath: fix the detail, then take the story.
      const fixed = fix && 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
      const before = merge(request.values, fixed.map((c) => c.update))
      const g = understand(story)
      const updates = [...fixed.map((c) => c.update), ...guessesToUpdates(g, (key) => !fixed.some((c) => c.def.key === key) && (!before[key] || before[key].source === 'ai-inferred'))]
      updates.push({ key: 'description', value: { value: story, source: 'customer' } })
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      const fixedSay = fixed.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
      return { ...base, narrative: story, values: updates, say: [...pre, ...fixedSay, acknowledge(g, merged), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'ask': {
      const asking = request.asking
      if (!asking) return { ...base, ...nextStep(request.values) }
      const def = fieldDef(asking.key)
      if (def.key === 'complaintType') {
        const other = otherService(text)
        if (other) return { ...base, ...offerOther(other, request.values) }
      }
      // The customer cut in to put an earlier detail right: fix it, then ask this question again.
      const fix = correctionIn(request.values, text, def.key)
      if (fix) {
        return applyCorrection(
          fix,
          (merged) =>
            asking.fix ? { ...readback(merged), asking: null }
            : asking.mode === 'check' && merged[def.key] ? { say: [checkQuestion(def, merged[def.key])], phase: 'ask', asking }
            : { say: [def.question ?? `What is the ${def.label.toLowerCase()}?`], phase: 'ask', asking: { ...asking, tries: 0 } },
          { resume: asking.resume, fix: asking.fix },
        )
      }
      const direct = parseAnswer(def, text)
      const updates: ValueUpdate[] = []
      let said = 'Thank you.'

      // An optional detail the customer doesn't have.
      if (!def.required && asking.mode === 'ask' && !direct && declines(text)) {
        updates.push({ key: def.key, value: { value: '', source: 'customer', skipped: true } })
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, 'No problem at all.', ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }

      if (asking.mode === 'check') {
        const answer = yesNo(text)
        if (direct && answer !== 'yes') {
          updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
          said = `Thank you for correcting me. I’ve changed it to ${display(def, { value: direct, source: 'customer', at: 0 })}.`
        } else if (answer === 'yes') {
          updates.push({ key: def.key, value: { ...request.values[def.key], checked: true } })
          said = 'Okay, thank you.'
        } else if (answer === 'no') {
          return { ...base, say: [...pre, `Ah, sorry about that. What’s the right ${def.label.toLowerCase()}?`, hint(def)].filter(Boolean), phase: 'ask', asking: { key: def.key, mode: 'ask' } }
        } else {
          return { ...base, say: [...pre, 'Sorry, is that a yes or a no?'], phase: 'ask', asking }
        }
      } else {
        if (!direct) {
          const tries = (asking.tries ?? 0) + 1
          // Don't repeat the same thing: the second time, offer the buttons and the staff member.
          const again =
            tries === 1
              ? `Sorry, I didn’t quite get that. ${def.question ?? ''} ${hint(def)}`
              : `I’m sorry, I’m having trouble with this one. ${def.options ? 'You can tap one of the answers below, or' : 'You can type it, or'} the staff member can fill it in for you.`
          return { ...base, say: [...pre, again.replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
        }
        updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
        said = echo(def, direct, turnNo)
      }

      // Keep anything else the customer volunteered for details still missing.
      updates.push(...guessesToUpdates(understand(text), (key) => key !== def.key && !request.values[key]))
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      if (asking.resume === 'story') {
        // Asked because the customer corrected it before telling their story: back to the story.
        return { ...base, values: updates, say: [...pre, said, 'Now, tell me what happened.'], phase: 'story', asking: null }
      }
      if (asking.fix) {
        // A correction from the read-back: go straight back to it.
        const again = readback(merged)
        return { ...base, values: updates, say: [...pre, 'Thank you, I’ve updated that.', ...again.say], phase: 'readback', asking: null, readback: true }
      }
      return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'other': {
      const answer = yesNo(text)
      if (answer === 'yes' || /complain|transaction|debit|transfer|atm/.test(t)) {
        return { ...base, say: [...pre, 'Of course. Just tell me what happened, in your own words.'], phase: 'story' }
      }
      if (answer === 'no' || /that'?s all|nothing/.test(t)) {
        return { ...base, say: [...pre, named('No problem{name}. The staff member will help you with that now. Have a lovely day!', request.values)], phase: 'closed' }
      }
      return { ...base, say: [...pre, 'Do you have a complaint about a transaction? Please say yes or no.'], phase: 'other' }
    }

    case 'readback': {
      const answer = yesNo(text)
      if (answer === 'yes') {
        return { ...base, say: [...pre, named('Perfect, thank you for confirming{name}. The staff member will now send this to the bank for you.', request.values)], phase: 'confirmed', confirm: true }
      }
      const fix = correctionIn(request.values, text)
      if (fix) return applyCorrection(fix, (merged) => readback(merged), { fix: true })
      if (answer === 'no') return { ...base, say: [...pre, 'No problem. What should I change? For example, “my name is…” or “the amount is 20,000”.'], phase: 'correct' }
      return { ...base, say: [...pre, 'Please say yes if everything is correct, or no if something needs changing.'], phase: 'readback' }
    }

    case 'correct': {
      // 1. Which details is the customer talking about? ("my name…", "the amount…", "Name" tapped)
      const targets = WORKFLOW.fields.filter((f) => FIELD_WORDS[f.key]?.test(t))
      // 2. Their new value, ignoring the wrong one: "Emmanuel, not Manual" → "Emmanuel".
      const said = affirmed(text)
      const updates: ValueUpdate[] = []
      // Details named explicitly, plus ones only a value can belong to (a phone, an email, a 10-digit account).
      const candidates = targets.length ? targets : WORKFLOW.fields.filter((f) => ['phone', 'email', 'account'].includes(f.kind) || f.kind === 'choice')
      for (const def of candidates) {
        const value = def.key === 'customerName' ? nameFrom(said.replace(/\b(check|change|correct|fix)\b.*?\bname\b/i, 'name')) : parseAnswer(def, said)
        if (value && value !== request.values[def.key]?.value) updates.push({ key: def.key, value: { value, source: 'customer' } })
      }
      if (updates.length) {
        const again = readback(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, 'Thank you, I’ve updated that.', ...again.say], phase: 'readback', readback: true }
      }
      // 3. They named one detail but its new value wasn't caught: ask for just that detail.
      if (targets.length === 1) {
        const def = targets[0]
        return { ...base, say: [...pre, `Of course. What’s the correct ${def.label.toLowerCase()}?`, hint(def)].filter(Boolean), phase: 'ask', asking: { key: def.key, mode: 'ask', fix: true } }
      }
      // 4. Not clear which detail: ask, with buttons.
      return { ...base, say: [...pre, 'Of course. Which detail should I change? Tap it below, or say it, like “my name”.'], phase: 'correct' }
    }

    default:
      return { ...base, say: [...pre, 'Please bear with me a moment. The staff member is just finishing a step.'], phase: request.phase, asking: request.asking }
  }
}

/** Words that point at each detail when the customer asks for a correction. */
const FIELD_WORDS: Record<string, RegExp> = {
  customerName: /\bname\b|\bcall(?:ed)? me\b|\bspell/,
  phone: /\bphone\b|\bmobile\b|\bline\b|\bcall me on\b/,
  accountNumber: /\baccount\b/,
  email: /e-?mail|@/,
  address: /(?<!e-?mail )\baddress\b|\bi live\b|\bhouse\b|\bstreet\b/,
  amount: /\bamount\b|naira|₦|\bmoney\b|\d\s*k\b|\bthousand\b|\bmillion\b|\bhundred\b/,
  txnDate: /\bdate\b|\bday\b|yesterday|today|\bweek\b|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d+\/\d+/,
  channel: /\bwhere\b|\batm\b|\bpos\b|\bapp\b|\bonline\b|\bussd\b|\bchannel\b/,
  resolution: /\bwant\b|\brefund\b|\breverse\b|\binvestigat|\bexplain\b|\bblock\b/,
  complaintType: /what happened|\bcomplaint\b|\btype\b|unrecogni|\btwice\b|not received|no cash/,
  txnRef: /\breference\b|\bsession\b/,
}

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

/** Keep what the customer affirms, drop what they deny: "Emmanuel, not Manual" → "Emmanuel";
 *  "not 50,000, it's 45,000" → "it's 45,000". */
function affirmed(text: string): string {
  const kept = text.replace(/\b(?:and\s+)?not\s+[^,.;!?]+/gi, ' ').replace(/\s+/g, ' ').trim()
  return kept.length >= 2 ? kept : text
}

// ── Corrections at any moment ─────────────────────────────────────────
// Like with a person, the customer can cut in at any point: "No, my name is Emmanuel Oyerinde
// Oluwatosin", "sorry, it's Oluwatosin, not Tosin", "it's R, not Y". Assisa fixes that detail and
// carries on where she was.

/** The customer is putting something right ("no…", "sorry…", "I made a mistake", Pidgin "no be so"). */
const CORRECTING = /^(no|nope|sorry|wait|actually|oops|abeg)\b|\b(mistaken?|wrong|not right|incorrect|i meant|i mean|should be|supposed to be|correct (that|it|this|my)|change (that|it|this|my)|no be so|no be am)\b/
/** Stronger: they clearly say a detail is wrong, even without giving the right one yet. */
const SAYS_WRONG = /\b(mistaken?|wrong|not right|incorrect|correct (that|it|this|my)|change (that|it|this|my)|fix|no be so|no be am)\b/
/** They now want to give a detail they skipped: "I have an email address", "I'd like to add my email". */
const OFFERING = /\bi (do |actually |now |also )?(have|get) (an? |my |one\b)|\b(i would|i'd|i want to|i wan|let me|can i|make i) (like to )?(add|give|fill|put|provide|share|enter)\b/
const WORD = "[\\p{L}\\d][\\p{L}\\d'’-]*"
const FILLER = /^(no|nope|sorry|wait|it|is|that|this|the|a|an|and|but|oh)$/i

/** "it's Oluwatosin, not Tosin", "R not Y", "not Tosin, Oluwatosin": the right and the wrong part. */
export function swapPair(text: string): { good: string; bad: string } | undefined {
  const t = text.replace(/[“”"]/g, '').replace(/\bthe letter\s+/gi, '')
  const a = t.match(new RegExp(`(?:^|[,.;!?]\\s*|\\s)(?:an?\\s+)?(${WORD})\\s*,?\\s+(?:and\\s+)?not\\s+(?:an?\\s+)?(${WORD})`, 'iu'))
  if (a && !FILLER.test(a[1]) && !FILLER.test(a[2])) return { good: a[1], bad: a[2] }
  const b = t.match(new RegExp(`\\bnot\\s+(?:an?\\s+)?(${WORD})\\s*,?\\s+(?:but\\s+|it'?s\\s+|it is\\s+)?(?:an?\\s+)?(${WORD})`, 'iu'))
  if (b && !FILLER.test(b[1]) && !FILLER.test(b[2])) return { good: b[2], bad: b[1] }
  return undefined
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sameCase = (model: string, word: string) =>
  model === model.toUpperCase() && /\p{L}/u.test(model) ? word.toUpperCase() : model[0] === model[0].toUpperCase() ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()

/** Put the right part in place of the wrong one, or nothing if the wrong part isn't in this value. */
function applySwap(value: string, { good, bad }: { good: string; bad: string }, letters: boolean): string | undefined {
  if (bad.length === 1 && good.length === 1) {
    // A letter: "it's R, not Y" changes that letter (only for the detail just given).
    // If that letter appears more than once, don't guess which one: the caller asks instead.
    if (!letters || (value.match(new RegExp(escapeRe(bad), 'gi')) ?? []).length !== 1) return undefined
    return value.replace(new RegExp(escapeRe(bad), 'i'), (x) => sameCase(x, good))
  }
  const re = new RegExp(`(^|[^\\p{L}\\d])(${escapeRe(bad)})(?=$|[^\\p{L}\\d])`, 'iu')
  if (!re.test(value)) return undefined
  return value.replace(re, (_, pre: string, found: string) => pre + sameCase(found, good))
}

/** The details the customer has given, most recent first. */
function givenRecently(values: Values, except?: string) {
  return ORDER.filter((k) => k !== except && values[k]?.value && !values[k].skipped).sort((a, b) => (values[b].at ?? 0) - (values[a].at ?? 0))
}

/** `adding`: a detail not given before (or skipped) that they now give. `also`: more details stated
 *  in the same sentence ("my name is …, my phone number is …"). */
type Correction = { update: ValueUpdate; def: FieldDef; adding?: boolean; also?: Correction[] } | { ask: FieldDef; adding?: boolean }

// ── Details stated outright ───────────────────────────────────────────
// "My name is …", "my phone number is …", "my account number is …" always mean that detail, at
// any point in the chat, whatever was being asked. Like a person, Assisa compares it with what she
// has: different means a correction, missing means a new detail, the same means nothing to change.

const STATEMENTS: { key: string; re: RegExp }[] = [
  { key: 'customerName', re: /\b(?:my (?:full |real |correct )?name(?: is|'s| na)|na my name be|call me|i am called|i'm called)\s+/gi },
  { key: 'phone', re: /\bmy (?:phone|mobile|phone number|mobile number|line|number) (?:is|na)\s+/gi },
  { key: 'accountNumber', re: /\bmy account(?: number)? (?:is|na)\s+/gi },
  { key: 'email', re: /\bmy e-?mail(?: address)? (?:is|na)\s+/gi },
  { key: 'address', re: /\b(?:my (?:home )?address (?:is|na)|i live (?:at|in))\s+/gi },
]
/** Where the stated value ends: the end of the sentence, ", not …", ", and my …", "and someone…". */
const CLAUSE_END = /[;!?]|\.(?=\s|$)|,?\s+not\b|,\s*(?:and|but|so|please|my|i|it|they|someone)\b|\s+(?:and|but|so)\s+(?:my|i|the|someone|they|he|she|it|we)\b/i

type Stated = { def: FieldDef; value: string; start: number; end: number }

/** Every detail the customer states outright in this message. */
export function statedDetails(text: string): Stated[] {
  const out: Stated[] = []
  for (const { key, re } of STATEMENTS) {
    for (const m of text.matchAll(re)) {
      const from = m.index + m[0].length
      const rest = text.slice(from)
      const stop = rest.search(CLAUSE_END)
      const clause = (stop < 0 ? rest : rest.slice(0, stop)).trim()
      const def = fieldDef(key)
      const value = key === 'customerName' ? nameFrom(clause) : parseAnswer(def, clause)
      if (value) out.push({ def, value, start: m.index, end: from + (stop < 0 ? rest.length : stop) })
    }
  }
  return out
}

/** The message without its "my name is …" statements: what's left may still be their story. */
function withoutStatements(text: string, stated: Stated[]) {
  let out = text
  for (const s of [...stated].sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + ' ' + out.slice(s.end)
  return out.replace(/^[\s,.;!?-]*(?:\b(?:and|but|so|not)\b[\s,.;!?-]*)*/i, '').replace(/\s+/g, ' ').trim()
}

/** Stated details that change something, as corrections (the first one leads). */
function statedChanges(values: Values, text: string, current?: string): Correction | undefined {
  const changes: Correction[] = []
  for (const s of statedDetails(text)) {
    if (s.def.key === current || changes.some((c) => 'def' in c && c.def.key === s.def.key)) continue
    const old = values[s.def.key]
    if (old?.value && old.value.toLowerCase() === s.value.toLowerCase()) continue
    changes.push({ def: s.def, update: { key: s.def.key, value: { value: s.value, source: 'customer' } }, adding: !old?.value })
  }
  return changes.length ? { ...(changes[0] as Extract<Correction, { update: ValueUpdate }>), also: changes.slice(1) } : undefined
}

/** Words that belong to a complaint about money or an account. */
const STORY_WORDS = /money|naira|₦|\d|debit|credit|transfer|sent|send|receiv|took|take|deduct|charg|withdr|\batm\b|\bpos\b|card|account|bank|alert|transaction|fraud|scam|stol|steal|missing|fail|revers|refund|paid|\bpay|cash|balance|problem|issue|complain|twice|happen|collect|chop|remove|buy|bought|airtime|app|ussd|wallet|block|hack/i

/** Does this read like the customer explaining what happened (not a name, a greeting, or noise)? */
export function looksLikeStory(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length < 3) return false
  return STORY_WORDS.test(text) || Object.keys(understand(text)).length > 0
}

/** If the customer is correcting an earlier detail (not the one being asked now), what to change. */
export function correctionIn(values: Values, text: string, current?: string): Correction | undefined {
  const t = norm(text)
  const swap = swapPair(text)
  // "My name is …", "my phone number is …": said outright, so compare with what we have.
  // ("My name is Oluwatosin, not Tosin" is a one-word swap inside the name, handled below.)
  const stated = statedChanges(values, text, current)
  if (stated && 'update' in stated && !(swap && stated.update.value.value.toLowerCase() === swap.good.toLowerCase())) return stated
  const correcting = CORRECTING.test(t) || !!swap
  if (!correcting && !OFFERING.test(t)) return undefined
  const change = (def: FieldDef, value: string): Correction => ({ def, update: { key: def.key, value: { value, source: 'customer' } } })
  const said = affirmed(text).replace(/^((no|nope|sorry|wait|actually|oops|abeg|oh)\b[\s,.!]*)+/i, '')

  // 0. A detail they skipped and now want to give: "I have an email address", "you are mistaken,
  //    I'd like to fill in my email". Take it if they said it, otherwise ask for it.
  const skipped = WORKFLOW.fields.find((f) => f.key !== current && values[f.key]?.skipped && FIELD_WORDS[f.key]?.test(t))
  if (skipped) {
    const given = parseAnswer(skipped, said)
    return given ? { ...change(skipped, given), adding: true } : { ask: skipped, adding: true }
  }
  if (!correcting) return undefined

  // 1. A detail they name: "no, my name is Emmanuel Oyerinde Oluwatosin", "the amount was 45,000".
  const named = WORKFLOW.fields.filter((f) => f.key !== current && ORDER.includes(f.key) && FIELD_WORDS[f.key]?.test(t))
  for (const def of named) {
    const old = values[def.key]?.value ?? ''
    if (!old) continue // only details already given can be corrected
    const fresh = (swap && old && applySwap(old, swap, true)) || (def.key === 'customerName' ? nameFrom(said) : parseAnswer(def, said))
    if (fresh && fresh !== old) return change(def, fresh)
  }
  // 2. "It's Oluwatosin, not Tosin": the detail that holds the wrong word, starting with the latest.
  if (swap) {
    const recent = givenRecently(values, current)
    for (const [i, key] of recent.entries()) {
      const fresh = applySwap(values[key].value, swap, i === 0)
      if (fresh && fresh !== values[key].value) return change(fieldDef(key), fresh)
    }
    // A letter that appears more than once in the latest detail: ask for that detail again.
    if (swap.bad.length === 1 && recent[0]) return { ask: fieldDef(recent[0]) }
  }
  // 3. They clearly say a detail is wrong but not what it should be: ask for it.
  if (named.length === 1 && values[named[0].key]?.value && SAYS_WRONG.test(t)) return { ask: named[0] }
  return undefined
}

/** What Assisa says once a detail is changed or added; `more` for the second one in a sentence. */
function changeLine(def: FieldDef, value: string, adding: boolean, more: boolean) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  const what = def.key === 'customerName' ? 'your name' : `your ${def.label.toLowerCase()}`
  if (more) return adding ? `I’ve also noted ${what}: ${shown}.` : `I’ve also changed ${what} to ${shown}.`
  if (adding) return def.key === 'customerName' ? `Thank you, ${shown}.` : `Okay, I’ve added ${what}: ${shown}.`
  return correctedLine(def, value)
}

/** What Assisa says once a detail is corrected. */
function correctedLine(def: FieldDef, value: string) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  return def.key === 'customerName' ? `Sorry about that. I’ve changed your name to ${shown}.` : `Sorry about that. I’ve changed the ${def.label.toLowerCase()} to ${shown}.`
}

/** What the customer is about to say, so listening can be patient (spelled details) and well primed. */
export type Expect = 'email' | 'phone' | 'account' | 'name' | 'address' | 'reference' | 'general'
export type ListenHint = { expect: Expect; patient: boolean; names: string[] }

const EXPECT_FOR: Record<string, Expect> = {
  email: 'email',
  phone: 'phone',
  accountNumber: 'account',
  customerName: 'name',
  address: 'address',
  txnRef: 'reference',
}

export function listeningHint(request: AssistedRequest): ListenHint {
  const key = request.phase === 'name' ? 'customerName' : request.phase === 'ask' ? request.asking?.key : undefined
  const expect = (key && EXPECT_FOR[key]) || 'general'
  return {
    expect,
    // People pause while spelling an email or reading out digits: wait longer before stopping.
    patient: expect !== 'general' && expect !== 'name',
    // Emails often contain the customer's name, and the name helps the transcriber spell it.
    names: request.values.customerName?.value ? [request.values.customerName.value] : [],
  }
}

/** Quick replies the customer can tap, for the current question. */
export function quickReplies(request: AssistedRequest): string[] {
  switch (request.phase) {
    case 'greet':
      return ['Speak', 'Type', 'Staff will type for me', 'I’d rather use the paper form']
    case 'readback':
      return ['Yes, that’s correct', 'No, something is wrong']
    case 'correct':
      return CORRECTABLE.map((c) => c.label)
    case 'other':
      return ['Yes, I have a complaint', 'No, that’s all']
    case 'ask': {
      if (!request.asking) return []
      if (request.asking.mode === 'check') return ['Yes', 'No']
      const def = fieldDef(request.asking.key)
      if (def.options) return def.options
      return def.required ? [] : ['I don’t have one']
    }
    default:
      return []
  }
}

/** The customer's turn is expected (so the mic can listen and the input is enabled). */
export const awaitingCustomer = (phase: Phase) => ['greet', 'name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'].includes(phase)

/** The customer wants something this workflow doesn't cover: say so kindly, and offer the complaint. */
function offerOther(label: string, values: Values): Pick<Turn, 'say' | 'phase' | 'otherService' | 'asking'> {
  return {
    say: [
      named(`I understand you’d like to ${label}{name}. I can only help with transaction complaints for now, but the staff member will help you with that.`, values),
      'Do you also have a complaint about a transaction?',
    ],
    phase: 'other',
    asking: null,
    otherService: label,
  }
}
