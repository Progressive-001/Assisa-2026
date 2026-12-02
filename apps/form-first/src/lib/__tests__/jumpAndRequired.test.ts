import { describe, expect, it } from 'vitest';
import {
  beginFieldCorrection,
  canTapAnyBox,
  completeCurrentAct,
  confirmReadback,
  createInitialChoreographyState,
  enterChoosingCorrection,
  getAssisaCaption,
  getCurrentSuggestion,
  markCurrentActWriting,
  missingRequiredLabels,
  submitCustomerInput,
  toggleTickFieldDirectly,
} from '../choreography';
import { fromHandedForm } from '../handedForm';
import type { ChoreographyState } from '../../types/form';

const text = (id: string, label: string, required: boolean, y: number, section: number) =>
  ({ id, type: 'text', page: 0, x: 0, y, w: 100, h: 20, section, label, required });
const tick = (group: string, groupLabel: string, option: string, required: boolean, x: number, y: number, section: number) =>
  ({ id: `${group}:${option}`, type: 'tick', page: 0, x, y, w: 14, h: 14, section, label: option, tickGroup: group, tickMode: 'single', tickOptionLabel: option, groupLabel, required });
const step = (id: string, label: string, section: number, fieldIds: string[], answer: unknown, suggestion: string) => ({
  id: `${id}-step`, section, label, promptEn: `What is your ${label.toLowerCase()}?`, promptPidgin: `Wetin be your ${label.toLowerCase()}?`,
  suggestionEn: suggestion, suggestionPidgin: suggestion, fieldIds, primaryFieldId: fieldIds[0], answer,
});
const choice = (group: string, options: string[]) => ({ kind: 'choice', multi: false, options: options.map((o) => ({ label: o, fieldId: `${group}:${o}` })) });

// The Sandbox account-opening order, in miniature: Surname and First name first, then the rest.
const form = (() => {
  const built = fromHandedForm({
    id: 'mini', title: 'Mini', subtitle: 'Synthetic', formCode: 'M', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      text('customerName:surname', 'Surname', true, 10, 0),
      text('customerName:first', 'First name', true, 40, 0),
      text('customerName:other', 'Other names', false, 70, 0),
      text('dateOfBirth', 'Date of birth', true, 100, 1),
      tick('gender', 'Gender', 'Male', true, 0, 130, 2),
      tick('gender', 'Gender', 'Female', true, 60, 130, 2),
      tick('maritalStatus', 'Marital status', 'Single', false, 0, 160, 3),
      tick('maritalStatus', 'Marital status', 'Married', false, 60, 160, 3),
      text('phone', 'Phone number', true, 190, 4),
    ],
    steps: [
      step('customerName:surname', 'Surname', 0, ['customerName:surname'], { kind: 'text' }, 'Okafor'),
      step('customerName:first', 'First name', 0, ['customerName:first'], { kind: 'text' }, 'Adaeze'),
      step('customerName:other', 'Other names', 0, ['customerName:other'], { kind: 'text' }, 'Chidinma'),
      step('dateOfBirth', 'Date of birth', 1, ['dateOfBirth'], { kind: 'text' }, '14 March 1991'),
      step('gender', 'Gender', 2, ['gender:Male', 'gender:Female'], choice('gender', ['Male', 'Female']), 'Male'),
      step('maritalStatus', 'Marital status', 3, ['maritalStatus:Single', 'maritalStatus:Married'], choice('maritalStatus', ['Single', 'Married']), 'Single'),
      step('phone', 'Phone number', 4, ['phone'], { kind: 'text' }, '0803 412 8891'),
    ],
  });
  if (!built) throw new Error('expected a usable form');
  return built;
})();

function settle(state: ChoreographyState): ChoreographyState {
  let current = state;
  for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) {
    current = completeCurrentAct(markCurrentActWriting(current, form), form);
  }
  return current;
}
const say = (state: ChoreographyState, words: string) => settle(submitCustomerInput(state, form, words));
const start = () => createInitialChoreographyState(form);

describe('the questions follow the form from the top', () => {
  it('asks the surname first, then the first name, in the form order', () => {
    let state = start();
    expect(state.activeFieldId).toBe('customerName:surname');
    state = say(state, 'Okafor');
    expect(state.values['customerName:surname']).toBe('Okafor');
    expect(state.activeFieldId).toBe('customerName:first');
    state = say(state, 'Adaeze');
    expect(state.activeFieldId).toBe('customerName:other');
  });
});

describe('nothing is filled unless the customer said it', () => {
  it('does not tick Gender before it is asked, or on a yes that answers nothing', () => {
    let state = start();
    for (const said of ['Okafor', 'Adaeze', 'skip', '14 March 1991']) state = say(state, said);
    expect(state.activeFieldId).toBe('gender:Male');
    expect(state.values['gender:Male']).toBeUndefined();
    expect(state.values['gender:Female']).toBeUndefined();
    // "Yes" is no answer to "male or female": nothing is ticked and the question stays open.
    state = say(state, 'yes');
    expect(state.stepIndex).toBe(4);
    expect(state.values['gender:Male']).toBeUndefined();
    // Their own answer ticks their own box, and only that one.
    state = say(state, 'Female');
    expect(state.values['gender:Female']).toBe(true);
    expect(state.values['gender:Male']).toBe(false);
    // Marital status was never ticked by the Gender answer.
    expect(state.values['maritalStatus:Single']).toBeUndefined();
  });

  it('writes "skip" nowhere: the box stays empty', () => {
    const state = say(start(), 'skip');
    expect(state.values['customerName:surname']).toBeUndefined();
    expect(state.activeFieldId).toBe('customerName:first');
  });
});

describe('empty required boxes', () => {
  function toReadbackSkippingSurname() {
    let state = start();
    for (const said of ['skip', 'Adaeze', 'skip', '14 March 1991', 'Female', 'skip', '0803 412 8891']) state = say(state, said);
    return state;
  }

  it('are named in the read-back caption, and optional ones are not', () => {
    const state = toReadbackSkippingSurname();
    expect(state.phase).toBe('readback');
    expect(missingRequiredLabels(form, state.values)).toEqual(['Surname']);
    expect(getAssisaCaption(state, form, 'en')).toBe('Still empty: Surname. Tap a box to fill it in.');
    expect(getAssisaCaption(state, form, 'pcm')).toBe('Dis one still empty: Surname. Tap di box make you fill am.');
  });

  it('name a skipped choice by its detail, not by an option', () => {
    let state = start();
    for (const said of ['Okafor', 'Adaeze', 'skip', '14 March 1991', 'skip', 'skip', '0803 412 8891']) state = say(state, said);
    expect(getAssisaCaption(state, form, 'en')).toBe('Still empty: Gender. Tap a box to fill it in.');
  });

  it('keep the form from being confirmed, until they are filled', () => {
    let state = toReadbackSkippingSurname();
    const blocked = confirmReadback(state, '2026-12-01T10:00:00.000Z', form);
    expect(blocked.phase).toBe('readback');
    expect(blocked.lastErrorKey).toBe('required_missing');
    expect(submitCustomerInput(state, form, 'Yes').phase).toBe('readback');

    // In Change mode the empty box can be tapped and filled.
    state = enterChoosingCorrection(state);
    expect(canTapAnyBox(state.phase)).toBe(true);
    state = beginFieldCorrection(state, form, 'customerName:surname');
    expect(state.phase).toBe('correcting');
    state = say(state, 'Okafor');
    expect(state.phase).toBe('readback');
    expect(state.values['customerName:surname']).toBe('Okafor');
    expect(getAssisaCaption(state, form, 'en')).toBe('Is this correct?');
    expect(submitCustomerInput(state, form, 'Yes', '2026-12-01T10:00:00.000Z').phase).toBe('confirmed');
  });

  it('can be tapped at any time except while Assisa is writing', () => {
    expect(canTapAnyBox('asking')).toBe(true);
    expect(canTapAnyBox('correcting')).toBe(true);
    expect(canTapAnyBox('readback')).toBe(true);
    expect(canTapAnyBox('choosing_correction')).toBe(true);
    expect(canTapAnyBox('performing')).toBe(false);
    expect(canTapAnyBox('confirmed')).toBe(false);
  });
});

describe('jumping to any box', () => {
  it('writes the answer in the box that was tapped, and asks that box its own question', () => {
    let state = start();
    state = beginFieldCorrection(state, form, 'phone');
    expect(state.phase).toBe('correcting');
    expect(state.activeFieldId).toBe('phone');
    expect(getAssisaCaption(state, form, 'en')).toBe('What is your phone number?');
    state = say(state, '0803 412 8891');
    expect(state.values.phone).toBe('0803 412 8891');
    expect(state.values['customerName:surname']).toBeUndefined();
  });

  it('then offers, once, to carry on from the first unanswered box, and yes takes it up', () => {
    let state = say(beginFieldCorrection(start(), form, 'phone'), '0803 412 8891');
    expect(state.phase).toBe('asking');
    expect(state.resumeOffer).toBe(true);
    expect(state.activeFieldId).toBe('customerName:surname');
    expect(getAssisaCaption(state, form, 'en')).toBe('Shall we carry on from Surname?');
    expect(getAssisaCaption(state, form, 'pcm')).toBe('Make we continue from Surname?');
    expect(getCurrentSuggestion(state, form, 'en')).toBe('Yes');
    expect(getCurrentSuggestion(state, form, 'pcm')).toBe('Yes o');

    state = say(state, 'Yes');
    expect(state.resumeOffer).toBe(false);
    expect(state.values['customerName:surname']).toBeUndefined();
    expect(getAssisaCaption(state, form, 'en')).toBe('What is your surname?');
  });

  it('treats a plain answer to the offer as the answer for the offered box', () => {
    let state = say(beginFieldCorrection(start(), form, 'phone'), '0803 412 8891');
    state = say(state, 'Okafor');
    expect(state.values['customerName:surname']).toBe('Okafor');
    expect(state.resumeOffer).toBe(false);
    expect(state.activeFieldId).toBe('customerName:first');
  });

  it('lets them tap another box instead, and goes on from there', () => {
    let state = say(beginFieldCorrection(start(), form, 'phone'), '0803 412 8891');
    expect(state.resumeOffer).toBe(true);
    state = beginFieldCorrection(state, form, 'dateOfBirth');
    expect(state.phase).toBe('correcting');
    expect(state.resumeOffer).toBe(false);
    state = say(state, '14 March 1991');
    expect(state.values.dateOfBirth).toBe('14 March 1991');
    // Offered again, from the first box still unanswered.
    expect(state.resumeOffer).toBe(true);
    expect(state.stepIndex).toBe(0);
  });

  it('never asks a box that is already answered, and goes to the read-back when none is left', () => {
    let state = say(beginFieldCorrection(start(), form, 'phone'), '0803 412 8891');
    state = say(state, 'Yes');
    const asked: (string | null)[] = [];
    for (const said of ['Okafor', 'Adaeze', 'skip', '14 March 1991', 'Male', 'Single']) {
      asked.push(state.activeFieldId);
      state = say(state, said);
    }
    expect(asked).toEqual(['customerName:surname', 'customerName:first', 'customerName:other', 'dateOfBirth', 'gender:Male', 'maritalStatus:Single']);
    expect(state.phase).toBe('readback');
    expect(state.values.phone).toBe('0803 412 8891');
  });

  it("counts a tapped tick box as that box's own answer, and offers to carry on", () => {
    let state = toggleTickFieldDirectly(start(), form, 'gender:Female');
    expect(state.values['gender:Female']).toBe(true);
    expect(state.values['gender:Male']).toBe(false);
    expect(state.phase).toBe('asking');
    expect(state.resumeOffer).toBe(true);
    expect(state.stepIndex).toBe(0);
    // Gender is answered, so it is not asked again later.
    for (const said of ['yes', 'Okafor', 'Adaeze', 'skip', '14 March 1991']) state = say(state, said);
    expect(state.activeFieldId).toBe('maritalStatus:Single');
  });

  it('goes straight on when the tapped tick answers the question being asked', () => {
    let state = start();
    for (const said of ['Okafor', 'Adaeze', 'skip', '14 March 1991']) state = say(state, said);
    state = toggleTickFieldDirectly(state, form, 'gender:Male');
    expect(state.resumeOffer).toBe(false);
    expect(state.activeFieldId).toBe('maritalStatus:Single');
  });
});
