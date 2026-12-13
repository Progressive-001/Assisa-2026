// @vitest-environment jsdom
// Assisa introduces a form before the first question: what it is, what it is for, how long it takes. Said
// once, in the current language, with no listening open, and the customer's first answer (typed or
// said) or a tap on a box ends it without losing anything. No introduction, or the landing film: nothing changes.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

type Capture = { onTranscript: (text: string) => void; onEnd: () => void };
const captures: Capture[] = [];
const said: Array<{ text: string; end?: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: Capture) => {
    captures.push(options);
    return { stop: () => options.onEnd() };
  },
}));
vi.mock('../../lib/speech', () => ({
  speakingLevel: () => 0,
  isSounding: () => false,
  onSoundChange: () => () => undefined,
  speakAsAssisa: (text: string, end?: () => void) => {
    said.push({ text, end });
    return true;
  },
  stopSpeaking: () => undefined,
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INTRO = {
  en: 'This is the practice form. I will ask about 13 questions; it takes about 3 minutes. Let us start.',
  pcm: 'Na the practice form be dis. I go ask you like 13 questions; e go take like 3 minutes. Make we start.',
};
const WITH_INTRO = { ...PRACTICE_WIRE, intro: INTRO };

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) }));
  vi.stubGlobal('fetch', fetchMock);
  captures.length = 0;
  said.length = 0;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={WITH_INTRO} localOnly understand={practiceReader} {...props} />);
const caption = () => screen.getByTestId('assisa-caption').textContent ?? '';
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? '';
const typingBox = () => screen.getByLabelText('Type your answer') as HTMLInputElement;
const finishSpeaking = async () => {
  await act(async () => said[said.length - 1].end?.());
};

describe('the introduction', () => {
  it('is the caption and is said first, once; then the first question', async () => {
    open();
    await wait(100);
    expect(caption()).toContain(INTRO.en);
    expect(said.map((s) => s.text)).toEqual([INTRO.en]);
    await finishSpeaking();
    await wait(5000); // it stays long enough to read, even when her voice ends at once
    expect(caption()).toMatch(/date of birth/i);
    expect(said.map((s) => s.text)).toEqual([INTRO.en, 'What is your date of birth?']);
    // Never again for this form: not after the next question, not after time passes.
    await wait(20_000);
    expect(said.filter((s) => s.text === INTRO.en)).toHaveLength(1);
  });

  it('stays long enough to read when her voice ends at once (no voice, a blocked speaker)', async () => {
    open();
    await wait(100);
    await finishSpeaking();
    await wait(2000);
    expect(caption()).toContain(INTRO.en);
    await wait(3000);
    expect(caption()).toMatch(/date of birth/i);
  });

  it('is said in Pidgin when the visitor chose Pidgin', async () => {
    open({ initialLanguage: 'pcm' });
    await wait(100);
    expect(caption()).toContain(INTRO.pcm);
    expect(said[0].text).toBe(INTRO.pcm);
  });

  it('opens no listening, with hands-free on, until the first question is open', async () => {
    open({ handsFree: true });
    await wait(500);
    expect(captures).toHaveLength(0);
    await finishSpeaking();
    await wait(5000);
    // The first question is now being said; listening is held for it as it always was.
    expect(said[said.length - 1].text).toMatch(/date of birth/i);
    expect(captures.length).toBeGreaterThan(0);
  });

  it('an answer typed during it goes to the first question', async () => {
    const user = userEvent.setup({ delay: null });
    open();
    await wait(100);
    expect(caption()).toContain(INTRO.en);
    await user.click(typingBox());
    await user.keyboard('7 june 1990');
    await user.keyboard('{Enter}');
    await wait(4000);
    expect(box('dateOfBirth')).toContain('1990');
    expect(caption()).not.toContain(INTRO.en);
    expect(said.filter((s) => s.text === INTRO.en)).toHaveLength(1);
  });

  it('an answer said during it (the mic) goes to the first question too', async () => {
    open();
    await wait(100);
    fireEvent.click(screen.getByTestId('mic-button'));
    await wait(100);
    // The first question is on the screen, not said over the customer.
    expect(caption()).toMatch(/date of birth/i);
    expect(said.map((s) => s.text)).toEqual([INTRO.en]);
    await act(async () => {
      captures[captures.length - 1].onTranscript('7 june 1990');
      captures[captures.length - 1].onEnd();
    });
    await wait(4000);
    expect(box('dateOfBirth')).toContain('1990');
  });

  it('after the mic cut it short, what she says next on that question is still said', async () => {
    open();
    await wait(100);
    fireEvent.click(screen.getByTestId('mic-button'));
    await wait(100);
    // Not a date: she asks again, out loud.
    await act(async () => {
      captures[captures.length - 1].onTranscript('banana');
      captures[captures.length - 1].onEnd();
    });
    await wait(4000);
    expect(said.length).toBeGreaterThan(1);
  });

  it('in Bank Privacy Mode is on the screen, and a fixed, approved line is said', async () => {
    open({ privacyMode: true });
    await wait(100);
    expect(caption()).toContain(INTRO.en);
    expect(said[0].text).toBe('I’ll help you fill this form. I’ll ask one question at a time. Let’s start.');
  });

  it('is not started again when the screen learns it is not in Bank Privacy Mode after all', async () => {
    const page = open({ listen: 'on-device' });
    await wait(100);
    page.rerender(<TryPage formId="practice" initialForm={WITH_INTRO} localOnly understand={practiceReader} listen="cloud" />);
    await wait(100);
    expect(said).toHaveLength(1);
  });

  it('gives way to the first question even when her voice never ends', async () => {
    open();
    await wait(100);
    await wait(10_000);
    expect(caption()).toContain(INTRO.en);
    await wait(20_000);
    expect(caption()).toMatch(/date of birth/i);
  });

  it('a tap on a box skips it and goes to that box', async () => {
    open();
    await wait(100);
    fireEvent.click(screen.getByLabelText(/^Edit Home address/));
    await wait(100);
    expect(caption()).not.toContain(INTRO.en);
    expect(said[said.length - 1].text).not.toBe(INTRO.en);
    expect(said[said.length - 1].text).toMatch(/home address/i);
  });

  it('with her voice off it is the caption only, then the first question comes by itself', async () => {
    open({ voiceOn: false });
    await wait(100);
    expect(said).toHaveLength(0);
    expect(caption()).toContain(INTRO.en);
    await wait(10_000);
    expect(caption()).toMatch(/date of birth/i);
    expect(said).toHaveLength(0);
  });

  it('is shown again to the next customer when the form is started over', async () => {
    open();
    await wait(100);
    await finishSpeaking();
    await wait(5000);
    expect(caption()).toMatch(/date of birth/i);
    fireEvent.click(screen.getByLabelText('Form details and Read it to me'));
    fireEvent.click(screen.getByLabelText(/Start over|Return to bank form/));
    await wait(100);
    expect(caption()).toContain(INTRO.en);
  });
});

describe('without an introduction, and in the film', () => {
  it('a form with no introduction goes straight to the first question', async () => {
    open({ initialForm: PRACTICE_WIRE });
    await wait(100);
    expect(caption()).toMatch(/date of birth/i);
    expect(said.map((s) => s.text)).toEqual(['What is your date of birth?']);
  });

  it('the landing film (embedded, silent) never hears it', async () => {
    open({ embedded: true, silent: true });
    await wait(100);
    expect(caption()).toMatch(/date of birth/i);
    expect(said).toHaveLength(0);
  });
});
