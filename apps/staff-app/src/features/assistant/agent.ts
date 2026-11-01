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
import type { AssistedRequest, Asking, FieldDef, FieldValue, IdentityState, NoticeChoice, Phase } from '../../types'
import { display, needsCheck, withCorrection } from '../request/fields'
import { formatDate } from '../../lib/format'
import { declines, otherService, redact, understand, type Understanding } from './understand'
import type { Interpretation } from './interpret'

import { hint, LOST, nameFrom, norm, ORDER, parseAnswer, sayValue, yesNo, type Values, type ValueUpdate } from './answers'
import {
  affirmed,
  changeLine,
  correctionIn,
  FIELD_WORDS,
  looksLikeStory,
  statedDetails,
  withoutStatements,
  type Correction,
} from './corrections'
import { aiChanges, GUESSABLE, readAI, safeReply, STORY_FIELDS, UNCONFIRMED } from './evidence'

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
}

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
  if (def.kind === 'choice') return `Just to be sure, did you mean “${v.value}”?`
  if (def.spoken === 'masked') return `Just to be sure, does your ${def.label.toLowerCase()} end in ${v.value.replace(/\D/g, '').slice(-4)}?`
  if (def.spoken === 'omit') return `Just to be sure, is the ${def.label.toLowerCase()} on the screen right?`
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
  // Said aloud in a branch, so private details follow the read-back policy: masked, or left on the
  // screen card (which shows everything in full for the customer to check).
  const about = ['phone', 'accountNumber']
    .map((key) => {
      const def = fieldDef(key)
      const said = values[key]?.value ? sayValue(def, values[key].value) : undefined
      return said ? `your ${def.label.toLowerCase()} ${def.spoken === 'masked' ? 'ends in ' + said.replace(/^ending in /, '') : 'is ' + said}` : undefined
    })
    .filter(Boolean)
  const onScreen = WORKFLOW.fields.filter((f) => f.spoken === 'omit' && values[f.key]?.value).map((f) => `your ${f.label.toLowerCase()}`)
  // Critical details that were corrected are named, so the customer confirms them explicitly.
  const corrected = WORKFLOW.fields
    .filter((f) => f.critical && values[f.key]?.corrected && values[f.key]?.value)
    .map((f) => {
      const said = sayValue(f, values[f.key].value)
      return `the ${f.label.toLowerCase()}${said ? `, now ${said}` : ''}`
    })
  const check = corrected.length ? ` You corrected ${corrected.join(' and ')}. Please make sure that’s right too.` : ''
  return {
    say: [
      `${v('complaintType')}: ${v('amount')}, on ${v('txnDate')}, ${v('channel').toLowerCase()}. You’d like the bank to ${v('resolution').toLowerCase()}. Your name is ${v('customerName')}${about.length ? `, ${about.join(' and ')}` : ''}.${onScreen.length ? ` Please check ${onScreen.join(' and ')} on the screen.` : ''}${check} Is everything correct?`,
    ],
    phase: 'readback',
    readback: true,
  }
}

/** Words for the end of the conversation, used after the bank has the request. */
export const goodbye = (values: Values) => named('Thank you so much for your patience{name}. Have a lovely day!', values)

// ── Understanding answers ─────────────────────────────────────────────

/** A short, varied acknowledgement, so it does not sound like a machine. */
function echo(def: FieldDef, value: string, turnNo: number) {
  const shown = display(def, { value, source: 'customer', at: 0 })
  // One steady style ("… I’ve noted …"), with a little variation in how it starts.
  const opener = turnNo % 2 ? 'Okay.' : 'Thank you.'
  if (def.key === 'resolution') return `${opener} I’ll note that you’d like the bank to ${shown.toLowerCase()}.`
  if (def.spoken === 'masked') return `${opener} I’ve noted your ${def.label.toLowerCase()}, ${sayValue(def, value)}.`
  if (def.spoken === 'omit') return `${opener} I’ve noted your ${def.label.toLowerCase()}.`
  return `${opener} I’ve noted ${shown}.`
}

function guessesToUpdates(g: Understanding, keep: (key: string) => boolean): ValueUpdate[] {
  return Object.entries(g)
    .filter(([key]) => keep(key))
    .map(([key, guess]) => ({ key, value: { value: guess.value, source: 'ai-inferred' as const, confidence: guess.confidence, heard: guess.heard } }))
}

function merge(values: Values, updates: ValueUpdate[]) {
  const out = { ...values }
  for (const u of updates) out[u.key] = { ...withCorrection(fieldDef(u.key), values[u.key], u.value), at: 0 }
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
/** One customer turn. `ai`: what the AI understood the message to mean (optional; checked here). */
export function respond(request: AssistedRequest, raw: string, ai?: Interpretation): Turn {
  const clean = redact(raw)
  const text = clean.text
  const base: Partial<Turn> = { customerText: text, removed: clean.removed ? { count: clean.removed, kinds: clean.kinds } : undefined }
  const pre = clean.removed ? [SENSITIVE_REPLY] : []
  const t = norm(text)
  const turnNo = request.chat.length
  const read = readAI(ai, request.values, text)
  // The AI's suggested words for an off-script moment, if they pass the safety checks.
  const aiReply = safeReply(ai?.reply)
  /** The AI's reply, ending on the question (added if the reply doesn't already ask one). */
  const replyThen = (question: string) => (aiReply!.includes('?') ? aiReply! : `${aiReply} ${question}`)

  /** A correction, from the AI's reading when there is one, otherwise from the rules. */
  const fixFor = (current: string | undefined, includeNew: boolean): Correction | undefined => {
    if (!read) return correctionIn(request.values, text, current)
    const fix = aiChanges(read, request.values, current, includeNew)
    if (fix) return fix
    // The AI saw a correction but nothing usable came of it (a letter swap, say): the rules may.
    return read.intent === 'correction' || read.intent === 'add_detail' ? correctionIn(request.values, text, current) : undefined
  }
  /** The AI's fuller account of what happened, if this message added to it. */
  const storyUpdate = (): ValueUpdate[] =>
    read?.story && read.story !== request.values.description?.value
      ? [{ key: 'description', value: { value: read.story, source: 'ai-inferred', heard: [request.values.description?.heard ?? request.values.description?.value, text].filter(Boolean).join(' ') } }]
      : []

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
      if (/paper/.test(t)) return { ...base, say: [...pre, 'That’s alright. The staff member will give you the paper form.'], phase: 'closed' }
      const choice: NoticeChoice | undefined =
        /staff|help me|you fill|fill it|someone|type for me|una help me|make (dem|una|you) (help|fill)/.test(t) ? 'staff-assisted' :
        /type|write|text|tap/.test(t) ? 'text-touch' :
        /speak|talk|voice|say|mic|i wan talk|make i talk/.test(t) ? 'voice-or-text' : undefined
      if (!choice) return { ...base, say: [...pre, 'Sorry, would you like to talk to me, type, or have the staff member type for you?'], phase: 'greet' }
      const next = afterChoice(choice)
      return { ...base, notice: choice, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'name': {
      const name = read?.values.get('customerName') ?? statedDetails(text).find((s) => s.def.key === 'customerName')?.value ?? parseAnswer(fieldDef('customerName'), text)
      if (!name) return { ...base, say: [...pre, aiReply ? replyThen('May I know your name, please?') : 'Sorry, I didn’t quite catch your name. Could you say it again for me?'], phase: 'name' }
      const updates: ValueUpdate[] = [{ key: 'customerName', value: { value: name, source: 'customer' } }]
      const next = afterName(merge(request.values, updates))
      return { ...base, values: updates, say: [...pre, ...next.say], phase: next.phase }
    }

    case 'identity': {
      const fix = fixFor(undefined, true)
      if (fix) return applyCorrection(fix, () => ({ say: ['The staff member is just confirming your details.'], phase: 'identity' }), { resume: 'story' })
      return { ...base, say: [...pre, 'Please bear with me a moment. The staff member is just confirming your details.'], phase: 'identity' }
    }

    case 'story': {
      const other = read ? read.other : otherService(text)
      if (other) return { ...base, ...offerOther(other, request.values) }
      // Take out "my name is …" and the like first: only what's left can be their story.
      const stated = statedDetails(text)
      const story = read?.story ?? withoutStatements(text, stated)
      // Details from the story itself (amount, date…) are guesses below; only changes to details
      // already given are corrections here.
      const fix = fixFor(undefined, false)
      const isStory = read ? read.intent === 'story' || !!read.story : looksLikeStory(story)
      if (fix && !('update' in fix && isStory)) return applyCorrection(fix, () => ({ say: ['Now, tell me what happened.'], phase: 'story' }), { resume: 'story' })
      if (!isStory) {
        // Not a story: they repeated a detail we have, said something short, or something unrelated.
        if (aiReply && !stated.length) return { ...base, say: [...pre, replyThen('What can I help you with today?')], phase: 'story' }
        const lead = stated.length ? 'Thank you, I have that.' : 'Sorry, I didn’t quite follow.'
        return { ...base, say: [...pre, `${lead} Please tell me what happened with your money or account. For example, “I sent 20,000 naira and it didn’t arrive.”`], phase: 'story' }
      }
      // A correction and a story in one breath: fix the detail, then take the story.
      const fixed = fix && 'update' in fix ? [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c) : []
      const before = merge(request.values, fixed.map((c) => c.update))
      const g = understand(story)
      // The AI's checked values for this story take the place of the rules' guesses.
      for (const [key, value] of read?.values ?? []) {
        if (key in GUESSABLE) g[key as keyof Understanding] = { value, confidence: read?.evidence.get(key) ?? UNCONFIRMED, heard: read?.heard.get(key) }
      }
      const updates = [...fixed.map((c) => c.update), ...guessesToUpdates(g, (key) => !fixed.some((c) => c.def.key === key) && (!before[key] || before[key].source === 'ai-inferred'))]
      // Anything else they said outright in the story (an email, say), for details still empty.
      for (const [key, value] of read?.values ?? []) {
        if (!(key in GUESSABLE) && !before[key]?.value && !updates.some((u) => u.key === key) && (read?.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
      }
      // The AI's tidied account is marked as AI; the customer's exact words are kept beside it.
      updates.push({ key: 'description', value: read?.story ? { value: story, source: 'ai-inferred', heard: text } : { value: story, source: 'customer' } })
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      const fixedSay = fixed.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
      return { ...base, narrative: story, values: updates, say: [...pre, ...fixedSay, acknowledge(g, merged), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'ask': {
      const asking = request.asking
      if (!asking) return { ...base, ...nextStep(request.values) }
      const def = fieldDef(asking.key)
      const other = read ? read.other : def.key === 'complaintType' ? otherService(text) : undefined
      if (other) return { ...base, ...offerOther(other, request.values) }
      // The answer to this question: the AI's checked value, or the rules' own reading (unless the
      // AI is sure the message is something else, like a correction or a story).
      const fromAI = read?.values.get(def.key)
      const direct = fromAI ?? (read && read.intent !== 'answer' && read.intent !== 'yes' && read.intent !== 'no' ? undefined : parseAnswer(def, text))
      // The customer cut in to put an earlier detail right: fix it, then ask this question again.
      // (If they answered this question too, details never given are simply noted with the answer.)
      const fix = fixFor(def.key, !direct)
      if (fix && 'update' in fix && fromAI && asking.mode === 'ask' && !asking.fix && asking.resume !== 'story') {
        // A correction and this question's answer in one breath: take both, then carry on.
        const all = [fix, ...(fix.also ?? [])].filter((c): c is Extract<Correction, { update: ValueUpdate }> => 'update' in c)
        const updates = [...all.map((c) => c.update), { key: def.key, value: { value: fromAI, source: 'customer' as const } }, ...storyUpdate()]
        const next = nextStep(merge(request.values, updates))
        const lines = all.map((c, i) => changeLine(c.def, c.update.value.value, !!c.adding, i > 0))
        return { ...base, values: updates, say: [...pre, lines.join(' '), echo(def, fromAI, turnNo), ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }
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
      const updates: ValueUpdate[] = []
      let said = 'Thank you.'

      // An optional detail the customer doesn't have.
      const declined = read ? read.declined.has(def.key) || read.intent === 'decline' : declines(text)
      if (!def.required && asking.mode === 'ask' && !direct && declined) {
        updates.push({ key: def.key, value: { value: '', source: 'customer', skipped: true } })
        const next = nextStep(merge(request.values, updates))
        return { ...base, values: updates, say: [...pre, 'That’s alright. We can continue without it.', ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
      }

      if (asking.mode === 'check') {
        const answer = read?.intent === 'yes' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
        if (direct && answer !== 'yes') {
          updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
          const now = sayValue(def, direct)
          said = now ? `Sorry about that. I’ve corrected it to ${now}.` : 'Sorry about that. I’ve corrected it. Please check it on the screen.'
        } else if (answer === 'yes') {
          updates.push({ key: def.key, value: { ...request.values[def.key], checked: true } })
          said = 'Thank you.'
        } else if (answer === 'no') {
          return { ...base, say: [...pre, `Ah, sorry about that. What’s the right ${def.label.toLowerCase()}?`, hint(def)].filter(Boolean), phase: 'ask', asking: { key: def.key, mode: 'ask' } }
        } else {
          return { ...base, say: [...pre, aiReply ? replyThen(checkQuestion(def, request.values[def.key])) : 'Sorry, is that a yes or a no?'], phase: 'ask', asking }
        }
      } else {
        if (!direct) {
          // "Yes, I have it": they have it, so ask them to say it, like a person would.
          const saysYes = read ? read.intent === 'yes' : yesNo(text) === 'yes'
          if (saysYes && def.askFor) return { ...base, say: [...pre, def.askFor], phase: 'ask', asking: { ...asking, tries: 0 } }
          const tries = (asking.tries ?? 0) + 1
          // Something off-script (a question, "why do you need that?", an aside): the AI's checked reply.
          if (aiReply && tries <= 3) return { ...base, say: [...pre, replyThen(def.simpler ?? def.question ?? '')], phase: 'ask', asking: { ...asking, tries } }
          // They didn't understand, or it didn't work the first time: ask again in simpler words.
          // Don't repeat the same thing after that: offer the buttons and the staff member.
          const lost = LOST.test(t)
          const again =
            tries === 1 || lost
              ? `${lost ? 'Of course, let me put it another way.' : 'Sorry, I didn’t quite get that.'} ${def.simpler ?? def.question ?? ''} ${def.askFor ? '' : hint(def)}`
              : `I’m sorry, I’m having trouble with this one. ${def.options ? 'You can tap one of the answers below, or' : 'You can type it, or'} the staff member can fill it in for you.`
          return { ...base, say: [...pre, again.replace(/\s+/g, ' ').trim()], phase: 'ask', asking: { ...asking, tries } }
        }
        const evidence = fromAI && direct === fromAI ? (read?.evidence.get(def.key) ?? UNCONFIRMED) : 1
        if (evidence < LOW_CONFIDENCE) {
          // Only the AI reads it this way: ask the customer before it counts.
          const v: FieldValue = { value: direct, source: 'ai-inferred', confidence: evidence, heard: read?.heard.get(def.key), at: 0 }
          return { ...base, values: [{ key: def.key, value: v }], say: [...pre, checkQuestion(def, v)], phase: 'ask', asking: { ...asking, mode: 'check', tries: 0 } }
        }
        updates.push({ key: def.key, value: { value: direct, source: 'customer' } })
        said = echo(def, direct, turnNo)
      }

      // Keep anything else the customer volunteered for details still missing.
      if (read) {
        for (const [key, value] of read.values) {
          if (key !== def.key && !request.values[key]?.value && (read.evidence.get(key) ?? 0) >= LOW_CONFIDENCE) updates.push({ key, value: { value, source: 'customer' } })
        }
        updates.push(...storyUpdate())
      } else {
        updates.push(...guessesToUpdates(understand(text), (key) => key !== def.key && !request.values[key]))
        // They explained more about what happened while answering: add it to their own words.
        const story = request.values.description?.value ?? ''
        if (STORY_FIELDS.has(def.key) && text.split(/\s+/).length >= 10 && looksLikeStory(text) && !story.includes(text)) {
          updates.push({ key: 'description', value: { value: story ? `${story} ${text}` : text, source: 'customer' } })
        }
      }
      const merged = merge(request.values, updates)
      const next = nextStep(merged)
      if (asking.resume === 'story') {
        // Asked because the customer corrected it before telling their story: back to the story.
        return { ...base, values: updates, say: [...pre, said, 'Now, tell me what happened.'], phase: 'story', asking: null }
      }
      if (asking.fix) {
        // A correction from the read-back: go straight back to it.
        const again = readback(merged)
        return { ...base, values: updates, say: [...pre, 'Thank you. I’ve corrected that.', ...again.say], phase: 'readback', asking: null, readback: true }
      }
      return { ...base, values: updates, say: [...pre, said, ...next.say], phase: next.phase, asking: next.asking, readback: next.readback }
    }

    case 'other': {
      const answer = read?.intent === 'yes' || read?.intent === 'story' ? 'yes' : read?.intent === 'no' ? 'no' : yesNo(text)
      if (answer === 'yes' || /complain|transaction|debit|transfer|atm/.test(t)) {
        return { ...base, say: [...pre, 'Of course. Just tell me what happened, in your own words.'], phase: 'story' }
      }
      if (answer === 'no' || /that'?s all|nothing/.test(t)) {
        return { ...base, say: [...pre, named('No problem{name}. The staff member will help you with that now. Have a lovely day!', request.values)], phase: 'closed' }
      }
      return { ...base, say: [...pre, aiReply ? replyThen('Do you have a complaint about a transaction?') : 'Do you have a complaint about a transaction? Please say yes or no.'], phase: 'other' }
    }

    case 'readback': {
      const answer = read ? (read.intent === 'yes' ? 'yes' : read.intent === 'no' ? 'no' : undefined) ?? yesNo(text) : yesNo(text)
      if (answer === 'yes') {
        return { ...base, say: [...pre, named('Thank you for confirming{name}. The staff member will now send this to the bank for you.', request.values)], phase: 'confirmed', confirm: true }
      }
      const fix = fixFor(undefined, true)
      if (fix) return applyCorrection(fix, (merged) => readback(merged), { fix: true })
      if (answer === 'no') return { ...base, say: [...pre, 'No problem. What should I change? For example, “my name is…” or “the amount is 20,000”.'], phase: 'correct' }
      return { ...base, say: [...pre, aiReply ? replyThen('Is everything correct?') : 'Please say yes if everything is correct, or no if something needs changing.'], phase: 'readback' }
    }

    case 'correct': {
      // The AI's reading first: the new value(s), or the one detail to ask for.
      const aiFix = read && aiChanges(read, request.values, undefined, true)
      if (aiFix) return applyCorrection(aiFix, (merged) => readback(merged), { fix: true })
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
        return { ...base, values: updates, say: [...pre, 'Thank you. I’ve corrected that.', ...again.say], phase: 'readback', readback: true }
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

/** The customer's turn is expected (so the input is enabled). */
export const awaitingCustomer = (phase: Phase) => ['greet', 'name', 'identity', 'story', 'ask', 'other', 'readback', 'correct'].includes(phase)

/** The microphone may listen. Never during the bank's identity check: that is the bank's secure
 *  process, and nothing said at the counter then should be recorded. The customer can still type. */
export const micAllowed = (phase: Phase) => awaitingCustomer(phase) && phase !== 'identity'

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
