// Assisa points at what she talks about. Whenever she tells the customer to do something on the
// screen ("tap the microphone", "type your answer below", "tap one of the answers below", "tap your
// picture"), that very thing lights up, with a small tag naming it, so a customer who can't read
// the screen, or doesn't know where to look, still finds it. The choices under her question light
// up whenever they appear, in either case.
//
// Decided by which of her lines it is (in the conversation's own language), never by guessing at
// words: a line about the microphone points at the microphone, and nothing else does.

import type { Lines } from '../language/lines'

/** What on the screen she can point at. */
export type PointAt = 'mic' | 'input' | 'send' | 'replies' | 'you'

/** Her lines, by what they ask the customer to use. */
const POINTS: [keyof Lines, PointAt[]][] = [
  // The microphone beside the typing box (mute / unmute).
  ['choseVoice', ['mic']],
  // The typing box.
  ['choseText', ['input', 'replies']],
  ['cantHear', ['input']],
  ['unclearOffer', ['input']],
  ['troubleType', ['input']],
  ['kioskTroubleType', ['input']],
  ['misheardPhone', ['input']],
  ['nameCheck', ['input']],
  ['spellName', ['input']],
  ['spellOrTypeName', ['input']],
  ['nameHeardBox', ['input']],
  // "Correct it there, then tap Send."
  ['nameInBox', ['input', 'send']],
  // Only the version that says "correct it in the box below".
  ['spellBack', ['input']],
  // The answers to tap.
  ['troubleTap', ['replies']],
  ['kioskTroubleTap', ['replies']],
  ['clashAgain', ['replies']],
  ['whichToCorrectHow', ['replies']],
  ['clarifyOutcome', ['replies']],
  ['chooseHow', ['replies']],
  ['sayYesIfCorrect', ['replies']],
  ['sayYesOrNo', ['replies']],
  // Her own picture is the customer's: "Tap your picture when you're ready to talk."
  ['listeningRested', ['you']],
]

const MARK = '\u0001'
/** Every value a line is given, as a marker (so the line's fixed words are left between them); and
 *  every value empty, for the other side of a line that changes with a yes or no (`guest`). */
const marked = new Proxy({}, { get: () => MARK })
const empty = new Proxy({}, { get: () => '' })

/** Does `text` say this line? A line with values ("Thank you. I have Ada Eze. Is that right?") is
 *  matched by its fixed words, in order, with anything where a value goes. */
function says(text: string, line: unknown): boolean {
  if (typeof line === 'string') return text.includes(line)
  if (typeof line !== 'function') return false
  return [marked, empty].some((given) => {
    try {
      return fits(text, (line as (v: unknown) => unknown)(given))
    } catch {
      return false
    }
  })
}

/** Does `text` hold this shape's fixed words, in order? */
function fits(text: string, shape: unknown): boolean {
  if (typeof shape !== 'string') return false
  const parts = shape.split(MARK).filter((p) => p.trim().length >= 4)
  if (!parts.length) return false
  let at = 0
  for (const part of parts) {
    const found = text.indexOf(part, at)
    if (found < 0) return false
    at = found + part.length
  }
  return true
}

/** What her message points at, in the order she mentions them; nothing for most lines. */
export function pointAt(text: string, T: Lines): PointAt[] {
  const out: PointAt[] = []
  for (const [key, targets] of POINTS) {
    if (!says(text, T[key])) continue
    for (const t of targets) if (!out.includes(t)) out.push(t)
  }
  return out
}
