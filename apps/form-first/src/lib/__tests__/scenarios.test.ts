import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import {
  BANK_FORM_SCENARIOS,
  scenariosFor,
  scenariosForUploaded,
  suggestionFor,
} from '../../data/scenarios';

describe('the demo’s made-up situations', () => {
  it('offers three customers and "my own words" for the bank form, and two choices for an upload', () => {
    expect(scenariosFor(BANK_FORM_DEFINITION).map((s) => s.id)).toEqual([
      'salary',
      'business',
      'student',
      'own',
    ]);
    const uploaded = { ...BANK_FORM_DEFINITION, kind: 'uploaded-pdf' as const };
    expect(scenariosFor(uploaded).map((s) => s.id)).toEqual(['sample', 'own']);
  });

  it('changes only the suggested answers: every step is still asked, in the situation’s words', () => {
    const business = BANK_FORM_SCENARIOS.find((s) => s.id === 'business')!;
    // The first step keeps a suggestion for this customer (a current account), not the example's.
    expect(suggestionFor(business, BANK_FORM_DEFINITION, 0, 'en', 'Savings account')).toBe(
      'Current account'
    );
    // Every step of this customer has its own suggestion, so nothing falls back.
    for (let i = 0; i < BANK_FORM_DEFINITION.steps.length; i++) {
      const step = BANK_FORM_DEFINITION.steps[i];
      if (step.id === 'step_account_type') continue;
      expect(suggestionFor(business, BANK_FORM_DEFINITION, i, 'en', null), step.id).toBe(
        business.answers[step.id].en
      );
    }
    // The form's own example is unchanged and still used for the salary earner.
    const salary = BANK_FORM_SCENARIOS[0];
    expect(suggestionFor(salary, BANK_FORM_DEFINITION, 1, 'en', 'x')).toBe('x');
    expect(BANK_FORM_DEFINITION.steps[1].suggestionEn).toBe('Mrs Adaeze Chidinma Okafor');
  });

  it('has no suggestion at all in "my own words"', () => {
    const own = BANK_FORM_SCENARIOS.find((s) => s.id === 'own')!;
    expect(suggestionFor(own, BANK_FORM_DEFINITION, 0, 'en', 'Savings account')).toBeNull();
    expect(suggestionFor(own, BANK_FORM_DEFINITION, 3, 'pcm', '22481905317')).toBeNull();
  });

  it('gives an uploaded form a sample per step, in the form’s own field examples', () => {
    const uploaded = { ...BANK_FORM_DEFINITION, kind: 'uploaded-pdf' as const };
    const [sample] = scenariosForUploaded(uploaded);
    for (const step of BANK_FORM_DEFINITION.steps.slice(0, 3)) {
      expect(sample.answers[step.id]?.en, step.id).toBeTruthy();
    }
  });
});
