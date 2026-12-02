import type { Language } from '../types/form';

/** The answer check the kiosk can hand this screen. It is given the language the visitor is using now. */
export type AnswerGuard = (text: string, language?: Language) => { refused: boolean; line?: string };

/**
 * The plain check used when no guard is handed in (the landing film, `/form-first/try`): the word
 * PIN, OTP, password, passcode, CVV/CVC or token, with digits (or a code with digits) right after it.
 * An amount that merely follows the word in a sentence ("I entered my PIN and 5000 was deducted") is
 * not touched. The kiosk's own check is the fuller one; this is the floor.
 */
const SECRET_WORD_THEN_CODE =
  /\b(?:pin|otp|pass ?word|pass ?code|cvv2?|cvc2?|token)\b(?:\s*(?:number|no\.?|code|is|was|na|be|are|:|=|-))*\s*\S*\d/i;

const KIND_LINE: Record<Language, string> = {
  en: 'I’ve left that out to keep you safe. I never need your PIN, OTP, password or the security code on your card.',
  pcm: 'I don comot that one, make your account dey safe. I no dey ever need your PIN, OTP, password or the security code wey dey your card.',
};

export function builtInGuard(text: string, language: Language = 'en'): { refused: boolean; line?: string } {
  return SECRET_WORD_THEN_CODE.test(text) ? { refused: true, line: KIND_LINE[language] } : { refused: false };
}

/**
 * Before any answer (typed, tapped or spoken) is written, kept or sent anywhere: is it a secret?
 * Returns the one kind line to show, or null when the answer may go on.
 */
export function screenAnswer(text: string, language: Language, guard?: AnswerGuard): string | null {
  const verdict = (guard ?? builtInGuard)(text, language);
  if (!verdict.refused) return null;
  return verdict.line ?? KIND_LINE[language];
}
