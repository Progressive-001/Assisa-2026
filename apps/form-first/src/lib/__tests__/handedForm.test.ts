import { describe, expect, it } from 'vitest';
import { fromHandedForm, fromStoredHandoff, FORM_FIRST_HANDOFF_PREFIX } from '../handedForm';

function hand(answer: unknown) {
  const form = fromHandedForm({
    id: 'test-form',
    title: 'Test form',
    subtitle: 'Synthetic',
    formCode: 'TEST',
    kind: 'uploaded-pdf',
    pageWidth: 595,
    pageHeight: 842,
    pageCount: 1,
    fields: [
      { id: 'card:Visa', type: 'tick', page: 0, x: 0, y: 0, w: 20, h: 20, section: 0, label: 'Visa' },
      { id: 'card:Mastercard', type: 'tick', page: 0, x: 30, y: 0, w: 20, h: 20, section: 0, label: 'Mastercard' },
      { id: 'services:SMS alerts', type: 'tick', page: 0, x: 0, y: 40, w: 20, h: 20, section: 1, label: 'SMS alerts' },
      { id: 'services:Internet banking', type: 'tick', page: 0, x: 30, y: 40, w: 20, h: 20, section: 1, label: 'Internet banking' },
      { id: 'services:Mobile app', type: 'tick', page: 0, x: 60, y: 40, w: 20, h: 20, section: 1, label: 'Mobile app' },
    ],
    steps: [
      {
        id: 'card-step', section: 0, promptEn: 'Which card?', promptPidgin: 'Which card?',
        suggestionEn: 'Visa', suggestionPidgin: 'Visa', fieldIds: ['card:Visa', 'card:Mastercard'],
        primaryFieldId: 'card:Visa', answer,
      },
      {
        id: 'services-step', section: 1, promptEn: 'Which services?', promptPidgin: 'Which services?',
        suggestionEn: 'SMS alerts', suggestionPidgin: 'SMS alerts',
        fieldIds: ['services:SMS alerts', 'services:Internet banking', 'services:Mobile app'],
        primaryFieldId: 'services:SMS alerts', answer: {
          kind: 'choice', multi: true,
          options: [
            { label: 'SMS alerts', fieldId: 'services:SMS alerts' },
            { label: 'Internet banking', fieldId: 'services:Internet banking' },
            { label: 'Mobile app', fieldId: 'services:Mobile app' },
          ],
        },
      },
    ],
  });
  if (!form) throw new Error('expected a usable handed-over form');
  return form;
}

describe('the same-tab uploaded-form handoff', () => {
  it('restores the selected form immediately with its page image, question, and exact target field', () => {
    const wire = {
      id: 'demo-form-a1b2', title: 'My application', subtitle: 'Uploaded', formCode: 'DEMO',
      kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
      drawings: [{ kind: 'image', url: 'data:image/jpeg;base64,cGFnZQ==' }],
      fields: [{ id: 'employer', type: 'text', page: 0, x: 120, y: 240, w: 260, h: 32, section: 0, label: 'Employer' }],
      steps: [{
        id: 'employer-step', section: 0, promptEn: 'What is the name of your employer?',
        promptPidgin: 'Wetin be your employer name?', suggestionEn: 'Acme Ltd', suggestionPidgin: 'Acme Ltd',
        fieldIds: ['employer'], primaryFieldId: 'employer', answer: { kind: 'text' },
      }],
    };
    const stored = new Map([[`${FORM_FIRST_HANDOFF_PREFIX}demo-form-a1b2`, JSON.stringify(wire)]]);
    const form = fromStoredHandoff('demo-form-a1b2', { getItem: (key) => stored.get(key) ?? null });
    expect(form?.id).toBe('demo-form-a1b2');
    expect(form?.drawings?.[0]).toEqual({ kind: 'image', url: 'data:image/jpeg;base64,cGFnZQ==' });
    expect(form?.steps[0].promptEn).toBe('What is the name of your employer?');
    expect(form?.fields[0]).toMatchObject({ x: 120, y: 240, w: 260, h: 32 });
  });

  it('rejects a stored form whose id does not match the requested upload', () => {
    const stored = new Map([[`${FORM_FIRST_HANDOFF_PREFIX}requested`, JSON.stringify({ ...hand({ kind: 'text' }), id: 'other' })]]);
    expect(fromStoredHandoff('requested', { getItem: (key) => stored.get(key) ?? null })).toBeNull();
  });
});

describe('fromHandedForm answer parser', () => {
  it('chooses one option and clears the unchosen radio options', () => {
    const form = hand({
      kind: 'choice', multi: false,
      options: [
        { label: 'Visa', fieldId: 'card:Visa' },
        { label: 'Mastercard', fieldId: 'card:Mastercard' },
      ],
    });
    expect(form.steps[0].parseAnswer('Mastercard', {})).toEqual([
      ['card:Visa', false],
      ['card:Mastercard', true],
    ]);
  });

  it('ticks nothing for a plain yes to a question that has no Yes box', () => {
    const form = hand({
      kind: 'choice', multi: false,
      options: [
        { label: 'Visa', fieldId: 'card:Visa' },
        { label: 'Mastercard', fieldId: 'card:Mastercard' },
      ],
    });
    // "Visa or Mastercard?" is not answered by "yes": Assisa never picks for the customer.
    expect(form.steps[0].parseAnswer('Yes', {})).toEqual([]);
  });

  it('ticks the Yes box for a plain yes to a yes or no question', () => {
    const form = hand({
      kind: 'choice', multi: false,
      options: [
        { label: 'No', fieldId: 'card:Visa' },
        { label: 'Yes', fieldId: 'card:Mastercard' },
      ],
    });
    expect(form.steps[0].parseAnswer('Yes', {})).toEqual([
      ['card:Visa', false],
      ['card:Mastercard', true],
    ]);
  });

  it('ticks every named multi-select option and clears any previous choice', () => {
    const form = hand({ kind: 'choice', multi: false, options: [] });
    expect(form.steps[1].parseAnswer('SMS alerts and internet banking', {})).toEqual([
      ['services:SMS alerts', true],
      ['services:Internet banking', true],
      ['services:Mobile app', false],
    ]);
  });

  it('does not advance a choice step on words that name no option', () => {
    const form = hand({ kind: 'choice', multi: false, options: [] });
    expect(form.steps[1].parseAnswer('I am not sure', {})).toEqual([]);
  });
});
