// Understanding what the customer said, before anything is written on the form.
//
// The kiosk hands this screen a reader (`understand`): its own tested rules for dates, amounts,
// phone numbers, emails, names and ticks, in English and Pidgin. A whole sentence is never written
// into a short box. The order is always:
//   1. the kiosk's own reader;
//   2. then the hosted understanding service, only when the reader found nothing (and never in a
//      practice run);
//   3. then, for a short box (a date, a phone, an amount, an email, letter cells, a tick), nothing is
//      written: the question is asked again in its simpler words. A free-text box (an address, what
//      happened) takes the words as they were said.
// A guess the reader is not sure of is checked once with the customer before it is written.

import {
  getFieldById,
  isFieldFilled,
  isPlainNo,
  isPlainYes,
  isSkipIntent,
  stepIndexOfField,
  submitCustomerInput,
} from './choreography';
import type {
  Act,
  AnswerUnderstander,
  ChoreographyState,
  ConfirmedForm,
  FormDefinition,
  FormField,
  FormStep,
  Language,
  Understood,
} from '../types/form';

/** What the form says these details are, so that a short answer is never a sentence. */
const SHORT_KINDS = new Set(['date', 'phone', 'money', 'account', 'email', 'name', 'number', 'choice', 'reference']);

/** A box whose answer is a short thing: written in cells, ticked, or a date, a phone, an amount, an
 *  email or a name. A sentence in it would be wrong, so a failed reading never writes one. */
export function isShortBox(field: FormField): boolean {
  return field.type === 'tick' || field.type === 'cells' || SHORT_KINDS.has(field.kind ?? '');
}

/** The box (and its step) a spoken or typed answer is for right now. */
export interface AnswerTarget {
  field: FormField;
  step: FormStep | undefined;
  /** A box tapped to be corrected, not the question being asked. */
  correcting: boolean;
}

/** What was understood, ready to be written. `unsure`: check it once first. */
export interface AnswerReading {
  acts: Act[];
  shown: string;
  unsure: boolean;
}

/** The box this answer is for, or nothing when it is not an answer to read (a skip, a plain no to an
 *  optional box, a yes to the offer to carry on, the read-back). */
export function answerTarget(state: ChoreographyState, form: FormDefinition, raw: string): AnswerTarget | null {
  const text = raw.trim();
  if (!text || isSkipIntent(text)) return null;

  if (state.phase === 'asking') {
    if (state.resumeOffer) return null;
    const step = form.steps[state.stepIndex];
    const field = step ? getFieldById(form, step.primaryFieldId) : undefined;
    if (!step || !field) return null;
    const optional = step.fieldIds.every((id) => getFieldById(form, id)?.required === false);
    if (optional && isPlainNo(text)) return null;
    return { field, step, correcting: false };
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    const field = getFieldById(form, state.correctionFieldId);
    // A tick box is toggled by a tap, never by words.
    if (!field || field.type === 'tick') return null;
    return { field, step: form.steps[stepIndexOfField(form, field.id)], correcting: true };
  }
  return null;
}

const lower = (text: string) => text.trim().toLowerCase();
const optionLabel = (field: FormField) => field.tickOptionLabel ?? field.label;

/** What the reader's value writes: text in one box, or the ticks of the group it names. */
function actsFor(form: FormDefinition, target: AnswerTarget, value: Understood['value']): Act[] | null {
  const ids = target.step?.fieldIds ?? [target.field.id];
  const ticks = ids.map((id) => getFieldById(form, id)).filter((f): f is FormField => f?.type === 'tick');
  if (ticks.length) {
    if (typeof value === 'boolean') return ticks.length === 1 ? [[ticks[0].id, value]] : null;
    const said = (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).map(lower);
    const chosen = ticks.filter((f) => said.includes(lower(optionLabel(f))));
    if (!chosen.length) return null;
    // One box for a group that allows one (choosing another clears it); every option named otherwise.
    const kept = ticks.every((f) => f.tickMode === 'single') ? [chosen[0]] : chosen;
    return ticks.map((f) => [f.id, kept.includes(f)] as Act);
  }
  return typeof value === 'string' && value.trim() ? [[target.field.id, value.trim()]] : null;
}

/** What Assisa says she heard. Never a sensitive value. */
function shownFor(form: FormDefinition, target: AnswerTarget, acts: Act[]): string {
  const { field } = target;
  if (field.sensitive) return 'that';
  const ticked = acts
    .filter(([, value]) => value === true)
    .map(([id]) => getFieldById(form, id))
    .filter((f): f is FormField => Boolean(f))
    .map(optionLabel);
  if (ticked.length) return ticked.join(', ');
  const value = String(acts[0]?.[1] ?? '');
  if (field.type === 'cells' && field.cellFormat === 'date' && /^\d{6,8}$/.test(value)) {
    return `${value.slice(0, 2)}/${value.slice(2, 4)}/${value.slice(4)}`;
  }
  if (field.cellFormat === 'amount' || field.kind === 'money') {
    const n = Number(value.replace(/[^\d.]/g, ''));
    if (Number.isFinite(n) && n > 0) return `₦${n.toLocaleString('en-NG')}`;
  }
  return value;
}

/** The kiosk's own reader first. For a group of tick boxes, the words printed beside the boxes
 *  ("debit card and SMS alerts") still tick them, as they always did. */
export function readLocally(
  understand: AnswerUnderstander,
  form: FormDefinition,
  target: AnswerTarget,
  raw: string,
  language: Language,
  state: ChoreographyState
): AnswerReading | null {
  const out = understand(target.field, raw, language);
  if (out && out.value !== null && out.value !== undefined && out.value !== '') {
    const acts = actsFor(form, target, out.value);
    if (acts) return { acts, shown: shownFor(form, target, acts), unsure: Boolean(out.unsure) };
  }
  if (target.field.type === 'tick' && target.step) {
    const acts = target.step
      .parseAnswer(raw, state.values)
      .filter(([id]) => Boolean(getFieldById(form, id)));
    if (acts.length) return { acts, shown: shownFor(form, target, acts), unsure: false };
  }
  return null;
}

/** What the customer's answer turned out to be, before it is applied to the state. */
export type Resolved =
  | { kind: 'plain' }
  | { kind: 'yes' }
  | { kind: 'read'; target: AnswerTarget; reading: AnswerReading | null };

export interface UnderstandingDeps {
  understand: AnswerUnderstander;
  /** The hosted understanding service: only asked when the reader found nothing. Absent in a
   *  practice run. It gives back the answer in its own words, or nothing. */
  remote?: (raw: string, target: AnswerTarget) => Promise<string | null>;
}

/** Read an answer: the kiosk's reader, then the service. Applies nothing, so it may wait. */
export async function resolveAnswer(
  state: ChoreographyState,
  form: FormDefinition,
  raw: string,
  language: Language,
  deps: UnderstandingDeps
): Promise<Resolved> {
  const text = raw.trim();
  if (state.check && isPlainYes(text)) return { kind: 'yes' };
  const target = answerTarget(state, form, text);
  if (!target) return { kind: 'plain' };

  let reading = readLocally(deps.understand, form, target, text, language, state);
  if (!reading && deps.remote) {
    const said = await deps.remote(text, target);
    if (said) {
      reading = readLocally(deps.understand, form, target, said, language, state);
      // A free-text box takes what the service made of it; a short box only what the reader accepts.
      if (!reading && !isShortBox(target.field)) {
        reading = { acts: [[target.field.id, said]], shown: said, unsure: false };
      }
    }
  }
  return { kind: 'read', target, reading };
}

/** Write these acts: the cursor goes to each box. A correction is marked as one. */
function performActs(
  state: ChoreographyState,
  acts: Act[],
  correctionFieldId: string | null
): ChoreographyState {
  const correctedFieldIds =
    correctionFieldId && !state.correctedFieldIds.includes(correctionFieldId)
      ? [...state.correctedFieldIds, correctionFieldId]
      : state.correctedFieldIds;
  return {
    ...state,
    phase: 'performing',
    pendingActs: acts,
    pendingActIndex: 0,
    activeFieldId: acts[0][0],
    writingFieldId: null,
    correctedFieldIds,
    resumeOffer: correctionFieldId ? state.resumeOffer : false,
    check: null,
    lastErrorKey: null,
  };
}

/** The same box still being answered as when the answer was read (not tapped away meanwhile). */
function stillThere(state: ChoreographyState, form: FormDefinition, target: AnswerTarget): boolean {
  if (target.correcting) return state.phase === 'correcting' && state.correctionFieldId === target.field.id;
  return state.phase === 'asking' && !state.resumeOffer && form.steps[state.stepIndex] === target.step;
}

/** Apply what was read to the state as it is now. */
export function applyResolved(
  prev: ChoreographyState,
  form: FormDefinition,
  raw: string,
  resolved: Resolved,
  nowIso?: string
): ChoreographyState {
  const base: ChoreographyState = prev.check ? { ...prev, check: null } : prev;

  if (resolved.kind === 'yes') {
    return prev.check ? performActs(base, prev.check.acts, prev.check.correctionFieldId) : base;
  }
  if (resolved.kind === 'plain') return submitCustomerInput(base, form, raw, nowIso);

  const { target, reading } = resolved;
  // They tapped another box while this was being read: it is no longer the answer to this one.
  if (!stillThere(base, form, target)) return base;

  if (reading) {
    const correctionFieldId = target.correcting ? target.field.id : null;
    if (reading.unsure) {
      return { ...base, check: { acts: reading.acts, shown: reading.shown, correctionFieldId }, lastErrorKey: null };
    }
    return performActs(base, reading.acts, correctionFieldId);
  }

  // Not understood. A short box is never written with a sentence: ask again, in simpler words.
  if (isShortBox(target.field)) return { ...base, lastErrorKey: 'not_understood' };
  // A free-text box takes the words as they were said.
  return submitCustomerInput(base, form, raw, nowIso);
}

/** What the customer confirmed: the boxes that hold an answer, the corrected ones and the time.
 *  Nothing they said is in it: no conversation, no transcript. */
export function confirmedForm(state: ChoreographyState, form: FormDefinition): ConfirmedForm | null {
  if (state.phase !== 'confirmed') return null;
  const values: ConfirmedForm['values'] = {};
  for (const field of form.fields) {
    if (!isFieldFilled(field, state.values)) continue;
    values[field.id] = field.type === 'tick' ? true : String(state.values[field.id]);
  }
  return {
    values,
    correctedFieldIds: [...state.correctedFieldIds],
    confirmedAt: state.confirmedAt ?? new Date().toISOString(),
  };
}
