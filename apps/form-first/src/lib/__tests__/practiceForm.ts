// A practice form for the tests: the kinds of box the real forms have (dates, an amount, private
// boxes, a BVN, a single choice, a group that allows several), and a reader with the shape of the
// kiosk's. Synthetic.
import { fromHandedForm } from '../handedForm';
import type { AnswerUnderstander, FormField } from '../../types/form';

const box = (id: string, label: string, y: number, more: Record<string, unknown> = {}) => ({ id, type: 'text', page: 0, x: 0, y, w: 100, h: 20, section: 0, label, ...more });
const tick = (id: string, group: string, option: string, y: number, mode: 'single' | 'multi', groupLabel: string) => ({
  id, type: 'tick', page: 0, x: 0, y, w: 14, h: 14, section: 0, label: option, tickGroup: group, tickMode: mode, tickOptionLabel: option, groupLabel, kind: mode === 'single' ? 'choice' : 'text',
});
const step = (key: string, label: string, fieldIds: string[], more: Record<string, unknown> = {}) => ({
  id: `${key}-step`, section: 0, label, promptEn: `What is your ${label.toLowerCase()}?`, promptPidgin: `Wetin be your ${label.toLowerCase()}?`,
  suggestionEn: `sample ${key}`, suggestionPidgin: `sample ${key}`, fieldIds, primaryFieldId: fieldIds[0], answer: { kind: 'text' }, ...more,
});

/** The form as it arrives from the kiosk. */
export const PRACTICE_WIRE = {
  id: 'practice', title: 'Practice', subtitle: 'Synthetic', formCode: 'P', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
  fields: [
    box('dateOfBirth', 'Date of birth', 0, { kind: 'date', required: true, placeholderSuggestion: 'When were you born?' }),
    box('txnDate', 'Transaction date', 30, { kind: 'date', required: false }),
    box('amount', 'Amount', 60, { kind: 'money', required: false }),
    box('email', 'Email address', 90, { kind: 'email', sensitive: true, required: false }),
    box('address', 'Home address', 120, { kind: 'address', sensitive: true, required: true }),
    { ...box('phone', 'Phone number', 150, { kind: 'phone', sensitive: true, required: true }), type: 'cells', cellFormat: 'phone', cellCount: 11 },
    // An account number is drawn in letter cells whose format is "bvn" (plain digits): it is not a BVN.
    { ...box('accountNumber', 'Account number', 180, { kind: 'account', sensitive: true, required: true }), type: 'cells', cellFormat: 'bvn', cellCount: 10 },
    { ...box('bvn', 'Bank Verification Number (BVN)', 210, { sensitive: true, required: true }), type: 'cells', cellFormat: 'bvn', cellCount: 11 },
    tick('gender:Male', 'gender', 'Male', 240, 'single', 'Gender'),
    tick('gender:Female', 'gender', 'Female', 260, 'single', 'Gender'),
    tick('services:SMS', 'services', 'SMS alerts', 280, 'multi', 'Services'),
    tick('services:App', 'services', 'Mobile app', 300, 'multi', 'Services'),
    tick('services:Card', 'services', 'Debit card', 320, 'multi', 'Services'),
  ],
  steps: [
    step('dateOfBirth', 'Date of birth', ['dateOfBirth'], { suggestionEn: '7 june 1990', simplerEn: 'When were you born? For example, 12 March 1990.' }),
    step('txnDate', 'Transaction date', ['txnDate'], { suggestionEn: '8 june 1990' }),
    step('amount', 'Amount', ['amount']),
    step('email', 'Email address', ['email']),
    step('address', 'Home address', ['address']),
    step('phone', 'Phone number', ['phone']),
    step('accountNumber', 'Account number', ['accountNumber']),
    step('bvn', 'BVN', ['bvn'], { sensitive: true, suggestionEn: '22481905317' }),
    step('gender', 'Gender', ['gender:Male', 'gender:Female'], { answer: { kind: 'choice', multi: false, options: [{ label: 'Male', fieldId: 'gender:Male' }, { label: 'Female', fieldId: 'gender:Female' }] } }),
    step('services', 'Services', ['services:SMS', 'services:App', 'services:Card'], { answer: { kind: 'choice', multi: true, options: [{ label: 'SMS alerts', fieldId: 'services:SMS' }, { label: 'Mobile app', fieldId: 'services:App' }, { label: 'Debit card', fieldId: 'services:Card' }] } }),
  ],
};

export const practiceForm = (() => {
  const built = fromHandedForm(PRACTICE_WIRE);
  if (!built) throw new Error('expected a usable form');
  return built;
})();

export const fieldOf = (id: string): FormField => practiceForm.fields.find((f) => f.id === id)!;
export const stepIndex = (key: string) => practiceForm.steps.findIndex((s) => s.id === `${key}-step`);

/** A reader with the kiosk's shape: it knows a few phrasings, and nothing else. */
export const practiceReader: AnswerUnderstander = (field, text) => {
  const said = text.toLowerCase();
  if (field.type === 'tick') {
    const options: string[] = [];
    if (/\bsms\b/.test(said)) options.push('SMS alerts');
    if (/\bapp\b/.test(said)) options.push('Mobile app');
    if (/\bcard\b/.test(said)) options.push('Debit card');
    if (/\bwoman\b|female/.test(said)) options.push('Female');
    if (/\bman\b|\bmale\b/.test(said) && !/woman|female/.test(said)) options.push('Male');
    return options.length ? { value: options } : null;
  }
  if (field.kind === 'date') {
    const june = said.match(/\b(\d{1,2}) june 1990/);
    if (june) return { value: `${june[1].padStart(2, '0')}/06/1990` };
    if (/\bmonday\b/.test(said)) return { value: '05/06/1990', unsure: true };
    return null;
  }
  if (field.kind === 'money') return /\b5k\b/.test(said) ? { value: '5000' } : /\b250000\b/.test(said) ? { value: '250000' } : null;
  if (field.kind === 'phone') return /\d{4} \d{3} \d{4}/.test(said) ? { value: said.replace(/\D/g, '') } : null;
  if (field.kind === 'account') return /\d{10}/.test(said.replace(/\s/g, '')) ? { value: said.replace(/\D/g, '') } : null;
  if (field.kind === 'email') return /@/.test(said) ? { value: said.trim() } : null;
  return null;
};
