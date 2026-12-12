// The customer's own numbers, said back in Assisa's recorded voice, on the device.
//
// Her recordings are the kiosk's (apps/staff-app, features/voice/readAloud): this screen carries none, and
// is given a voice for them as a prop. Without one, or when it cannot say a number, the read-back is said as
// before by the device's own voice.

import type { FormDefinition, FormField, FormValues, Language } from '../types/form';
import { privateKind } from './privateBox';

export type NumberKind = 'bvn' | 'nin' | 'phone' | 'account';
export type SpokenNumber = { kind: NumberKind; value: string };

export interface NumbersVoice {
  /** Get her recordings ready, before any number is given. */
  prepare: (language: Language) => void;
  /** The numbers as one sound (24 kHz, mono), made on the device with no request. Null: they can't be said. */
  sound: (numbers: readonly SpokenNumber[], language: Language) => Float32Array | null;
}

/** Her recordings say "Your phone number": only for a box that is plainly the customer's own. A next of
 *  kin's number, or "account to debit", is not: the device's voice says those by their names. */
const OWN: Record<NumberKind, RegExp> = {
  bvn: /^(?:bvn|bank verification number)(?: bvn)?$/,
  nin: /^(?:nin|national (?:id|identity|identification)(?: number)?)$/,
  phone: /^(?:mobile|phone|telephone|mobile phone)(?: number| no)?$/,
  account: /^(?:bank )?account (?:number|no)$/,
};
const DIGITS: Record<NumberKind, RegExp> = { bvn: /^\d{11}$/, nin: /^\d{11}$/, phone: /^\d{10,15}$/, account: /^\d{10}$/ };

function ownKind(field: FormField): NumberKind | null {
  const kind = privateKind(field);
  if (kind !== 'bvn' && kind !== 'nin' && kind !== 'phone' && kind !== 'account') return null;
  // A group's name says whose it is ("Next of kin": "Phone number").
  if (field.groupLabel && field.groupLabel !== field.label) return null;
  const label = field.label
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:your|my|customer s|customer) /, '');
  return OWN[kind].test(label) ? kind : null;
}

/** The form's boxes whose numbers she can say: the customer's own, and the only one of its kind. */
export function numberBoxes(form: FormDefinition): Array<{ id: string; kind: NumberKind }> {
  const boxes = form.fields.flatMap((field) => {
    const kind = ownKind(field);
    return kind ? [{ id: field.id, kind }] : [];
  });
  return boxes.filter((box) => boxes.filter((other) => other.kind === box.kind).length === 1);
}

/** The whole numbers on the form now, by box. */
export function numbersOn(form: FormDefinition, values: FormValues): Map<string, SpokenNumber> {
  const found = new Map<string, SpokenNumber>();
  for (const { id, kind } of numberBoxes(form)) {
    const value = String(values[id] ?? '').replace(/\D/g, '');
    if (DIGITS[kind].test(value)) found.set(id, { kind, value });
  }
  return found;
}
