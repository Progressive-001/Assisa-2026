// Understanding what the customer said, before anything is written on the form.
//
// The kiosk hands this screen a reader (`understand`): its own tested rules for dates, amounts,
// phone numbers, emails, names and ticks, in English and Pidgin. A whole sentence is never written
// into a short box. The order is always:
//   1. the kiosk's own reader;
//   2. then the hosted understanding service, only when the reader found nothing (and never in a
//      practice run, and never for a private box);
//   3. then, for a short box (a date, a phone, an amount, an email, letter cells, a tick), nothing is
//      written: the question is asked again in its simpler words. A free-text box (an address, what
//      happened) takes the words as they were said.
// A guess the reader is not sure of is checked once with the customer before it is written.
//
// Every answer is tied to the question that was on the screen when it was given (`slotOf`): an answer
// that arrives while Assisa is writing is held for that question, and one for a question that is no
// longer open is never written into whichever box is open.

import {
  beginFieldCorrection,
  correctedWith,
  getFieldById,
  isCheckNo,
  isCheckYes,
  isFieldFilled,
  isAnotherDecline,
  isAnotherYes,
  isOfferYes,
  isPlainNo,
  isPlainYes,
  isSkipIntent,
  openBoxOfStep,
  slotOf,
  stepIndexOfField,
  submitCustomerInput,
} from './choreography';
import { govIdDigits, isGovIdBox } from './privateBox';
import type {
  Act,
  AnswerReading,
  AnswerTarget,
  AnswerUnderstander,
  AnswerHow,
  ChoreographyState,
  ConfirmedForm,
  FormDefinition,
  FormField,
  Language,
  Resolved,
  Understood,
} from '../types/form';

export type { AnswerReading, AnswerTarget, Resolved } from '../types/form';

/** What the form says these details are, so that a short answer is never a sentence. */
const SHORT_KINDS = new Set(['date', 'phone', 'money', 'account', 'email', 'name', 'choice', 'reference']);

/** A box whose answer is a short thing: written in cells, ticked, or a date, a phone, an amount, an
 *  email or a name. A sentence in it would be wrong, so a failed reading never writes one. */
export function isShortBox(field: FormField): boolean {
  return field.type === 'tick' || field.type === 'cells' || isGovIdBox(field) || SHORT_KINDS.has(field.kind ?? '');
}

/** Was this answer not understood, so the question is asked again? The reader found nothing in it, and the
 *  box is a short one, or the answer is a bare yes or no for a box that takes words. */
export function wasNotUnderstood(resolved: Resolved, raw: string): boolean {
  if (resolved.kind !== 'read' || resolved.reading) return false;
  return isShortBox(resolved.target.field) || isPlainNo(raw) || isPlainYes(raw);
}

/** After an answer taken as it was typed or said (no kiosk reader), did the screen's own rules say they could not
 *  use it? */
export const notUnderstoodAfter = (next: ChoreographyState): boolean => next.lastErrorKey === 'not_understood';

/** The box this answer is for, or nothing when it is not an answer to read (a skip, a plain no to an
 *  optional box, a plain yes to the offer to carry on, the read-back). Anything else said while the
 *  offer to carry on is open is an answer for the step it offers. */
export function answerTarget(state: ChoreographyState, form: FormDefinition, raw: string): AnswerTarget | null {
  const text = raw.trim();
  if (!text || isSkipIntent(text)) return null;

  // While Assisa is writing, the question on the screen is still the one being answered: a late
  // answer is for it, and is held until she has finished.
  if (state.phase === 'asking' || state.phase === 'performing') {
    const step = form.steps[state.stepIndex];
    const field = step ? openBoxOfStep(state, form, step) : undefined;
    if (!step || !field) return null;
    // Only an agreement ("yes", "ok", "carry on", "oya") takes the offer; the rest is an answer.
    if (state.resumeOffer && isOfferYes(text)) return null;
    const optional = step.fieldIds.every((id) => getFieldById(form, id)?.required === false);
    if (optional && isPlainNo(text)) return null;
    // "Any other item?": a no, or a yes with nothing named, is for the screen's own rules, never read or sent on.
    if (step.another && (isAnotherDecline(text) || isAnotherYes(text))) return null;
    return { field, step, correcting: false, offered: state.phase === 'asking' && state.resumeOffer };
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

/**
 * What the reader's value writes: text in one box, or the ticks of the group it names. A group is
 * gone to once: only the boxes chosen are ticked (one for a group that allows one), and a box ticked
 * before that is no longer chosen is cleared. No tick is written for a box left as it is.
 */
function actsFor(
  form: FormDefinition,
  target: AnswerTarget,
  value: Understood['value'],
  state: ChoreographyState
): Act[] | null {
  if (target.field.type === 'tick') {
    const ids = target.step?.fieldIds ?? [target.field.id];
    const ticks = ids.map((id) => getFieldById(form, id)).filter((f): f is FormField => f?.type === 'tick');
    if (typeof value === 'boolean') return ticks.length === 1 ? [[ticks[0].id, value]] : null;
    const said = (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).map(lower);
    const chosen = ticks.filter((f) => said.includes(lower(optionLabel(f))));
    if (!chosen.length) return null;
    const kept = ticks.every((f) => f.tickMode === 'single') ? [chosen[0]] : chosen;
    const acts: Act[] = kept.map((f) => [f.id, true] as Act);
    for (const f of ticks) {
      if (!kept.includes(f) && state.values[f.id] === true && f.tickMode !== 'single') acts.push([f.id, false]);
    }
    return acts;
  }
  return typeof value === 'string' && value.trim() ? [[target.field.id, value.trim()]] : null;
}

/** What Assisa says she heard. Never a private value. */
function shownFor(form: FormDefinition, field: FormField, acts: Act[]): string {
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

/** The written boxes of the step still empty, from the one being asked, in the step's order. */
function openWrittenBoxes(form: FormDefinition, target: AnswerTarget, state: ChoreographyState): FormField[] {
  if (target.correcting || !target.step) return [target.field];
  const written = target.step.fieldIds
    .map((id) => getFieldById(form, id))
    .filter((f): f is FormField => Boolean(f) && f?.type !== 'tick');
  if (written.length < 2) return [target.field];
  return written.filter((f) => !isFieldFilled(f, state.values));
}

/** The text with the words a reader used taken out. `used` must be the literal span of the text it
 *  consumed ("28 november", or "28112026" as typed): a span that is not in the text takes nothing out,
 *  so a reader that reformatted what it read can never leave its digits for the next box. */
function withoutSpan(text: string, used: string): string {
  const at = text.toLowerCase().indexOf(used.toLowerCase());
  return at === -1 ? text : `${text.slice(0, at)} ${text.slice(at + used.length)}`;
}

/** The kiosk's own reader first. For a group of tick boxes, the words printed beside the boxes
 *  ("debit card and SMS alerts") still tick them, as they always did. A BVN or NIN is checked here
 *  and never handed to the reader. A step that covers two boxes reads each box from the words the
 *  other did not use, so a box is never filled from an answer meant for the other. */
export function readLocally(
  understand: AnswerUnderstander,
  form: FormDefinition,
  target: AnswerTarget,
  raw: string,
  language: Language,
  state: ChoreographyState
): AnswerReading | null {
  if (isGovIdBox(target.field)) {
    const digits = govIdDigits(raw);
    return digits ? { acts: [[target.field.id, digits]], shown: 'that', unsure: false } : null;
  }

  const boxes = target.field.type === 'tick' ? [target.field] : openWrittenBoxes(form, target, state);
  if (boxes.length > 1) {
    let remaining = raw;
    const acts: Act[] = [];
    const shown: string[] = [];
    let unsure = false;
    for (const box of boxes) {
      if (isGovIdBox(box)) continue;
      const out = understand(box, remaining, language);
      if (!out || out.value === null || out.value === undefined || out.value === '') continue;
      const part = actsFor(form, { ...target, field: box }, out.value, state);
      if (!part) continue;
      acts.push(...part);
      shown.push(shownFor(form, box, part));
      unsure = unsure || Boolean(out.unsure);
      if (out.used) remaining = withoutSpan(remaining, out.used);
    }
    return acts.length ? { acts, shown: shown.join(', '), unsure } : null;
  }

  const out = understand(target.field, raw, language);
  if (out && out.value !== null && out.value !== undefined && out.value !== '') {
    const acts = actsFor(form, target, out.value, state);
    if (acts) return { acts, shown: shownFor(form, target.field, acts), unsure: Boolean(out.unsure) };
  }
  if (target.field.type === 'tick' && target.step) {
    const acts = target.step
      .parseAnswer(raw, state.values)
      .filter(([id]) => Boolean(getFieldById(form, id)));
    if (acts.length) return { acts, shown: shownFor(form, target.field, acts), unsure: false };
  }
  return null;
}

export interface UnderstandingDeps {
  understand: AnswerUnderstander;
  /** The hosted understanding service: only asked when the reader found nothing. Absent in a
   *  practice run. It gives back the answer in its own words, or nothing. It is never asked about a
   *  private box (a BVN, a phone number, an email, an address). */
  remote?: (raw: string, target: AnswerTarget) => Promise<string | null>;
}

/** Read an answer: the kiosk's reader, then the service. Applies nothing, so it may wait. The answer
 *  is tied to the question that was on the screen when it was given. */
export async function resolveAnswer(
  state: ChoreographyState,
  form: FormDefinition,
  raw: string,
  language: Language,
  deps: UnderstandingDeps
): Promise<Resolved> {
  const text = raw.trim();
  const slot = slotOf(state, form);
  // A guess is waiting: a yes (English or Pidgin) accepts it, a no keeps the box empty and asks again,
  // and anything else is read as the new answer.
  if (state.check) {
    if (isCheckYes(text)) return { kind: 'yes', slot };
    if (isCheckNo(text)) return { kind: 'rejected', slot };
  }
  const target = answerTarget(state, form, text);
  if (!target) return { kind: 'plain', slot };

  let reading = readLocally(deps.understand, form, target, text, language, state);
  if (!reading && deps.remote && !target.field.sensitive) {
    const said = await deps.remote(text, target);
    if (said) {
      reading = readLocally(deps.understand, form, target, said, language, state);
      // A free-text box takes what the service made of it; a short box only what the reader accepts.
      if (!reading && !isShortBox(target.field)) {
        reading = { acts: [[target.field.id, said]], shown: said, unsure: false };
      }
    }
  }
  return { kind: 'read', slot, target, reading };
}

/** Write these acts: the cursor goes to each box. A box is marked corrected only if it already held
 *  an answer and this changes it. */
function performActs(
  state: ChoreographyState,
  acts: Act[],
  correctionFieldId: string | null
): ChoreographyState {
  const changed = correctionFieldId ? acts.find(([id]) => id === correctionFieldId) : undefined;
  return {
    ...state,
    phase: 'performing',
    pendingActs: acts,
    pendingActIndex: 0,
    activeFieldId: acts[0][0],
    writingFieldId: null,
    correctedFieldIds: changed ? correctedWith(state, changed[0], changed[1]) : state.correctedFieldIds,
    resumeOffer: correctionFieldId ? state.resumeOffer : false,
    check: null,
    lastErrorKey: null,
  };
}

/** The same question, ignoring a guess that has since been answered or dropped. */
const sameQuestion = (a: string, b: string) => a.replace(/:check$/, '') === b.replace(/:check$/, '');

/** Apply what was read to the state as it is now. An answer given while Assisa is writing is held, and
 *  goes to the question it was given for when she has finished; one for a question no longer open goes
 *  to that question's own box, never to whichever is open. */
export function applyResolved(
  prev: ChoreographyState,
  form: FormDefinition,
  raw: string,
  resolved: Resolved,
  nowIso?: string
): ChoreographyState {
  if (prev.phase === 'performing') return { ...prev, queued: [...prev.queued, { raw, resolved }] };
  if (!sameQuestion(resolved.slot, slotOf(prev, form))) return applyElsewhere(prev, form, raw, resolved);

  const base: ChoreographyState = prev.check ? { ...prev, check: null } : prev;

  if (resolved.kind === 'yes') {
    return prev.check ? performActs(base, prev.check.acts, prev.check.correctionFieldId) : base;
  }
  // A no to the guess: nothing is written, the box stays empty and the question is asked again.
  if (resolved.kind === 'rejected') return prev.check ? { ...base, lastErrorKey: 'guess_rejected' } : base;
  if (resolved.kind === 'plain') return submitCustomerInput(base, form, raw, nowIso);

  const { target, reading } = resolved;
  if (reading) {
    const correctionFieldId = target.correcting ? target.field.id : null;
    if (reading.unsure) {
      return { ...base, check: { acts: reading.acts, shown: reading.shown, correctionFieldId }, lastErrorKey: null };
    }
    return performActs(base, reading.acts, correctionFieldId);
  }

  // Not understood. A short box is never written with a sentence: ask again, in simpler words.
  if (isShortBox(target.field)) {
    return { ...base, resumeOffer: target.offered ? false : base.resumeOffer, lastErrorKey: 'not_understood' };
  }
  // A bare yes or no is not an address or a story: ask again rather than write it.
  if (isPlainNo(raw) || isPlainYes(raw)) return { ...base, lastErrorKey: 'not_understood' };
  // A free-text box takes the words as they were said.
  return submitCustomerInput(base, form, raw, nowIso);
}

/** An answer for a question that is no longer the open one. Only what is certain is kept: a skip marks
 *  that step skipped (the open question stays), and a read answer is written in its own box as an
 *  answer out of order, which then offers to carry on. A yes or a no to a guess that is gone, and any
 *  other plain reply, is dropped: it was for something that has passed. */
function applyElsewhere(
  prev: ChoreographyState,
  form: FormDefinition,
  raw: string,
  resolved: Resolved
): ChoreographyState {
  if (resolved.kind === 'plain') {
    const asked = resolved.slot.match(/^ask:(.+?)(?::check)?$/)?.[1];
    const step = form.steps.find((s) => s.id === asked);
    if (!step || prev.skippedStepIds.includes(step.id)) return prev;
    const optional = step.fieldIds.every((id) => getFieldById(form, id)?.required === false);
    const skips = isSkipIntent(raw) || (optional && isPlainNo(raw)) || (!!step.another && isAnotherDecline(raw));
    return skips ? { ...prev, skippedStepIds: [...prev.skippedStepIds, step.id] } : prev;
  }
  if (resolved.kind !== 'read' || !resolved.reading || resolved.reading.unsure) return prev;
  if (prev.phase === 'confirmed') return prev;
  const { target, reading } = resolved;
  const asking = beginFieldCorrection({ ...prev, check: null }, form, target.field.id, true);
  if (asking.phase !== 'correcting') return prev;
  return performActs(asking, reading.acts, target.field.id);
}

/** Apply the first answer held while Assisa was writing, now that she has finished. */
export function drainQueued(state: ChoreographyState, form: FormDefinition, nowIso?: string): ChoreographyState {
  if (state.phase === 'performing' || !state.queued.length) return state;
  const [first, ...rest] = state.queued;
  return applyResolved({ ...state, queued: rest }, form, first.raw, first.resolved, nowIso);
}

/** What the customer confirmed: the boxes that hold an answer, the corrected ones and the time.
 *  Nothing they said is in it: no conversation, no transcript. */
export function confirmedForm(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language = 'en',
  how: AnswerHow = 'text',
  answers = 0
): ConfirmedForm | null {
  if (state.phase !== 'confirmed') return null;
  const values: ConfirmedForm['values'] = {};
  // What the customer saw on the read-back and confirmed is what is sent. A box that stopped applying was
  // already cleared when the answer it waited for changed.
  for (const field of form.fields) {
    if (!isFieldFilled(field, state.values)) continue;
    values[field.id] = field.type === 'tick' ? true : String(state.values[field.id]);
  }
  return {
    formId: form.id,
    language,
    values,
    // Only a box that is still filled can have been corrected.
    correctedFieldIds: state.correctedFieldIds.filter((id) => id in values),
    forStaffFieldIds: [...state.forStaffFieldIds],
    how,
    answers,
    confirmedAt: state.confirmedAt ?? new Date().toISOString(),
  };
}
