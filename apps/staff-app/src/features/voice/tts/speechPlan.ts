// Who says which part of a message, in Bank Privacy Mode (features/privacy/bankMode.ts).
//
// The customer hears every word, and nothing of theirs leaves the device:
//   · a part that is wholly Assisa's own fixed wording (approvedLines.ts) is said in her usual voice:
//     a shipped recording, else the copy kept on this device, else the outside voice;
//   · a part with something of the customer's in it (a name, an amount, a date, the last digits of a
//     number, a reference, an email) is on the screen already, and is said by a voice INSTALLED on
//     this device: never a voice that works over the network.
//
// A message is said whole when it can be (the outside voice carries its feeling across it, and a
// recording of it is found). Otherwise it is said part by part, in order. A very short fixed part
// next to a customer's part ("Thank you." before "I've noted your phone number, ending in 5004.") is
// said by the device voice with it, so the voice doesn't change for one or two words.
//
// This only decides; the server checks every line again itself (server/voiceProxy.ts).

import { isApprovedLine, type FormWords } from '../../privacy/approvedLines'

export type SpeechPart = { text: string; by: 'outside' | 'device' }

/** A fixed part this short is said by the device voice with the customer's part beside it. */
const SHORT_WORDS = 2

const sentencesOf = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…:])\s+/)
    .filter(Boolean)

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

/**
 * The parts of one message (as it is said aloud: speakable.ts) and who says each. `forms`: the
 * form being filled in, whose questions are fixed lines too. Outside Bank Privacy Mode this isn't
 * used: the whole message goes to her voice, as before.
 */
export function planSpeech(text: string, forms: readonly FormWords[] = []): SpeechPart[] {
  const whole = text.replace(/\s+/g, ' ').trim()
  if (!whole) return []
  if (isApprovedLine(whole, forms)) return [{ text: whole, by: 'outside' }]
  const marked: SpeechPart[] = sentencesOf(whole).map((s) => ({ text: s, by: isApprovedLine(s, forms) ? 'outside' : 'device' }))
  // A word or two of hers right beside the customer's part: one voice for both.
  for (let i = 0; i < marked.length; i++) {
    const p = marked[i]
    if (p.by !== 'outside' || wordCount(p.text) > SHORT_WORDS) continue
    if (marked[i + 1]?.by === 'device' || marked[i - 1]?.by === 'device') p.by = 'device'
  }
  // Parts said by the same voice, one after another, are said together.
  const parts: SpeechPart[] = []
  for (const p of marked) {
    const last = parts.at(-1)
    if (last && last.by === p.by) last.text = `${last.text} ${p.text}`
    else parts.push({ ...p })
  }
  return parts
}

/** The pause when one voice hands over to the other: a breath, so no word is clipped and the two
 *  never overlap. */
export const HANDOVER_MS = 180
