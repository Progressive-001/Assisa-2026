// The screen itself (TryPage), run as a function with a tiny stand-in for React's hooks and the
// network and the voices stubbed: nothing is drawn, nothing is called, nothing is spent. What it
// proves is what the screen does with an answer: the guard first, no hosted call in a practice run,
// the kiosk told once, and no answer of the customer's ever sent to the cloud voice.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FloatingControls } from '../../components/FloatingControls';
import { FormStage } from '../../components/FormStage';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { REVEAL_S } from '../../lib/privateBox';
import type { AnswerGuard } from '../../lib/secrets';
import type { ConfirmedForm } from '../../types/form';
import { findAll, mount, type Mounted } from './hookRuntime';
import { TryPage, type TryPageProps } from '../TryPage';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const hooks = await import('./hookRuntime');
  return { ...actual, useState: hooks.useState, useRef: hooks.useRef, useMemo: hooks.useMemo, useCallback: hooks.useCallback, useEffect: hooks.useEffect, useLayoutEffect: hooks.useLayoutEffect };
});
vi.mock('../../components/FloatingControls', () => ({ FloatingControls: function FloatingControls() { return null; } }));
vi.mock('../../components/FormStage', () => ({ FormStage: function FormStage() { return null; } }));
vi.mock('../../components/AssisaCursor', () => ({ AssisaCursor: function AssisaCursor() { return null; } }));
vi.mock('../../index.css', () => ({}));

interface Controls {
  phase: string;
  caption: string;
  suggestion: string | null;
  suggestionLabel?: string;
  inputMasked?: boolean;
  inputValue: string;
  voiceError: string | null;
  onSubmitInput: (value: string) => Promise<void> | void;
  onTapSuggestion: (value: string) => Promise<void> | void;
  onConfirmYes: () => void;
  onToggleLanguage: () => void;
  onReadToMe: () => void;
  onGiveToStaff?: () => void;
  reveal?: { shown: boolean; seconds: number; onToggle: () => void };
}
interface Stage {
  values: Record<string, string | boolean>;
  revealedFieldIds: string[];
  correctedFieldIds: string[];
}

let page: Mounted<TryPageProps> | undefined;
const controls = () => findAll(page?.output, FloatingControls)[0].props as unknown as Controls;
const stage = () => findAll(page?.output, FormStage)[0].props as unknown as Stage;

const fetchMock = vi.fn();
const spoken: string[] = [];
const ttsTexts = () => fetchMock.mock.calls.filter(([url]) => url === '/api/tts').map(([, init]) => (JSON.parse(String((init as RequestInit).body)) as { text: string }).text);
const otherCalls = () => fetchMock.mock.calls.filter(([url]) => url !== '/api/tts');

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  spoken.length = 0;
  fetchMock.mockImplementation(async (url: string) => {
    if (url === '/api/tts') return { ok: false, status: 503, body: null, headers: new Headers() };
    if (url === '/api/demo/forms/other/form-first') return { ok: true, status: 200, json: async () => PRACTICE_WIRE };
    return { ok: true, status: 200, json: async () => ({ mock: true }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; onend?: () => void; onerror?: () => void; rate = 1; pitch = 1; voice = null; constructor(text: string) { this.text = text; } });
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({ matches: /reduced-motion/.test(query), addEventListener: () => undefined, removeEventListener: () => undefined }),
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getSelection: () => ({ removeAllRanges: () => undefined }),
    location: { search: '', pathname: '/try' },
    sessionStorage: { getItem: () => null, removeItem: () => undefined, setItem: () => undefined },
    setTimeout: (...args: Parameters<typeof setTimeout>) => globalThis.setTimeout(...args),
    clearTimeout: (id: Parameters<typeof clearTimeout>[0]) => globalThis.clearTimeout(id),
    speechSynthesis: { getVoices: () => [], cancel: () => undefined, speak: (u: { text: string; onend?: () => void }) => { spoken.push(u.text); u.onend?.(); } },
  });
});

afterEach(() => {
  page?.unmount();
  page = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = (props: Partial<TryPageProps> = {}) => {
  page = mount<TryPageProps>(TryPage, { formId: 'practice', initialForm: PRACTICE_WIRE, silent: true, ...props });
  return page;
};
const flush = async (ms = 5) => {
  await vi.advanceTimersByTimeAsync(ms);
};
/** Let Assisa finish writing (reduced motion: no waiting), and any held answer be applied. */
const finishWriting = async () => {
  for (let i = 0; i < 80 && controls().phase === 'performing'; i++) await flush(5);
  await flush(5);
};
const say = async (text: string) => {
  await controls().onSubmitInput(text);
  await flush();
  await finishWriting();
};

const toBvn = async () => {
  for (const words of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await say(words);
};

describe('the screen asks the guard first', () => {
  it('a secret is refused before anything reads it, keeps it or sends it anywhere', async () => {
    const guard = vi.fn<AnswerGuard>((text) => ({ refused: /\bpin\b/i.test(text), line: 'I never need your PIN.' }));
    const understand = vi.fn(practiceReader);
    open({ guard, understand });
    const before = controls().caption;
    await say('my pin is 1234');
    expect(guard).toHaveBeenCalledTimes(1);
    expect(understand).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(controls().caption).toBe('I never need your PIN.');
    expect(controls().phase).toBe('asking');
    expect(stage().values).toEqual({});
    expect(before).toBe('What is your date of birth?');
    // A safe answer is checked by the guard, and only then read.
    await say('5 june 1990');
    expect(guard).toHaveBeenCalledTimes(2);
    expect(understand).toHaveBeenCalled();
    expect(Math.min(...understand.mock.invocationCallOrder)).toBeGreaterThan(guard.mock.invocationCallOrder[1]);
    expect(stage().values.dateOfBirth).toBe('05/06/1990');
  });

  it('without the kiosk’s guard, the built-in check still refuses a PIN', async () => {
    open({ understand: practiceReader });
    await say('my PIN is 4821');
    expect(stage().values).toEqual({});
    expect(controls().caption).toMatch(/PIN/);
  });
});

describe('a practice run makes no hosted call', () => {
  it('localOnly: nothing is sent anywhere, with or without the kiosk’s reader', async () => {
    open({ localOnly: true, understand: practiceReader });
    await say('a long time ago');
    expect(fetchMock).not.toHaveBeenCalled();
    page?.unmount();
    open({ localOnly: true });
    await say('some day');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('not localOnly: the hosted service is asked only when the reader found nothing', async () => {
    open({ understand: practiceReader });
    await say('5 june 1990');
    expect(otherCalls()).toHaveLength(0);
    await say('skip');
    await say('a long time ago');
    expect(otherCalls().map(([url]) => url)).toEqual(['/api/understand']);
  });

  it('a private box is never sent to the hosted service, in or out of a practice run', async () => {
    open({ understand: practiceReader });
    await toBvn();
    await say('my bvn is 2248 1905 317');
    expect(otherCalls().every(([, init]) => !/2248|22481905317|0803|0123456789|Allen/.test(String((init as RequestInit | undefined)?.body ?? '')))).toBe(true);
    expect(stage().values.bvn).toBe('22481905317');
  });
});

describe('the kiosk is told once, with what was filled in and in which language', () => {
  it('says yes at the read-back: onConfirmed fires once, however often the screen draws again', async () => {
    const first = vi.fn<(result: ConfirmedForm) => void>();
    open({ understand: practiceReader, onConfirmed: first });
    await toBvn();
    controls().onGiveToStaff?.();
    await flush();
    controls().onToggleLanguage();
    await flush();
    await say('I am a woman');
    await say('SMS and card please');
    expect(controls().phase).toBe('readback');
    expect(first).not.toHaveBeenCalled();
    controls().onConfirmYes();
    await flush();
    expect(first).toHaveBeenCalledTimes(1);
    const result = first.mock.calls[0][0];
    expect(result.formId).toBe('practice');
    // The language in use at the confirmation (Pidgin was chosen on the form screen).
    expect(result.language).toBe('pcm');
    expect(result.forStaffFieldIds).toEqual(['bvn']);
    expect(result.values.bvn).toBeUndefined();
    expect(result.values.dateOfBirth).toBe('05/06/1990');
    expect(result.correctedFieldIds).toEqual([]);
    expect(Object.keys(result).sort()).toEqual(['answers', 'confirmedAt', 'correctedFieldIds', 'forStaffFieldIds', 'formId', 'how', 'language', 'values']);
    // A count of the answers given (the seven typed and the two sentences after), never what they said.
    expect(result.answers).toBe(9);
    // A new handler on a later draw is not called for the same confirmation, and nor is the first again.
    const second = vi.fn();
    page?.rerender({ formId: 'practice', initialForm: PRACTICE_WIRE, silent: true, understand: practiceReader, onConfirmed: second });
    await flush(50);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('is not told before the customer says yes', async () => {
    const onConfirmed = vi.fn();
    open({ understand: practiceReader, onConfirmed });
    await say('5 june 1990');
    await flush(100);
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});

describe('what is said aloud', () => {
  it('no answer of the customer’s ever reaches the cloud voice; the guess check is said on the device, value included', async () => {
    open({ understand: practiceReader, silent: false });
    await flush();
    expect(ttsTexts()).toEqual(['What is your date of birth?']);
    await say('monday');
    expect(controls().caption).toBe('I heard 05/06/1990. Is that right?');
    await say('na so');
    for (const words of ['skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await say(words);
    controls().onGiveToStaff?.();
    await flush();
    await say('I am a woman');
    await say('SMS and card please');
    expect(controls().phase).toBe('readback');

    const cloud = ttsTexts();
    expect(cloud.join('\n')).not.toContain('Is that right?');
    // The whole line, value included, was spoken by the device's own voice.
    expect(spoken).toContain('I heard 05/06/1990. Is that right?');
    expect(cloud).toContain('Type your BVN; I’ll only say the last four digits.');
    for (const answer of ['monday', '05/06/1990', '5 june', '12 Allen Avenue', 'Allen', '0803', '08031234567', '0123456789', 'woman', 'SMS and card']) {
      expect(cloud.join('\n'), answer).not.toContain(answer);
    }
    // "Read it to me" holds every answer: it is said on the device, never by the cloud voice.
    const callsBefore = ttsTexts().length;
    controls().onReadToMe();
    await flush();
    expect(ttsTexts()).toHaveLength(callsBefore);
    expect(spoken.join(' ')).toContain('05/06/1990');
    expect(spoken.join(' ')).not.toContain('08031234567');
  });
});

describe('every answer goes to the question it was given for', () => {
  it('an answer from a screen that has since moved on is not written into the open question', async () => {
    open({ understand: practiceReader });
    const staleSubmit = controls().onSubmitInput;
    const staleTap = controls().onTapSuggestion;
    expect(controls().suggestion).toBe('7 june 1990');
    await say('5 june 1990');
    // The open question is the transaction date now.
    expect(controls().caption).toBe('What is your transaction date?');
    // The earlier screen's own suggestion is tapped late: it is the date of birth's answer.
    await staleTap('7 june 1990');
    await flush();
    await finishWriting();
    expect(stage().values.dateOfBirth).toBe('07/06/1990');
    expect(stage().values.txnDate).toBeUndefined();
    expect(stage().correctedFieldIds).toEqual(['dateOfBirth']);
    // A late answer typed on the earlier screen goes to the date of birth too.
    await staleSubmit('8 june 1990');
    await flush();
    await finishWriting();
    expect(stage().values.dateOfBirth).toBe('08/06/1990');
    expect(stage().values.txnDate).toBeUndefined();
    expect(stage().values.amount).toBeUndefined();
  });

  it('the suggestion shown always belongs to the question shown', async () => {
    open({ understand: practiceReader });
    expect(controls().suggestion).toBe('7 june 1990');
    await say('5 june 1990');
    expect(controls().suggestion).toBe('8 june 1990');
    await say('skip');
    expect(controls().caption).toBe('What is your amount?');
    expect(controls().suggestion).toBe('sample amount');
  });

  it('a reader for the form the kiosk handed over is not used on another form', async () => {
    const understand = vi.fn(practiceReader);
    // The screen was asked for "other", but what it got is the practice form: the reader does not fit it.
    open({ formId: 'other', initialForm: undefined, understand });
    await flush(20);
    await flush(20);
    expect(controls().caption).toBe('What is your date of birth?');
    await say('5 june 1990');
    expect(understand).not.toHaveBeenCalled();
  });
});

describe('a BVN or NIN on the screen', () => {
  it('is typed (masked as typed), checked as 11 digits, never said, and can be given to staff', async () => {
    open({ understand: practiceReader });
    await toBvn();
    expect(controls().caption).toBe('Type your BVN; I’ll only say the last four digits.');
    expect(controls().inputMasked).toBe(true);
    expect(controls().suggestion).toBe('22481905317');
    expect(controls().suggestionLabel).toBe('•••••••5317');
    expect(controls().onGiveToStaff).toBeTypeOf('function');
    // The microphone is not offered for it: cloud listening never hears it.
    await say('2248190531');
    expect(stage().values.bvn).toBeUndefined();
    expect(controls().caption).toBe('That isn’t 11 digits. Type your 11-digit BVN again; I’ll only say the last four.');
    await say('22481905317');
    expect(stage().values.bvn).toBe('22481905317');
    expect(otherCalls()).toHaveLength(0);
    // Another question: typed in the ordinary way.
    expect(controls().inputMasked).toBe(false);
    expect(controls().onGiveToStaff).toBeUndefined();
  });

  it('can be seen for a few seconds, then hides again by itself', async () => {
    open({ understand: practiceReader });
    await toBvn();
    expect(controls().reveal).toBeUndefined();
    await say('22481905317');
    expect(controls().reveal?.shown).toBe(false);
    expect(stage().revealedFieldIds).toEqual([]);
    controls().reveal?.onToggle();
    await flush();
    expect(controls().reveal?.shown).toBe(true);
    expect(stage().revealedFieldIds).toEqual(['bvn']);
    await flush(REVEAL_S * 1000 - 100);
    expect(stage().revealedFieldIds).toEqual(['bvn']);
    await flush(200);
    expect(stage().revealedFieldIds).toEqual([]);
    expect(controls().reveal?.shown).toBe(false);
  });

  it('giving it to staff leaves the box empty and goes on', async () => {
    open({ understand: practiceReader });
    await toBvn();
    controls().onGiveToStaff?.();
    await flush();
    expect(stage().values.bvn).toBeUndefined();
    expect(controls().caption).toMatch(/gender/i);
  });
});
