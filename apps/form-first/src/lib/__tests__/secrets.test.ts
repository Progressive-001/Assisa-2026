import { describe, expect, it } from 'vitest';
import { createInitialChoreographyState, submitGuardedInput } from '../choreography';
import { builtInGuard, screenAnswer } from '../secrets';
import { fromHandedForm } from '../handedForm';

function phoneForm() {
  const form = fromHandedForm({
    id: 'secret-test', title: 'Test', subtitle: 'Synthetic', formCode: 'T', kind: 'uploaded-pdf',
    pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      { id: 'phone', type: 'text', page: 0, x: 0, y: 0, w: 100, h: 20, section: 0, label: 'Phone number', required: true },
      { id: 'amount', type: 'text', page: 0, x: 0, y: 40, w: 100, h: 20, section: 1, label: 'Amount', required: true },
    ],
    steps: [
      { id: 'phone-step', section: 0, promptEn: 'What is your phone number?', promptPidgin: 'Wetin be your phone number?', suggestionEn: '0803 412 8891', suggestionPidgin: '0803 412 8891', fieldIds: ['phone'], primaryFieldId: 'phone', answer: { kind: 'text' } },
      { id: 'amount-step', section: 1, promptEn: 'How much was it?', promptPidgin: 'How much?', suggestionEn: '5000', suggestionPidgin: '5000', fieldIds: ['amount'], primaryFieldId: 'amount', answer: { kind: 'text' } },
    ],
  });
  if (!form) throw new Error('expected a usable form');
  return form;
}

describe('a secret is never taken (the built-in check)', () => {
  it.each([
    'my card pin is 4821',
    'my pin na 4821',
    'otp is 554433',
    'password: abc123',
    'the cvv is 123',
  ])('refuses "%s"', (said) => {
    expect(builtInGuard(said).refused).toBe(true);
    expect(screenAnswer(said, 'en')).toBeTruthy();
  });

  it.each([
    'I lost 5000 naira',
    'I entered my PIN and 5000 was deducted',
    '0803 412 8891',
    '14 March 1991',
  ])('lets "%s" through', (said) => {
    expect(builtInGuard(said).refused).toBe(false);
    expect(screenAnswer(said, 'en')).toBeNull();
  });

  it('answers in the language in use', () => {
    expect(screenAnswer('my pin na 4821', 'en')).toMatch(/never need your PIN/);
    expect(screenAnswer('my pin na 4821', 'pcm')).toMatch(/no dey ever need your PIN/);
  });

  it('uses the kiosk check, and its line, when one is handed in', () => {
    const guard = (text: string) => (text.includes('secret') ? { refused: true, line: 'Kept out.' } : { refused: false });
    expect(screenAnswer('a secret thing', 'en', guard)).toBe('Kept out.');
    expect(screenAnswer('my pin is 4821', 'en', guard)).toBeNull();
  });
});

describe('nothing is written when an answer is a secret', () => {
  it('leaves the state exactly as it was, with the same question open', () => {
    const form = phoneForm();
    const state = createInitialChoreographyState(form);
    const result = submitGuardedInput(state, form, 'my card pin is 4821', 'en');
    expect(result.refusal).toBeTruthy();
    expect(result.state).toBe(state);
    expect(result.state.values).toEqual({});
    expect(result.state.phase).toBe('asking');
    expect(result.state.stepIndex).toBe(0);
    expect(result.state.pendingActs).toEqual([]);
  });

  it('refuses a secret in Pidgin too, with the Pidgin line', () => {
    const form = phoneForm();
    const state = createInitialChoreographyState(form);
    for (const said of ['my pin na 4821', 'otp is 554433', 'password: abc123']) {
      const result = submitGuardedInput(state, form, said, 'pcm');
      expect(result.state).toBe(state);
      expect(result.refusal).toMatch(/no dey ever need/);
    }
  });

  it('still writes an ordinary answer, even one with a number in it', () => {
    const form = phoneForm();
    const state = createInitialChoreographyState(form);
    const result = submitGuardedInput(state, form, '0803 412 8891', 'en');
    expect(result.refusal).toBeNull();
    expect(result.state.phase).toBe('performing');
    expect(result.state.pendingActs).toEqual([['phone', '0803 412 8891']]);
    const amount = submitGuardedInput({ ...state, stepIndex: 1, activeFieldId: 'amount' }, form, 'I lost 5000 naira', 'en');
    expect(amount.refusal).toBeNull();
    expect(amount.state.phase).toBe('performing');
  });
});
