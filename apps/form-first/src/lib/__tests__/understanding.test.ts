// What the customer says is understood before it is written: the kiosk's reader first, then the
// hosted service (only if the reader found nothing), then — for a short box — the question again
// in simpler words. A whole sentence is never written into a date, an amount, a phone, an email,
// letter cells or a tick. The reader here is a stand-in with the same shape as the kiosk's.
import { describe, expect, it } from 'vitest';
import {
  beginFieldCorrection,
  completeCurrentAct,
  confirmReadback,
  createInitialChoreographyState,
  getAssisaCaption,
  getCurrentSuggestion,
  markCurrentActWriting,
} from '../choreography';
import { fromHandedForm } from '../handedForm';
import { applyResolved, confirmedForm, resolveAnswer, type AnswerTarget } from '../understanding';
import type { AnswerUnderstander, ChoreographyState } from '../../types/form';

const box = (id: string, label: string, section: number, y: number, more: Record<string, unknown> = {}) => ({
  id, type: 'text', page: 0, x: 0, y, w: 100, h: 20, section, label, ...more,
});
const step = (id: string, label: string, section: number, fieldIds: string[], more: Record<string, unknown> = {}) => ({
  id: `${id}-step`, section, label, promptEn: `What is your ${label.toLowerCase()}?`, promptPidgin: `Wetin be your ${label.toLowerCase()}?`,
  suggestionEn: 'x', suggestionPidgin: 'x', fieldIds, primaryFieldId: fieldIds[0], answer: { kind: 'text' }, ...more,
});

const form = (() => {
  const built = fromHandedForm({
    id: 'mini', title: 'Mini', subtitle: 'Synthetic', formCode: 'M', kind: 'uploaded-pdf', pageWidth: 595, pageHeight: 842, pageCount: 1,
    fields: [
      box('dateOfBirth', 'Date of birth', 0, 10, { kind: 'date' }),
      box('amount', 'Amount', 0, 40, { kind: 'money' }),
      box('address', 'Home address', 1, 70, { kind: 'address' }),
      { ...box('phone', 'Phone number', 1, 100, { kind: 'phone' }), type: 'cells', cellFormat: 'phone', cellCount: 11 },
      { id: 'gender:Male', type: 'tick', page: 0, x: 0, y: 130, w: 14, h: 14, section: 2, label: 'Male', tickGroup: 'gender', tickMode: 'single', tickOptionLabel: 'Male', groupLabel: 'Gender', kind: 'choice' },
      { id: 'gender:Female', type: 'tick', page: 0, x: 60, y: 130, w: 14, h: 14, section: 2, label: 'Female', tickGroup: 'gender', tickMode: 'single', tickOptionLabel: 'Female', groupLabel: 'Gender', kind: 'choice' },
    ],
    steps: [
      step('dateOfBirth', 'Date of birth', 0, ['dateOfBirth'], { simplerEn: 'When were you born? For example, 12 March 1990.', simplerPidgin: 'When dem born you? Tell me day, month and year.' }),
      step('amount', 'Amount', 0, ['amount']),
      step('address', 'Home address', 1, ['address']),
      step('phone', 'Phone number', 1, ['phone']),
      step('gender', 'Gender', 2, ['gender:Male', 'gender:Female'], { answer: { kind: 'choice', multi: false, options: [{ label: 'Male', fieldId: 'gender:Male' }, { label: 'Female', fieldId: 'gender:Female' }] } }),
    ],
  });
  if (!built) throw new Error('expected a usable form');
  return built;
})();

/** A reader with the kiosk's shape: it knows a few phrasings, and nothing else. */
const reader: AnswerUnderstander = (field, text) => {
  const said = text.toLowerCase();
  if (field.kind === 'date') {
    const june = said.match(/\b(\d{1,2}) june 1990/);
    if (june) return { value: `${june[1].padStart(2, '0')}/06/1990` };
    if (/\bmonday\b/.test(said)) return { value: '05/06/1990', unsure: true };
    if (/\btuesday\b/.test(said)) return { value: '06/06/1990', unsure: true };
    return null;
  }
  if (field.kind === 'money') {
    if (/\b5k\b|five thousand/.test(said)) return { value: '5000' };
    return null;
  }
  if (field.kind === 'phone') return { value: '08031234567' };
  if (field.kind === 'choice') return /\bgirl|woman|female\b/.test(said) ? { value: ['Female'] } : null;
  return null;
};

function settle(state: ChoreographyState): ChoreographyState {
  let current = state;
  for (let guard = 0; current.phase === 'performing' && guard < 50; guard++) {
    current = completeCurrentAct(markCurrentActWriting(current, form), form);
  }
  return current;
}

type Remote = (raw: string, target: AnswerTarget) => Promise<string | null>;
async function say(state: ChoreographyState, text: string, remote?: Remote) {
  const resolved = await resolveAnswer(state, form, text, 'en', { understand: reader, remote });
  return settle(applyResolved(state, form, text, resolved));
}
const start = () => createInitialChoreographyState(form);

describe('an answer is understood before it is written', () => {
  it('"my birthday na 5 june 1990" becomes the date, not the sentence', async () => {
    const state = await say(start(), 'my birthday na 5 june 1990');
    expect(state.values.dateOfBirth).toBe('05/06/1990');
    expect(JSON.stringify(state.values)).not.toContain('birthday');
  });

  it('"I lose 5k" and "five thousand naira" are 5000 in an amount box', async () => {
    let state = await say(start(), '5 june 1990');
    state = await say(state, 'I lose 5k');
    expect(state.values.amount).toBe('5000');
    state = await say(await say(start(), '5 june 1990'), 'five thousand naira');
    expect(state.values.amount).toBe('5000');
  });

  it('letter cells get the digits the reader gives, and ticks are ticked from the words said', async () => {
    let state = start();
    for (const words of ['5 june 1990', 'five thousand naira', '12 Allen Avenue, Ikeja', 'my number is 0803 123 4567']) state = await say(state, words);
    expect(state.values.phone).toBe('08031234567');
    expect(state.stepIndex).toBe(4);
    state = await say(state, 'I am a woman');
    expect(state.values['gender:Female']).toBe(true);
    expect(state.values['gender:Male']).toBe(false);
  });

  it('a free-text box takes the words as said when the reader has nothing better', async () => {
    let state = await say(start(), '5 june 1990');
    state = await say(state, 'five thousand naira');
    state = await say(state, 'I stay for 12 Allen Avenue, Ikeja, Lagos');
    expect(state.values.address).toBe('I stay for 12 Allen Avenue, Ikeja, Lagos');
  });
});

describe('an answer that is not understood is never written in a short box', () => {
  it('an unparseable date is left empty and the question is asked again, in simpler words', async () => {
    const state = await say(start(), 'a long time ago');
    expect(state.values.dateOfBirth).toBeUndefined();
    expect(state.phase).toBe('asking');
    expect(state.stepIndex).toBe(0);
    expect(state.lastErrorKey).toBe('not_understood');
    expect(getAssisaCaption(state, form, 'en')).toBe('I didn’t catch that. When were you born? For example, 12 March 1990.');
    expect(getAssisaCaption(state, form, 'pcm')).toContain('When dem born you?');
    // Answered properly next, it goes on as normal.
    const next = await say(state, '5 june 1990');
    expect(next.values.dateOfBirth).toBe('05/06/1990');
    expect(next.lastErrorKey).toBeNull();
  });

  it('a step with no simpler words is asked again as it was asked', async () => {
    let state = await say(start(), '5 june 1990');
    state = await say(state, 'a lot');
    expect(state.values.amount).toBeUndefined();
    expect(getAssisaCaption(state, form, 'en')).toBe('I didn’t catch that. What is your amount?');
  });

  it('a tick group that cannot be read ticks nothing', async () => {
    let state = start();
    for (const words of ['5 june 1990', 'five thousand naira', '12 Allen Avenue', '08031234567']) state = await say(state, words);
    state = await say(state, 'something else entirely');
    expect(state.values['gender:Male']).toBeUndefined();
    expect(state.values['gender:Female']).toBeUndefined();
    expect(state.lastErrorKey).toBe('not_understood');
  });

  it('asks the hosted service only when the reader found nothing, and writes nothing if it has nothing either', async () => {
    const asked: string[] = [];
    const remote: Remote = async (raw) => {
      asked.push(raw);
      return null;
    };
    await say(start(), 'my birthday na 5 june 1990', remote);
    expect(asked).toEqual([]);
    const state = await say(start(), 'a long time ago', remote);
    expect(asked).toEqual(['a long time ago']);
    expect(state.values.dateOfBirth).toBeUndefined();
    expect(state.lastErrorKey).toBe('not_understood');
  });

  it('what the hosted service makes of it goes through the reader again, so it is in the box’s format', async () => {
    const state = await say(start(), 'the day I was born', async () => '5 June 1990');
    expect(state.values.dateOfBirth).toBe('05/06/1990');
  });
});

describe('a guess is checked once', () => {
  it('asks "I heard 05/06/1990. Is that right?" and writes nothing yet', async () => {
    const state = await say(start(), 'it was monday');
    expect(state.values.dateOfBirth).toBeUndefined();
    expect(state.check?.shown).toBe('05/06/1990');
    expect(getAssisaCaption(state, form, 'en')).toBe('I heard 05/06/1990. Is that right?');
    expect(getAssisaCaption(state, form, 'pcm')).toBe('I hear 05/06/1990. Na so?');
    expect(getCurrentSuggestion(state, form, 'en')).toBe('Yes');
  });

  it('yes writes it', async () => {
    let state = await say(start(), 'it was monday');
    state = await say(state, 'yes');
    expect(state.values.dateOfBirth).toBe('05/06/1990');
    expect(state.check).toBeNull();
    expect(state.stepIndex).toBe(1);
  });

  it('anything else is the new answer', async () => {
    let state = await say(start(), 'it was monday');
    state = await say(state, 'no, 5 june 1990');
    expect(state.values.dateOfBirth).toBe('05/06/1990');
    expect(state.check).toBeNull();
    // And a new answer that is itself not understood does not keep the old guess alive.
    let again = await say(start(), 'it was monday');
    again = await say(again, 'no, never mind');
    expect(again.check).toBeNull();
    expect(again.values.dateOfBirth).toBeUndefined();
  });

  it('a corrected box is checked the same way, and is marked corrected because its value changed', async () => {
    let state = await say(start(), '5 june 1990');
    state = beginFieldCorrection(state, form, 'dateOfBirth');
    state = await say(state, 'it was tuesday');
    expect(state.check?.correctionFieldId).toBe('dateOfBirth');
    expect(state.correctedFieldIds).toEqual([]);
    state = await say(state, 'yes');
    expect(state.values.dateOfBirth).toBe('06/06/1990');
    expect(state.correctedFieldIds).toEqual(['dateOfBirth']);
  });
});

describe('what the screen reports when the customer confirms', () => {
  const finished = async () => {
    let state = start();
    for (const words of ['my birthday na 5 june 1990', 'I lose 5k', 'I stay for 12 Allen Avenue, Ikeja', 'my number is 0803 123 4567', 'I am a woman']) state = await say(state, words);
    expect(state.phase).toBe('readback');
    return state;
  };

  it('holds the boxes, the corrected ones and the time, and nothing anyone said', async () => {
    let state = await finished();
    // A real correction: the date of birth is tapped and given again, differently.
    state = beginFieldCorrection(state, form, 'dateOfBirth');
    state = await say(state, '6 june 1990');
    expect(state.phase).toBe('readback');
    state = confirmReadback(state, '2026-12-02T09:30:00.000Z', form);
    const result = confirmedForm(state, form, 'pcm', 'text', 6);
    expect(result).toEqual({
      formId: 'mini',
      language: 'pcm',
      forStaffFieldIds: [],
      values: {
        dateOfBirth: '06/06/1990',
        amount: '5000',
        address: 'I stay for 12 Allen Avenue, Ikeja',
        phone: '08031234567',
        'gender:Female': true,
      },
      correctedFieldIds: ['dateOfBirth'],
      how: 'text',
      answers: 6,
      confirmedAt: '2026-12-02T09:30:00.000Z',
    });
    // No conversation: none of the sentences that were said is there (an address is a box's own words).
    const text = JSON.stringify(result);
    expect(text).not.toContain('birthday');
    expect(text).not.toContain('I lose');
    expect(text).not.toContain('my number is');
    expect(Object.keys(result ?? {}).sort()).toEqual(['answers', 'confirmedAt', 'correctedFieldIds', 'forStaffFieldIds', 'formId', 'how', 'language', 'values']);
  });

  it('is nothing before the customer says yes', async () => {
    expect(confirmedForm(await finished(), form)).toBeNull();
  });

  it('the last line claims only what the kiosk says; without one, it is today’s line', async () => {
    const state = confirmReadback(await finished(), '2026-12-02T09:30:00.000Z', form);
    expect(getAssisaCaption(state, form, 'en')).toBe('Your form is confirmed and ready for the bank desk.');
    expect(getAssisaCaption(state, form, 'en', 'Your form is confirmed.')).toBe('Your form is confirmed.');
  });
});
