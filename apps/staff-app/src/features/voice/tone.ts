// How each assistant message should sound. A premium voice reads this as a delivery note, the way
// a director tells an actor "gently, this is bad news". Short notes work best (Gemini TTS guidance).

const PERSONA = 'a kind, eloquent customer-service officer in a bank branch'

const TONES: { re: RegExp; style: string }[] = [
  // Bad news or a problem: slow down, soften.
  { re: /\b(sorry|apolog|i understand you|having trouble|couldn['’]t|can['’]t continue)\b/i, style: 'warm, gentle and sympathetic, unhurried, with genuine care' },
  // Good news: a little brighter.
  { re: /\b(good news|has received your|has been logged|lovely day)\b/i, style: 'warm and reassuring, quietly pleased for them' },
  // Welcome and introductions: a smile in the voice.
  { re: /\b(welcome|pleasure to help|good (morning|afternoon|evening))\b/i, style: 'warm and welcoming, smiling' },
  // Safety notices: calm and caring, never stern. ("no tell me": the same in Pidgin.)
  { re: /\b(never tell me|don['’]t share|keep you safe|no tell me)\b/i, style: 'calm, caring and clear' },
  // Checking and reading back: attentive and clear. ("make I confirm": the same in Pidgin.)
  { re: /\b(just to be sure|is that right|is everything correct|let me read it back|which detail|make i confirm)\b/i, style: 'attentive, clear and unhurried' },
  // Thanks.
  { re: /\bthank you\b/i, style: 'warm and appreciative' },
]

const DEFAULT_TONE = 'warm, friendly and natural'

/** Every delivery note there is. The server checks a note against this list in Bank Privacy Mode,
 *  so the note can't be used to carry anything else out (server/voiceProxy.ts). */
export const STYLES: ReadonlySet<string> = new Set([DEFAULT_TONE, ...TONES.map((t) => t.style)].map((tone) => `${tone}; ${PERSONA}`))

/** A delivery note for one message, e.g. "warm, gentle and sympathetic… — a kind, eloquent customer-service officer". */
export function styleFor(text: string): string {
  const tone = TONES.find((t) => t.re.test(text))?.style ?? DEFAULT_TONE
  return `${tone}; ${PERSONA}`
}
