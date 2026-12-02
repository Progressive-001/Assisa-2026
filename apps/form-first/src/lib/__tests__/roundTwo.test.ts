// The second round of fixes, one test for each: the drawn bank form's "Other names", agreeing to carry
// on, a second tick in a "tick all that apply" group, and the literal words a reader used.
import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import {
  completeCurrentAct,
  createInitialChoreographyState,
  getAssisaCaption,
  isOfferYes,
  markCurrentActWriting,
  submitCustomerInput,
  toggleTickFieldDirectly,
} from '../choreography';
import { fromHandedForm } from '../handedForm';
import { applyResolved, readLocally, resolveAnswer } from '../understanding';
import { practiceForm, practiceReader, stepIndex } from './practiceForm';
import type { AnswerUnderstander, ChoreographyState, FormDefinition } from '../../types/form';

function settle(state: ChoreographyState, form: FormDefinition): ChoreographyState {
  let current = state;
  for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) {
    current = completeCurrentAct(markCurrentActWriting(current, form), form);
  }
  return current;
}

describe('the drawn bank form: other names are optional, and a half-answered step is written in its open box only', () => {
  const form = BANK_FORM_DEFINITION;
  const nameStep = form.steps.findIndex((s) => s.id === 'step_full_name');
  const start = (): ChoreographyState => ({
    ...createInitialChoreographyState(form),
    stepIndex: nameStep,
    activeFieldId: form.steps[nameStep].primaryFieldId,
    skippedStepIds: form.steps.slice(0, nameStep).map((s) => s.id),
  });

  it('"Adaeze Okafor" fills surname and first name and goes on: other names are not asked', () => {
    const done = settle(submitCustomerInput(start(), form, 'Adaeze Okafor'), form);
    expect(done.values.surname).toBe('Okafor');
    expect(done.values.first_name).toBe('Adaeze');
    expect(done.values.other_names).toBeUndefined();
    expect(form.steps[done.stepIndex].id).toBe('step_dob');
    expect(getAssisaCaption(done, form, 'en')).not.toMatch(/other names/i);
  });

  it('three names fill the other names too', () => {
    const done = settle(submitCustomerInput(start(), form, 'Mrs Adaeze Chidinma Okafor'), form);
    expect(done.values).toMatchObject({ title_mrs: true, surname: 'Okafor', first_name: 'Adaeze', other_names: 'Chidinma' });
  });

  it('the other names box is the only one the form does not need', () => {
    expect(form.fields.find((f) => f.id === 'other_names')?.required).toBe(false);
    expect(form.fields.find((f) => f.id === 'surname')?.required).not.toBe(false);
  });

  it('a reply to a half-answered step goes to the box still open, never over the boxes filled', () => {
    const text = (id: string, label: string, y: number) => ({ id, type: 'text', page: 0, x: 0, y, w: 100, h: 20, section: 0, label, required: true, kind: 'name' });
    const wire = {
      id: 'names', title: 'Names', subtitle: 'Synthetic', formCode: 'N', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
      fields: [text('surname', 'Surname', 0), text('first', 'First name', 30)],
      steps: [{ id: 'name-step', section: 0, label: 'Name', promptEn: 'Your name?', promptPidgin: 'Your name?', suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: ['surname', 'first'], primaryFieldId: 'surname', answer: { kind: 'text' } }],
    };
    const names = fromHandedForm(wire)!;
    const half: ChoreographyState = { ...createInitialChoreographyState(names), values: { surname: 'Okafor' } };
    const done = settle(submitCustomerInput(half, names, 'Adaeze'), names);
    expect(done.values).toEqual({ surname: 'Okafor', first: 'Adaeze' });
  });
});

describe('agreeing to "carry on from…" takes the offer; anything else is an answer', () => {
  const form = practiceForm;
  const offered = (): ChoreographyState => {
    const index = stepIndex('txnDate');
    return { ...createInitialChoreographyState(form), phase: 'asking', stepIndex: index, activeFieldId: form.steps[index].primaryFieldId, resumeOffer: true, skippedStepIds: [form.steps[0].id] };
  };
  const say = async (state: ChoreographyState, text: string) => {
    const resolved = await resolveAnswer(state, form, text, 'en', { understand: practiceReader });
    return settle(applyResolved(state, form, text, resolved), form);
  };

  it('knows the ways people agree, in English and Pidgin', () => {
    for (const yes of ['yes', 'ok', 'okay', 'sure', 'continue', 'yes, carry on', 'carry on', 'go ahead', 'oya', 'make we go', 'na so', 'Yes o', 'OK!']) {
      expect(isOfferYes(yes), yes).toBe(true);
    }
    for (const no of ['no', '8 june 1990', 'sure not', 'monday', 'skip', 'continue with my sister']) {
      expect(isOfferYes(no), no).toBe(false);
    }
  });

  it('takes the offer and writes nothing into the box', async () => {
    for (const yes of ['ok', 'sure', 'continue', 'yes, carry on', 'oya', 'make we go', 'na so']) {
      const after = await say(offered(), yes);
      expect(after.resumeOffer, yes).toBe(false);
      expect(after.phase, yes).toBe('asking');
      expect(after.values, yes).toEqual({});
      // The same on a screen with no reader of its own.
      const plain = submitCustomerInput(offered(), form, yes);
      expect(plain.resumeOffer, yes).toBe(false);
      expect(plain.values, yes).toEqual({});
      expect(plain.phase, yes).toBe('asking');
    }
  });

  it('writes a real answer given at the offer into its box', async () => {
    const after = await say(offered(), '8 june 1990');
    expect(after.values.txnDate).toBe('08/06/1990');
  });
});

describe('a second tick is not a correction', () => {
  const form = practiceForm;
  const open = () => ({ ...createInitialChoreographyState(form), phase: 'asking' as const, stepIndex: stepIndex('services'), activeFieldId: 'services:SMS' });

  it('ticking two options of "tick all that apply" corrects nothing; clearing a ticked one does', () => {
    let state = toggleTickFieldDirectly(open(), form, 'services:SMS');
    state = toggleTickFieldDirectly(state, form, 'services:App');
    expect(state.values).toMatchObject({ 'services:SMS': true, 'services:App': true });
    expect(state.correctedFieldIds).toEqual([]);
    state = toggleTickFieldDirectly(state, form, 'services:SMS');
    expect(state.values['services:SMS']).toBe(false);
    expect(state.correctedFieldIds).toEqual(['services:SMS']);
  });

  it('in a group that allows one, the first choice is not a correction, and a changed mind is', () => {
    const gender = { ...open(), stepIndex: stepIndex('gender'), activeFieldId: 'gender:Male' };
    let state = toggleTickFieldDirectly(gender, form, 'gender:Male');
    expect(state.correctedFieldIds).toEqual([]);
    state = toggleTickFieldDirectly(state, form, 'gender:Female');
    expect(state.values).toMatchObject({ 'gender:Male': false, 'gender:Female': true });
    expect(state.correctedFieldIds).toEqual(['gender:Female']);
  });
});

describe('a reader’s words are taken out of what is left by their literal span only', () => {
  const both = fromHandedForm({
    id: 'both', title: 'Both', subtitle: 'Synthetic', formCode: 'B', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      { id: 'txnDate', type: 'cells', cellFormat: 'date', cellCount: 8, page: 0, x: 0, y: 0, w: 100, h: 20, section: 0, label: 'Transaction date', kind: 'date', required: true },
      { id: 'amount', type: 'cells', cellFormat: 'amount', cellCount: 9, page: 0, x: 0, y: 30, w: 100, h: 20, section: 0, label: 'Amount', kind: 'money', required: true },
    ],
    steps: [{ id: 'both-step', section: 0, label: 'Date and amount', promptEn: 'When, and how much?', promptPidgin: 'When, and how much?', suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: ['txnDate', 'amount'], primaryFieldId: 'txnDate', answer: { kind: 'text' } }],
  })!;

  /** A reader that takes a run of eight digits as the date and any other digits as the amount. */
  const reader = (used: (digits: string) => string): AnswerUnderstander => (field, text) => {
    if (field.kind === 'date') {
      const found = text.match(/\d{8}/);
      return found ? { value: found[0], used: used(found[0]) } : null;
    }
    const digits = text.match(/\d+/);
    return digits ? { value: digits[0] } : null;
  };
  const state = createInitialChoreographyState(both);
  const read = (understand: AnswerUnderstander, said: string) =>
    readLocally(understand, both, { field: both.fields[0], step: both.steps[0], correcting: false }, said, 'en', state);

  it('a date typed as digits is not read again as the amount', () => {
    const literal = read(reader((digits) => digits), '28112026');
    expect(literal?.acts).toEqual([['txnDate', '28112026']]);
  });

  it('words said around the date are left for the amount, and a span that is not in the text takes nothing out', () => {
    const dated: AnswerUnderstander = (field, text) => {
      if (field.kind === 'date') return /28 november/i.test(text) ? { value: '28112026', used: '28 november' } : null;
      const digits = text.match(/\d+/);
      return digits ? { value: digits[0] } : null;
    };
    expect(read(dated, '28 november 5000')?.acts).toEqual([['txnDate', '28112026'], ['amount', '5000']]);
    // A span the text does not hold (a reader that reformatted what it read) removes nothing at all.
    const reformatted: AnswerUnderstander = (field, text) =>
      field.kind === 'date' && /^\d{8}$/.test(text.trim()) ? { value: text.trim(), used: '28/11/2026' } : field.kind === 'money' ? { value: '1' } : null;
    expect(read(reformatted, '28112026')?.acts.map(([id]) => id)).toEqual(['txnDate', 'amount']);
  });
});
