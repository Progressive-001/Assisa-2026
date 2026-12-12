// @vitest-environment jsdom
// Hands-free, drawn for real (jsdom) with the real hook and the real capture; only the recorder (the
// microphone) and the transcription service are stand-ins, so what reaches the service is what a
// real recording would send: a recording that is closed by us is never sent, and there is never a
// second recorder open at once.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

type RecorderOptions = { sure?: boolean; hold?: () => boolean; onOpen?: () => void; onSpeechStart?: () => void };
type Fake = { options: RecorderOptions; speaking: boolean; open: boolean; finish: (said: boolean) => void };
const h = vi.hoisted(() => ({
  recorders: [] as unknown[],
  transcribe: vi.fn(async () => '7 june 1990'),
  active: 0,
  mostAtOnce: 0,
  sessions: [] as Array<{ release: () => void }>,
}));

vi.mock('../../../../staff-app/src/features/voice/stt/micRecorder', () => ({
  canRecord: true,
  createMicSession: () => {
    const session = { open: async () => ({}), release: vi.fn() };
    h.sessions.push(session);
    return session;
  },
  // What the real recorder does: it hands back what was heard so far when it is stopped, or when the
  // customer stops speaking; and nothing if nobody spoke.
  recordAnswer: (options: RecorderOptions) => {
    let resolve: (turn: unknown) => void = () => {};
    let closed = false;
    const fake: Fake = {
      options,
      speaking: false,
      open: false,
      finish: (said) => {
        if (closed) return;
        closed = true;
        h.active -= 1;
        resolve(said || fake.speaking ? { audio: new Float32Array(16_000), heard: {}, commit: () => {} } : null);
      },
    };
    h.active += 1;
    h.mostAtOnce = Math.max(h.mostAtOnce, h.active);
    h.recorders.push(fake);
    return {
      done: new Promise((r) => {
        resolve = r;
      }),
      stop: () => fake.finish(false),
    };
  },
}));
vi.mock('../../../../staff-app/src/features/voice/stt/cloudStt', () => ({
  ListeningUnavailable: class extends Error {},
  transcribeCloud: (...args: unknown[]) => (h.transcribe as (...a: unknown[]) => Promise<string>)(...args),
}));
// The public demo's visitor: Bank Privacy Mode is never on, so listening is the cloud's (which is a fake here).
vi.mock('../../../../staff-app/src/features/privacy/bankMode', () => ({ mustStayOnDevice: () => false }));
vi.mock('../../lib/speech', () => ({
  speakingLevel: () => 0,
  isSounding: () => false,
  onSoundChange: () => () => undefined,
  speakAsAssisa: () => true,
  stopSpeaking: () => {},
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) })));
  h.recorders.length = 0;
  h.sessions.length = 0;
  h.transcribe.mockClear();
  h.active = 0;
  h.mostAtOnce = 0;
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
});

const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} localOnly understand={practiceReader} handsFree voiceOn={false} {...props} />);
const typingBox = () => screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/) as HTMLInputElement;
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? '';
const typist = () => userEvent.setup({ delay: null });
const recorders = () => h.recorders as Fake[];
const newest = () => recorders()[recorders().length - 1];
const answer = async (user: ReturnType<typeof typist>, said: string) => {
  await user.click(typingBox());
  await user.keyboard(said);
  await user.keyboard('{Enter}');
  await wait(4000);
};
/** The customer began to speak into the open recorder. */
const startSpeaking = async (recorder: Fake) => {
  recorder.speaking = true;
  await act(async () => recorder.options.onSpeechStart?.());
};

describe('a capture closed by us sends nothing', () => {
  it('a tap on the BVN box in the middle of an answer: nothing is sent, written or kept open', async () => {
    open();
    await wait(100);
    const recorder = newest();
    await act(async () => recorder.options.onOpen?.());
    await startSpeaking(recorder);
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/^Edit Bank Verification Number/));
    });
    await wait(1000);
    expect(h.transcribe).not.toHaveBeenCalled();
    expect(box('dateOfBirth').trim()).toBe('');
    // Nobody listens at a private box, and no microphone is left open there.
    expect(h.active).toBe(0);
    expect(h.sessions[0].release).toHaveBeenCalled();
  });

  it('control: the same answer, finished by the customer, is sent once and written', async () => {
    open();
    await wait(100);
    const recorder = newest();
    await act(async () => recorder.options.onOpen?.());
    await startSpeaking(recorder);
    await act(async () => recorder.finish(true));
    await wait(4000);
    expect(h.transcribe).toHaveBeenCalledTimes(1);
    expect(box('dateOfBirth')).toContain('1990');
  });

  it('typing over it mid-answer: nothing is sent either', async () => {
    const user = typist();
    open();
    await wait(100);
    const recorder = newest();
    await act(async () => recorder.options.onOpen?.());
    await startSpeaking(recorder);
    await user.click(typingBox());
    await user.keyboard('7');
    await wait(1000);
    expect(h.transcribe).not.toHaveBeenCalled();
    expect(box('dateOfBirth').trim()).toBe('');
  });
});

describe('one recorder at a time', () => {
  it('tap to talk at the read-back, then a tap on a box: the second recorder waits for the first', async () => {
    const user = typist();
    open();
    await wait(100);
    for (const said of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await answer(user, said);
    await user.click(screen.getByTestId('give-to-staff'));
    await wait(500);
    await answer(user, 'I am a woman');
    await answer(user, 'SMS and card please');
    expect(screen.getByTestId('readback-yes-btn')).toBeTruthy();
    expect(h.active).toBe(0);

    // Tap to talk at the read-back: one recorder, the customer's own.
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Say Yes or Change'));
    });
    expect(h.active).toBe(1);
    const tap = newest();
    expect(tap.options.hold).toBeUndefined();
    // Then a tap on a box, while it is still listening: hands-free must not open a second one.
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/^Edit Date of birth/));
    });
    await wait(1000);
    expect(h.active).toBe(1);
    expect(h.mostAtOnce).toBe(1);
    // When the first one ends, listening for the box opens (hands-free, held while she talks).
    const before = recorders().length;
    await act(async () => tap.finish(false));
    await wait(500);
    expect(recorders().length).toBe(before + 1);
    expect(h.active).toBe(1);
    expect(h.mostAtOnce).toBe(1);
  });
});

describe('the microphone, once per form', () => {
  it('is opened once for the form, shared by the questions, and let go of on leaving', async () => {
    const user = typist();
    const onExit = vi.fn(() => true);
    open({ onExit });
    await wait(100);
    await answer(user, '5 june 1990');
    await wait(200);
    expect(h.sessions).toHaveLength(1);
    expect(h.sessions[0].release).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Form details and Read it to me'));
    });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Exit to kiosk welcome'));
    });
    expect(h.sessions[0].release).toHaveBeenCalled();
    expect(h.active).toBe(0);
  });
});
