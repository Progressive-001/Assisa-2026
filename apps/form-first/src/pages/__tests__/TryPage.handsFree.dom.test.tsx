// @vitest-environment jsdom
// Hands-free conversation, drawn for real (jsdom) with a fake recorder and a fake voice: listening opens
// by itself after the question, answers go in with no tap, she can be talked over, silence pauses it,
// private boxes are never listened for, and without the prop the microphone only opens when tapped.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

type Capture = {
  expect?: string;
  hold?: () => boolean;
  waitMs?: number;
  onSpeechStart?: () => void;
  onHeard?: () => void;
  onSilence?: () => void;
  onDenied?: () => void;
  reject?: (text: string) => boolean;
  onRejected?: () => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
  stopped: boolean;
};
const captures: Capture[] = [];
const said: Array<{ text: string; end?: () => void }> = [];
const stopped = vi.fn();
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: Capture) => {
    const capture = { ...options, stopped: false };
    captures.push(capture);
    return { stop: () => { capture.stopped = true; options.onEnd(); } };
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
  stopSpeaking: () => stopped(),
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) }));
  vi.stubGlobal('fetch', fetchMock);
  captures.length = 0;
  said.length = 0;
  stopped.mockClear();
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
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} localOnly understand={practiceReader} handsFree {...props} />);
const typingBox = () => screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/) as HTMLInputElement;
const line = () => screen.getByTestId('listening-line').textContent ?? '';
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? '';
const mic = () => screen.getByTestId('mic-button');
const typist = () => userEvent.setup({ delay: null });
const current = () => captures[captures.length - 1];
const answer = async (user: ReturnType<typeof typist>, text: string) => {
  await user.click(typingBox());
  await user.keyboard(text);
  await user.keyboard('{Enter}');
  await wait(4000);
};
/** She finishes saying her line. */
const finishSpeaking = async () => {
  await act(async () => said[said.length - 1].end?.());
};
/** The customer said something and it was written. */
const heard = async (c: Capture, text: string) => {
  await act(async () => {
    c.onSpeechStart?.();
    c.onHeard?.();
    c.onTranscript(text);
    c.onEnd();
  });
  await wait(4000);
};

describe('listening opens by itself', () => {
  it('opens for the first question, held while she talks, with the 8 s wait', async () => {
    open();
    await wait(100);
    expect(captures).toHaveLength(1);
    expect(said[0].text).toMatch(/date of birth/i);
    // She is talking: only a cut-in may start an answer.
    expect(current().hold?.()).toBe(true);
    expect(current().waitMs).toBe(8_000);
    expect(line()).toContain('Assisa is speaking');
    await finishSpeaking();
    expect(current().hold?.()).toBe(false);
    expect(captures).toHaveLength(1); // no second recording
    expect(line()).toContain('I’m listening');
    expect(mic().getAttribute('title')).toBe('Listening on');
  });

  it('with her voice off, it listens at once; the mute never stops listening', async () => {
    open({ voiceOn: false });
    await wait(100);
    expect(said).toHaveLength(0);
    expect(captures).toHaveLength(1);
    expect(current().hold?.()).toBe(false);
    expect(line()).toContain('I’m listening');
  });

  it('an answer goes in with no tap, and the next question opens its own listening', async () => {
    open();
    await wait(100);
    await finishSpeaking();
    const first = current();
    await heard(first, '7 june 1990');
    expect(box('dateOfBirth')).toContain('1990');
    expect(said[said.length - 1].text).toMatch(/transaction date/i);
    expect(captures.length).toBeGreaterThan(1);
    expect(current()).not.toBe(first);
    expect(current().hold?.()).toBe(true);
  });

  it('a late recording goes to the question it was made for, never the one on screen now', async () => {
    const user = typist();
    open();
    await wait(100);
    await finishSpeaking();
    const forBirth = current();
    // They type the answer instead; the screen moves on to the transaction date.
    await answer(user, '7 june 1990');
    expect(said[said.length - 1].text).toMatch(/transaction date/i);
    // The recording for the first question is written only now.
    await heard(forBirth, '9 june 1990');
    expect(box('txnDate').trim()).toBe('');
    expect(box('dateOfBirth')).toContain('1990');
  });
});

describe('talking over her', () => {
  it('a cut-in stops her voice at once and records the answer', async () => {
    open();
    await wait(100);
    expect(line()).toContain('Assisa is speaking');
    stopped.mockClear();
    await act(async () => current().onSpeechStart?.());
    expect(stopped).toHaveBeenCalled();
    expect(line()).not.toContain('Assisa is speaking');
    const c = current();
    await heard(c, '7 june 1990');
    expect(box('dateOfBirth')).toContain('1990');
  });

  it('her own voice heard back is left out, and nothing is written', async () => {
    open();
    await wait(100);
    const c = current();
    await act(async () => c.onSpeechStart?.());
    expect(c.reject?.(said[0].text)).toBe(true);
    await act(async () => {
      c.onHeard?.();
      c.onRejected?.();
      c.onEnd();
    });
    await wait(1000);
    expect(box('dateOfBirth').trim()).toBe('');
    expect(captures.length).toBe(2); // she keeps listening for the customer
  });
});

describe('silence, the cost cap, and the microphone refused', () => {
  it('after 8 s of silence listening pauses, says so, and costs nothing more', async () => {
    open();
    await wait(100);
    await finishSpeaking();
    const c = current();
    await act(async () => {
      c.onSilence?.();
      c.onEnd();
    });
    // The bar says it plainly; she said the longer line aloud (below), which is unchanged.
    expect(line()).toContain('Tap the mic, or type here…');
    expect(said[said.length - 1]).toMatchObject({ text: 'Tap the mic or type your answer' });
    expect(mic().getAttribute('title')).toBe('Listening off');
    await wait(5000);
    expect(captures).toHaveLength(1);
    // A tap on the mic brings it back.
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(captures).toHaveLength(2);
    expect(mic().getAttribute('title')).toBe('Listening on');
  });

  it('Pidgin gets its own line', async () => {
    open({ initialLanguage: 'pcm' });
    await wait(100);
    await finishSpeaking();
    const c = current();
    await act(async () => {
      c.onSilence?.();
      c.onEnd();
    });
    expect(line()).toContain('Tap the mic, or type am here…');
  });

  it('a refused microphone is said once, never asked for again, and typing carries on', async () => {
    const user = typist();
    open();
    await wait(100);
    await finishSpeaking();
    const c = current();
    await act(async () => {
      c.onDenied?.();
      c.onEnd();
    });
    expect(line()).toContain('please type your answer');
    // The button says listening is off (not "on"), and a tap on it goes to the typing box.
    expect(mic().getAttribute('title')).toBe('Listening off: tap to try typing');
    expect(mic().getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(document.activeElement).toBe(typingBox());
    expect(captures).toHaveLength(1);
    await answer(user, '7 june 1990');
    await answer(user, 'skip');
    expect(captures).toHaveLength(1);
  });
});

describe('typing, and the mic button', () => {
  it('typing pauses listening; sending brings it back for the next question', async () => {
    const user = typist();
    open();
    await wait(100);
    const c = current();
    await user.click(typingBox());
    await user.keyboard('7');
    expect(c.stopped).toBe(true);
    const during = captures.length;
    await wait(500);
    expect(captures).toHaveLength(during);
    await user.keyboard(' june 1990{Enter}');
    await wait(4000);
    expect(captures.length).toBeGreaterThan(during);
  });

  it('the mic button switches listening off and on', async () => {
    open();
    await wait(100);
    const c = current();
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(c.stopped).toBe(true);
    expect(mic().getAttribute('title')).toBe('Listening off');
    const count = captures.length;
    await wait(2000);
    expect(captures).toHaveLength(count);
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(captures).toHaveLength(count + 1);
    expect(mic().getAttribute('title')).toBe('Listening on');
  });
});

describe('private boxes are typed, never listened for', () => {
  it('no listening on a sensitive box or the BVN, and the screen says to type', async () => {
    const user = typist();
    open();
    await wait(100);
    // Date of birth, the transaction date and the amount, then the email (a sensitive box).
    await answer(user, '7 june 1990');
    await answer(user, 'skip');
    await answer(user, 'skip');
    expect(said[said.length - 1].text).toMatch(/email/i);
    const atEmail = captures.length;
    await wait(3000);
    expect(captures).toHaveLength(atEmail);
    await finishSpeaking();
    expect(line()).toContain('Please type this one');
    // The mic button is the old one-tap button here, and it refuses a private box.
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(captures).toHaveLength(atEmail);

    // On to the BVN.
    for (const text of ['skip', '12 Allen Avenue', '0803 123 4567', '0123456789']) await answer(user, text);
    expect(said[said.length - 1].text).toMatch(/bvn/i);
    const atBvn = captures.length;
    await wait(3000);
    await finishSpeaking();
    expect(captures).toHaveLength(atBvn);
    expect(line()).toContain('Please type this one');
  });
});

describe('without the prop, the screen is what it was', () => {
  it('never opens the microphone by itself, in practice or in a real run', async () => {
    open({ handsFree: false });
    await wait(100);
    await finishSpeaking();
    await wait(20_000);
    expect(captures).toHaveLength(0);
    expect(mic().getAttribute('aria-label')).toBe('Talk to Assisa');
    expect(mic().getAttribute('title')).toBeNull();
    // One tap, one answer, with no hold and no wait of its own.
    await act(async () => {
      fireEvent.click(mic());
    });
    expect(captures).toHaveLength(1);
    expect(current().hold).toBeUndefined();
  });

  it('the landing film (silent) never listens either, even with the prop', async () => {
    open({ silent: true });
    await wait(500);
    expect(captures).toHaveLength(0);
  });
});
