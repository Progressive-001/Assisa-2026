import { parseSingleFieldCorrection } from '../data/bankForm';
import { screenAnswer, type AnswerGuard } from './secrets';
import type {
  Act,
  ChoreographyState,
  FormDefinition,
  FormField,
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

/** A step is answered once any of its boxes holds the customer's answer, or they chose to skip it. */
export function isStepAnswered(state: ChoreographyState, form: FormDefinition, step: FormStep): boolean {
  if (state.skippedStepIds.includes(step.id)) return true;
  return step.fieldIds.some((id) => {
    const field = getFieldById(form, id);
    return field ? isFieldFilled(field, state.values) : false;
  });
}

/**
 * The first step, from the top of the form, that is still unanswered; -1 when nothing is left.
 * `countAsAnswered` is a step that was just answered, whatever its boxes now hold.
 */
export function firstUnansweredStepIndex(
  state: ChoreographyState,
  form: FormDefinition,
  countAsAnswered = -1
): number {
  return form.steps.findIndex((step, i) => i !== countAsAnswered && !isStepAnswered(state, form, step));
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
export function missingRequiredLabels(form: FormDefinition, values: FormValues): string[] {
  const seen = new Set<string>();
  const missing: string[] = [];
  for (const field of form.fields) {
    if (field.required !== true) continue;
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

    const moveMs = reducedMotion ? 0 : CURSOR_MOVE_MS;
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

  const alreadyHadAnswerInGroup =
    field.tickGroup != null
      ? form.fields.some(
          (f) => f.tickGroup === field.tickGroup && Boolean(state.values[f.id])
        )
      : state.values[fieldId] !== undefined;

  const correctedFieldIds =
    alreadyHadAnswerInGroup && !state.correctedFieldIds.includes(fieldId)
      ? [...state.correctedFieldIds, fieldId]
      : state.correctedFieldIds;

  const toggled: ChoreographyState = {
    ...state,
    values: nextValues,
    animatedFieldIds: {
      ...state.animatedFieldIds,
      [fieldId]: (state.animatedFieldIds[fieldId] ?? 0) + 1,
    },
    correctedFieldIds,
    // If customer tapped "Change" and directly toggled a tick box, return smoothly to readback
    phase: state.phase === 'choosing_correction' ? 'readback' : state.phase,
    lastErrorKey: null,
  };
  return state.phase === 'asking' ? moveOnAfterTick(toggled, form, fieldId) : toggled;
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
function goToFirstUnanswered(
  state: ChoreographyState,
  form: FormDefinition,
  countAsAnswered: number,
  offer: boolean
): ChoreographyState {
  const next = firstUnansweredStepIndex(state, form, countAsAnswered);
  const step = form.steps[next];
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
    activeFieldId: step.primaryFieldId,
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
  fieldId: string
): ChoreographyState {
  const field = getFieldById(form, fieldId);
  if (!field) return state;

  // Tick boxes ALWAYS toggle directly with no cursor
  if (field.type === 'tick') {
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
  if (form && missingRequiredLabels(form, state.values).length > 0) {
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

    const act = parseSingleFieldCorrection(field, trimmed);
    const correctedFieldIds = state.correctedFieldIds.includes(field.id)
      ? state.correctedFieldIds
      : [...state.correctedFieldIds, field.id];

    return {
      ...state,
      phase: 'performing',
      pendingActs: [act],
      pendingActIndex: 0,
      activeFieldId: act[0],
      writingFieldId: null,
      correctedFieldIds,
      lastErrorKey: null,
    };
  }

  if (state.phase === 'asking') {
    const step = form.steps[state.stepIndex];
    if (!step) return state;

    // Assisa offered to carry on from here: a plain yes just takes the offer up.
    if (state.resumeOffer && isPlainYes(trimmed)) {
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

    const acts = step.parseAnswer(trimmed, state.values).filter(([id]) => Boolean(getFieldById(form, id)));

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

    if (acts.length === 0) return state;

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

  const nextValues = applyActToValues(state.values, act, form);
  return {
    ...state,
    writingFieldId: act[0],
    values: nextValues,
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
      return {
        ...state,
        phase: 'readback',
        pendingActs: [],
        pendingActIndex: 0,
        activeFieldId: null,
        writingFieldId: null,
        correctionFieldId: null,
        returnTo: null,
      };
    }

    // A box answered out of order (a tap on another box, then its answer): do not snap back
    // silently. Walk to the first unanswered box and offer to carry on from it. Answering the box
    // that was being asked, or one no step asks, simply goes on.
    const answeredIndex = stepIndexOfField(form, state.correctionFieldId);
    const outOfOrder = answeredIndex !== -1 && answeredIndex !== target.stepIndex;
    return goToFirstUnanswered(state, form, answeredIndex === target.stepIndex ? target.stepIndex : -1, outOfOrder);
  }

  // Walk down from the top: boxes already answered (or skipped) are not asked again.
  return goToFirstUnanswered(state, form, state.stepIndex, false);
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
    const missing = missingRequiredLabels(form, state.values);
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
    if (field?.sensitive) {
      return isPidgin
        ? 'Put di right 11-digit BVN. I no go call am loud.'
        : "Enter the right 11-digit BVN. I won't read it aloud.";
    }
    // A box tapped before its turn (still empty): ask it with its own question.
    const tappedStep = form.steps[stepIndexOfField(form, state.correctionFieldId)];
    if (field && tappedStep && tappedStep.fieldIds.length === 1 && !isFieldFilled(field, state.values)) {
      return askedAgain(state, language, isPidgin ? tappedStep.promptPidgin : tappedStep.promptEn, tappedStep);
    }
    const label = (isPidgin ? field?.labelPidgin : field?.label) ?? 'this field';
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
    if (field?.sensitive) {
      return isPidgin
        ? 'I dey enter your BVN privately…'
        : 'Entering your BVN privately…';
    }
    const label = (isPidgin ? field?.labelPidgin : field?.label) ?? 'the form';
    return isPidgin ? `I dey fill ${label}…` : `Filling ${label}…`;
  }

  const step = form.steps[state.stepIndex];
  if (!step) return isPidgin ? 'Everything correct like dis?' : 'Is this correct?';
  return askedAgain(state, language, isPidgin ? step.promptPidgin : step.promptEn, step);
}

/** An answer that was not understood: the same question again, in the step's simpler words when it
 *  has them, with a short kind line first. Nothing was written. */
function askedAgain(state: ChoreographyState, language: Language, question: string, step?: FormStep): string {
  if (state.lastErrorKey !== 'not_understood') return question;
  const isPidgin = language === 'pcm';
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
  const prompt = getAssisaCaption(state, form, language);
  if (state.phase !== 'asking' || state.resumeOffer) return prompt;

  const step = form.steps[state.stepIndex];
  if (!step) return prompt;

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
    return language === 'pcm' ? step.suggestionPidgin : step.suggestionEn;
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    const field = getFieldById(form, state.correctionFieldId);
    // A box tapped before its turn is suggested the same way its own question is.
    const tappedStep = form.steps[stepIndexOfField(form, state.correctionFieldId)];
    if (field && tappedStep && tappedStep.fieldIds.length === 1 && !isFieldFilled(field, state.values)) {
      return language === 'pcm' ? tappedStep.suggestionPidgin : tappedStep.suggestionEn;
    }
    return field?.placeholderSuggestion ?? null;
  }

  return null;
}

/**
 * Builds the spoken summary for "Read it to me" while strictly respecting
 * Bank Privacy Mode: NEVER reads sensitive fields (BVN) aloud.
 */
export function buildPrivacySafeReadbackText(
  form: FormDefinition,
  values: FormValues,
  language: Language
): string {
  const isPidgin = language === 'pcm';
  const parts: string[] = [];

  for (const field of form.fields) {
    const val = values[field.id];
    if (val === undefined || val === '' || val === false) continue;

    if (field.sensitive) {
      parts.push(
        isPidgin
          ? 'Your BVN don enter privately for di form.'
          : 'Your Bank Verification Number is filled in privately.'
      );
      continue;
    }

    if (field.type === 'tick' && val === true) {
      parts.push(`${field.tickOptionLabel ?? field.label}.`);
      continue;
    }

    if (field.type === 'cells' && field.cellFormat === 'date') {
      const d = String(val);
      const formatted = d.length === 8 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d;
      parts.push(`${field.label}: ${formatted}.`);
      continue;
    }

    if (field.type === 'cells' && field.cellFormat === 'amount') {
      parts.push(`${field.label}: ${Number(val).toLocaleString()} Naira.`);
      continue;
    }

    if (field.type === 'signature') {
      parts.push(isPidgin ? `Signed by ${val}.` : `Signed by ${val}.`);
      continue;
    }

    parts.push(`${field.label}: ${val}.`);
  }

  if (parts.length === 0) {
    return isPidgin
      ? 'Di form still empty. Just talk or tap to start.'
      : 'The form is ready. Just talk or tap an answer to begin.';
  }

  return parts.join(' ');
}
