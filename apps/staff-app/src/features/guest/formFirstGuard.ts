// The check the form-first screen makes before it keeps any answer: a PIN, an OTP, a password, a
// card security code or a token is never written on the form, sent anywhere or kept. It reuses the
// staff app's own rules for these (assistant/understand.ts) and its own kind line for them, in the
// visitor's language, so the form-first screen (a separate workspace) imports nothing from here: the
// kiosk hands it this function.

import { hasSecret } from '../assistant/understand.ts'
import { linesFor, type Language } from '../language/lines'

export type AnswerCheck = { refused: boolean; line?: string }

/** Is this answer a secret? If so, the one kind line to show instead, in the visitor's language. */
export function checkFormFirstAnswer(text: string, language: Language = 'en'): AnswerCheck {
  return hasSecret(text) ? { refused: true, line: linesFor(language).secretNeverNeeded } : { refused: false }
}
