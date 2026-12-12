// Private boxes: a BVN or NIN, a phone number, an account number, an email, a home address.
//
// Every private box is named by what it really is, in its own caption: a phone box never says "BVN".
// A BVN or a NIN is handled the strictest way: it is typed (masked as it is typed and on the form),
// checked here on the device (exactly 11 digits), never sent to the understanding service, never
// spoken by the cloud voice or heard by cloud listening, and read back only as "ending 1234". The
// customer can always give it to staff instead.

import type { FormField, Language } from '../types/form';

export type PrivateKind = 'bvn' | 'nin' | 'phone' | 'account' | 'email' | 'address' | 'other';

/** How long a BVN or NIN stays in full once the customer asks to see it, in seconds (the same as the
 *  kiosk's "Show my details", apps/staff-app/src/features/kiosk/reveal.ts). */
export const REVEAL_S = 20;

/** The exact length of a BVN or a NIN. */
export const GOV_ID_DIGITS = 11;

/** What a private box is, or null when the box is not private. */
export function privateKind(field: FormField): PrivateKind | null {
  if (!field.sensitive || field.type === 'tick') return null;
  const words = `${field.id} ${field.label}`;
  if (/\bbvn\b|bank verification/i.test(words)) return 'bvn';
  if (/\bnin\b|national (?:id|identity)/i.test(words)) return 'nin';
  if (field.kind === 'phone' || /phone|mobile/i.test(words)) return 'phone';
  if (field.kind === 'account' || /account/i.test(words)) return 'account';
  if (field.kind === 'email' || /e-?mail/i.test(words)) return 'email';
  if (field.kind === 'address' || /address/i.test(words)) return 'address';
  return 'other';
}

/** A BVN or a NIN: the box that is typed, masked and checked here. */
export function isGovIdBox(field: FormField | undefined | null): boolean {
  if (!field) return false;
  const kind = privateKind(field);
  return kind === 'bvn' || kind === 'nin';
}

/** A box that is only ever typed: listening is in the cloud, so a private box is never said. Every box
 *  flagged sensitive, the primary box of a sensitive step, and the ID number. Neither a tap on the mic
 *  nor hands-free listening may record an answer for it. */
export function isTypedOnlyBox(field: FormField | null | undefined, step?: { sensitive?: boolean; primaryFieldId: string } | null): boolean {
  if (!field) return false;
  return Boolean(field.sensitive || (step?.sensitive && field.id === step.primaryFieldId) || field.id === 'id_number');
}

/** The box's name as a person says it ("BVN", "phone number"), never a question and never a different box's. */
export function boxName(field: FormField | undefined, language: Language): string {
  if (!field) return language === 'pcm' ? 'dis box' : 'this box';
  const kind = privateKind(field);
  if (kind === 'bvn') return 'BVN';
  if (kind === 'nin') return 'NIN';
  const own = language === 'pcm' && field.labelPidgin && !/\?/.test(field.labelPidgin) ? field.labelPidgin : field.label;
  return (field.groupLabel ?? own).trim();
}

/** An 11-digit BVN or NIN from what was typed, or null when it is not exactly 11 digits. */
export function govIdDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length === GOV_ID_DIGITS ? digits : null;
}

export const lastFour = (value: string): string => value.replace(/\D/g, '').slice(-4);

/** "•••••••5317": all but the last four digits hidden. */
export function maskedDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  return `${'•'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

/** The caption on a BVN or NIN box: typed, and only its last four are ever said back. */
export function typeItCaption(field: FormField, language: Language): string {
  const name = boxName(field, language);
  return language === 'pcm'
    ? `Type your ${name}; na only the last four digits I go call.`
    : `Type your ${name}; I’ll only say the last four digits.`;
}

/** An answer in a BVN or NIN box that was not 11 digits. */
export function notElevenCaption(field: FormField, language: Language): string {
  const name = boxName(field, language);
  return language === 'pcm'
    ? `Dat one no be ${GOV_ID_DIGITS} digits. Type your ${GOV_ID_DIGITS}-digit ${name} again; na only the last four I go call.`
    : `That isn’t ${GOV_ID_DIGITS} digits. Type your ${GOV_ID_DIGITS}-digit ${name} again; I’ll only say the last four.`;
}

/** What the read-back says for a private box: never the whole number or the whole address. */
export function privateReadback(field: FormField, value: string, language: Language): string {
  const kind = privateKind(field);
  const name = boxName(field, language);
  const digitsLeft = kind === 'bvn' || kind === 'nin' || kind === 'phone' || kind === 'account';
  if (digitsLeft && lastFour(value).length === 4) {
    return language === 'pcm'
      ? `Your ${name} don enter, e end for ${lastFour(value)}.`
      : `Your ${name} is filled in, ending ${lastFour(value)}.`;
  }
  return language === 'pcm' ? `Your ${name} don enter privately.` : `Your ${name} is filled in privately.`;
}

/** Put digits into the typed digits of a masked box, where the caret or the selection was: the box shows
 *  one bullet per digit, so its selection is the digits' own. Anything that is not a digit is left out,
 *  and the whole stays within `max` digits. `caret` is where the caret goes afterwards. */
export function spliceDigits(
  current: string,
  start: number,
  end: number,
  inserted: string,
  max = GOV_ID_DIGITS
): { digits: string; caret: number } {
  const from = Math.max(0, Math.min(start, end, current.length));
  const to = Math.max(from, Math.min(Math.max(start, end), current.length));
  const room = Math.max(0, max - (current.length - (to - from)));
  const added = inserted.replace(/\D/g, '').slice(0, room);
  return { digits: current.slice(0, from) + added + current.slice(to), caret: from + added.length };
}

/** What a delete takes out of the typed digits of a masked box: the selection when there is one, else
 *  one digit before or after the caret (or the run up to it, for a word or a line). */
export function removeDigits(
  current: string,
  start: number,
  end: number,
  inputType: string
): { digits: string; caret: number } {
  const lo = Math.max(0, Math.min(start, end, current.length));
  const hi = Math.max(lo, Math.min(Math.max(start, end), current.length));
  if (hi > lo) return { digits: current.slice(0, lo) + current.slice(hi), caret: lo };
  const forward = /Forward$/.test(inputType);
  const run = /Word|Line|Hard/.test(inputType);
  const from = forward ? lo : run ? 0 : Math.max(0, lo - 1);
  const to = forward ? (run ? current.length : Math.min(current.length, lo + 1)) : lo;
  return { digits: current.slice(0, from) + current.slice(to), caret: from };
}
