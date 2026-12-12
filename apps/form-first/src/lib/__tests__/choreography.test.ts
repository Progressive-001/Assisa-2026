import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION, resolveFieldGeometry } from '../../data/bankForm';
import {
  beginFieldCorrection,
  buildActTimeline,
  buildReadbackText,
  completeCurrentAct,
  createInitialChoreographyState,
  enterChoosingCorrection,
  getAssisaCaption,
  getQuestionSpeechText,
  isPlainYes,
  markCurrentActWriting,
  submitCustomerInput,
  toggleTickFieldDirectly,
} from '../choreography';
import { ChoreographyState, FormField } from '../../types/form';

function runAllPendingActs(state: ChoreographyState): ChoreographyState {
  let curr = state;
  let guard = 0;
  while (curr.phase === 'performing' && guard < 50) {
    curr = markCurrentActWriting(curr, BANK_FORM_DEFINITION);
    curr = completeCurrentAct(curr, BANK_FORM_DEFINITION);
    guard += 1;
  }
  return curr;
}

describe('Assisa form-first choreography engine', () => {
  it('speaks the available choices after a question when the current step has options', () => {
    const initial = createInitialChoreographyState(BANK_FORM_DEFINITION);
    const accountQuestion = getQuestionSpeechText(initial, BANK_FORM_DEFINITION, 'en');
    expect(accountQuestion).toContain('Which account would you like to open today?');
    expect(accountQuestion).toContain('The options are Savings Account, Current Account, Domiciliary (USD), Youth / Student.');

    const titleQuestion = getQuestionSpeechText(
      { ...initial, stepIndex: 1 },
      BANK_FORM_DEFINITION,
      'en'
    );
    expect(titleQuestion).toContain('The options are Mr, Mrs, Ms, Dr, Chief.');

    const idQuestion = getQuestionSpeechText(
      { ...initial, stepIndex: 4 },
      BANK_FORM_DEFINITION,
      'pcm'
    );
    expect(idQuestion).toContain('The options na NIN, Passport, Driver\'s Licence, Voter\'s Card.');

    const servicesQuestion = getQuestionSpeechText(
      { ...initial, stepIndex: 14 },
      BANK_FORM_DEFINITION,
      'en'
    );
    expect(servicesQuestion).toContain('Cheque Book');
    expect(servicesQuestion).toContain('USSD Banking (*822#)');

    const phoneQuestion = getQuestionSpeechText(
      { ...initial, stepIndex: 6 },
      BANK_FORM_DEFINITION,
      'en'
    );
    expect(phoneQuestion).toBe('What is your mobile phone number?');
  });

  it('orders multi-field step acts sequentially (Title -> Surname -> First Name -> Other Names) with deterministic timing', () => {
    const initial = createInitialChoreographyState(BANK_FORM_DEFINITION);
    // Complete step 0 (account type)
    let state = submitCustomerInput(initial, BANK_FORM_DEFINITION, 'Savings account');
    state = runAllPendingActs(state);
    expect(state.stepIndex).toBe(1);
    expect(state.activeFieldId).toBe('title_mrs');

    // Submit step 1 (full name)
    state = submitCustomerInput(state, BANK_FORM_DEFINITION, 'Mrs Adaeze Chidinma Okafor');
    expect(state.phase).toBe('performing');
    expect(state.pendingActs).toEqual([
      ['title_mrs', true],
      ['surname', 'Okafor'],
      ['first_name', 'Adaeze'],
      ['other_names', 'Chidinma'],
    ]);

    const fieldsMap = new Map<string, FormField>(
      BANK_FORM_DEFINITION.fields.map((f) => [f.id, f])
    );
    const timeline = buildActTimeline(state.pendingActs, fieldsMap, false);
    expect(timeline.map((t) => t.act[0])).toEqual([
      'title_mrs',
      'surname',
      'first_name',
      'other_names',
    ]);
    // Strictly monotonic non-overlapping move & write windows
    for (let i = 0; i < timeline.length; i++) {
      expect(timeline[i].moveEndMs).toBeGreaterThan(timeline[i].moveStartMs);
      expect(timeline[i].writeEndMs).toBeGreaterThan(timeline[i].writeStartMs);
      if (i > 0) {
        expect(timeline[i].moveStartMs).toBeGreaterThan(timeline[i - 1].writeEndMs);
      }
    }

    // Reduced motion collapses move and write intervals to 0ms while preserving exact order
    const reducedTimeline = buildActTimeline(state.pendingActs, fieldsMap, true);
    expect(reducedTimeline.map((t) => t.act[0])).toEqual([
      'title_mrs',
      'surname',
      'first_name',
      'other_names',
    ]);
    expect(reducedTimeline.every((t) => t.moveEndMs === 0 && t.writeEndMs === 0)).toBe(true);

    // Step through each act and confirm activeFieldId visits each field in order
    expect(state.activeFieldId).toBe('title_mrs');
    state = markCurrentActWriting(state, BANK_FORM_DEFINITION);
    state = completeCurrentAct(state, BANK_FORM_DEFINITION);
    expect(state.activeFieldId).toBe('surname');

    state = markCurrentActWriting(state, BANK_FORM_DEFINITION);
    state = completeCurrentAct(state, BANK_FORM_DEFINITION);
    expect(state.activeFieldId).toBe('first_name');

    state = markCurrentActWriting(state, BANK_FORM_DEFINITION);
    state = completeCurrentAct(state, BANK_FORM_DEFINITION);
    expect(state.activeFieldId).toBe('other_names');

    state = markCurrentActWriting(state, BANK_FORM_DEFINITION);
    state = completeCurrentAct(state, BANK_FORM_DEFINITION);

    expect(state.phase).toBe('asking');
    expect(state.stepIndex).toBe(2);
    expect(state.values.title_mrs).toBe(true);
    expect(state.values.surname).toBe('Okafor');
    expect(state.values.first_name).toBe('Adaeze');
    expect(state.values.other_names).toBe('Chidinma');
  });

  it('asks for phone, email, street address, city, and state separately and writes only one at a time', () => {
    const contactFieldIds = ['phone', 'email', 'address', 'city', 'state'];
    const contactSteps = BANK_FORM_DEFINITION.steps.filter((step) =>
      contactFieldIds.includes(step.primaryFieldId)
    );

    expect(contactSteps.map((step) => step.primaryFieldId)).toEqual(contactFieldIds);
    expect(contactSteps.every((step) => step.fieldIds.length === 1)).toBe(true);
    expect(contactSteps.every((step) => !step.suggestionEn.includes(','))).toBe(true);

    let state = createInitialChoreographyState(BANK_FORM_DEFINITION);
    const firstContactStep = BANK_FORM_DEFINITION.steps.indexOf(contactSteps[0]);
    for (let i = 0; i < firstContactStep; i++) {
      state = runAllPendingActs(
        submitCustomerInput(state, BANK_FORM_DEFINITION, BANK_FORM_DEFINITION.steps[i].suggestionEn)
      );
    }

    for (let i = 0; i < contactSteps.length; i++) {
      const step = contactSteps[i];
      expect(state.stepIndex).toBe(firstContactStep + i);
      expect(state.activeFieldId).toBe(step.primaryFieldId);
      state = submitCustomerInput(state, BANK_FORM_DEFINITION, step.suggestionEn);
      expect(state.pendingActs.map(([fieldId]) => fieldId)).toEqual([step.primaryFieldId]);
      state = runAllPendingActs(state);
    }

    expect(state.stepIndex).toBe(firstContactStep + contactSteps.length);
    expect(state.activeFieldId).toBe('occupation');
  });

  it('supports mid-flow correction on a filled field and returns to the exact step where customer was', () => {
    let state = createInitialChoreographyState(BANK_FORM_DEFINITION);

    // Fill step 0 and step 1 so we land on step 2 (DOB)
    state = runAllPendingActs(submitCustomerInput(state, BANK_FORM_DEFINITION, 'Savings'));
    state = runAllPendingActs(
      submitCustomerInput(state, BANK_FORM_DEFINITION, 'Mrs Adaeze Chidinma Okafor')
    );
    expect(state.phase).toBe('asking');
    expect(state.stepIndex).toBe(2);
    expect(state.activeFieldId).toBe('dob');

    // Customer taps Surname to correct it
    state = beginFieldCorrection(state, BANK_FORM_DEFINITION, 'surname');
    expect(state.phase).toBe('correcting');
    expect(state.activeFieldId).toBe('surname');
    expect(state.returnTo).toEqual({ phase: 'asking', stepIndex: 2 });

    // Customer provides corrected surname
    state = submitCustomerInput(state, BANK_FORM_DEFINITION, 'Nwosu');
    expect(state.correctedFieldIds).toContain('surname');
    state = runAllPendingActs(state);

    // Value updated AND flow returned directly to step 2 (DOB)
    expect(state.values.surname).toBe('Nwosu');
    expect(state.phase).toBe('asking');
    expect(state.stepIndex).toBe(2);
    expect(state.activeFieldId).toBe('dob');
    expect(state.returnTo).toBeNull();
  });

  it('toggles tick boxes directly on tap with no cursor move or phase interruption', () => {
    let state = createInitialChoreographyState(BANK_FORM_DEFINITION);
    state = runAllPendingActs(submitCustomerInput(state, BANK_FORM_DEFINITION, 'Savings'));
    expect(state.values.acct_savings).toBe(true);
    expect(state.phase).toBe('asking');
    expect(state.stepIndex).toBe(1);
    const prevActiveField = state.activeFieldId;

    // Directly tap Current Account tick box (single-choice group)
    state = toggleTickFieldDirectly(state, BANK_FORM_DEFINITION, 'acct_current');
    expect(state.values.acct_current).toBe(true);
    expect(state.values.acct_savings).toBe(false);
    expect(state.phase).toBe('asking');
    expect(state.activeFieldId).toBe(prevActiveField);
    expect(state.correctedFieldIds).toContain('acct_current');
  });

  it('resumes read-back after Change -> tap field -> correction, and only plain Yes confirms', () => {
    let state = createInitialChoreographyState(BANK_FORM_DEFINITION);
    for (const step of BANK_FORM_DEFINITION.steps) {
      state = submitCustomerInput(state, BANK_FORM_DEFINITION, step.suggestionEn);
      state = runAllPendingActs(state);
    }

    expect(state.phase).toBe('readback');
    expect(state.values.opening_deposit).toBe('50000');
    expect(getAssisaCaption(state, BANK_FORM_DEFINITION, 'en')).toBe('Is this correct?');

    // Qualified "yes" must NOT confirm
    expect(isPlainYes('yes but change my phone')).toBe(false);
    expect(isPlainYes('maybe')).toBe(false);
    expect(isPlainYes('Yes')).toBe(true);
    expect(isPlainYes('na so')).toBe(true);

    const rejected = submitCustomerInput(state, BANK_FORM_DEFINITION, 'yes but change my city');
    expect(rejected.phase).toBe('readback');
    expect(rejected.lastErrorKey).toBe('need_plain_yes');

    // Customer taps Change -> prompts "Tap the field you want to change."
    state = enterChoosingCorrection(state);
    expect(state.phase).toBe('choosing_correction');
    expect(getAssisaCaption(state, BANK_FORM_DEFINITION, 'en')).toBe(
      'Tap the field you want to change.'
    );

    // Customer taps city and updates it -> resumes read-back
    state = beginFieldCorrection(state, BANK_FORM_DEFINITION, 'city');
    expect(state.phase).toBe('correcting');
    expect(state.returnTo).toEqual({ phase: 'readback' });

    state = submitCustomerInput(state, BANK_FORM_DEFINITION, 'Ikeja');
    state = runAllPendingActs(state);

    expect(state.values.city).toBe('Ikeja');
    expect(state.phase).toBe('readback');
    expect(state.correctedFieldIds).toContain('city');

    // Plain "Yes" now confirms!
    const confirmed = submitCustomerInput(
      state,
      BANK_FORM_DEFINITION,
      'Yes',
      '2026-11-30T12:00:00.000Z'
    );
    expect(confirmed.phase).toBe('confirmed');
    expect(confirmed.confirmedAt).toBe('2026-11-30T12:00:00.000Z');

  });

  it('enforces Bank Privacy Mode: BVN is never spoken in read-back or shown in caption', () => {
    let state = createInitialChoreographyState(BANK_FORM_DEFINITION);
    // Advance through BVN step (step 3)
    for (let i = 0; i <= 3; i++) {
      const step = BANK_FORM_DEFINITION.steps[i];
      state = submitCustomerInput(state, BANK_FORM_DEFINITION, step.suggestionEn);
      if (i === 3) {
        const performingCaption = getAssisaCaption(state, BANK_FORM_DEFINITION, 'en');
        expect(performingCaption).not.toContain('22481905317');
      }
      state = runAllPendingActs(state);
    }

    expect(state.values.bvn).toBe('22481905317');

    // Speech read-back must NEVER include the BVN digits
    const spokenEn = buildReadbackText(BANK_FORM_DEFINITION, state.values, 'en');
    const spokenPcm = buildReadbackText(BANK_FORM_DEFINITION, state.values, 'pcm');
    expect(spokenEn).not.toContain('22481905317');
    expect(spokenPcm).not.toContain('22481905317');
    // Not even its last four: those are said from her recordings, on the device.
    expect(spokenEn).toContain('Please check the BVN on the screen.');
    expect(spokenPcm).toContain('Abeg check the BVN for the screen.');
    expect(spokenEn + spokenPcm).not.toContain('5317');

    // Correcting BVN must NEVER echo BVN digits in caption
    const correctingBvn = beginFieldCorrection(state, BANK_FORM_DEFINITION, 'bvn');
    const corrCaption = getAssisaCaption(correctingBvn, BANK_FORM_DEFINITION, 'en');
    expect(corrCaption).not.toContain('22481905317');
  });

  it('resolves every bank form field to a valid rectangle and cursor tip point', () => {
    for (const field of BANK_FORM_DEFINITION.fields) {
      const geom = resolveFieldGeometry(field);
      expect(geom.rect.w).toBeGreaterThan(0);
      expect(geom.rect.h).toBeGreaterThan(0);
      expect(geom.tip.x).toBeGreaterThanOrEqual(geom.rect.x);
      expect(geom.tip.x).toBeLessThanOrEqual(geom.rect.x + geom.rect.w);
      expect(geom.tip.y).toBeGreaterThanOrEqual(geom.rect.y);
      expect(geom.tip.y).toBeLessThanOrEqual(geom.rect.y + geom.rect.h);
    }
  });
});
