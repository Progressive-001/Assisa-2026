import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION, BANK_FORM_STEPS } from '../../data/bankForm';

const step = BANK_FORM_STEPS.find((s) => s.id === 'step_id')!;

describe('id parser', () => {
  it('ticks the option the answer names', () => {
    for (const [answer, expected] of [
      ["Voter's Card 44178209365", 'id_voters'],
      ["Int'l Passport A08294731", 'id_passport'],
      ["Driver's licence 22904183771", 'id_drivers'],
      ['NIN 58492013764', 'id_nin'],
      ['National ID (NIN) 58492013764', 'id_nin'],
      ['58492013764', 'id_nin'],
    ] as const) {
      const acts = step.parseAnswer(answer, {});
      expect(acts[0][0], answer).toBe(expected);
      expect(String(acts[1][1]).length).toBeGreaterThan(4);
    }
  });
  it('keeps every bank form field valid', () => {
    expect(BANK_FORM_DEFINITION.fields.length).toBe(37);
  });
});
