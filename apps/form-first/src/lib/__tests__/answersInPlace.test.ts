// Every answer goes to the question it was given for, a guess is checked in plain words, private
// boxes are named by what they are (a BVN is typed, masked and checked here), and a group of tick boxes
// is gone to once. The reader here is a stand-in with the same shape as the kiosk's.
import { describe, expect, it, vi } from 'vitest';
import {
  CURSOR_MOVE_MS,
  TICK_HOP_MS,
  beginFieldCorrection,
  buildActTimeline,
  buildReadbackText,
  completeCurrentAct,
  confirmReadback,
  createInitialChoreographyState,
  getAssisaCaption,
  getCurrentSuggestion,
  getQuestionSpeechText,
  giveToStaff,
  isCheckNo,
  isCheckYes,
  markCurrentActWriting,
  missingRequiredLabels,
  slotOf,
  speechPlan,
  submitCustomerInput,
} from '../choreography';
import { GOV_ID_DIGITS, boxName, govIdDigits, isGovIdBox, maskedDigits, privateKind, typeItCaption } from '../privateBox';
import { applyResolved, confirmedForm, drainQueued, resolveAnswer, type AnswerTarget } from '../understanding';
import { fieldOf, practiceForm, practiceReader, stepIndex } from './practiceForm';
import type { Act, AnswerUnderstander, ChoreographyState } from '../../types/form';

const form = practiceForm;
const read = vi.fn<AnswerUnderstander>(practiceReader);

function settle(state: ChoreographyState): ChoreographyState {
  let current = state;
  for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) {
    current = completeCurrentAct(markCurrentActWriting(current, form), form);
  }
  return current;
}

type Remote = (raw: string, target: AnswerTarget) => Promise<string | null>;
async function resolve(state: ChoreographyState, text: string, remote?: Remote) {
  return resolveAnswer(state, form, text, 'en', { understand: read, remote });
}
async function say(state: ChoreographyState, text: string, remote?: Remote) {
  const resolved = await resolve(state, text, remote);
  return settle(drainQueued(settle(applyResolved(state, form, text, resolved)), form));
}
const at = (key: string, base?: ChoreographyState): ChoreographyState => {
  const start = base ?? createInitialChoreographyState(form);
  const index = stepIndex(key);
  return { ...start, phase: 'asking', stepIndex: index, activeFieldId: form.steps[index].primaryFieldId };
};
const start = () => createInitialChoreographyState(form);
/** The question open when the ones before it are already behind them (answered or skipped). */
const behind = (key: string): ChoreographyState => ({ ...at(key), skippedStepIds: form.steps.slice(0, stepIndex(key)).map((s) => s.id) });

describe('every answer goes to the question it was given for', () => {
  it('an answer for a question that has passed is not written into the open one', async () => {
    const first = start();
    const late = await resolve(first, '6 june 1990');
    // Meanwhile the date of birth was answered and the next question is open.
    const moved = await say(first, '5 june 1990');
    expect(moved.stepIndex).toBe(stepIndex('txnDate'));
    const after = settle(applyResolved(moved, form, '6 june 1990', late));
    // It goes to the date of birth's own box (as a correction), and the open question is untouched.
    expect(after.values.dateOfBirth).toBe('06/06/1990');
    expect(after.values.txnDate).toBeUndefined();
    expect(after.values.amount).toBeUndefined();
    expect(after.correctedFieldIds).toEqual(['dateOfBirth']);
    expect(form.steps[after.stepIndex].id).toBe('txnDate-step');
    expect(after.resumeOffer).toBe(true);
  });

  it('"no" given for the email does not skip the home address once the email is behind them', async () => {
    const atEmail = behind('email');
    const no = await resolve(atEmail, 'no');
    const moved = await say(atEmail, 'no');
    expect(form.steps[moved.stepIndex].id).toBe('address-step');
    expect(moved.skippedStepIds).toContain('email-step');
    expect(moved.skippedStepIds).not.toContain('address-step');
    const after = applyResolved(moved, form, 'no', no);
    expect(after).toBe(moved);
    expect(form.steps[after.stepIndex].id).toBe('address-step');
    expect(after.values.address).toBeUndefined();
    // And a "no" for the address, given for the address, is never written into it either.
    const wrong = await say(moved, 'no');
    expect(wrong.values.address).toBeUndefined();
    expect(wrong.lastErrorKey).toBe('not_understood');
  });

  it('an answer that comes in while Assisa is writing is held, then goes to its own question', async () => {
    let state = start();
    const first = await resolve(state, '5 june 1990');
    state = applyResolved(state, form, '5 june 1990', first);
    expect(state.phase).toBe('performing');
    // Given while she writes, for the question on the screen (the date of birth).
    const late = await resolve(state, '6 june 1990');
    expect(late.slot).toBe('ask:dateOfBirth-step');
    state = applyResolved(state, form, '6 june 1990', late);
    expect(state.queued).toHaveLength(1);
    expect(state.values.dateOfBirth).toBeUndefined();
    state = settle(state);
    expect(state.stepIndex).toBe(stepIndex('txnDate'));
    expect(state.queued).toHaveLength(1);
    state = settle(drainQueued(state, form));
    expect(state.queued).toHaveLength(0);
    expect(state.values.dateOfBirth).toBe('06/06/1990');
    expect(state.values.txnDate).toBeUndefined();
    expect(state.values.amount).toBeUndefined();
  });

  it('a stale "yes" or "no" for a guess that has gone is dropped', async () => {
    const guessing = await say(start(), 'monday');
    expect(guessing.check).not.toBeNull();
    const yes = await resolve(guessing, 'yes');
    const moved = await say(guessing, 'yes');
    expect(applyResolved(moved, form, 'yes', yes)).toBe(moved);
    const stale = await resolve(guessing, 'no');
    expect(applyResolved(moved, form, 'no', stale)).toBe(moved);
  });

  it('the slot is the question on the screen', () => {
    expect(slotOf(start(), form)).toBe('ask:dateOfBirth-step');
    expect(slotOf({ ...at('phone'), resumeOffer: true }, form)).toBe('offer:phone-step');
    expect(slotOf(beginFieldCorrection(start(), form, 'amount'), form)).toBe('fix:amount');
    expect(slotOf({ ...start(), phase: 'readback' }, form)).toBe('readback');
  });

  it('the suggestion shown is the open question’s, never a box’s own question text', async () => {
    expect(getCurrentSuggestion(start(), form, 'en')).toBe('7 june 1990');
    const answered = await say(start(), '5 june 1990');
    expect(getCurrentSuggestion(answered, form, 'en')).toBe('8 june 1990');
    // A filled box that is tapped to be corrected offers its own step's sample, not "When were you born?".
    const fixing = beginFieldCorrection(answered, form, 'dateOfBirth');
    expect(getCurrentSuggestion(fixing, form, 'en')).toBe('7 june 1990');
    expect(getCurrentSuggestion(fixing, form, 'en')).not.toBe(fieldOf('dateOfBirth').placeholderSuggestion);
    // A box no step asks on its own offers nothing at all.
    expect(getCurrentSuggestion({ ...fixing, correctionFieldId: 'gender:Male' }, form, 'en')).toBeNull();
  });

  it('a bare "no" or "yes" is never written into an address', async () => {
    for (const bare of ['no', 'yes', 'Nope']) {
      const state = await say(at('address'), bare);
      expect(state.values.address).toBeUndefined();
      expect(state.lastErrorKey).toBe('not_understood');
    }
  });
});

describe('taking the offer to carry on', () => {
  const offered = (key: string) => ({ ...at(key), resumeOffer: true });

  it('only a plain yes takes it; the question is then asked as usual', async () => {
    const state = await say(offered('phone'), 'yes');
    expect(state.resumeOffer).toBe(false);
    expect(state.stepIndex).toBe(stepIndex('phone'));
    expect(state.values.phone).toBeUndefined();
  });

  it('anything else is read as the answer for the offered step, by the reader', async () => {
    const state = await say(offered('phone'), 'my number is 0803 123 4567');
    expect(state.values.phone).toBe('08031234567');
    expect(state.resumeOffer).toBe(false);
    expect(read).toHaveBeenCalledWith(expect.objectContaining({ id: 'phone' }), 'my number is 0803 123 4567', 'en');
  });

  it('a sentence that cannot be read is never written into the letter cells', async () => {
    const state = await say(offered('accountNumber'), 'my account number is zero one two');
    expect(state.values.accountNumber).toBeUndefined();
    expect(state.lastErrorKey).toBe('not_understood');
    // The question is asked again as a question, not as an offer.
    expect(state.resumeOffer).toBe(false);
    expect(getAssisaCaption(state, form, 'en')).toMatch(/^I didn’t catch that\./);
  });
});

describe('a box is corrected only when it held an answer that changed', () => {
  it('answering an empty box for the first time, by tapping it, is not a correction', async () => {
    let state = await say(start(), '5 june 1990');
    state = beginFieldCorrection(state, form, 'amount');
    state = await say(state, 'I lose 5k');
    expect(state.values.amount).toBe('5000');
    expect(state.correctedFieldIds).toEqual([]);
    expect(confirmedForm({ ...state, phase: 'confirmed' }, form)?.correctedFieldIds).toEqual([]);
  });

  it('changing a box that held a value is one; saying the same again is not', async () => {
    let state = await say(start(), '5 june 1990');
    state = await say(beginFieldCorrection(state, form, 'dateOfBirth'), '5 june 1990');
    expect(state.correctedFieldIds).toEqual([]);
    state = await say(beginFieldCorrection(state, form, 'dateOfBirth'), '6 june 1990');
    expect(state.correctedFieldIds).toEqual(['dateOfBirth']);
    // The real flow to the screen's result, with nothing set by hand.
    const done = { ...state, phase: 'confirmed' as const, confirmedAt: '2026-12-02T09:30:00.000Z' };
    expect(confirmedForm(done, form)?.correctedFieldIds).toEqual(['dateOfBirth']);
  });

  it('a tick box ticked for the first time is not a correction; changing the choice is', () => {
    let state = beginFieldCorrection(start(), form, 'gender:Female');
    expect(state.values['gender:Female']).toBe(true);
    expect(state.correctedFieldIds).toEqual([]);
    state = beginFieldCorrection(state, form, 'gender:Female');
    expect(state.correctedFieldIds).toEqual([]);
    state = beginFieldCorrection(state, form, 'gender:Male');
    expect(state.correctedFieldIds).toEqual(['gender:Male']);
  });

  it('a box typed over in the plain path is a correction only if it held a value', () => {
    const empty = beginFieldCorrection(start(), form, 'amount');
    expect(settle(submitCustomerInput(empty, form, '5000')).correctedFieldIds).toEqual([]);
    const held = beginFieldCorrection({ ...start(), values: { amount: '1000' } }, form, 'amount');
    expect(settle(submitCustomerInput(held, form, '5000')).correctedFieldIds).toEqual(['amount']);
  });
});

describe('replies to "I heard … Is that right?"', () => {
  it('knows a yes and a no in English and Pidgin', () => {
    for (const yes of ['yes', 'Yes.', 'correct', 'Correct!', 'yes it is right', 'Yes, it is correct', 'na so', 'Na so o', 'e correct', 'yeah', 'yes o', "that's right", 'right']) {
      expect(isCheckYes(yes), yes).toBe(true);
    }
    for (const no of ['no', 'No.', 'nope', 'wrong', 'not right', 'not correct', 'no be so', 'e no correct']) {
      expect(isCheckNo(no), no).toBe(true);
      expect(isCheckYes(no), no).toBe(false);
    }
    // A new answer is neither.
    for (const other of ['5 june 1990', 'no, 5 june 1990', 'it was tuesday', 'yes but 6 june']) {
      expect(isCheckYes(other), other).toBe(false);
      expect(isCheckNo(other), other).toBe(false);
    }
  });

  it('"correct", "yes it is right", "na so" and "e correct" accept the guess', async () => {
    for (const yes of ['Correct', 'yes it is right', 'na so', 'e correct']) {
      const state = await say(await say(start(), 'monday'), yes);
      expect(state.values.dateOfBirth, yes).toBe('05/06/1990');
      expect(state.check).toBeNull();
      expect(state.lastErrorKey).toBeNull();
    }
  });

  it('a no keeps the box empty and asks again; it never skips an optional box', async () => {
    for (const optional of ['txnDate', 'amount']) {
      const guessing = at(optional);
      const withGuess: ChoreographyState = { ...guessing, check: { acts: [[optional, 'x']], shown: 'x', correctionFieldId: null } };
      const state = await say(withGuess, 'no');
      expect(state.values[optional]).toBeUndefined();
      expect(state.check).toBeNull();
      expect(state.skippedStepIds).toEqual([]);
      expect(state.stepIndex).toBe(stepIndex(optional));
      expect(getAssisaCaption(state, form, 'en')).toBe(`No problem. What is your ${fieldOf(optional).label.toLowerCase()}?`);
    }
    const asked = await say(await say(start(), 'monday'), 'no');
    expect(asked.values.dateOfBirth).toBeUndefined();
    expect(asked.stepIndex).toBe(0);
    expect(getAssisaCaption(asked, form, 'pcm')).toBe('No wahala. Wetin be your date of birth?');
  });

  it('anything else is read as the new answer', async () => {
    const state = await say(await say(start(), 'monday'), 'no, 7 june 1990');
    expect(state.values.dateOfBirth).toBe('07/06/1990');
  });
});

describe('a group of tick boxes is gone to once', () => {
  it('ticks only the boxes chosen, not every box of the group', async () => {
    const gender = await resolve(at('gender'), 'I am a woman');
    expect(gender.kind === 'read' && gender.reading?.acts).toEqual([['gender:Female', true]]);
    const services = await resolve(at('services'), 'SMS and card please');
    expect(services.kind === 'read' && services.reading?.acts).toEqual([['services:SMS', true], ['services:Card', true]]);
  });

  it('clears a box ticked before that is no longer chosen, and nothing else', async () => {
    const before = { ...at('services'), values: { 'services:SMS': true, 'services:App': true } };
    const services = await resolve(before, 'card only');
    expect(services.kind === 'read' && services.reading?.acts).toEqual([['services:Card', true], ['services:SMS', false], ['services:App', false]]);
  });

  it('the cursor makes one full move to the group, then a short hop to each next box', () => {
    const fields = new Map(form.fields.map((f) => [f.id, f]));
    const acts = [['services:SMS', true], ['services:Card', true]] as const;
    const timeline = buildActTimeline(acts, fields, false);
    expect(timeline[0].moveEndMs - timeline[0].moveStartMs).toBe(CURSOR_MOVE_MS);
    expect(timeline[1].moveEndMs - timeline[1].moveStartMs).toBe(TICK_HOP_MS);
    expect(TICK_HOP_MS).toBeLessThan(CURSOR_MOVE_MS / 2);
    // Another group, or a written box, is a full move again.
    const mixed = buildActTimeline([['services:SMS', true], ['gender:Male', true], ['amount', '5000']], fields, false);
    expect(mixed.map((t) => t.moveEndMs - t.moveStartMs)).toEqual([CURSOR_MOVE_MS, CURSOR_MOVE_MS, CURSOR_MOVE_MS]);
  });
});

describe('private boxes are named by what they are', () => {
  it('knows a BVN from an account number drawn in the same cells, and a phone, an email, an address', () => {
    expect(privateKind(fieldOf('bvn'))).toBe('bvn');
    expect(privateKind(fieldOf('accountNumber'))).toBe('account');
    expect(privateKind(fieldOf('phone'))).toBe('phone');
    expect(privateKind(fieldOf('email'))).toBe('email');
    expect(privateKind(fieldOf('address'))).toBe('address');
    expect(privateKind(fieldOf('amount'))).toBeNull();
    expect(privateKind({ ...fieldOf('bvn'), id: 'nin', label: 'National Identification Number (NIN)' })).toBe('nin');
    expect(isGovIdBox(fieldOf('bvn'))).toBe(true);
    expect(isGovIdBox(fieldOf('accountNumber'))).toBe(false);
  });

  it('tapping phone, account, email or address never says BVN, and names its own field', () => {
    for (const [id, name] of [['phone', 'phone number'], ['accountNumber', 'account number'], ['email', 'email address'], ['address', 'home address']] as const) {
      for (const lang of ['en', 'pcm'] as const) {
        for (const filled of [false, true]) {
          const state = beginFieldCorrection(filled ? { ...start(), values: { [id]: 'x' } } : start(), form, id);
          const caption = getAssisaCaption(state, form, lang);
          expect(caption, `${id} ${lang} ${filled}`).not.toMatch(/bvn|verification/i);
          expect(caption.toLowerCase(), `${id} ${lang} ${filled}`).toContain(name);
        }
      }
    }
    // While it is being written, too.
    const writing = settle({ ...at('phone'), phase: 'performing', pendingActs: [['phone', '08031234567']], pendingActIndex: 0, activeFieldId: 'phone' });
    expect(writing.phase).toBe('asking');
    const mid: ChoreographyState = { ...at('phone'), phase: 'performing', pendingActs: [['phone', '08031234567']], pendingActIndex: 0, activeFieldId: 'phone' };
    expect(getAssisaCaption(mid, form, 'en')).toBe('Entering your Phone number privately…');
  });

  it('a reply that is not understood in a private box shows a clear line, not nothing', async () => {
    for (const key of ['phone', 'accountNumber', 'email']) {
      const state = await say(at(key), 'blah blah');
      expect(state.lastErrorKey, key).toBe('not_understood');
      expect(getAssisaCaption(state, form, 'en'), key).toMatch(/^I didn’t catch that\./);
      expect(getAssisaCaption(state, form, 'en'), key).not.toMatch(/bvn/i);
    }
  });

  it('a private number is never in the words sent to her voice: it is checked on the screen', () => {
    const values = { bvn: '22481905317', phone: '08031234567', accountNumber: '0123456789', email: 'a@b.ng', address: '12 Allen Avenue' };
    const text = buildReadbackText(form, values, 'en');
    for (const name of ['BVN', 'Phone number', 'Account number']) expect(text).toContain(`Please check the ${name} on the screen.`);
    for (const secret of ['5317', '4567', '6789']) expect(text).not.toContain(secret);
    // An address and an email are said.
    expect(text).toContain('12 Allen Avenue');
    expect(text).toContain('a@b.ng');
    expect(buildReadbackText(form, { bvn: '22481905317' }, 'pcm')).toBe('Abeg check the BVN for the screen.');
    // Said from her recordings instead: not mentioned twice.
    expect(buildReadbackText(form, values, 'en', new Set(['bvn', 'phone', 'accountNumber']))).not.toContain('Please check');
  });

  it('a phone or account box is known by what it is, not marked private and with only some of its digits', () => {
    const plain = { ...fieldOf('address'), sensitive: false, kind: undefined, id: 'pdf_p1_f1' };
    const said = (label: string, value: string, more = {}) => buildReadbackText({ ...form, fields: [{ ...plain, label, ...more }] }, { pdf_p1_f1: value }, 'en');
    expect(said('Mobile Phone Number', '080355')).toBe('Please check the Mobile Phone Number on the screen.');
    expect(said('Contact', '080355', { type: 'cells', cellFormat: 'phone' })).toBe('Please check the Contact on the screen.');
    expect(said('Account number', '01234')).toBe('Please check the Account number on the screen.');
    // Words are said, and so are an ordinary date and a large amount.
    expect(said('Account name', 'Ada Obi')).toBe('Account name: Ada Obi.');
    expect(said('Start date', '05/06/1990')).toBe('Start date: 5 June 1990.');
    expect(said('Amount', '12500000', { type: 'cells', cellFormat: 'amount' })).toBe('Amount: 12,500,000 Naira.');
  });

  it('a long number in an ordinary box is not sent either, however it is spaced', () => {
    for (const number of ['0803 123 4567', '080-3123-4567', 'A 0123456789', '0803,555,1234', '0803/555/1234', '0803 — 555 — 1234']) {
      const text = buildReadbackText(form, { address: number }, 'en');
      expect(text, number).not.toMatch(/\d/);
      expect(text, number).toContain('on the screen');
    }
  });
});

describe('a BVN or NIN is typed, masked, checked here, and can be given to staff', () => {
  const eleven = '22481905317';

  it('the caption says to type it and that it will not be said out loud', () => {
    const asking = at('bvn');
    expect(getAssisaCaption(asking, form, 'en')).toBe('Type your BVN; I’ll only say the last four digits.');
    expect(typeItCaption(fieldOf('bvn'), 'pcm')).toBe('Type your BVN; na only the last four digits I go call.');
    expect(getAssisaCaption(beginFieldCorrection(asking, form, 'bvn'), form, 'en')).toBe('Type your BVN; I’ll only say the last four digits.');
    expect(boxName(fieldOf('bvn'), 'en')).toBe('BVN');
  });

  it('is masked: all but the last four digits', () => {
    expect(maskedDigits(eleven)).toBe('•••••••5317');
    expect(maskedDigits(eleven)).toHaveLength(11);
    expect(maskedDigits(eleven)).not.toContain('2248');
  });

  it('is exactly 11 digits, checked on the device: anything else is asked for again, with a clear line', async () => {
    expect(GOV_ID_DIGITS).toBe(11);
    expect(govIdDigits('2248 1905 317')).toBe(eleven);
    expect(govIdDigits('my bvn is 22481905317')).toBe(eleven);
    expect(govIdDigits('2248190531')).toBeNull();
    expect(govIdDigits('224819053171')).toBeNull();
    for (const bad of ['2248190531', '224819053171', 'my bvn', 'no']) {
      const state = await say(at('bvn'), bad);
      expect(state.values.bvn, bad).toBeUndefined();
      expect(state.lastErrorKey, bad).toBe('not_understood');
      expect(getAssisaCaption(state, form, 'en'), bad).toBe('That isn’t 11 digits. Type your 11-digit BVN again; I’ll only say the last four.');
    }
    // The same check without the kiosk's reader (the plain path).
    const plain = submitCustomerInput(at('bvn'), form, '2248190531');
    expect(plain.values.bvn).toBeUndefined();
    expect(plain.lastErrorKey).toBe('not_understood');
    // And when it is tapped and corrected.
    const fixing = submitCustomerInput(beginFieldCorrection({ ...start(), values: { bvn: eleven } }, form, 'bvn'), form, '123');
    expect(fixing.values.bvn).toBe(eleven);
    expect(fixing.lastErrorKey).toBe('not_understood');
    const good = await say(at('bvn'), 'my bvn is 2248 1905 317');
    expect(good.values.bvn).toBe(eleven);
  });

  it('is never given to the reader, never sent to the hosted service, never said by the cloud voice', async () => {
    read.mockClear();
    const remote = vi.fn<Remote>(async () => '22481905317');
    await say(at('bvn'), 'my bvn is eleven digits', remote);
    await say(at('bvn'), eleven, remote);
    await say(at('phone'), 'blah', remote);
    await say(at('address'), 'somewhere near the market', remote);
    expect(remote).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'bvn' }), expect.anything(), expect.anything());
    // Not in the caption or the line said aloud while it is checked, written or read back.
    const filled = await say(at('bvn'), eleven);
    for (const state of [filled, beginFieldCorrection(filled, form, 'bvn'), at('bvn')]) {
      expect(getAssisaCaption(state, form, 'en')).not.toContain(eleven);
      expect(speechPlan(state, form, 'en').text).not.toContain(eleven);
    }
    expect(speechPlan(at('bvn'), form, 'en')).toEqual({ text: 'Type your BVN; I’ll only say the last four digits.', shown: 'Type your BVN; I’ll only say the last four digits.' });
  });

  it('can be given to staff instead: the box stays empty, the form goes on, the form can still be confirmed', async () => {
    let state = giveToStaff(behind('bvn'), form);
    expect(state.values.bvn).toBeUndefined();
    expect(state.forStaffFieldIds).toEqual(['bvn']);
    expect(state.stepIndex).toBe(stepIndex('gender'));
    expect(state.skippedStepIds).toContain('bvn-step');
    expect(missingRequiredLabels(form, {}, state.forStaffFieldIds)).not.toContain('Bank Verification Number (BVN)');
    expect(missingRequiredLabels(form, {})).toContain('Bank Verification Number (BVN)');
    // It is on what the customer confirmed, so the staff side can say so.
    const done = { ...state, phase: 'confirmed' as const };
    expect(confirmedForm(done, form)?.forStaffFieldIds).toEqual(['bvn']);
    expect(confirmedForm(done, form)?.values.bvn).toBeUndefined();
    // Typing it later takes it back from staff.
    state = settle(submitCustomerInput(beginFieldCorrection(state, form, 'bvn'), form, eleven));
    expect(state.values.bvn).toBe(eleven);
    expect(state.forStaffFieldIds).toEqual([]);
  });

  it('a tapped BVN that was given to staff, and a value already in it, are emptied by the same choice', async () => {
    let state = await say(at('bvn'), eleven);
    state = giveToStaff(beginFieldCorrection(state, form, 'bvn'), form);
    expect(state.values.bvn).toBeUndefined();
    expect(state.forStaffFieldIds).toEqual(['bvn']);
    // Not for any other box.
    expect(giveToStaff(at('phone'), form)).toEqual(at('phone'));
  });
});

describe('what is said aloud', () => {
  it('a guess is said in full, so that a customer who only listens can say yes or no', async () => {
    const guessing = await say(start(), 'monday');
    expect(getAssisaCaption(guessing, form, 'en')).toBe('I heard 05/06/1990. Is that right?');
    expect(speechPlan(guessing, form, 'en').text).toBe('I heard 5 June 1990. Is that right?');
    expect(speechPlan(guessing, form, 'pcm').text).toBe('I hear 5 June 1990. Na so?');
  });

  it('in Bank Privacy Mode a guess is on the screen, and only a fixed line is said', async () => {
    const guessing = await say(start(), 'monday');
    expect(speechPlan(guessing, form, 'en', true)).toEqual({ text: 'Please look at the screen. Is that right?', shown: 'I heard 05/06/1990. Is that right?' });
    // A question is the form's own wording: it is said, also when an answer ("no") is found inside its words.
    const answered = { ...start(), values: { address: 'what', accountNumber: 'is' } };
    expect(speechPlan(answered, form, 'en', true).text).toBe(getQuestionSpeechText(answered, form, 'en'));
  });

  it('a guess at a private number is never sent to her voice', async () => {
    const guessing = await say(start(), 'monday');
    const phone = { ...guessing, check: { ...guessing.check!, shown: '0803 123 4567', acts: [['phone', '08031234567']] as Act[] } };
    expect(speechPlan(phone, form, 'en').text).toBe('Please look at the screen. Is that right?');
  });

  it('the read-back says which question a tick answers, once', () => {
    const ticks = form.fields.filter((f) => f.type === 'tick');
    const two = ticks.map((f) => ({ ...f, groupLabel: 'Services' })).slice(0, 2);
    const text = buildReadbackText({ ...form, fields: two }, Object.fromEntries(two.map((f) => [f.id, true])), 'en');
    expect(text).toBe(`Services: ${two.map((f) => `${f.tickOptionLabel ?? f.label}.`).join(' ')}`);
  });

  it('the read-back says a date in words', async () => {
    const answered = await say(start(), '5 june 1990');
    expect(buildReadbackText(form, answered.values, 'en')).toContain('5 June 1990');
  });

  it('a confirmed form is for the form that was filled, in the language in use', async () => {
    let state = start();
    state = settle({ ...state, values: { dateOfBirth: '05/06/1990' }, phase: 'readback', stepIndex: form.steps.length });
    state = confirmReadback(state, '2026-12-02T09:30:00.000Z');
    expect(confirmedForm(state, form, 'pcm')).toMatchObject({ formId: 'practice', language: 'pcm' });
  });
});
