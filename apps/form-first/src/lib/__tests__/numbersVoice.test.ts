// Which boxes her recorded voice may say: the customer's own number, whole, and the only one of its kind.
import { describe, expect, it } from 'vitest';
import type { FormDefinition, FormField } from '../../types/form';
import { numberBoxes, numbersOn } from '../numbersVoice';

const field = (id: string, label: string, kind?: string, more: object = {}) => ({ id, label, kind, type: 'text', sensitive: true, ...more }) as unknown as FormField;
const form = (...fields: FormField[]) => ({ fields }) as unknown as FormDefinition;
const kinds = (...fields: FormField[]) => numberBoxes(form(...fields)).map((b) => b.kind);

describe('the boxes she says', () => {
  it('a BVN, a NIN, a phone and an account number that are plainly the customer’s own', () => {
    expect(
      kinds(field('a', 'Bank Verification Number (BVN)'), field('b', 'NIN'), field('c', 'Your phone number', 'phone'), field('d', 'Account number', 'account'))
    ).toEqual(['bvn', 'nin', 'phone', 'account']);
  });

  it('never somebody else’s number as "your" number', () => {
    for (const f of [
      field('a', 'Next of kin’s phone number', 'phone'),
      field('b', 'Guarantor’s BVN'),
      field('c', 'Account number to credit', 'account'),
      field('d', 'Phone number', 'phone', { groupLabel: 'Next of kin' }),
      field('e', 'Phone number (Next of kin)', 'phone'),
      field('f', 'BVN (Guarantor)'),
    ])
      expect(kinds(f), f.label).toEqual([]);
  });

  it('two of the same kind: neither, as "your phone number" would not say which', () => {
    expect(kinds(field('a', 'Phone number', 'phone'), field('b', 'Mobile number', 'phone'), field('c', 'BVN'))).toEqual(['bvn']);
  });

  it('real labels: GSM, "BVN number", "Contact phone number", "(11 digits)"', () => {
    for (const [label, kind] of [['GSM Number', 'phone'], ['Contact phone number', 'phone'], ['Phone No.', 'phone'], ['BVN Number', undefined], ['BVN (11 digits)', undefined]] as const)
      expect(kinds(field('a', label, kind)), label).toHaveLength(1);
  });

  it('a next of kin’s number does not stop the customer’s own; an unclear second number does', () => {
    const own = field('a', 'Phone number', 'phone');
    expect(numberBoxes(form(own, field('b', 'Phone number (Next of kin)', 'phone')))).toEqual([{ id: 'a', kind: 'phone' }]);
    expect(numberBoxes(form(own, field('b', 'Alternative phone number', 'phone')))).toEqual([]);
  });

  it('only a whole number', () => {
    const f = form(field('a', 'BVN'), field('b', 'Phone number', 'phone'));
    expect([...numbersOn(f, { a: '2248190531', b: '0803 123 4567' })]).toEqual([['b', { kind: 'phone', value: '08031234567' }]]);
  });
});
