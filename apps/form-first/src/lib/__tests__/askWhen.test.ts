// Questions that depend on an earlier answer: a card form's "Others (specify)" is only for "Others", and the
// next row of a table is only asked when the row before it was filled in. A step whose condition is not met is
// passed over, never counted as missing, and what was written for it is taken out when the answer changes.
import { describe, expect, it } from 'vitest';
import {
  completeCurrentAct,
  getAssisaCaption,
  isAnotherDecline,
  confirmReadback,
  createInitialChoreographyState,
  markCurrentActWriting,
  missingRequiredLabels,
  progressOf,
  stepApplies,
  submitCustomerInput,
  toggleTickFieldDirectly,
  withoutStaleAnswers,
} from '../choreography';
import { applyResolved, confirmedForm, resolveAnswer } from '../understanding';
import { fromHandedForm } from '../handedForm';
import type { ChoreographyState } from '../../types/form';

const text = (id: string, label: string, required: boolean, y: number) =>
  ({ id, type: 'text', page: 0, x: 0, y, w: 100, h: 20, section: 0, label, required });
const tick = (group: string, option: string, x: number) =>
  ({ id: `${group}:${option}`, type: 'tick', page: 0, x, y: 0, w: 14, h: 14, section: 0, label: option, tickGroup: group, tickMode: 'single', tickOptionLabel: option, groupLabel: group, required: false });
const textStep = (id: string, extra: Record<string, unknown> = {}) => ({
  id: `${id}-step`, section: 0, label: id, promptEn: `What is ${id}?`, promptPidgin: `Wetin be ${id}?`,
  suggestionEn: 'x', suggestionPidgin: 'x', fieldIds: [id], primaryFieldId: id, answer: { kind: 'text' }, ...extra,
});
const choiceStep = (group: string, options: string[], extra: Record<string, unknown> = {}) => ({
  id: `${group}-step`, section: 0, label: group, promptEn: `Which ${group}?`, promptPidgin: `Which ${group}?`,
  suggestionEn: options[0], suggestionPidgin: options[0], fieldIds: options.map((o) => `${group}:${o}`), primaryFieldId: `${group}:${options[0]}`,
  answer: { kind: 'choice', multi: false, options: options.map((o) => ({ label: o, fieldId: `${group}:${o}` })) }, ...extra,
});

const wire = (fields: unknown[], steps: unknown[]) => {
  const form = fromHandedForm({ id: 'f', title: 'F', subtitle: 'S', formCode: 'F', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1, fields, steps });
  if (!form) throw new Error('expected a usable form');
  return form;
};

const run = (form: ReturnType<typeof wire>) => {
  const settle = (state: ChoreographyState) => {
    let current = state;
    for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) current = completeCurrentAct(markCurrentActWriting(current, form), form);
    return current;
  };
  return { say: (state: ChoreographyState, words: string) => settle(submitCustomerInput(state, form, words)), start: () => createInitialChoreographyState(form) };
};

// A card form: which card, then "Others (specify)" only for Others, then a phone number.
const card = wire(
  [tick('card', 'Visa', 0), tick('card', 'Mastercard', 30), tick('card', 'Others', 60), text('othersSpecify', 'Others (specify)', true, 40), text('phone', 'Phone', true, 70)],
  [choiceStep('card', ['Visa', 'Mastercard', 'Others']), textStep('othersSpecify', { askWhen: { fieldId: 'card', is: 'Others' } }), textStep('phone')],
);

describe('a step asked only for one answer of an earlier tick question', () => {
  const { say, start } = run(card);

  it('is passed over when another option is ticked, and never counted as missing', () => {
    const state = say(start(), 'Mastercard');
    expect(state.values['card:Mastercard']).toBe(true);
    expect(state.stepIndex).toBe(2);
    expect(card.steps[state.stepIndex].id).toBe('phone-step');
    expect(missingRequiredLabels(card, { ...state.values, phone: '0803' })).toEqual([]);
  });

  it('is asked when Others is ticked', () => {
    const state = say(start(), 'Others');
    expect(card.steps[state.stepIndex].id).toBe('othersSpecify-step');
    expect(missingRequiredLabels(card, state.values)).toEqual(['Others (specify)', 'Phone']);
  });

  it('takes out what was written beside Others when the card is changed to another', () => {
    let state = say(start(), 'Others');
    state = say(state, 'Union card');
    expect(state.values.othersSpecify).toBe('Union card');
    state = toggleTickFieldDirectly(state, card, 'card:Visa');
    expect(state.values['card:Visa']).toBe(true);
    expect(state.values.othersSpecify).toBeUndefined();
  });

  it('a box answered out of turn stays', () => {
    // Visa is ticked, so Others (specify) does not apply, yet the customer taps it and writes. Nothing
    // changed about the card, so it is not taken out.
    let state = say(start(), 'Visa');
    state = say({ ...state, values: { ...state.values, othersSpecify: 'Union card' } }, '0803 412 8891');
    expect(state.values.othersSpecify).toBe('Union card');
  });

  it('sends what the customer saw and confirmed: a box left on the page is sent', () => {
    // The customer wrote beside Others out of turn while Visa is ticked, and confirmed the read-back as it was.
    const state = { ...say(start(), 'Visa'), values: { 'card:Visa': true, othersSpecify: 'Union card', phone: '0803' } };
    const done = confirmReadback({ ...state, phase: 'readback' }, '2026-01-01T00:00:00Z', card);
    expect(done.phase).toBe('confirmed');
    expect(confirmedForm(done, card)?.values).toEqual({ 'card:Visa': true, othersSpecify: 'Union card', phone: '0803' });
  });

  it('a correction at the read-back that makes a step apply asks it, then goes back to the read-back', () => {
    let state = say(say(start(), 'Mastercard'), '0803 412 8891');
    expect(state.phase).toBe('readback');
    // Mastercard is changed to Others by tapping its box: Others (specify) now applies and was never asked.
    state = toggleTickFieldDirectly({ ...state, phase: 'choosing_correction' }, card, 'card:Others');
    expect(state.phase).toBe('asking');
    expect(card.steps[state.stepIndex].id).toBe('othersSpecify-step');
    state = say(state, 'Union card');
    expect(state.phase).toBe('readback');
    expect(state.values.othersSpecify).toBe('Union card');
  });
});

// A table: row 1 asked as usual; each row after it only when the first box of the row before was filled.
const table = wire(
  [text('item', 'Item 1', false, 0), text('qty', 'Qty 1', false, 30), text('itemTwo', 'Item 2', false, 60), text('qtyTwo', 'Qty 2', false, 90), text('itemThree', 'Item 3', false, 120), text('qtyThree', 'Qty 3', false, 150), text('notes', 'Notes', false, 180)],
  [
    textStep('item'),
    textStep('qty'),
    textStep('itemTwo', { askWhen: { fieldId: 'item', filled: true } }),
    textStep('qtyTwo', { askWhen: { fieldId: 'itemTwo', filled: true } }),
    textStep('itemThree', { askWhen: { fieldId: 'itemTwo', filled: true } }),
    textStep('qtyThree', { askWhen: { fieldId: 'itemThree', filled: true } }),
    textStep('notes'),
  ],
);

describe('the rows of a table', () => {
  const { say, start } = run(table);
  const at = (state: ChoreographyState) => table.steps[state.stepIndex]?.id;

  it('go on while each row is filled in', () => {
    let state = start();
    for (const [said, next] of [['Rice', 'qty-step'], ['2', 'itemTwo-step'], ['Oil', 'qtyTwo-step'], ['3', 'itemThree-step'], ['Sugar', 'qtyThree-step']] as const) {
      state = say(state, said);
      expect(at(state)).toBe(next);
    }
  });

  it('stop at the first row left empty: a no passes over the rest of the table', () => {
    let state = say(say(start(), 'Rice'), '2');
    expect(at(state)).toBe('itemTwo-step');
    state = say(state, 'no');
    expect(at(state)).toBe('notes-step');
    expect(state.values.itemTwo).toBeUndefined();
  });

  it('are not asked at all when the first row is skipped', () => {
    const state = say(say(start(), 'skip'), 'skip');
    expect(at(state)).toBe('notes-step');
  });

  it('count in the progress as the first row, and as more once the row before is filled', () => {
    expect(progressOf(table, {}, 0)).toEqual({ done: 0, total: 3 });
    expect(progressOf(table, { item: 'Rice' }, 2)).toEqual({ done: 2, total: 4 });
    expect(stepApplies(table, table.steps[3], { itemTwo: 'Oil' })).toBe(true);
    expect(stepApplies(table, table.steps[3], { itemTwo: '  ' })).toBe(false);
  });

  it('empty the rows that followed a row that is emptied, one after another', () => {
    const before = { item: 'Rice', itemTwo: 'Oil', qtyTwo: '3', itemThree: 'Sugar', qtyThree: '1', notes: 'Call me' };
    const after = withoutStaleAnswers(before, { ...before, item: '' }, table);
    expect(after).toEqual({ item: '', notes: 'Call me' });
  });
});

describe('a condition that arrives from the kiosk', () => {
  it('is kept when whole, and dropped when it is not', () => {
    const form = wire(
      [text('a', 'A', false, 0), text('b', 'B', false, 30), text('c', 'C', false, 60)],
      [textStep('a'), textStep('b', { askWhen: { fieldId: 'a', filled: true } }), textStep('c', { askWhen: { fieldId: '' } })],
    );
    expect(form.steps[0].askWhen).toBeUndefined();
    expect(form.steps[1].askWhen).toEqual({ fieldId: 'a', filled: true });
    expect(form.steps[2].askWhen).toBeUndefined();
  });
});

// "Any other item?": the first box of a later row of a table.
const another = { askEn: 'What is the item?', askPcm: 'Wetin be the item?' };
const rows = wire(
  [text('item', 'Item 1', false, 0), text('itemTwo', 'Item 2', false, 30), text('itemThree', 'Item 3', false, 60), text('notes', 'Notes', false, 90)],
  [
    textStep('item'),
    textStep('itemTwo', { askWhen: { fieldId: 'item', filled: true }, another }),
    textStep('itemThree', { askWhen: { fieldId: 'itemTwo', filled: true }, another }),
    textStep('notes'),
  ],
);

describe('"Any other item?" read through the understanding path', () => {
  const never = { understand: () => ({ value: 'Whatever the reader made of it' }), remote: () => Promise.resolve('Whatever the service made of it') };
  const settle = (state: ChoreographyState) => {
    let current = state;
    for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) current = completeCurrentAct(markCurrentActWriting(current, rows), rows);
    return current;
  };
  const answer = async (state: ChoreographyState, words: string) => settle(applyResolved(state, rows, words, await resolveAnswer(state, rows, words, 'en', never)));
  const atRow2 = async () => answer(createInitialChoreographyState(rows), 'Rice');

  it('any way of saying no ends the table, and is never read or written', async () => {
    for (const no of ['no', 'No o', 'nah', 'none', 'nothing', 'no more', "that's all", 'That is all', 'No thanks', 'e don do', 'nothing again', 'I no get again', 'na all']) {
      const state = await atRow2();
      expect(rows.steps[state.stepIndex].id).toBe('itemTwo-step');
      const next = await answer(state, no);
      expect(rows.steps[next.stepIndex].id, no).toBe('notes-step');
      expect(next.values.itemTwo, no).toBeUndefined();
    }
  });

  it('a bare yes asks what it is, in the row’s own word, and never loops on "I didn’t catch that"', async () => {
    for (const yes of ['yes', 'Yes o', 'e get']) {
      const state = await answer(await atRow2(), yes);
      expect(rows.steps[state.stepIndex].id).toBe('itemTwo-step');
      expect(state.values.itemTwo).toBeUndefined();
      expect(getAssisaCaption(state, rows, 'en')).toBe('What is the item?');
      expect(getAssisaCaption(state, rows, 'pcm')).toBe('Wetin be the item?');
    }
  });

  it('an answer that names the thing is read as usual, and a word that only begins with "no" is one', async () => {
    const state = await answer(await atRow2(), 'Notebooks');
    expect(state.values.itemTwo).toBeDefined();
    expect(rows.steps[state.stepIndex].id).toBe('itemThree-step');
  });

  it('the typed path agrees', () => {
    const { say } = run(rows);
    const state = say(say(createInitialChoreographyState(rows), 'Rice'), "that's all");
    expect(rows.steps[state.stepIndex].id).toBe('notes-step');
  });

  it('a decline that arrives late, for the row it was said to, skips that row', async () => {
    const state = await atRow2();
    const resolved = await resolveAnswer(state, rows, 'no', 'en', never);
    // The screen has moved on (the row was skipped by a tap on Skip) before the held answer is applied.
    const moved = { ...state, stepIndex: 3 };
    expect(applyResolved(moved, rows, 'no', resolved).skippedStepIds).toContain('itemTwo-step');
  });
});

describe('what ends a table', () => {
  it('takes a no as the end, but not an item that starts with "No."', () => {
    for (const no of ['no', 'No, that is all', "that's all", 'No o', 'e don do']) expect(isAnotherDecline(no)).toBe(true);
    for (const item of ['No. 5 shoes', 'No 2 pencils', 'Notebooks']) expect(isAnotherDecline(item)).toBe(false);
  });
});
