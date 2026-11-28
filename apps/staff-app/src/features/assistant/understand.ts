// A deterministic stand-in for the AI step, so the prototype behaves the same every time.
// Order matters: sensitive values are removed FIRST, so nothing after this ever sees them
// (PRD v1.2 §11, sensitive-data handling: "prompting alone is not sufficient").

import { nameOf, readName } from '../language/names'

export type Redaction = { text: string; removed: number; kinds: string[] }

// ── Secret codes: a PIN, an OTP, a card's security code (CVV), a token, a password ──
// Short numbers, so they cannot be told from an amount or a date by their shape: only by the word
// beside them. The words between the two are a short, fixed set ("number is", "they sent me is",
// Pidgin "na", "wey dem send me na"), so an amount that merely follows the word in a sentence ("I
// entered my PIN and 5000 was deducted") is never touched.

/** The words for a secret code. */
const SECRET_WORD = '(?:pin|otp|cvv2?|cvc2?|token|pass ?word|pass ?code|one[\\s-]?time[\\s-]?(?:pass ?word|pass ?code|pin|code)|(?:security|verification|secret) (?:code|number))'

/** "… they sent me", "… wey dem send me", "… that I received on my phone by SMS". */
const SENT_TO_ME =
  '\\s+(?:(?:that|which|wey)\\s+)?(?:they|dem|them|the bank|he|she|i|una|you)\\s+(?:(?:just|don|bin)\\s+)?(?:sent|send|gave|give|told|tell|texted|text|received|receive|got|get|used|use|entered|enter|typed|type|put|set|chose)(?:\\s+(?:to\\s+)?(?:me|us|am|it|him|her))?(?:\\s+(?:on|for|to|inside)\\s+my\\s+(?:phone|line|number))?(?:\\s+(?:by|via|through)\\s+(?:sms|text|message))?'

/** What may stand between the word and the code: "number", "for the card", "they sent me", "is" / "na". */
const SECRET_LEAD = `(?:\\s+(?:number|no\\.?|code|digits?))?(?:\\s+(?:for|of|on|to)\\s+(?:my|the|that)\\s+(?:(?:atm|debit|credit|bank|mobile)\\s+)?(?:card|account|app|atm|phone|transfer))?(?:${SENT_TO_ME})?\\s*(?:(?:is|was|na|be|are|:|=|-)\\s*)?`

/** The code itself: 3 to 8 digits (said one by one or together), and not the start of an amount, a
 *  longer number, a date or a time. */
const SECRET_CODE = "\\d(?:\\s?\\d){2,7}(?!\\s?\\d|[,./:-]\\d|\\s*(?:naira|k\\b|thousand|million|hundred|%|per ?cent|times|days?|weeks?|months?|years?|a\\.?m\\b|p\\.?m\\b|o'?clock))"

const SENSITIVE: { re: RegExp; label: string; kind: string }[] = [
  // Card numbers: 13–19 digits, spaces or dashes allowed.
  { re: /\b(?:\d[ -]?){12,18}\d\b/g, label: '[removed: card number]', kind: 'card number' },
  // BVN and NIN are 11 digits. Mobile numbers are also 11 digits, but are protected first (below).
  { re: /\b\d{11}\b/g, label: '[removed: possible BVN/NIN]', kind: 'possible BVN/NIN' },
  // Account numbers (10 digits) and phone numbers are ordinary details people share, so they stay.
  // A PIN, OTP, password or card security code, the way people say it: "my pin number is 1234",
  // "the otp they sent me is 456789", Pidgin "my pin na 1234", "the otp wey dem send me na 456789".
  { re: new RegExp(`\\b${SECRET_WORD}\\b${SECRET_LEAD}${SECRET_CODE}`, 'gi'), label: '[removed: secret]', kind: 'PIN or code' },
  // "The code they sent me is 456789": a code somebody sent is a one-time code, whatever it is called.
  { re: new RegExp(`\\bcode\\b${SENT_TO_ME}\\s*(?:(?:is|was|na|be|:|=|-)\\s*)?${SECRET_CODE}`, 'gi'), label: '[removed: secret]', kind: 'PIN or code' },
  // The code first: "1234 is my pin", "456789 was the otp", Pidgin "na 1234 be my pin".
  {
    re: new RegExp(
      `(?<![\\d₦#*+,./:-])(?<!\\d\\s)\\d(?:\\s?\\d){2,7}\\s*,?\\s+(?:(?:that|it)(?:'|’)?s|(?:(?:that|it)\\s+)?(?:is|was)|na(?:\\s+im)?(?:\\s+be)?|be|as)\\s+(?:my|the|that|our)\\s+(?:(?:atm|card|debit|credit|bank|transfer|transaction|app|mobile|new|old|own)\\s+){0,2}${SECRET_WORD}\\b(?!\\s+(?:amount|fee|charges?|price|cost))`,
      'gi',
    ),
    label: '[removed: secret]',
    kind: 'PIN or code',
  },
  // Anything else with a digit in it straight after the word: "password is abc123".
  { re: /\b(pin|otp|password|passcode|token|cvv2?|cvc2?)\b(\s*(is|:|=))?\s*(?=\S*\d)\S+/gi, label: '[removed: secret]', kind: 'PIN or code' },
]

/** Nigerian mobile numbers: 070/080/081/090/091 + 8 digits, or +234 without the 0. */
const PHONE = /(?:\+?234\s?|\b0)[789][01](?:[\s-]?\d){8}\b/g

/**
 * Remove values that must never reach the conversation: BVN/NIN, card numbers, PINs, OTPs and
 * passwords (PRD v1.2 §11). Mobile numbers look like a BVN/NIN (11 digits) but start with
 * 070/080/081/090/091, so they are kept.
 */
export function redact(input: string): Redaction {
  const first = redactDigits(input)
  // Numbers said as words ("two two one …", "double six") can hide a BVN, NIN, card number or PIN
  // just as well: check them as digits too, and if that finds more, use that version.
  const spoken = digitWords(input)
  if (spoken !== input) {
    const second = redactDigits(spoken)
    if (second.removed > first.removed) return second
  }
  return first
}

function redactDigits(input: string): Redaction {
  const kept: string[] = []
  // Phone numbers are swapped for a placeholder the rules below cannot match, then restored.
  let text = input.replace(PHONE, (m) => `⟦phone${kept.push(m) - 1}⟧`)
  let removed = 0
  const kinds = new Set<string>()
  for (const rule of SENSITIVE) {
    text = text.replace(rule.re, () => {
      removed += 1
      kinds.add(rule.kind)
      return rule.label
    })
  }
  text = text.replace(/⟦phone(\d+)⟧/g, (_, i: string) => kept[Number(i)])
  return { text, removed, kinds: [...kinds] }
}

/** A Nigerian mobile number in an answer, formatted "0803 123 4567". */
export function phoneIn(text: string): string | undefined {
  const m = digitWords(text).match(/(?:\+?234\s?|\b0)[789][01](?:[\s-]?\d){8}\b/)
  if (!m) return undefined
  const d = m[0].replace(/\D/g, '').replace(/^234/, '0')
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`
}

/** A 10-digit (NUBAN) account number, e.g. "0123456789" or "oh one two three…". */
export function accountIn(text: string): string | undefined {
  const t = digitWords(text).replace(/(\d)[\s-]+(?=\d)/g, '$1')
  const m = t.match(/(?<![\d+])\d{10}(?!\d)/)
  return m?.[0]
}

/** A person's name from "My name is Ada Eze", "I'm Ada Eze", "Ada Eze", a spelling
 *  ("N-W-A-E-Z-E", "N, W, A…", "N double U…") or "my surname is Eze and my first name is Ada".
 *  The customer's own spelling is kept (accents, capitals). See language/names.ts. */
export function nameIn(text: string): string | undefined {
  const said = readName(text)
  return said ? nameOf(said) : undefined
}

const DIGIT_WORDS: Record<string, string> = { zero: '0', oh: '0', o: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' }
/** "oh eight oh three" → "0803", and "double six" → "66" (as Nigerians often read numbers), so spoken digits can be read. */
export const digitWords = (text: string) =>
  text
    .replace(/\b(zero|oh|o|one|two|three|four|five|six|seven|eight|nine)\b/gi, (w) => DIGIT_WORDS[w.toLowerCase()])
    .replace(/\b(double|triple)\s+(\d)/gi, (_, n: string, d: string) => d.repeat(n.toLowerCase() === 'double' ? 2 : 3))
    .replace(/(\d)\s+(?=\d)/g, '$1')

export type Guess = { value: string; confidence: number; heard?: string }
export type Understanding = Partial<Record<'complaintType' | 'txnType' | 'amount' | 'txnDate' | 'channel' | 'resolution' | 'phone' | 'accountNumber', Guess>>

const TYPES: { re: RegExp; value: string; confidence: number }[] = [
  // A scam: someone talked them into it, or into giving their details away. Before the generic
  // "not me / didn't authorise" line, because a scam is often described that way ("I didn't mean to
  // send it") and the two need different answers: a scam's card is compromised, a debit's is not.
  {
    re: /\b(scam|scammed|fraudster|con ?man|419|phish(ing|ed)?|ponzi|one ?chance)\b|\b(pretend(ed|ing)?|claim(ed|ing)?)\s+(to be|he was|she was|they were)\b|\b(called|texted|messaged|dm'?d)\s+me\b|\b(gave|sent|shared)\s+(them|him|her)?\s*(my)?\s*(pin|otp|password|code|details)\b|\btrick(ed)? me\b|\bdefraud/i,
    value: 'Someone tricked me (scam)',
    confidence: 0.9,
  },
  { re: /\b(twice|two times|double(d)? debit|debited (two|2) times)\b/i, value: 'Debited twice', confidence: 0.9 },
  { re: /\batm\b.*\b(did ?n[o']?t|didn’t|never|no)\b.*\b(pay|dispense|give|bring out|cash)\b|\bno cash\b/i, value: 'ATM debited, no cash', confidence: 0.9 },
  { re: /\b(never|not|did ?n[o']?t|didn’t|hasn'?t|hasn’t|has not|yet to)\b.*\b(receive[ds]?|reach(ed)?|arrive[ds]?|get|got|gotten|come|came|enter(ed)?|land(ed)?)\b/i, value: 'Transfer not received', confidence: 0.88 },
  { re: /\b(did ?n[o']?t|didn’t|never)\s+(authori[sz]e|approve|make|do)\b|\bunauthori[sz]ed\b|\bnot me\b|\bwithout my\b/i, value: 'Unrecognised debit', confidence: 0.93 },
  // Nigerian Pidgin: "dem remove my money", "money comot for my account", "I no do am".
  { re: /\b(dem|they|bank)\b.*\b(remove|comot|take|collect|chop|deduct)\b.*\bmoney\b|\bmoney\b.*\b(comot|disappear|vanish|don go)\b|\bi (no|never) (do|send|authori[sz]e)\b/i, value: 'Unrecognised debit', confidence: 0.86 },
  { re: /\b(e|it|money|the money)\s+(no|never|neva)\s+(reach|enter|land|show)\b/i, value: 'Transfer not received', confidence: 0.86 },
  // A failed transfer that still took the money: "it was not successful, but I was debited".
  { re: /\b(not successful|unsuccessful|failed|did ?n[o']?t go through|didn’t go through|did not go through)\b.*\b(debited|deducted|charged|money (left|was taken|comot))\b|\b(debited|deducted|charged)\b.*\b(not successful|unsuccessful|failed|did ?n[o']?t go through|didn’t go through|did not go through)\b/i, value: 'Transfer not received', confidence: 0.88 },
  { re: /\batm\b.*\b(no|never|neva)\s+(pay|bring|give|release)\b|\batm\b.*\b(chop|swallow)\b.*\bmoney\b/i, value: 'ATM debited, no cash', confidence: 0.86 },
  // Inferred, not said outright: lower confidence, so staff check it.
  { re: /\b(don'?t|don’t|do not) know (why|what)\b|\b(strange|unknown) (debit|charge)\b|\bi no know (why|wetin)\b/i, value: 'Unrecognised debit', confidence: 0.72 },
]

// Where it happened: only what the customer actually says ("on the app" is the mobile app). A
// transfer is a type of transaction, not a channel.
const CHANNELS: { re: RegExp; value: string }[] = [
  { re: /\batm\b/i, value: 'ATM' },
  { re: /\bpos\b/i, value: 'POS terminal' },
  { re: /\b(app|mobile banking|bank app|phone app)\b/i, value: 'Mobile app' },
  { re: /\b(internet banking|online banking|website)\b/i, value: 'Internet banking' },
  { re: /\bussd\b|\*\d{3}#/i, value: 'USSD' },
  { re: /\b(at|in) the branch\b|\bbanking hall\b/i, value: 'Branch' },
]

/** The type of transaction, from what the customer says. */
const TXN_TYPES: { re: RegExp; value: string }[] = [
  { re: /\btransfer(red|ring)?\b|\bsent\b|\bsend money\b/i, value: 'Transfer' },
  { re: /\bpos\b|\bcard payment\b|\bpaid with my card\b|\bpaid (at|in) (the )?(shop|store|supermarket)\b/i, value: 'Card payment' },
  { re: /\batm\b.*\b(withdraw|cash)\b|\bwithdraw(al)?\b.*\batm\b/i, value: 'ATM withdrawal' },
  { re: /\b(airtime|data|bill|dstv|gotv|electricity|nepa|recharge)\b/i, value: 'Bill or airtime payment' },
]

const RESOLUTIONS: { re: RegExp; value: string }[] = [
  { re: /\b(block|stop|freeze)\b.*\bcard\b/i, value: 'Block my card and investigate' },
  { re: /\b(refund|reverse|reversal|return my money|money back)\b/i, value: 'Refund or reverse it' },
  { re: /\b(explain|investigate|find out)\b/i, value: 'Investigate and explain' },
]

const SMALL: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}
/** Sizes said as words. The short ones ("fifty k", "one point five m") count only straight after a number. */
const SIZES: Record<string, number> = { thousand: 1000, million: 1_000_000, billion: 1_000_000_000 }
const SHORT_SIZES: Record<string, number> = { k: 1000, m: 1_000_000, mil: 1_000_000, mill: 1_000_000, bn: 1_000_000_000 }
/** After a number, these make it a count or a time, not money: "two days ago", "two times", "five people". */
const NOT_MONEY = /^(?:days?|weeks?|months?|years?|times?|hours?|minutes?|mins?|seconds?|people|persons?)$/

/** A number said in words, and whether it could be read more than one way (`unsure`): then Assisa
 *  asks "Do you mean ₦12,500?" instead of taking her own reading. */
export type SpokenNumber = { value: number; heard: string; unsure?: boolean }

/**
 * A number said in words, from one place in a sentence. Besides the schoolbook forms ("twelve
 * thousand five hundred", "two hundred and fifty thousand") it reads the ways amounts are really
 * said at a counter:
 * - "one point five million", "one and a half million", "half a million";
 * - "two fifty thousand" (₦250,000), and digits one by one ("five zero zero zero zero");
 * - the short forms, which could be read two ways and so are `unsure`: "twelve five" (₦12,500),
 *   "two five" (₦2,500), "two thousand five" (₦2,500), "one million two" (₦1,200,000).
 * A number that counts days or times ("two days ago", "two times") is not an amount.
 */
function readNumber(words: string[], start: number): { value: number; end: number; unsure: boolean } | undefined {
  let total = 0 // the parts already closed by a size word: "two million", "fifty thousand"
  let group = 0 // the part being said now
  let last: 'none' | 'unit' | 'tens' | 'done' | 'hundred' | 'and' | 'size' = 'none'
  let unsure = false
  let wordy = false // a number word was said (digits alone are read elsewhere)
  let fraction = false // "one point five", "two and a half": needs a size to be an amount
  // "twelve five": the two numbers, in case a size follows ("two five million" is 2.5 million).
  let pair: { a: number; b: number } | undefined
  // What follows the last size word: "two thousand five", "fifty thousand two days ago".
  let tail: { at: number; total: number; size: number; joined: boolean; count: number; unsure: boolean } | undefined
  const digit = (w?: string) => (w !== undefined && w in SMALL && SMALL[w] < 10 ? SMALL[w] : undefined)
  const numberish = (w?: string) => w !== undefined && (w in SMALL || w === 'hundred')
  let j = start
  for (; j < words.length; j++) {
    const w = words[j]
    const next = words[j + 1]
    if (w in SMALL) {
      const n = SMALL[w]
      wordy = true
      if (tail) tail.count++
      // Digits said one by one: "five zero zero zero zero" is 50,000, not 5.
      if (n < 10 && (last === 'none' || last === 'size' || last === 'and')) {
        let k = j
        let run = ''
        while (digit(words[k]) !== undefined) run += String(digit(words[k++]))
        if (run.length >= 10) return undefined // a phone or account number, not an amount
        if (run.length >= 3 || (run.length === 2 && run.includes('0'))) {
          group += Number(run)
          if (tail) tail.count += k - j - 1
          j = k - 1
          last = 'done'
          pair = undefined
          continue
        }
      }
      if (n === 0) continue
      const kind = n < 10 ? 'unit' : n < 20 ? 'teen' : 'tens'
      const after = kind === 'tens' ? 'tens' : 'done'
      if (last === 'none' || last === 'size') {
        group = n
        last = kind === 'unit' ? 'unit' : after
      } else if (last === 'and' || last === 'hundred') {
        group += n
        last = after
      } else if (last === 'tens' && kind === 'unit') {
        group += n
        last = 'done'
      } else if (last === 'unit' && kind !== 'unit') {
        // "Two fifty thousand", as many people say ₦250,000: a digit then a tens word means hundreds
        // ("two fifty" = 250, "one twenty-five" = 125), not "two plus fifty".
        group = group * 100 + n
        last = after
      } else if (kind === 'unit') {
        // "Twelve five", "two five": most likely 12,500 and 2,500, but never taken without asking.
        pair = { a: group, b: n }
        group = group * 1000 + n * 100
        last = 'done'
        unsure = true
        continue
      } else {
        // "Twelve fifty": most likely 1,250.
        group = group * 100 + n
        last = after
        unsure = true
      }
      pair = undefined
    } else if (/^\d/.test(w) && j === start) {
      group = Number(w.replace(/,/g, ''))
      last = Number.isInteger(group) && group >= 1 && group <= 9 ? 'unit' : 'done'
    } else if (w === 'hundred') {
      group = (group || 1) * 100
      last = 'hundred'
      wordy = true
      pair = undefined
      if (tail) tail.count++
    } else if (w in SIZES || (w in SHORT_SIZES && j > start && last !== 'size' && last !== 'and')) {
      const size = SIZES[w] ?? SHORT_SIZES[w]
      // "Two five million" is 2.5 million; "two five thousand" is 25,000. Asked either way.
      if (pair) group = size >= 1_000_000 ? pair.a + pair.b / 10 : pair.a * 10 + pair.b
      total += (group || 1) * size
      group = 0
      last = 'size'
      pair = undefined
      if (w in SIZES) wordy = true
      tail = { at: j + 1, total, size, joined: false, count: 0, unsure }
    } else if (w === 'and' && j > start && (next === 'half' || (next === 'a' && words[j + 2] === 'half'))) {
      // "One and a half million"; "two million and a half".
      j += next === 'half' ? 1 : 2
      if (last === 'size' && tail) {
        total += tail.size / 2
        tail = { ...tail, at: j + 1, total }
      } else {
        group += 0.5
        fraction = true
        last = 'done'
      }
      wordy = true
      pair = undefined
    } else if (w === 'and' && j > start && numberish(next)) {
      last = 'and'
      if (tail) tail.joined = true
    } else if (w === 'half' && j === start) {
      // "Half a million", "half million".
      const at = next === 'a' ? j + 2 : next === 'of' && words[j + 2] === 'a' ? j + 3 : j + 1
      if (!((words[at] ?? '') in SIZES)) return undefined
      group = 0.5
      j = at - 1
      last = 'done'
      wordy = true
    } else if (w === 'point' && j > start && (last === 'unit' || last === 'tens' || last === 'done')) {
      // "One point five", "two point two five": the digits after the point, as said.
      let k = j + 1
      let decimals = ''
      for (; k < words.length; k++) {
        const d = words[k]
        if (d in SMALL) {
          const n = SMALL[d]
          const unit = n >= 20 ? digit(words[k + 1]) : undefined
          if (unit !== undefined && unit > 0) {
            decimals += String(n + unit)
            k++
          } else decimals += String(n)
        } else if (/^\d+$/.test(d) && !decimals) {
          decimals = d
          k++
          break
        } else break
      }
      if (!decimals) break
      group = Number(`${group}.${decimals}`)
      fraction = true
      j = k - 1
      last = 'done'
      wordy = true
      pair = undefined
    } else break
  }
  const end = j
  if (end === start || !wordy) return undefined
  // "Fifty thousand two days ago": the "two" counts the days. "Two times", "two days": no amount at all.
  if (NOT_MONEY.test(words[end] ?? '')) {
    if (!tail || !tail.count) return undefined
    return { value: tail.total, end: tail.at, unsure: tail.unsure }
  }
  let value = total + group
  if (tail && group > 0 && !tail.joined && Number.isInteger(group)) {
    if (tail.size === 1000 && tail.count === 1 && group < 10) {
      // "Two thousand five": most likely 2,500.
      value = total + group * 100
      unsure = true
    } else if (tail.size >= 1_000_000 && group < 1000) {
      // "One million two", "one million two hundred", "one million two fifty": most likely
      // 1,200,000 and 1,250,000.
      value = total + (group * tail.size) / 10 ** String(group).length
      unsure = true
    }
  }
  // "One point five", with no size: most likely 1.5 million. Asked.
  if (fraction && total === 0) {
    value = group * 1_000_000
    unsure = true
  }
  return { value: Math.round(value * 100) / 100, end, unsure }
}

/** "fifty thousand", "twelve thousand five hundred" → number. Speech is often transcribed in words. */
export function wordsToNumber(text: string): SpokenNumber | undefined {
  const words = text.toLowerCase().replace(/-/g, ' ').match(/[a-z]+|\d[\d,]*(?:\.\d+)?/g) ?? []
  let best: SpokenNumber | undefined
  for (let i = 0; i < words.length; i++) {
    const read = readNumber(words, i)
    if (!read) continue
    if (read.value > 0 && (!best || read.value > best.value)) best = { value: read.value, heard: words.slice(i, read.end).join(' '), ...(read.unsure ? { unsure: true } : {}) }
    // The whole number was read from here: its last words are not a second, smaller number ("one
    // point five million" is not also "five million").
    i = Math.max(i, read.end - 1)
  }
  return best
}

/** How sure Assisa is of an amount that could be read two ways ("twelve five"): below the bar
 *  (LOW_CONFIDENCE), so she asks before it counts. */
const UNSURE_AMOUNT = 0.5

/** An amount in an answer. Accepts "₦50,000", "50k", "1.5m", "50,000 naira", "fifty thousand", "one
 *  point five million" and, as a direct answer, "50000". One that could be read two ways ("twelve
 *  five") comes back with a low confidence and the words heard, so it is checked with the customer. */
export function amountIn(text: string, direct = false): Guess | undefined {
  const found = amount(text, direct)
  if (found) return found
  const spoken = wordsToNumber(text)
  // Outside a direct answer, small number words ("two times") are not amounts.
  if (spoken && (direct || /hundred|thousand|million|billion| k$/.test(spoken.heard) || text.toLowerCase().replace(/-/g, ' ').includes(`${spoken.heard} naira`))) {
    return { value: String(spoken.value), confidence: spoken.unsure ? UNSURE_AMOUNT : 0.9, heard: spoken.heard }
  }
  if (direct) {
    const bare = text.match(/\b(\d[\d,]*(?:\.\d+)?)\b/)
    if (bare) return money(bare[1], undefined, 0.9, bare[0])
  }
  return undefined
}

const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)'
/** A size written after digits: "50k", "1.5m", "2 million". */
const SIZE_AFTER: Record<string, number> = { k: 1000, thousand: 1000, m: 1_000_000, mil: 1_000_000, mill: 1_000_000, million: 1_000_000, bn: 1_000_000_000, billion: 1_000_000_000 }
const SIZE = '(k|thousand|m|mill?|million|bn|billion)'
const WITH_SIGN = new RegExp(`(₦|\\bNGN\\s?|\\bN(?=\\d))\\s?${NUM}(?:\\s?${SIZE}\\b)?`, 'i')
const WITH_WORD = new RegExp(`\\b${NUM}(?:\\s?${SIZE})?\\s?naira\\b`, 'i')
/** "50k", "1.5m", "2million": the size written straight after the digits. */
const SHORTHAND = new RegExp(`\\b${NUM}(k|m|mill?|million|bn|billion)\\b`, 'i')
/** "50 k", "1.5 m": only as the answer to "how much?" (elsewhere a lone letter says too little). */
const SHORTHAND_APART = new RegExp(`\\b${NUM}\\s(k|m|mill?|bn)\\b`, 'i')

function amount(text: string, direct: boolean): Guess | undefined {
  const withSign = text.match(WITH_SIGN)
  if (withSign) return money(withSign[2], withSign[3], 0.97, withSign[0].trim())
  const withWord = text.match(WITH_WORD)
  if (withWord) return money(withWord[1], withWord[2], 0.95, withWord[0].trim())
  const shorthand = text.match(SHORTHAND) ?? (direct ? text.match(SHORTHAND_APART) : null)
  if (shorthand) return money(shorthand[1], shorthand[2], 0.84, shorthand[0])
  return undefined
}

function money(raw: string, size: string | undefined, confidence: number, heard: string): Guess | undefined {
  const n = Number(raw.replace(/,/g, '')) * (size ? SIZE_AFTER[size.toLowerCase()] : 1)
  if (!Number.isFinite(n) || n <= 0) return undefined
  return { value: String(Math.round(n * 100) / 100), confidence, heard: size ? heard : undefined }
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 }
/** "twenty twenty-five" / "two thousand and twenty five" → "2025", so a spoken year is kept. */
function spokenYears(text: string): string {
  return text
    .replace(/\btwenty[\s-]+twenty(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/gi, (_, u?: string) => String(2020 + (u ? UNITS[u.toLowerCase()] : 0)))
    .replace(/\btwo thousand(?: and)?(?:[\s-]+twenty)?(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/gi, (w: string, u?: string) => String(2000 + (/twenty/i.test(w) ? 20 : 0) + (u ? UNITS[u.toLowerCase()] : 0)))
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAY = `(${WEEKDAYS.join('|')})`

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** That day of that month, if the calendar has it: there is no 31 February, and no 29 February in most years. */
function realDay(year: number, month: number, day: number): Date | undefined {
  const d = new Date(year, month, day)
  return d.getFullYear() === year && d.getMonth() === month && d.getDate() === day ? d : undefined
}

/** A day and a month said outright: "6th of September 2025", "October 16", "31/02". Not yet checked
 *  against the calendar. A year said out loud is kept exactly; spoken years are read too ("twenty
 *  twenty-five", "two thousand and twenty-five"). */
function namedDay(text: string): { day: number; month: number; year?: number; heard: string } | undefined {
  const said = spokenYears(text)
  let m = said.match(/\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?\b/i)
  if (m) return { day: Number(m[1]), month: MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)), year: m[3] ? Number(m[3]) : undefined, heard: m[0] }
  // Month first: "October 16", "Oct 16th", "September 6, 2025".
  m = said.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i)
  if (m) return { day: Number(m[2]), month: MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)), year: m[3] ? Number(m[3]) : undefined, heard: m[0] }
  m = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)
  if (m) return { day: Number(m[1]), month: Number(m[2]) - 1, year: m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : undefined, heard: m[0] }
  return undefined
}

/** Words that make a count rough: "about three days ago". */
const ROUGHLY = new Set(['about', 'around', 'like', 'almost', 'nearly', 'roughly', 'maybe'])

/** How many, from the words just before "days ago": "two", "3", "a", "twenty one"; "a couple of" is
 *  two, roughly. Nothing for "a few" or "some": that names no day. */
function countSaid(said: string): { n: number; rough: boolean; said: string } | undefined {
  const words = said.toLowerCase().match(/[a-z]+|\d+/g) ?? []
  const lastWord = words.at(-1)
  if (!lastWord) return undefined
  /** The count is the last `taken` words; a rough word just before them ("about two") goes with it. */
  const counted = (n: number, taken: number, rough = false) => {
    const roughly = ROUGHLY.has(words.at(-taken - 1) ?? '')
    return n > 0 ? { n, rough: rough || roughly, said: words.slice(-taken - (roughly ? 1 : 0)).join(' ') } : undefined
  }
  if (lastWord === 'couple') return counted(2, words.at(-2) === 'a' ? 2 : 1, true)
  if (lastWord === 'of' && words.at(-2) === 'couple') return counted(2, words.at(-3) === 'a' ? 3 : 2, true)
  if (/^\d+$/.test(lastWord)) return counted(Number(lastWord), 1)
  if (lastWord === 'a' || lastWord === 'an') return counted(1, 1)
  if (!(lastWord in SMALL)) return undefined
  const before = words.at(-2)
  const tens = SMALL[lastWord] < 10 && before !== undefined && before in SMALL && SMALL[before] >= 20 ? SMALL[before] : 0
  return counted(SMALL[lastWord] + tens, tens ? 2 : 1)
}

/** Up to three words, or digits, before "days ago": "two", "about three", "a couple of", "21". */
const HOW_MANY = '(\\d{1,3}|(?:[a-z]+[\\s-]+){0,2}[a-z]+)'
const SPAN = '(day|week|month)s?'
/** "Two days ago", "three days back", Pidgin "two days wey pass". */
const AGO = new RegExp(`\\b${HOW_MANY}\\s+${SPAN}\\s+(?:ago|back|gone|before now|wey\\s+(?:don\\s+)?pass|don\\s+pass)\\b`, 'i')
/** "It's been two days", "two days now", "last two days", Pidgin "e don reach two days": the same day, said less exactly. */
const SINCE = new RegExp(`\\b(?:it(?:'|’)?s\\s+been|it\\s+has\\s+been|e\\s+don\\s+(?:reach|pass|do)|don\\s+reach|last)\\s+${HOW_MANY}\\s+${SPAN}\\b|\\b${HOW_MANY}\\s+${SPAN}\\s+now\\b`, 'i')
/** "An hour ago", "20 minutes ago". */
const HOURS_AGO = new RegExp(`\\b${HOW_MANY}\\s+(hour|minute|min)s?\\s+ago\\b`, 'i')

/** Relative dates are resolved with the session's local date, then confirmed (PRD v1.2 §8 step 3). */
export function date(text: string, today = new Date()): Guess | undefined {
  const day = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
  const iso = isoDay
  // A day the customer rules out isn't the date: "last week Wednesday, not yesterday".
  text = text.replace(new RegExp(`\\bnot\\s+(?:on\\s+)?(?:last\\s+week\\s+)?(?:day before yesterday|yesterday|today|this morning|this afternoon|last night|${WEEKDAYS.join('|')})\\b`, 'gi'), ' ')

  // "Last week Wednesday" / "Wednesday last week": that day in the week before this one (weeks run
  // Monday to Sunday), not the most recent Wednesday. Still checked with the customer.
  let m = text.match(new RegExp(`\\blast\\s+week\\s+${WEEKDAY}\\b|\\b${WEEKDAY}\\s+(?:of\\s+)?last\\s+week\\b`, 'i'))
  if (m) {
    const target = (WEEKDAYS.indexOf((m[1] ?? m[2]).toLowerCase()) + 6) % 7 // Monday 0 … Sunday 6
    const sinceMonday = (today.getDay() + 6) % 7
    return { value: iso(day(sinceMonday + 7 - target)), confidence: 0.78, heard: m[0] }
  }

  // A day counted back from today, in words or by a count: "yesterday", "two days ago", "a week
  // ago". When a message has two of them that disagree, the one that isn't today is taken ("I saw
  // it today, it happened two days ago": today is when they noticed), else the first one said; and
  // either way it is checked with the customer.
  const counted = [wordDay(text, day), countedDay(text, today, day)].filter((c): c is Counted => !!c).sort((a, b) => a.at - b.at)
  if (counted.length) {
    const clash = counted.length > 1 && iso(counted[0].on) !== iso(counted[1].on)
    const pick = (clash && counted.find((c) => iso(c.on) !== iso(day(0)))) || counted[0]
    return { value: iso(pick.on), confidence: clash ? Math.min(pick.confidence, 0.6) : pick.confidence, heard: pick.heard }
  }

  m = text.match(new RegExp(`\\b(last\\s+)?${WEEKDAY}\\b`, 'i'))
  if (m) {
    const target = WEEKDAYS.indexOf(m[2].toLowerCase())
    let offset = (today.getDay() - target + 7) % 7
    if (offset === 0) offset = 7 // "Monday" said on a Monday most likely means last week
    // A bare weekday is ambiguous, so it is flagged for a check.
    return { value: iso(day(offset)), confidence: m[1] ? 0.78 : 0.7, heard: m[0] }
  }
  const named = namedDay(text)
  return named ? explicit(named, today) : undefined
}

/**
 * A day still to come, for a box that asks for one ("Ship by", "Delivery date", "Appointment"):
 * "tomorrow", "Friday", "next Friday", "in two weeks", "5 December". A day said without a year is
 * the next one on the calendar, never last year's. Anything else is read as any other date.
 */
export function dateAhead(text: string, today = new Date()): Guess | undefined {
  const day = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
  let m = text.match(/\b(day after tomorrow|tomorrow|today)\b/i)
  if (m) {
    const word = m[1].toLowerCase()
    return { value: isoDay(day(word === 'today' ? 0 : word === 'tomorrow' ? 1 : 2)), confidence: 0.9, heard: m[1] }
  }
  m = text.match(new RegExp(`\\b(?:(next|this|coming)\\s+)?${WEEKDAY}\\b`, 'i'))
  if (m) {
    let offset = (WEEKDAYS.indexOf(m[2].toLowerCase()) - today.getDay() + 7) % 7
    if (offset === 0) offset = 7 // "Friday" said on a Friday: the coming one
    return { value: isoDay(day(offset)), confidence: m[1] ? 0.8 : 0.7, heard: m[0] }
  }
  m = text.match(/\bin\s+(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(day|week)s?\b/i)
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : m[1].toLowerCase().startsWith('a') ? 1 : (SMALL[m[1].toLowerCase()] ?? 0)
    if (n > 0) return { value: isoDay(day(n * (m[2].toLowerCase() === 'week' ? 7 : 1))), confidence: 0.8, heard: m[0] }
  }
  const named = namedDay(text)
  if (named && named.month >= 0 && named.month <= 11) {
    const start = day(0)
    if (named.year) {
      const d = realDay(named.year, named.month, named.day)
      return d ? { value: isoDay(d), confidence: d >= start ? 0.95 : 0.6, heard: named.heard } : undefined
    }
    const d = realDay(today.getFullYear(), named.month, named.day)
    const next = d && d >= start ? d : realDay(today.getFullYear() + 1, named.month, named.day)
    return next ? { value: isoDay(next), confidence: 0.95, heard: named.heard } : undefined
  }
  return date(text, today)
}

type Counted = { on: Date; confidence: number; heard: string; at: number }

/** "Yesterday", "today", "this morning", "last night", "day before yesterday". */
function wordDay(text: string, day: (offset: number) => Date): Counted | undefined {
  const m = text.match(/\b(day before yesterday|yesterday|today|this morning|this afternoon|last night)\b/i)
  if (!m) return undefined
  const word = m[1].toLowerCase()
  const offset = word === 'day before yesterday' ? 2 : word === 'yesterday' || word === 'last night' ? 1 : 0
  return { on: day(offset), confidence: 0.86, heard: m[1], at: m.index ?? 0 }
}

/** "Two days ago", "a week ago", "three months ago", "an hour ago"; "it's been two days", Pidgin "e
 *  don reach two days". A day or two back is as plain as "yesterday"; anything further, or said
 *  roughly, is a sum Assisa did herself, so she checks the date she arrived at. */
function countedDay(text: string, today: Date, day: (offset: number) => Date): Counted | undefined {
  const hours = text.match(HOURS_AGO)
  if (hours) {
    const count = countSaid(hours[1])
    if (count && count.n <= 72) {
      const then = new Date(today.getTime() - count.n * (hours[2].toLowerCase() === 'hour' ? 3_600_000 : 60_000))
      return { on: new Date(then.getFullYear(), then.getMonth(), then.getDate()), confidence: 0.86, heard: hours[0], at: hours.index ?? 0 }
    }
  }
  const ago = text.match(AGO)
  const since = ago ? null : text.match(SINCE)
  const m = ago ?? since
  if (!m) return undefined
  const before = m[1] ?? m[3]
  const count = countSaid(before)
  const span = (m[2] ?? m[4]).toLowerCase()
  if (!count || count.n > (span === 'day' ? 400 : span === 'week' ? 60 : 24)) return undefined
  // What was heard is the count and its span ("two days ago"), not the words that came before them.
  const starts = m[1] !== undefined && !ago ? m[0] : `${count.said} ${m[0].slice(m[0].indexOf(before) + before.length).trim()}`
  const heard = starts.replace(/\s+/g, ' ').trim()
  const on =
    span === 'day' ? day(count.n)
    : span === 'week' ? day(count.n * 7)
    : monthsBack(today, count.n)
  const plain = !!ago && !count.rough
  const confidence = span === 'month' ? 0.6 : !plain ? (count.rough ? 0.6 : 0.7) : span === 'day' && count.n <= 3 ? 0.86 : 0.7
  return { on, confidence, heard, at: m.index ?? 0 }
}

/** The same day of the month, that many months back (the month's last day if it is shorter). */
function monthsBack(today: Date, months: number): Date {
  const first = new Date(today.getFullYear(), today.getMonth() - months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return new Date(first.getFullYear(), first.getMonth(), Math.min(today.getDate(), lastDay))
}

/** A day and month said outright, placed on the calendar: this year, or last year if this year's
 *  hasn't come yet. Nothing for a day the calendar doesn't have (31 February). */
function explicit(named: { day: number; month: number; year?: number; heard: string }, now: Date): Guess | undefined {
  const { day: dayOfMonth, month, year, heard } = named
  if (month < 0 || month > 11 || dayOfMonth < 1 || dayOfMonth > 31) return undefined
  if (year) {
    const d = realDay(year, month, dayOfMonth)
    if (!d) return undefined
    return { value: isoDay(d), confidence: d > now ? 0.3 : 0.95, heard } // a future date is almost certainly wrong
  }
  const thisYear = realDay(now.getFullYear(), month, dayOfMonth)
  if (thisYear && thisYear <= now) return { value: isoDay(thisYear), confidence: 0.95, heard }
  const lastYear = realDay(now.getFullYear() - 1, month, dayOfMonth)
  if (lastYear) {
    // "30 November", said on the 25th: last year's is the only one that has happened, but nearly a
    // year back is a long way to assume, so it is checked. A month or two back is not ("20 December", in January).
    const longAgo = now.getTime() - lastYear.getTime() > 183 * 86_400_000
    return { value: isoDay(lastYear), confidence: longAgo ? 0.7 : 0.95, heard }
  }
  return thisYear ? { value: isoDay(thisYear), confidence: 0.3, heard } : undefined
}

/**
 * A date the calendar doesn't have ("31 February", "31/04", "29 February" in an ordinary year), as
 * the customer would recognise it ("31 February"). JavaScript quietly rolls such a day over (31
 * February became 3 March on the form): Assisa says so kindly and asks again instead.
 */
export function impossibleDate(text: string, today = new Date()): string | undefined {
  const named = namedDay(text)
  if (!named || named.month < 0 || named.month > 11 || named.day < 1) return undefined
  const years = named.year ? [named.year] : [today.getFullYear(), today.getFullYear() - 1]
  if (named.day <= 31 && years.some((y) => realDay(y, named.month, named.day))) return undefined
  return `${named.day} ${MONTH_NAMES[named.month]}${named.year ? ` ${named.year}` : ''}`
}

/** A time that names a week or a month but no day ("last week", "last month", "a few days ago",
 *  Pidgin "the week wey pass"): Assisa asks which day, rather than choose one. */
export type VagueDay = 'last-week' | 'last-month' | 'some-day'
export function vagueDay(text: string): VagueDay | undefined {
  const t = text.toLowerCase().replace(/[’‘]/g, "'")
  if (/\b(?:last|previous|past)\s+week\b|\bweek\s+(?:wey\s+(?:don\s+)?pass|gone)\b/.test(t)) return 'last-week'
  if (/\b(?:last|previous|past)\s+month\b|\bmonth\s+(?:wey\s+(?:don\s+)?pass|gone)\b/.test(t)) return 'last-month'
  if (/\b(?:few|some|several|many)\s+(?:days?|weeks?|months?)\b|\bthe other day\b|\brecently\b|\bthis (?:week|month|year)\b|\bsome ?time\b|\bnot (?:too |so )?long ago\b|\b(?:e )?don tey\b|\blong time\b|\blast year\b|\b(?:days?|weeks?|months?)\s+(?:ago|back)\b/.test(t)) return 'some-day'
  return undefined
}

/**
 * The answer to "Which day last week was it?" / "Which day last month was it?": a bare "Tuesday"
 * is last week's Tuesday (not the latest one), and "the 5th" is the 5th of last month. Nothing when
 * the answer names its own date ("12 November", "yesterday"): that is read the usual way.
 */
export function dayWithin(period: VagueDay, text: string, today = new Date()): Guess | undefined {
  if (period === 'last-week') {
    if (/\b(?:last|this)\s+week\b|\b(?:yesterday|today)\b/i.test(text) || namedDay(text)) return undefined
    const weekday = text.match(new RegExp(`\\b${WEEKDAY}\\b`, 'i'))
    return weekday ? date(`last week ${weekday[1]}`, today) : undefined
  }
  if (period === 'last-month') {
    if (date(text, today)) return undefined
    const m = text.match(/^\D*\b(\d{1,2})(?:st|nd|rd|th)?\b\D*$/i)
    if (!m) return undefined
    const month = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    const d = realDay(month.getFullYear(), month.getMonth(), Number(m[1]))
    return d ? { value: isoDay(d), confidence: 0.78, heard: `${Number(m[1])} ${MONTH_NAMES[month.getMonth()]}` } : undefined
  }
  return undefined
}

/** The complaint type, only when the customer says it plainly ("it didn't reach him", "debited
 *  twice"). The word "transfer" alone says nothing about what went wrong. */
export function complaintTypeIn(text: string): Guess | undefined {
  if (outcomeUnclear(text)) return undefined
  const type = TYPES.find((t) => t.re.test(text))
  return type && { value: type.value, confidence: type.confidence }
}

/** What happened to the money is unclear or contradictory: "the transfer went through, but it is
 *  still showing my current balance". Assisa asks, rather than choose a complaint type. */
export const outcomeUnclear = (text: string) =>
  /\bwent through\b.*\b(but|still)\b|\bbalance\b.*\b(did ?n[o']?t|didn’t|did not|has ?n[o']?t|hasn’t|not) (change|reduce|move|go down)\b|\bstill (show|showing|shows|in|reflect\w*)\b.*\bbalance\b|\bbalance\b.*\b(still|same|has ?n[o']?t (changed|reduced|moved)|didn'?t (change|reduce))\b|\b(was ?n[o']?t|not|never) (debited|deducted|charged)\b|\b(pending|processing)\b/i.test(text)

/** A transfer that failed: "it didn't go through", "it wasn't successful", Pidgin "e no go through". */
const FAILED = /\b(?:did ?n[o']?t|didn’t|did not|never|no)\s+go\s+through\b|\b(?:not successful|unsuccessful|was ?n[o']?t successful|wasn’t successful|fail(?:ed|s)?)\b/i

/** Understand ordinary complaint details from already-redacted words. Never invents a value. */
export function understand(redactedText: string, today = new Date()): Understanding {
  const out: Understanding = {}
  const type = complaintTypeIn(redactedText)
  if (type) out.complaintType = type
  const amt = amountIn(redactedText)
  if (amt) out.amount = amt
  const when = date(redactedText, today)
  if (when) out.txnDate = when
  const channel = CHANNELS.find((c) => c.re.test(redactedText))
  if (channel) out.channel = { value: channel.value, confidence: 0.9 }
  else if (out.complaintType?.value === 'ATM debited, no cash') out.channel = { value: 'ATM', confidence: 0.85 }
  const txnType = TXN_TYPES.find((t) => t.re.test(redactedText))
  if (txnType) out.txnType = { value: txnType.value, confidence: 0.9 }
  // "I made a transfer and it didn't go through": most likely a transfer that didn't reach the
  // person, but not said outright (did the money leave?), so Assisa checks it with the customer.
  if (!out.complaintType && out.txnType?.value === 'Transfer' && FAILED.test(redactedText) && !outcomeUnclear(redactedText)) {
    out.complaintType = { value: 'Transfer not received', confidence: 0.6 }
  }
  const resolution = RESOLUTIONS.find((r) => r.re.test(redactedText))
  if (resolution) out.resolution = { value: resolution.value, confidence: 0.9 }
  // Details the customer volunteers, so they are not asked for again.
  const phone = phoneIn(redactedText)
  if (phone) out.phone = { value: phone, confidence: 0.95 }
  const account = accountIn(redactedText.replace(PHONE, ' '))
  if (account) out.accountNumber = { value: account, confidence: 0.95 }
  return out
}

/** An email address, including spoken ones: "ada eze at gmail dot com". */
/** Email providers people in Nigeria commonly use, and how a speech service may mishear them. */
const EMAIL_PROVIDERS: { re: RegExp; domain: string }[] = [
  { re: /^(g ?mail|gee ?mail|jee ?mail|g-mail|jmail|gmai|gmal|gmial)$/, domain: 'gmail' },
  { re: /^(yahoo|yahu|yaho|ya hoo)$/, domain: 'yahoo' },
  { re: /^(hotmail|hot mail)$/, domain: 'hotmail' },
  { re: /^(outlook|out look)$/, domain: 'outlook' },
  { re: /^(icloud|i cloud)$/, domain: 'icloud' },
  { re: /^(ymail|why mail)$/, domain: 'ymail' },
  { re: /^(live|aol|proton|protonmail)$/, domain: '' },
]

/** Digits said as words inside an email ("three zero one seven", "double three"), without touching
 *  the letter "o", which people spell out. */
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }
const TEENS: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }
const ONES: Record<string, string> = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' }

/** Numbers said as whole words ("thirty seventeen") rather than digit by digit ("three zero one
 *  seven"): they could be written more than one way, so the result is checked with the customer. */
export const emailNumberWords = (text: string) => /\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/i.test(text)

function emailDigits(text: string) {
  return text
    .replace(/\b(double|triple) (zero|one|two|three|four|five|six|seven|eight|nine|\d)\b/g, (_, n: string, d: string) => (ONES[d] ?? d).repeat(n === 'double' ? 2 : 3))
    // "thirty one" → 31, "seventeen" → 17 (read as most people would write them; checked after).
    .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/g, (_, t: string, o?: string) => String(TENS[t] + (o ? Number(ONES[o]) : 0)))
    .replace(/\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)\b/g, (w) => String(TEENS[w]))
    .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine)\b/g, (w) => ONES[w])
}

/**
 * An email address from what was said or typed, e.g.
 * "emmanuel tosin three zero one seven at gmail dot com" → "emmanueltosin3017@gmail.com",
 * "e m m a underscore t at the rate yahoo dot com" → "emma_t@yahoo.com",
 * "tosin3017 gmail.com" (the "at" was lost) → "tosin3017@gmail.com".
 */
export function emailIn(text: string): string | undefined {
  // Only the sentence with the email in it: "… at gmail dot com. Write it out like this." is not
  // "gmail.com.writeitoutlikethis". (A typed address has no space after its dots.)
  const sentences = text.split(/(?<=\S)[.!?]\s+(?=\p{L})/u)
  const own = sentences.length > 1 ? (sentences.find((s) => /@|\bat\b|\b(gmail|yahoo|outlook|hotmail|icloud|ymail)\b/i.test(s)) ?? text) : text
  let t = emailDigits(
    own
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/^.*?\b(my e-?mail( address)? is|e-?mail( address)? is|it is|its|it s)\s+/, '')
      .replace(/[,;!?]+/g, ' ')
      .replace(/\.$/, ''),
  )
    .replace(/\b(at the rate( of)?|at sign|at symbol|at)\b/g, ' @ ')
    .replace(/\b(dot|full ?stop|period|point)\b/g, ' . ')
    .replace(/\b(underscore|under score)\b/g, ' _ ')
    .replace(/\b(dash|hyphen|minus)\b/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim()

  let local: string
  let domain: string
  const at = t.lastIndexOf('@')
  if (at >= 0) {
    local = t.slice(0, at)
    domain = t.slice(at + 1)
  } else {
    // No "at" heard: split before a known provider name ("tosin gmail.com").
    const words = t.split(' ')
    const p = words.findIndex((w, i) => i > 0 && EMAIL_PROVIDERS.some((e) => e.re.test(w.replace(/\..*$/, ''))))
    if (p < 0) return undefined
    local = words.slice(0, p).join(' ')
    domain = words.slice(p).join(' ')
  }
  local = local.replace(/[^a-z0-9._%+-]/g, '') // spoken local parts come with spaces: join them
  domain = domain.replace(/\s+/g, '').replace(/[^a-z0-9.-]/g, '').replace(/^\.+|\.+$/g, '')
  // Fix misheard provider names, and add ".com" when only the provider was said ("at gmail").
  const [name, ...rest] = domain.split('.')
  const known = EMAIL_PROVIDERS.find((e) => e.re.test(name))
  if (known?.domain) domain = [known.domain, ...rest].join('.')
  if (!domain.includes('.') && known) domain = `${domain}.com`
  if (!/^[a-z0-9._%+-]+$/.test(local) || /^[._-]|[._-]$/.test(local)) return undefined
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain)) return undefined
  return `${local}@${domain}`
}

/** What people say instead of an address: a greeting, a blessing, thanks. */
const COURTESY = /\b(amen|praise|hallelujah|alleluia|thank(s| you)|good (morning|afternoon|evening|day)|hello|hi|hey|please|sorry|welcome|shalom|god bless|bless you)\b/i

/** A home address: what the customer said, minus "my address is". */
export function addressIn(text: string): string | undefined {
  const t = text
    .replace(/^.*?\b(my (home )?address is|i live (at|in)|address is|it's|it’s|it is)\s+/i, '')
    .replace(/[.!]+$/g, '')
    .trim()
  if (t.length < 8 || !/\p{L}{3,}/u.test(t)) return undefined
  // "I have an email address", "my phone number…": about another detail, not a home address.
  if (/e-?mail|phone|account|\bnumber\b/i.test(t) && !/\d/.test(t)) return undefined
  // Talk about a mistake ("Oh, I think there's a mistake"), not a place.
  if (/\b(mistake|mistaken|wrong|sorry|i think|actually|correct)\b/i.test(t) && !/\d/.test(t)) return undefined
  // A sentence about themselves ("I have…", "I said…"), not a place.
  if (/^(i|i'm|i’m|you|we)\b/i.test(t) && !/\d/.test(t)) return undefined
  // A greeting, a blessing, a thank-you, or a bare word of something else entirely. A rep would
  // never write "Praise the Lord" into a home-address box, and neither should this. (Seen at /try:
  // "Praise the Lord" and "Good morning" were accepted as a home address and the form moved on.)
  // "Ikeja Lagos" stays a two-word address, so only a bare word is turned away on length.
  if (t.split(/\s+/).filter(Boolean).length < 2 && !/\d/.test(t)) return undefined
  if (!/\d/.test(t) && COURTESY.test(t)) return undefined
  return t[0].toUpperCase() + t.slice(1)
}

/** A transaction reference or session ID, e.g. "FT 2345 678" → "FT2345678". */
export function referenceIn(text: string): string | undefined {
  const t = text.replace(/^.*?\b(reference( number)? is|session id is|ref is|it's|it’s|it is)\s+/i, '')
  // Spoken: "R F six six seven eight", "double six", "nine ten eleven".
  const spoken = digitWords(t.replace(/\b(ten|eleven|twelve)\b/gi, (w) => ({ ten: '10', eleven: '11', twelve: '12' })[w.toLowerCase() as 'ten']))
  // A reference is letters and digits, not a sentence ("I don't have one" is not "IDONTHAVE1").
  const words = spoken.replace(/[.,!?]+/g, ' ').split(/\s+/).filter(Boolean)
  if (words.some((w) => /^\p{L}{3,}$/u.test(w.replace(/['’-]/g, '')) && !/^[A-Z]{2,4}$/.test(w))) return undefined
  const compact = spoken.replace(/[^a-z0-9]/gi, '').toUpperCase()
  return compact.length >= 6 && compact.length <= 40 && /\d/.test(compact) ? compact : undefined
}

/** "No", "I don't have one", "skip": for optional details. Also Pidgin: "I no get am", "e no dey",
 *  "I no get any", "make we skip am", "leave am". */
export const declines = (text: string) => {
  let t = text.replace(/[’‘]/g, "'").toLowerCase().trim().replace(/[.!,;\s]+$/g, '')
  if (!t) return false
  // "Oh", "well", "sorry" said before the answer are not part of it; nor is "please" after it.
  t = t
    .replace(/^(?:oh|ah|er|erm|hmm|well|actually|sorry)[,\s]+/, '')
    .replace(/[,\s]+(?:please|thank you|thanks|ma|sir|madam|oga)$/, '')
  const says = (s: string) => DECLINE.some((re) => re.test(s))
  // "No, I don't have it": the answer is what follows the no.
  return says(t) || says(t.replace(/^(?:no|nope|nah)[,\s]+/, ''))
}

/** "I haven't got it", "I have no receipt", "not at all", "skip": each whole, so that a real
 *  address ("No 4 Allen Avenue") is never read as a no. Optional details only. */
const DECLINE: RegExp[] = [
  /^(?:no|nope|nah|none|nil|nothing|zero)$/,
  /^not (?:at all|really|sure)$/,
  /^no (?:idea|receipt|reference|email|phone|number)$/,
  /^(?:i )?(?:do ?n'?t|do not|dont) (?:have|got|get|know|remember|think so)(?: (?:it|one|any|anything|that|a receipt|the receipt|a reference|the reference|a phone|an email))?$/,
  /^(?:i )?(?:haven'?t|have not)(?: (?:got|gotten))?(?: (?:it|one|any|anything|a receipt|the receipt|a reference|the reference))?$/,
  /^i have (?:no|none|nothing)(?: (?:receipt|reference|email|phone|idea|it|one|any))?$/,
  /^i (?:did ?n'?t|did not) get(?: (?:one|it|any|a receipt|the reference))?$/,
  // "I don't have the reference number", "I haven't got the session ID", "I didn't get a receipt":
  // the thing named in full (Scenario D of the owner's brief). Still the whole answer, nothing more.
  /^(?:i )?(?:do ?n'?t|do not|dont|did ?n'?t|did not) (?:have|get|know|remember) (?:the |a |an |any |my )?(?:transaction )?(?:reference|ref|session id|receipt)(?: (?:number|no|id|code))?(?: with me)?$/,
  /^(?:i )?(?:haven'?t|have not)(?: got)? (?:the |a |an |any |my )?(?:transaction )?(?:reference|ref|session id|receipt)(?: (?:number|no|id|code))?$/,
  /^i (?:can'?t|cannot|can not) remember(?: (?:it|one|the reference))?$/,
  /^(?:i )?no (?:get|have|know|sabi|remember)(?: (?:am|one|any|anything|email|phone|number|receipt|reference|an? (?:email|phone|number|receipt|reference)))?$/,
  /^(?:e )?no dey$/,
  /^nothing dey$/,
  /^i no fit remember$/,
  /^(?:(?:make we|make us|let'?s|let us) )?(?:skip|leave)(?: (?:am|it|that|that one|this|the (?:email|phone|number|receipt|reference)))?$/,
  /^skip$/,
]

/** Requests that are not transaction complaints, so the assistant can hand over politely. */
const OTHER_SERVICES: { re: RegExp; label: string }[] = [
  { re: /\b(renew|replace|replacement|new|collect|pick up|expired|expiring)\b.*\b(debit |atm |credit )?card\b|\bcard\b.*\b(renew|renewal|replace|replacement|expired|expiring)\b|\b(lost|stolen|damaged)\b.*\bcard\b/i, label: 'renew or replace your card' },
  { re: /\bopen (an |a new |a )?(savings |current |new )?account\b|\baccount opening\b/i, label: 'open an account' },
  { re: /\b(account )?statement\b/i, label: 'get an account statement' },
  { re: /\b(update|change|correct)\b.*\b(phone|number|address|email|details|name|signature)\b/i, label: 'update your details' },
  { re: /\b(reset|change|forgot|forgotten)\b.*\bpin\b|\bpin\b.*\b(reset|change)\b/i, label: 'reset your PIN' },
  { re: /\bloan\b|\boverdraft\b/i, label: 'ask about a loan' },
  { re: /\b(token|hardware token)\b/i, label: 'get a token' },
  { re: /\b(deposit|withdraw|withdrawal)\b(?!.*\b(not|never|didn'?t|failed)\b)/i, label: 'make a deposit or withdrawal' },
]

export function otherService(text: string): string | undefined {
  // A complaint about a card or an account is still a complaint.
  if (/\b(debited|deducted|charged|taken|not received|never received|didn'?t (get|receive)|twice|unauthori[sz]ed|without my)\b/i.test(text)) return undefined
  return OTHER_SERVICES.find((s) => s.re.test(text))?.label
}
