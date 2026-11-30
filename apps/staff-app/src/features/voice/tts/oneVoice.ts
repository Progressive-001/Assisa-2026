// One voice, in Bank Privacy Mode (features/privacy/bankMode.ts): what Assisa SAYS of a message.
//
// The customer sees every message in full on the screen. She says it in her one voice (OpenAI, or
// Gemini where the switch allows), and only her approved fixed wording (approvedLines.ts) is ever
// said. A sentence with a detail of the customer's in it (a name, phone, email, address, account
// number, reference, amount or date) is never sent to be spoken: she says a safe line in its place,
// with the same voice, and the detail stays on the screen:
//   "I've noted your phone number, ending in 5004."  →  "I've noted your phone number. It's on the screen."
//   "Just to be sure, does your account number end in 4884?"  →  "Is the account number on the screen right?"
//   "Thank you, Oyerinde Emmanuel."  →  "Thank you."
// The safe lines are varied (natural.ts: vary), and never two in a row. The first one of a visit
// says, for a customer who can't read them, that she can read the details out herself ("just say
// read it to me": her recorded pieces, joined on the tablet, features/voice/readAloud), or, where
// those pieces aren't on the tablet, that the staff can.
//
// There is no second voice: the tablet's own voice is never used for a customer's details (it was,
// before; that path is gone). The server checks every line again (server/voiceProxy.ts).

import { WORKFLOW } from '../../../data/workflow'
import { isApprovedLine, type FormWords } from '../../privacy/approvedLines'
import { linesFor, type Language } from '../../language/lines'
import { vary } from '../../assistant/natural'

const sentencesOf = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…:])\s+/)
    .filter(Boolean)

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The sentence with the customer's name taken out ("Thank you, Ada Eze." → "Thank you."). */
export function withoutName(sentence: string, names: readonly string[]): string {
  const words = [...new Set(names.flatMap((n) => n.split(/\s+/)).filter((w) => w.length >= 2))].sort((a, b) => b.length - a.length)
  if (!words.length) return sentence
  let out = sentence
  for (const w of words) out = out.replace(new RegExp(`(,\\s*)?(?<![\\p{L}])${escape(w)}(?![\\p{L}])`, 'giu'), '')
  return out
    .replace(/\s+([.,!?…:])/g, '$1')
    .replace(/,([.!?…])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

const mentionsName = (sentence: string, names: readonly string[]) => withoutName(sentence, names) !== sentence.trim()

/** The form labels a sentence names ("phone number"), longest first. */
function labelIn(sentence: string, forms: readonly FormWords[]): string | undefined {
  const lower = sentence.toLowerCase()
  // A label that reads as a detail ("phone number"), not a question ("what happened").
  const labels = [...new Set([WORKFLOW, ...forms].flatMap((f) => f.fields.map((x) => x.label.trim().toLowerCase())).filter((l) => l && !/^(what|where|when|why|how|which|who|type of)\b/.test(l)))].sort((a, b) => b.length - a.length)
  return labels.find((l) => new RegExp(`(?<![\\p{L}])${escape(l)}(?![\\p{L}])`, 'iu').test(lower))
}

/** `generated`: replies written for this moment and signed by the server (assistant/converse.ts),
 *  as they are said aloud: said as they are, in the same voice. `readAloud`: her pieces for "Read it
 *  to me" are on this tablet, so her first "on the screen" line of a visit offers to read the
 *  details out herself (en.ts: readItOffer), not to ask a member of staff. */
export type OneVoiceOptions = { forms?: readonly FormWords[]; names?: readonly string[]; language?: Language; firstOfVisit?: boolean; readAloud?: boolean; generated?: readonly string[] }
export type Spoken = { text: string; replaced: number; generated: string[] }

/**
 * What she says of one message (as it is said aloud: speakable.ts), in Bank Privacy Mode: only
 * approved fixed lines, with a safe line in place of every customer detail. Empty: nothing to say.
 */
export function oneVoiceSpeech(message: string, { forms = [], names = [], language = 'en', firstOfVisit = false, readAloud = false, generated = [] }: OneVoiceOptions = {}): Spoken {
  const L = linesFor(language)
  const N = L.natural
  const approved = (s: string) => isApprovedLine(s, forms)
  // A signed reply in the message is said as it is (the server checks its signature again).
  const replies = generated.filter((g) => g && message.includes(g))
  const inReply = (s: string) => replies.some((g) => g.includes(s))
  const sentences = sentencesOf(message)
  const out: { text: string; safe: boolean }[] = []
  let replaced = 0
  /** More than one detail in this message: one general line for all of them. */
  const many = sentences.filter((s) => !inReply(s) && !approved(s) && !approved(withoutName(s, names)) && !/\?\s*$/.test(s)).length > 1
  for (const sentence of sentences) {
    if (inReply(sentence)) {
      out.push({ text: sentence, safe: false })
      continue
    }
    if (/\p{L}/u.test(sentence) && approved(sentence)) {
      out.push({ text: sentence, safe: false })
      continue
    }
    const bare = withoutName(sentence, names)
    if (/\p{L}/u.test(bare) && bare !== sentence && approved(bare)) {
      out.push({ text: bare, safe: false })
      continue
    }
    // A detail of the customer's: a safe line instead, never two running.
    if (out.at(-1)?.safe) continue
    const question = /\?\s*$/.test(sentence)
    const label = labelIn(sentence, forms)
    let safe: string
    if (firstOfVisit && !replaced && !question) safe = readAloud ? L.readItOffer : L.staffReadsDetails
    else if (question) safe = label ? L.isOnScreenRight({ label }) : vary(N.onScreenCheck)
    else if (many) safe = vary(N.onScreen)
    else if (mentionsName(sentence, names) && (!label || /name/.test(label))) safe = vary(N.onScreenName)
    else if (label && /\b(noted|corrected|changed|put|got|have|written)\b|\bdon (write|change|put)\b/i.test(sentence)) safe = L.onScreenNotedYour({ label })
    else if (label) safe = L.aboutDetailOnScreen({ label })
    else safe = vary(/\b(noted|got|have)\b|\bdon write\b/i.test(sentence) ? N.onScreenNoted : N.onScreen)
    // A lead-in that ended with a colon ("Just to be sure I got your name right:") led to the detail.
    if (out.at(-1)?.text.endsWith(':')) out.pop()
    if (!approved(safe)) continue
    out.push({ text: safe, safe: true })
    replaced++
  }
  // Each part is approved; the whole must be too (the server checks the same way).
  const parts = out.map((p) => p.text).filter((t) => inReply(t) || approved(t))
  const text = parts.join(' ')
  const used = replies.filter((g) => text.includes(g))
  let rest = text
  for (const g of used) rest = rest.replace(g, ' ')
  rest = rest.replace(/\s+/g, ' ').trim()
  const ok = !!text && (!rest || approved(rest))
  return { text: ok ? text : '', replaced, generated: ok ? used : [] }
}
