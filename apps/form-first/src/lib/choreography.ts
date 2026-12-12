import { parseSingleFieldCorrection } from '../data/bankForm';
import { screenAnswer, type AnswerGuard } from './secrets';
import { formLine } from '../../../staff-app/src/features/voice/formLines';
import {
  boxName,
  govIdDigits,
  isGovIdBox,
  notElevenCaption,
  privateKind,
  typeItCaption,
} from './privateBox';
import type {
  Act,
  ChoreographyState,
  FormDefinition,
  FormField,
  FieldValue,
  FormValues,
  Language,
  ChoreographyPhase,
  FormStep,
  ReturnTarget,
  TimedAct,
} from '../types/form';

export const CURSOR_MOVE_MS = 950;
export const TEXT_WRITE_MS = 950;
export const TICK_CLICK_MS = 170;
export const TICK_DRAW_MS = 350;
export const CELL_STAGGER_MS = 70;
export const SIGNATURE_DRAW_MS = 1500;
export const ACT_SETTLE_MS = 140;
/** Moving from one box of a group of tick boxes to the next one in the same group: a short hop. The
 *  cursor goes to the group once (a full move), then ticks only the boxes that were chosen. */
export const TICK_HOP_MS = 260;

/** How long the cursor takes to get to this act's box: a full move, or a short hop between two boxes
 *  of the same tick group. */
export function actMoveMs(previous: FormField | undefined, field: FormField, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const sameGroup = previous?.type === 'tick' && field.type === 'tick' && !!field.tickGroup && previous.tickGroup === field.tickGroup;
  return sameGroup ? TICK_HOP_MS : CURSOR_MOVE_MS;
}

export function getFieldById(form: FormDefinition, fieldId: string | null): FormField | undefined {
  if (!fieldId) return undefined;
  return form.fields.find((f) => f.id === fieldId);
}

/** Has the customer put something in this box (written text, or a ticked square)? */
export function isFieldFilled(field: FormField, values: FormValues): boolean {
  const value = values[field.id];
  return field.type === 'tick' ? value === true : typeof value === 'string' && value.trim().length > 0;
}

/** The step that asks this box, or -1 when no step does. */
export function stepIndexOfField(form: FormDefinition, fieldId: string | null): number {
  if (!fieldId) return -1;
  return form.steps.findIndex((step) => step.fieldIds.includes(fieldId));
}

/** The written (not ticked) boxes of a step. */
function writtenBoxes(form: FormDefinition, step: FormStep): FormField[] {
  return step.fieldIds
    .map((id) => getFieldById(form, id))
    .filter((f): f is FormField => Boolean(f) && f?.type !== 'tick');
}

/**
 * A step is answered once any of its boxes holds the customer's answer, or they chose to skip it.
 * A step that covers two or more written boxes (a date and an amount) is answered only when every box
 * the form needs is filled: a box not yet said is asked on its own.
 */
export function isStepAnswered(state: ChoreographyState, form: FormDefinition, step: FormStep): boolean {
  if (state.skippedStepIds.includes(step.id)) return true;
  const written = writtenBoxes(form, step);
  if (written.length > 1) {
    const needed = written.filter((f) => f.required !== false);
    return (needed.length ? needed : written).every((f) => isFieldFilled(f, state.values));
  }
  return step.fieldIds.some((id) => {
    const field = getFieldById(form, id);
    return field ? isFieldFilled(field, state.values) : false;
  });
}

/**
 * The box to ask next in a step: its primary box, or - once some but not all of its written boxes are
 * filled - the first written box still empty.
 */
export function openBoxOfStep(state: ChoreographyState, form: FormDefinition, step: FormStep): FormField | undefined {
  const written = writtenBoxes(form, step);
  if (written.length > 1 && written.some((f) => isFieldFilled(f, state.values))) {
    return written.find((f) => !isFieldFilled(f, state.values)) ?? written[0];
  }
  return getFieldById(form, step.primaryFieldId);
}

/** A step of several written boxes of which some are filled: the rest is asked box by box. */
export function isPartlyAnswered(state: ChoreographyState, form: FormDefinition, step: FormStep): boolean {
  const written = writtenBoxes(form, step);
  return written.length > 1 && written.some((f) => isFieldFilled(f, state.values)) && !isStepAnswered(state, form, step);
}

/** The question a step is on when the customer looks at the screen: the text that tells which
 *  answer is meant by what they give, so an answer is never applied to a different one later. */
export function slotOf(state: ChoreographyState, form: FormDefinition): string {
  const stepId = form.steps[state.stepIndex]?.id ?? 'end';
  const check = state.check ? ':check' : '';
  switch (state.phase) {
    case 'asking':
      return `${state.resumeOffer ? 'offer' : 'ask'}:${stepId}${check}`;
    case 'performing':
      return `ask:${stepId}`;
    case 'correcting':
      return `fix:${state.correctionFieldId ?? ''}${check}`;
    default:
      return state.phase;
  }
}

const plainWords = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** What an earlier detail was answered with, as words: what was written, or for a group of tick boxes
 *  the words of the options ticked. Empty when it has not been answered. */
function answerWords(form: FormDefinition, fieldId: string, values: FormValues): string {
  const group = form.fields.filter((f) => f.tickGroup === fieldId);
  if (group.length) {
    return group
      .filter((f) => values[f.id] === true)
      .map((f) => f.tickOptionLabel ?? f.label)
      .join(' ');
  }
  const value = values[fieldId];
  return typeof value === 'string' ? value : '';
}

/**
 * Does this step still apply? A step with no condition always does. One asked `when` an earlier answer
 * holds certain words ("Others" ticked) or has been answered at all (the next row of a table) does not
 * until it does: it is passed over, its boxes stay empty, and it is never counted as missing.
 */
export function stepApplies(form: FormDefinition, step: FormStep, values: FormValues): boolean {
  const when = step.askWhen;
  if (!when) return true;
  const said = answerWords(form, when.fieldId, values);
  if (when.filled) return said.trim().length > 0;
  if (!when.is) return true;
  return plainWords(said).includes(plainWords(when.is));
}

/** The boxes of the steps that do not apply on these answers. */
function inapplicableFieldIds(form: FormDefinition, values: FormValues): Set<string> {
  const ids = new Set<string>();
  for (const step of form.steps) {
    if (stepApplies(form, step, values)) continue;
    for (const id of step.fieldIds) ids.add(id);
  }
  return ids;
}

/**
 * The answers after a change, with those of steps that no longer apply taken out: the customer changed
 * "Others" to "MasterCard", so what they wrote beside "Others" is not kept. Only a step that applied
 * before the change and does not now is cleared: a box the customer chose to answer out of turn stays.
 */
export function withoutStaleAnswers(before: FormValues, after: FormValues, form: FormDefinition): FormValues {
  let values = after;
  // A cleared answer can make the next one stale (the rows of a table), so go on until nothing changes.
  for (let pass = 0; pass < form.steps.length; pass++) {
    let changed = false;
    for (const step of form.steps) {
      if (!step.askWhen || stepApplies(form, step, values) || !stepApplies(form, step, before)) continue;
      for (const id of step.fieldIds) {
        if (values[id] === undefined || values[id] === false || values[id] === '') continue;
        values = { ...values };
        delete values[id];
        changed = true;
      }
    }
    if (!changed) break;
  }
  return values;
}

/** How far along the form is: the steps to ask, and how many of them are behind. A step that does not
 *  apply is not counted, and a table counts as its first row (the rows after it are asked only if the
 *  one before was filled in). */
export function progressOf(form: FormDefinition, values: FormValues, stepIndex: number): { done: number; total: number } {
  let done = 0;
  let total = 0;
  form.steps.forEach((step, i) => {
    if (!stepApplies(form, step, values)) return;
    total++;
    if (i < stepIndex) done++;
  });
  return { done, total };
}

/**
 * The first step, from the top of the form, that is still unanswered; -1 when nothing is left.
 * `countAsAnswered` is a step that was just answered, whatever its boxes now hold.
 */
export function firstUnansweredStepIndex(
  state: ChoreographyState,
  form: FormDefinition,
  countAsAnswered = -1,
  /** Look only at steps asked `when` an earlier answer says so. */
  onlyConditional = false
): number {
  return form.steps.findIndex(
    (step, i) =>
      i !== countAsAnswered &&
      (!onlyConditional || Boolean(step.askWhen)) &&
      stepApplies(form, step, state.values) &&
      !isStepAnswered(state, form, step)
  );
}

/** The name of the step's detail as the form prints it ("Date of birth"). */
export function getStepLabel(form: FormDefinition, step: FormStep): string {
  if (step.label) return step.label;
  const primary = getFieldById(form, step.primaryFieldId);
  return primary?.groupLabel ?? primary?.label ?? step.promptEn;
}

/**
 * The required details still empty, in form order, each named once (a group of tick boxes is one
 * detail). Only a box the form says is required is ever reported: optional boxes may stay empty.
 */
export function missingRequiredLabels(
  form: FormDefinition,
  values: FormValues,
  /** Private boxes the customer chose to give to staff: staff fill them, so they are not missing. */
  forStaff: readonly string[] = []
): string[] {
  const seen = new Set<string>();
  const missing: string[] = [];
  const notAsked = inapplicableFieldIds(form, values);
  for (const field of form.fields) {
    if (field.required !== true || forStaff.includes(field.id) || notAsked.has(field.id)) continue;
    const key = field.tickGroup ?? field.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const members = field.tickGroup ? form.fields.filter((f) => f.tickGroup === field.tickGroup) : [field];
    if (members.some((member) => isFieldFilled(member, values))) continue;
    missing.push(field.groupLabel ?? field.label);
  }
  return missing;
}

/** Whether a box can be tapped to answer it there: any box, any time, except while Assisa is writing. */
export function canTapAnyBox(phase: ChoreographyPhase): boolean {
  return phase !== 'performing' && phase !== 'confirmed';
}

/** The end of a table: "no", "that's all", "e don do", said to "Any other item?". It starts the reply, so
 *  "No thanks" and "No o" count, but a word that only begins with the letters (a "Notebook") does not,
 *  and neither does a number ("No. 5 shoes"). */
export function isAnotherDecline(input: string): boolean {
  return /^(no|nah|nope|none|nothing|no more|that['’]?s all|that is all|no thanks|no thank you|e don do|na all|i no get(?: am| any| again)?)\b(?![.\s]*\d)/i.test(
    input.trim().replace(/^[\s"']+/, '')
  );
}

/** A "yes" to "Any other item?" that does not say what it is: it is asked, never written. */
export function isAnotherYes(input: string): boolean {
  return /^(yes|yeah|yep|yup|sure|ok|okay|e get|i get|yes o|there is|na so)[\s.!,o]*$/i.test(input.trim());
}

/** "Skip", "pass", "I'd rather not say": the customer leaves this box for now. */
export function isSkipIntent(input: string): boolean {
  return /^(skip|skip it|skip am|skip this|pass|next|leave it|leave am|not now|i(?:['’]d| would) rather not(?: say)?|i don['’]?t want to say|i no wan talk(?: am)?)[.!\s]*$/i.test(
    input.trim()
  );
}

/** A plain "no" or "none", which for a box the form says is optional means: nothing to put here. */
export function isPlainNo(input: string): boolean {
  return /^(no|none|nothing|nope|i don['’]?t have(?: one| any)?|i no get(?: am)?)[.!\s]*$/i.test(input.trim());
}

export function getFieldWriteDurationMs(field: FormField, value: string | boolean, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  if (field.type === 'tick') return TICK_CLICK_MS + TICK_DRAW_MS;
  if (field.type === 'signature') return SIGNATURE_DRAW_MS;
  if (field.type === 'cells') {
    const str = String(value ?? '');
    const count = Math.max(1, str.length || (field.cellCount ?? 8));
    return count * CELL_STAGGER_MS + 180;
  }
  return TEXT_WRITE_MS;
}

/**
 * Turns a step's list of acts [[fieldId, value], ...] into a deterministic
 * sequence of timed cursor moves and field write intervals.
 */
export function buildActTimeline(
  acts: readonly Act[],
  fieldsById: Map<string, FormField>,
  reducedMotion: boolean
): TimedAct[] {
  const timeline: TimedAct[] = [];
  let cursorMs = 0;

  for (let i = 0; i < acts.length; i++) {
    const act = acts[i];
    const field = fieldsById.get(act[0]);
    if (!field) continue;

    const moveMs = actMoveMs(timeline[timeline.length - 1]?.field, field, reducedMotion);
    const writeMs = getFieldWriteDurationMs(field, act[1], reducedMotion);
    const settleMs = reducedMotion ? 0 : ACT_SETTLE_MS;

    const moveStartMs = cursorMs;
    const moveEndMs = moveStartMs + moveMs;
    const writeStartMs = moveEndMs;
    const writeEndMs = writeStartMs + writeMs;

    timeline.push({
      index: timeline.length,
      act,
      field,
      moveStartMs,
      moveEndMs,
      writeStartMs,
      writeEndMs,
    });

    cursorMs = writeEndMs + settleMs;
  }

  return timeline;
}

/**
 * Only a plain yes confirms read-back.
 * Any negation, qualification ("yes but..."), or unrelated text returns false.
 */
export function isPlainYes(input: string): boolean {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/[.,!?]+$/g, '')
    .replace(/\s+/g, ' ');

  if (!normalized) return false;

  const plainYesSet = new Set([
    'yes',
    'yes please',
    'yes it is',
    'yes correct',
    'yes that is correct',
    'yes that’s correct',
    "yes that's correct",
    'yeah',
    'yep',
    'yes o',
    'na so',
    'yes na so',
    'e correct',
  ]);

  return plainYesSet.has(normalized);
}

/**
 * Taking up the offer to carry on ("Shall we carry on from Date of birth?"): a plain yes, and the other
 * ways people agree to go on, in English and Pidgin ("ok", "sure", "continue", "yes, carry on", "oya",
 * "make we go"). Only this exact agreement takes the offer; any other words are an answer for the box.
 */
export function isOfferYes(input: string): boolean {
  if (isPlainYes(input)) return true;
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Agreeing words, in any run of them ("ok, carry on", "alright go ahead", "oya make we go", "ok na"):
  // at least one word that agrees, and only little fillers after it. Any other word is an answer.
  const AGREE =
    "yes|yeah|yep|yup|ok|okay|sure|alright|fine|continue|carry on|carry go|go on|go ahead|proceed|let's go|lets go|oya|make we go|make we continue|make we go on|make we carry on|e dey|na so";
  return new RegExp(`^(?:${AGREE})(?: (?:${AGREE}|please|o|now|na))*$`).test(text);
}

/**
 * A yes to a guess Assisa wants checked ("I heard 05/06/1990. Is that right?"), the way people say it
 * in English and Pidgin: "yes", "correct", "yes it is right", "na so", "e correct". Anything with a
 * "no" or a "not" in it, or with a new answer in it, is not a yes.
 */
export function isCheckYes(input: string): boolean {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return false;
  return /^(?:(?:yes|yeah|yep|yup|ok|okay)(?: o)?(?: please)?(?: (?:it is|it's|that is|that's|e|na))?(?: (?:right|correct|so|o))?|(?:it is|it's|that is|that's|e|e dey) (?:right|correct)(?: o)?|(?:right|correct|exactly|na so|na am|na im)(?: o)?)$/.test(text);
}

/** A plain no to a guess: it is wrong, so nothing is written and the question is asked again. */
export function isCheckNo(input: string): boolean {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:no|nope|nah|wrong|that's wrong|that is wrong|not right|not correct|it's wrong|it is wrong|incorrect|no be so|no be am|e no correct|e no right|na lie)(?: o)?$/.test(text);
}

export function isChangeIntent(input: string): boolean {
  const normalized = input.trim().toLowerCase();
  return /^(no|change|edit|fix|wrong|wait|nope)\b/.test(normalized);
}

export function createInitialChoreographyState(form: FormDefinition): ChoreographyState {
  const firstStep = form.steps[0];
  return {
    phase: firstStep ? 'asking' : 'readback',
    stepIndex: 0,
    activeFieldId: firstStep?.primaryFieldId ?? null,
    writingFieldId: null,
    pendingActs: [],
    pendingActIndex: 0,
    values: {},
    animatedFieldIds: {},
    correctedFieldIds: [],
    correctionFieldId: null,
    returnTo: null,
    skippedStepIds: [],
    resumeOffer: false,
    queued: [],
    forStaffFieldIds: [],
    check: null,
    confirmedAt: null,
    lastErrorKey: null,
  };
}

export function applyActToValues(
  values: FormValues,
  act: Act,
  form: FormDefinition
): FormValues {
  const [fieldId, value] = act;
  const field = getFieldById(form, fieldId);
  const next: FormValues = { ...values };

  if (field?.type === 'tick' && field.tickMode === 'single' && field.tickGroup && value === true) {
    for (const sibling of form.fields) {
      if (sibling.tickGroup === field.tickGroup && sibling.id !== field.id) {
        next[sibling.id] = false;
      }
    }
  }

  next[fieldId] = value;
  return next;
}

/**
 * Direct tap on a tick box: toggles immediately with NO cursor move and NO flow interruption.
 */
export function toggleTickFieldDirectly(
  state: ChoreographyState,
  form: FormDefinition,
  fieldId: string
): ChoreographyState {
  const field = getFieldById(form, fieldId);
  if (!field || field.type !== 'tick') return state;

  const current = Boolean(state.values[fieldId]);
  const nextValues: FormValues = { ...state.values };

  if (field.tickMode === 'single' && field.tickGroup) {
    for (const sibling of form.fields) {
      if (sibling.tickGroup === field.tickGroup) {
        nextValues[sibling.id] = sibling.id === fieldId;
      }
    }
  } else {
    nextValues[fieldId] = !current;
  }

  // Corrected only means that a box's own earlier answer changed: a box that was ticked and is now
  // cleared, or - in a group that allows one - the option chosen after another one was. Ticking a
  // second option of a "tick all that apply" group, or ticking a box for the first time, is not.
  const single = field.tickMode === 'single' && Boolean(field.tickGroup);
  const siblingWasChosen =
    single && form.fields.some((f) => f.tickGroup === field.tickGroup && f.id !== fieldId && state.values[f.id] === true);
  const changedItsOwnAnswer = single ? !current && siblingWasChosen : current;

  const correctedFieldIds =
    changedItsOwnAnswer && !state.correctedFieldIds.includes(fieldId)
      ? [...state.correctedFieldIds, fieldId]
      : state.correctedFieldIds;

  const toggled: ChoreographyState = {
    ...state,
    values: withoutStaleAnswers(state.values, nextValues, form),
    animatedFieldIds: {
      ...state.animatedFieldIds,
      [fieldId]: (state.animatedFieldIds[fieldId] ?? 0) + 1,
    },
    correctedFieldIds,
    // If customer tapped "Change" and directly toggled a tick box, return smoothly to readback
    phase: state.phase === 'choosing_correction' ? 'readback' : state.phase,
    lastErrorKey: null,
  };
  if (state.phase === 'asking') return moveOnAfterTick(toggled, form, fieldId);
  // From the read-back, a tick that makes a question apply asks it before going back.
  return toggled.phase === 'readback' ? goToFirstUnanswered(toggled, form, -1, false, true) : toggled;
}

/**
 * A tick box tapped while a question is open is that box's answer. If it answers a different step
 * than the one asked, Assisa offers to carry on from the first unanswered box; if it answers the one
 * asked (a single choice), she simply goes on to the next unanswered box.
 */
function moveOnAfterTick(state: ChoreographyState, form: FormDefinition, fieldId: string): ChoreographyState {
  const tappedIndex = stepIndexOfField(form, fieldId);
  const tappedStep = form.steps[tappedIndex];
  if (!tappedStep || !isStepAnswered(state, form, tappedStep)) return state;
  const inOrder = tappedIndex === state.stepIndex;
  const field = getFieldById(form, fieldId);
  // A group that allows several is still being answered: stay on the question until they answer it.
  if (inOrder && field?.tickMode !== 'single') return state;
  return goToFirstUnanswered(state, form, inOrder ? tappedIndex : -1, !inOrder);
}

/** Walk down to the first unanswered step (from the top), or on to the read-back when none is left. */
export function goToFirstUnanswered(
  state: ChoreographyState,
  form: FormDefinition,
  countAsAnswered: number,
  offer: boolean,
  /** Only to ask a conditional step that has come to apply; otherwise stay as the state is. */
  onlyConditional = false
): ChoreographyState {
  const next = firstUnansweredStepIndex(state, form, countAsAnswered, onlyConditional);
  const step = form.steps[next];
  if (!step && onlyConditional) return state;
  if (!step) {
    return {
      ...state,
      phase: 'readback',
      stepIndex: form.steps.length,
      pendingActs: [],
      pendingActIndex: 0,
      activeFieldId: null,
      writingFieldId: null,
      correctionFieldId: null,
      returnTo: null,
      resumeOffer: false,
    };
  }
  return {
    ...state,
    phase: 'asking',
    stepIndex: next,
    pendingActs: [],
    pendingActIndex: 0,
    activeFieldId: openBoxOfStep(state, form, step)?.id ?? step.primaryFieldId,
    writingFieldId: null,
    correctionFieldId: null,
    returnTo: null,
    resumeOffer: offer,
  };
}

/**
 * Tapping a filled non-tick field moves the cursor there, asks for the right answer,
 * and remembers where to return (either the current step or read-back).
 */
export function beginFieldCorrection(
  state: ChoreographyState,
  form: FormDefinition,
  fieldId: string,
  /** An answer already given for this box (not a tap): a tick box is then answered, not toggled. */
  asAnswer = false
): ChoreographyState {
  const field = getFieldById(form, fieldId);
  if (!field) return state;

  // Tick boxes ALWAYS toggle directly with no cursor
  if (field.type === 'tick' && !asAnswer) {
    return toggleTickFieldDirectly(state, form, fieldId);
  }

  if (state.phase === 'performing' || state.phase === 'confirmed') {
    return state;
  }

  let returnTo: ReturnTarget | null = state.returnTo;
  if (!returnTo) {
    if (state.phase === 'readback' || state.phase === 'choosing_correction') {
      returnTo = { phase: 'readback' };
    } else {
      returnTo = { phase: 'asking', stepIndex: state.stepIndex };
    }
  }

  return {
    ...state,
    phase: 'correcting',
    correctionFieldId: fieldId,
    activeFieldId: fieldId,
    writingFieldId: null,
    returnTo,
    resumeOffer: false,
    check: null,
    lastErrorKey: null,
  };
}

/**
 * The boxes marked as corrected after this answer. A box is corrected only when it already held an
 * answer and this one changes it: answering an empty box for the first time (by tapping it) is not a
 * correction.
 */
export function correctedWith(state: ChoreographyState, fieldId: string, value: FieldValue): string[] {
  if (state.correctedFieldIds.includes(fieldId)) return state.correctedFieldIds;
  const before = state.values[fieldId];
  const had = typeof before === 'string' ? before.trim().length > 0 : before === true;
  return had && String(before) !== String(value) ? [...state.correctedFieldIds, fieldId] : state.correctedFieldIds;
}

/**
 * "I'll give it to staff instead": the BVN or NIN box being asked (or tapped) is left empty for staff
 * to fill, and the form goes on. Anything already in it is taken out.
 */
export function giveToStaff(state: ChoreographyState, form: FormDefinition): ChoreographyState {
  const asked = form.steps[state.stepIndex];
  const field =
    state.phase === 'asking'
      ? asked && openBoxOfStep(state, form, asked)
      : state.phase === 'correcting'
        ? getFieldById(form, state.correctionFieldId)
        : undefined;
  if (!field || !isGovIdBox(field)) return state;
  const step = form.steps[stepIndexOfField(form, field.id)];
  const values = { ...state.values };
  delete values[field.id];
  const left: ChoreographyState = {
    ...state,
    values,
    skippedStepIds: step && !state.skippedStepIds.includes(step.id) ? [...state.skippedStepIds, step.id] : state.skippedStepIds,
    forStaffFieldIds: state.forStaffFieldIds.includes(field.id) ? state.forStaffFieldIds : [...state.forStaffFieldIds, field.id],
    correctedFieldIds: state.correctedFieldIds.filter((id) => id !== field.id),
    check: null,
    resumeOffer: false,
    lastErrorKey: null,
  };
  if (state.phase === 'correcting' && state.returnTo?.phase === 'readback') {
    return { ...left, phase: 'readback', activeFieldId: null, writingFieldId: null, correctionFieldId: null, returnTo: null };
  }
  return goToFirstUnanswered({ ...left, correctionFieldId: null, returnTo: null }, form, -1, false);
}

export function enterChoosingCorrection(state: ChoreographyState): ChoreographyState {
  if (state.phase !== 'readback') return state;
  return {
    ...state,
    phase: 'choosing_correction',
    activeFieldId: null,
    writingFieldId: null,
    lastErrorKey: null,
  };
}

export function confirmReadback(
  state: ChoreographyState,
  nowIso: string = new Date().toISOString(),
  form?: FormDefinition
): ChoreographyState {
  if (state.phase !== 'readback') return state;
  // A required box left empty stays required: the form is not confirmed until it is filled.
  if (form && missingRequiredLabels(form, state.values, state.forStaffFieldIds).length > 0) {
    return { ...state, lastErrorKey: 'required_missing' };
  }
  return {
    ...state,
    phase: 'confirmed',
    activeFieldId: null,
    writingFieldId: null,
    confirmedAt: nowIso,
    lastErrorKey: null,
  };
}

/**
 * Submits customer speech/typed/tapped input into the choreography engine.
 */
export function submitCustomerInput(
  state: ChoreographyState,
  form: FormDefinition,
  rawInput: string,
  nowIso: string = new Date().toISOString()
): ChoreographyState {
  const trimmed = rawInput.trim();
  if (!trimmed) return state;

  if (state.phase === 'readback') {
    if (isPlainYes(trimmed)) {
      return confirmReadback(state, nowIso, form);
    }
    if (isChangeIntent(trimmed)) {
      return enterChoosingCorrection(state);
    }
    return {
      ...state,
      lastErrorKey: 'need_plain_yes',
    };
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    const field = getFieldById(form, state.correctionFieldId);
    if (!field) return state;

    // A BVN or a NIN is exactly 11 digits, checked here: anything else is asked for again.
    let act: Act;
    if (isGovIdBox(field)) {
      const digits = govIdDigits(trimmed);
      if (!digits) return { ...state, lastErrorKey: 'not_understood' };
      act = [field.id, digits];
    } else {
      act = parseSingleFieldCorrection(field, trimmed);
    }

    return {
      ...state,
      phase: 'performing',
      pendingActs: [act],
      pendingActIndex: 0,
      activeFieldId: act[0],
      writingFieldId: null,
      correctedFieldIds: correctedWith(state, field.id, act[1]),
      lastErrorKey: null,
    };
  }

  if (state.phase === 'asking') {
    const step = form.steps[state.stepIndex];
    if (!step) return state;

    // Assisa offered to carry on from here: a plain yes just takes the offer up.
    if (state.resumeOffer && isOfferYes(trimmed)) {
      return { ...state, resumeOffer: false, lastErrorKey: null };
    }

    // "Skip": nothing is written, the box stays empty, and the next unanswered box is asked.
    if (isSkipIntent(trimmed)) {
      return goToFirstUnanswered(
        { ...state, skippedStepIds: [...state.skippedStepIds, step.id], lastErrorKey: null },
        form,
        -1,
        false
      );
    }

    // "Any other item?": a no ends the table, and a yes that names nothing is asked again, never written.
    if (step.another) {
      if (isAnotherDecline(trimmed)) {
        return goToFirstUnanswered(
          { ...state, skippedStepIds: [...state.skippedStepIds, step.id], lastErrorKey: null },
          form,
          -1,
          false
        );
      }
      if (isAnotherYes(trimmed)) return { ...state, lastErrorKey: 'which_one' };
    }

    // A BVN or a NIN is exactly 11 digits, checked here on the device: anything else is asked again.
    const openBox = openBoxOfStep(state, form, step);
    const isOptional = step.fieldIds.every((id) => getFieldById(form, id)?.required === false);
    if (openBox && isGovIdBox(openBox) && !(isOptional && isPlainNo(trimmed))) {
      const digits = govIdDigits(trimmed);
      if (!digits) return { ...state, lastErrorKey: 'not_understood' };
      return {
        ...state,
        phase: 'performing',
        pendingActs: [[openBox.id, digits]],
        pendingActIndex: 0,
        activeFieldId: openBox.id,
        writingFieldId: null,
        resumeOffer: false,
        lastErrorKey: null,
      };
    }

    // A step that is half answered asks one box on its own: the reply is written to that box only,
    // never over the boxes already filled ("Chidinma" is the other names, not a new surname).
    const acts: Act[] =
      openBox && openBox.type !== 'tick' && isPartlyAnswered(state, form, step)
        ? [parseSingleFieldCorrection(openBox, trimmed)]
        : step.parseAnswer(trimmed, state.values).filter(([id]) => Boolean(getFieldById(form, id)));

    // A plain "no" to a box the form says is optional is also a skip, not text to write in it.
    const optional = step.fieldIds.every((id) => getFieldById(form, id)?.required === false);
    if (optional && isPlainNo(trimmed) && acts.every(([, value]) => typeof value === 'string')) {
      return goToFirstUnanswered(
        { ...state, skippedStepIds: [...state.skippedStepIds, step.id], lastErrorKey: null },
        form,
        -1,
        false
      );
    }

    // Nothing could be read from it: say so (the caption asks again), never nothing.
    if (acts.length === 0) return { ...state, lastErrorKey: 'not_understood' };

    return {
      ...state,
      phase: 'performing',
      pendingActs: acts,
      pendingActIndex: 0,
      activeFieldId: acts[0][0],
      writingFieldId: null,
      resumeOffer: false,
      lastErrorKey: null,
    };
  }

  return state;
}

/**
 * The same, behind the check for a secret. A PIN, OTP, password or card code is never written to any
 * box: the state comes back exactly as it was (same question, nothing filled) with the kind line to show.
 */
export function submitGuardedInput(
  state: ChoreographyState,
  form: FormDefinition,
  rawInput: string,
  language: Language,
  guard?: AnswerGuard,
  nowIso?: string
): { state: ChoreographyState; refusal: string | null } {
  const refusal = screenAnswer(rawInput, language, guard);
  if (refusal) return { state, refusal };
  return { state: submitCustomerInput(state, form, rawInput, nowIso), refusal: null };
}

/**
 * Called once the cursor finishes gliding to the current act's field and starts writing.
 */
export function markCurrentActWriting(state: ChoreographyState, form: FormDefinition): ChoreographyState {
  if (state.phase !== 'performing') return state;
  const act = state.pendingActs[state.pendingActIndex];
  if (!act) return state;

  const nextValues = withoutStaleAnswers(state.values, applyActToValues(state.values, act, form), form);
  return {
    ...state,
    writingFieldId: act[0],
    values: nextValues,
    forStaffFieldIds: state.forStaffFieldIds.includes(act[0])
      ? state.forStaffFieldIds.filter((id) => id !== act[0])
      : state.forStaffFieldIds,
    animatedFieldIds: {
      ...state.animatedFieldIds,
      [act[0]]: (state.animatedFieldIds[act[0]] ?? 0) + 1,
    },
  };
}

/**
 * Called when the current act's write animation finishes.
 * Advances to the next act in the step, OR returns from a correction,
 * OR moves to the next step / read-back.
 */
export function completeCurrentAct(state: ChoreographyState, form: FormDefinition): ChoreographyState {
  if (state.phase !== 'performing') return state;

  const nextActIndex = state.pendingActIndex + 1;
  if (nextActIndex < state.pendingActs.length) {
    const nextAct = state.pendingActs[nextActIndex];
    return {
      ...state,
      pendingActIndex: nextActIndex,
      activeFieldId: nextAct[0],
      writingFieldId: null,
    };
  }

  // All acts in this batch are complete!
  if (state.returnTo) {
    const target = state.returnTo;
    if (target.phase === 'readback') {
      const back: ChoreographyState = {
        ...state,
        phase: 'readback',
        pendingActs: [],
        pendingActIndex: 0,
        activeFieldId: null,
        writingFieldId: null,
        correctionFieldId: null,
        returnTo: null,
      };
      // A correction can make a question apply that was never asked (MasterCard changed to Others, an
      // "Any other item?" now answered): ask it first, then the read-back comes back by itself.
      return goToFirstUnanswered(back, form, -1, false, true);
    }

    // A box answered out of order (a tap on another box, then its answer): do not snap back
    // silently. Walk to the first unanswered box and offer to carry on from it. Answering the box
    // that was being asked, or one no step asks, simply goes on.
    const answeredIndex = stepIndexOfField(form, state.correctionFieldId);
    const outOfOrder = answeredIndex !== -1 && answeredIndex !== target.stepIndex;
    const askedStep = form.steps[target.stepIndex];
    const several = askedStep ? writtenBoxes(form, askedStep).length > 1 : false;
    return goToFirstUnanswered(
      state,
      form,
      answeredIndex === target.stepIndex && !several ? target.stepIndex : -1,
      outOfOrder
    );
  }

  // Walk down from the top: boxes already answered (or skipped) are not asked again. A step of
  // several written boxes that is only partly answered is asked again for the box still empty.
  const answered = form.steps[state.stepIndex];
  const several = answered ? writtenBoxes(form, answered).length > 1 : false;
  return goToFirstUnanswered(state, form, several ? -1 : state.stepIndex, false);
}

/**
 * Returns the single live caption line for Assisa.
 * Enforces Bank Privacy Mode: NEVER displays sensitive field values (e.g. BVN) in the caption.
 */
export function getAssisaCaption(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language,
  /** The kiosk's own last line, once confirmed. Without it, today's line. */
  confirmedLine?: string
): string {
  const isPidgin = language === 'pcm';

  if (state.phase === 'confirmed') {
    if (confirmedLine) return confirmedLine;
    return isPidgin
      ? 'Form don confirm and submit safely. Thank you!'
      : 'Your form is confirmed and ready for the bank desk.';
  }

  // A guess waiting for a yes: said once, and written only if they say yes.
  if ((state.phase === 'asking' || state.phase === 'correcting') && state.check) {
    return isPidgin ? `I hear ${state.check.shown}. Na so?` : `I heard ${state.check.shown}. Is that right?`;
  }

  if (state.phase === 'choosing_correction') {
    return isPidgin
      ? 'Tap di field wey you wan change.'
      : 'Tap the field you want to change.';
  }

  if (state.phase === 'readback') {
    // A required box left empty: say which, in plain words, before anything else.
    const missing = missingRequiredLabels(form, state.values, state.forStaffFieldIds);
    if (missing.length > 0) {
      const shown = missing.slice(0, 3).join(', ');
      const more = missing.length > 3 ? ` and ${missing.length - 3} more` : '';
      return isPidgin
        ? `Dis one still empty: ${shown}${more}. Tap di box make you fill am.`
        : `Still empty: ${shown}${more}. Tap a box to fill it in.`;
    }
    if (state.lastErrorKey === 'need_plain_yes') {
      return isPidgin
        ? 'Say plain "Yes" to confirm, or tap Change to fix anything.'
        : 'Say a plain "Yes" to confirm, or tap Change to fix a field.';
    }
    return isPidgin ? 'Everything correct like dis?' : 'Is this correct?';
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    const field = getFieldById(form, state.correctionFieldId);
    // A BVN or a NIN: typed, never said aloud. Each other private box is named by its own name below.
    if (field && isGovIdBox(field)) {
      return state.lastErrorKey === 'not_understood' ? notElevenCaption(field, language) : typeItCaption(field, language);
    }
    // A box tapped before its turn (still empty): ask it with its own question.
    const tappedStep = form.steps[stepIndexOfField(form, state.correctionFieldId)];
    if (field && tappedStep && tappedStep.fieldIds.length === 1 && !isFieldFilled(field, state.values)) {
      return askedAgain(state, language, isPidgin ? tappedStep.promptPidgin : tappedStep.promptEn, tappedStep);
    }
    const label = boxName(field, language);
    return askedAgain(
      state,
      language,
      isPidgin ? `Wetin make I write for ${label}?` : `What should ${label} be?`,
      tappedStep
    );
  }

  // Carrying on after a box was answered out of order: ask once, and offer it as a one-tap yes.
  if (state.phase === 'asking' && state.resumeOffer) {
    const offered = form.steps[state.stepIndex];
    if (offered) {
      const label = getStepLabel(form, offered);
      return isPidgin ? `Make we continue from ${label}?` : `Shall we carry on from ${label}?`;
    }
  }

  if (state.phase === 'performing') {
    const currentAct = state.pendingActs[state.pendingActIndex];
    const field = getFieldById(form, currentAct?.[0] ?? null);
    if (field && privateKind(field)) {
      const name = boxName(field, language);
      return isPidgin ? `I dey enter your ${name} privately…` : `Entering your ${name} privately…`;
    }
    const label = field ? boxName(field, language) : isPidgin ? 'di form' : 'the form';
    return isPidgin ? `I dey fill ${label}…` : `Filling ${label}…`;
  }

  const step = form.steps[state.stepIndex];
  if (!step) return isPidgin ? 'Everything correct like dis?' : 'Is this correct?';

  const open = openBoxOfStep(state, form, step);
  // A BVN or a NIN: typed, never said aloud; and a clear line when what was typed is not 11 digits.
  if (open && isGovIdBox(open)) {
    return state.lastErrorKey === 'not_understood' ? notElevenCaption(open, language) : typeItCaption(open, language);
  }
  // A step of several boxes that is half answered: the box still empty is asked on its own.
  if (open && isPartlyAnswered(state, form, step)) {
    const name = boxName(open, language);
    return askedAgain(state, language, isPidgin ? `Wetin be di ${name}?` : `And the ${name}?`, step);
  }
  return askedAgain(state, language, isPidgin ? step.promptPidgin : step.promptEn, step);
}

/** An answer that was not understood: the same question again, in the step's simpler words when it
 *  has them, with a short kind line first. Nothing was written. */
function askedAgain(state: ChoreographyState, language: Language, question: string, step?: FormStep): string {
  const isPidgin = language === 'pcm';
  // A guess that was wrong: nothing was written, so the question is simply asked again.
  if (state.lastErrorKey === 'which_one' && step?.another) return isPidgin ? step.another.askPcm : step.another.askEn;
  if (state.lastErrorKey === 'guess_rejected') return `${isPidgin ? 'No wahala.' : 'No problem.'} ${question}`;
  if (state.lastErrorKey !== 'not_understood') return question;
  const simpler = isPidgin ? step?.simplerPidgin ?? step?.simplerEn : step?.simplerEn;
  const sorry = isPidgin ? 'I no catch that one.' : 'I didn’t catch that.';
  return `${sorry} ${simpler ?? question}`;
}

/**
 * Returns the single tappable suggestion string for the current state, if applicable.
 */
export function getQuestionSpeechText(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language
): string {
  // A guess waiting for a yes: the whole line, what Assisa heard included, so that a customer who only
  // listens can say yes or no. `speechPlan` decides how much of it her voice may say.
  const prompt = getAssisaCaption(state, form, language);
  if (state.phase !== 'asking' || state.resumeOffer) return prompt;

  const step = form.steps[state.stepIndex];
  if (!step) return prompt;
  // Only the whole question lists the options of a group; a half-answered step is asked box by box.
  if (isPartlyAnswered(state, form, step) || isGovIdBox(openBoxOfStep(state, form, step))) return prompt;

  const optionGroups = new Set(
    step.fieldIds
      .map((fieldId) => getFieldById(form, fieldId))
      .filter((field): field is FormField => field?.type === 'tick' && Boolean(field.tickGroup))
      .map((field) => field.tickGroup as string)
  );
  if (!optionGroups.size) return prompt;

  const options = form.fields
    .filter((field) => field.type === 'tick' && field.tickGroup && optionGroups.has(field.tickGroup))
    .map((field) => {
      if (language === 'pcm' && field.labelPidgin?.includes('—')) {
        return field.labelPidgin.split('—').slice(1).join('—').trim();
      }
      return field.tickOptionLabel ?? field.label;
    });
  if (!options.length) return prompt;

  const optionsText = language === 'pcm'
    ? `The options na ${options.join(', ')}.`
    : `The options are ${options.join(', ')}.`;
  return `${prompt} ${optionsText}`;
}

export function getCurrentSuggestion(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language
): string | null {
  // A guess waiting for a yes: the yes is one tap.
  if ((state.phase === 'asking' || state.phase === 'correcting') && state.check) {
    return language === 'pcm' ? 'Yes o' : 'Yes';
  }

  if (state.phase === 'asking') {
    const step = form.steps[state.stepIndex];
    if (!step) return null;
    // The offer to carry on is one tap: a plain yes.
    if (state.resumeOffer) return language === 'pcm' ? 'Yes o' : 'Yes';
    // A half-answered step is asking for one box on its own: the step's sample belongs to the whole.
    if (isPartlyAnswered(state, form, step)) return null;
    // A question with no suggestion (the visitor's own words) has no one-tap line at all.
    return (language === 'pcm' ? step.suggestionPidgin : step.suggestionEn) || null;
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    // The sample belongs to the question of the box being answered, and to nothing else (a box's
    // own placeholder is its question's words, never an answer).
    const tappedStep = form.steps[stepIndexOfField(form, state.correctionFieldId)];
    if (tappedStep && tappedStep.fieldIds.length === 1 && tappedStep.fieldIds[0] === state.correctionFieldId) {
      return (language === 'pcm' ? tappedStep.suggestionPidgin : tappedStep.suggestionEn) || null;
    }
    return null;
  }

  return null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Dates as a person says them: "05/06/1990" (day first, as the form writes them) as "5 June 1990". */
const datesInWords = (text: string) =>
  text.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (date, day, month, year) => (MONTHS[Number(month) - 1] ? `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}` : date));

/** A run of digits long enough to be a phone, account, card or ID number, whatever is put between them
 *  (spaces, commas, slashes, dashes). A date is not one. */
const holdsLongNumber = (value: string) =>
  /\d{7,}/.test(value.replace(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g, ' date ').replace(/[^\p{L}\d]/gu, ''));

const isDateOrAmount = (field: FormField): boolean =>
  (field.type === 'cells' && (field.cellFormat === 'date' || field.cellFormat === 'amount')) || field.kind === 'date' || field.kind === 'amount';

/** A box whose answer is never sent to a voice service: a BVN, NIN, phone or account number (by what the box is,
 *  also when the form does not mark it private, and however few digits are in it), anything else the form marks
 *  private, and any other answer with a long number in it. An email and an address are said. */
function neverSentToVoice(field: FormField, value: string): boolean {
  if (field.type === 'tick') return false;
  const kind = privateKind(field);
  if (kind !== null && kind !== 'email' && kind !== 'address') return true;
  const looksLike = field.cellFormat === 'phone' || field.cellFormat === 'bvn' ? 'phone' : privateKind({ ...field, sensitive: true });
  // "Account name" and "Account type" hold words, and are said.
  if (looksLike !== 'email' && looksLike !== 'address' && looksLike !== 'other' && /\d/.test(value)) return true;
  return !isDateOrAmount(field) && holdsLongNumber(value);
}

/**
 * The words of "Read it to me", for her voice (a service outside the device). A BVN, NIN, phone or account
 * number is never in them: the customer's own are said from her recordings on the device (`saidElsewhere`),
 * and any other is on the screen to check.
 */
export function buildReadbackText(
  form: FormDefinition,
  values: FormValues,
  language: Language,
  /** Boxes said from her recordings instead: left out here, so nothing is said twice. */
  saidElsewhere: ReadonlySet<string> = new Set()
): string {
  const isPidgin = language === 'pcm';
  const parts: string[] = [];
  let lastGroup: string | undefined;

  for (const field of form.fields) {
    if (saidElsewhere.has(field.id)) continue;
    const val = values[field.id];
    if (val === undefined || val === '' || val === false) continue;

    if (field.type === 'tick') {
      if (val !== true) continue;
      // "Debit card: Yes.", not a bare "Yes."; the question's name once, before its first answer.
      const option = field.tickOptionLabel ?? field.label;
      const group = field.groupLabel && field.groupLabel !== option && field.groupLabel !== lastGroup ? `${field.groupLabel}: ` : '';
      lastGroup = field.groupLabel;
      parts.push(`${group}${option}.`);
      continue;
    }

    const text = String(val);
    if (neverSentToVoice(field, text)) {
      const name = boxName(field, language);
      parts.push(isPidgin ? `Abeg check the ${name} for the screen.` : `Please check the ${name} on the screen.`);
      continue;
    }

    if (field.type === 'cells' && field.cellFormat === 'date') {
      parts.push(`${field.label}: ${datesInWords(text.length === 8 ? `${text.slice(0, 2)}/${text.slice(2, 4)}/${text.slice(4)}` : text)}.`);
      continue;
    }

    if (field.type === 'cells' && field.cellFormat === 'amount') {
      parts.push(`${field.label}: ${Number(text).toLocaleString()} Naira.`);
      continue;
    }

    if (field.type === 'signature') {
      parts.push(`Signed by ${text}.`);
      continue;
    }

    parts.push(`${field.label}: ${datesInWords(text)}.`);
  }

  if (parts.length === 0) {
    if (saidElsewhere.size) return '';
    return isPidgin
      ? 'Di form still empty. Just talk or tap to start.'
      : 'The form is ready. Just talk or tap an answer to begin.';
  }

  return parts.join(' ');
}

/**
 * What her voice says for the line on the screen (`shown`). Every line is the form's own wording but one: a
 * guess ("I heard 12 Allen Avenue. Is that right?"), which holds the customer's answer. It is said in full,
 * except when the answer may not be sent to a voice service: a BVN, NIN, phone or account number, or any
 * answer at all with `fixedLinesOnly` (Bank Privacy Mode). Then a fixed line asks them to look at it.
 */
export function speechPlan(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language,
  fixedLinesOnly = false
): { text: string; shown: string } {
  const shown = getQuestionSpeechText(state, form, language);
  const check = state.phase === 'asking' || state.phase === 'correcting' ? state.check : null;
  if (!check) return { text: shown, shown };
  const guessed = check.acts.map(([id, value]) => ({ field: getFieldById(form, id), value: String(value) }));
  const mayNotBeSent =
    fixedLinesOnly ||
    guessed.some(({ field, value }) => field !== undefined && neverSentToVoice(field, value)) ||
    (holdsLongNumber(check.shown) && !(guessed.length > 0 && guessed.every(({ field }) => field !== undefined && isDateOrAmount(field))));
  return { text: mayNotBeSent ? formLine('isThatRight', language) : datesInWords(shown), shown };
}

/**
 * The box the typing box is for right now: the open box of the question on screen (also at the offer
 * to carry on), the box being corrected, and - while Assisa writes - the box of the question that will
 * be on the screen when she has finished. So a BVN or NIN typed ahead is masked from the first digit,
 * never typed into a plain box and then masked.
 */
export function inputBoxOf(state: ChoreographyState, form: FormDefinition): FormField | null {
  if (state.phase === 'correcting') return getFieldById(form, state.correctionFieldId) ?? null;
  if (state.phase === 'asking') {
    const step = form.steps[state.stepIndex];
    return step ? openBoxOfStep(state, form, step) ?? null : null;
  }
  if (state.phase !== 'performing') return null;
  // What the form will hold when the writing is done, and where she goes next.
  let values = state.values;
  for (const act of state.pendingActs.slice(state.pendingActIndex)) values = applyActToValues(values, act, form);
  const done = completeCurrentAct(
    { ...state, values, pendingActIndex: Math.max(state.pendingActs.length - 1, 0) },
    form
  );
  return done.phase === 'asking' || done.phase === 'correcting' ? inputBoxOf(done, form) : null;
}
