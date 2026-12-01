import { parseSingleFieldCorrection } from '../data/bankForm';
import type {
  Act,
  ChoreographyState,
  FormDefinition,
  FormField,
  FormValues,
  Language,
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

  return {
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
  nowIso: string = new Date().toISOString()
): ChoreographyState {
  if (state.phase !== 'readback') return state;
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
      return confirmReadback(state, nowIso);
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

    const acts = step.parseAnswer(trimmed, state.values).filter(([id]) => Boolean(getFieldById(form, id)));
    if (acts.length === 0) return state;

    return {
      ...state,
      phase: 'performing',
      pendingActs: acts,
      pendingActIndex: 0,
      activeFieldId: acts[0][0],
      writingFieldId: null,
      lastErrorKey: null,
    };
  }

  return state;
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

    const resumeStep = form.steps[target.stepIndex];
    return {
      ...state,
      phase: resumeStep ? 'asking' : 'readback',
      stepIndex: target.stepIndex,
      pendingActs: [],
      pendingActIndex: 0,
      activeFieldId: resumeStep?.primaryFieldId ?? null,
      writingFieldId: null,
      correctionFieldId: null,
      returnTo: null,
    };
  }

  const nextStepIndex = state.stepIndex + 1;
  const nextStep = form.steps[nextStepIndex];

  if (!nextStep) {
    return {
      ...state,
      phase: 'readback',
      stepIndex: form.steps.length,
      pendingActs: [],
      pendingActIndex: 0,
      activeFieldId: null,
      writingFieldId: null,
    };
  }

  return {
    ...state,
    phase: 'asking',
    stepIndex: nextStepIndex,
    pendingActs: [],
    pendingActIndex: 0,
    activeFieldId: nextStep.primaryFieldId,
    writingFieldId: null,
  };
}

/**
 * Returns the single live caption line for Assisa.
 * Enforces Bank Privacy Mode: NEVER displays sensitive field values (e.g. BVN) in the caption.
 */
export function getAssisaCaption(
  state: ChoreographyState,
  form: FormDefinition,
  language: Language
): string {
  const isPidgin = language === 'pcm';

  if (state.phase === 'confirmed') {
    return isPidgin
      ? 'Form don confirm and submit safely. Thank you!'
      : 'Your form is confirmed and ready for the bank desk.';
  }

  if (state.phase === 'choosing_correction') {
    return isPidgin
      ? 'Tap di field wey you wan change.'
      : 'Tap the field you want to change.';
  }

  if (state.phase === 'readback') {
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
    const label = (isPidgin ? field?.labelPidgin : field?.label) ?? 'this field';
    return isPidgin
      ? `Wetin make I write for ${label}?`
      : `What should ${label} be?`;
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
  return isPidgin ? step.promptPidgin : step.promptEn;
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
  if (state.phase !== 'asking') return prompt;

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
  if (state.phase === 'asking') {
    const step = form.steps[state.stepIndex];
    if (!step) return null;
    return language === 'pcm' ? step.suggestionPidgin : step.suggestionEn;
  }

  if (state.phase === 'correcting' && state.correctionFieldId) {
    const field = getFieldById(form, state.correctionFieldId);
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
