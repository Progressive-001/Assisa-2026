// @vitest-environment jsdom
// Telling the kiosk that someone is at the screen (`onActivity`), drawn for real (jsdom) with a fake recorder and a
// fake voice: while Assisa speaks, when speech is heard, when an answer is heard or typed. Never what was said.
// Silence is silence: nothing is reported when nobody does anything.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { provideOnDeviceListening, resetOnDeviceListening, type OnDeviceClient } from '../../lib/onDeviceListening';
import { TryPage, type TryPageProps } from '../TryPage';

type Capture = {
  onSpeechStart?: () => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
};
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

const model: OnDeviceClient = {
  loadWhisper: vi.fn(),
  transcribe: vi.fn(async () => 'seven june 1990'),
  whisperStatus: { get: () => ({ state: 'ready' }), set: () => undefined, subscribe: () => () => undefined },
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) })));
  captures.length = 0;
  said.length = 0;
  resetOnDeviceListening();
  provideOnDeviceListening(async () => model);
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
const open = (props: Partial<TryPageProps> = {}) => {
  const onActivity = vi.fn();
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} understand={practiceReader} handsFree listen="on-device" onActivity={onActivity} {...props} />);
  return onActivity;
};
const current = () => captures[captures.length - 1];
const finishSpeaking = async () => {
  await act(async () => said[said.length - 1].end?.());
};

describe('someone is at the screen', () => {
  it('while she speaks, at every few seconds, and not for a voice that never stops', async () => {
    const onActivity = open();
    await wait(100);
    expect(said.length).toBeGreaterThan(0);
    const start = onActivity.mock.calls.length;
    await wait(11_000);
    // Every 5 seconds while she speaks.
    expect(onActivity.mock.calls.length - start).toBeGreaterThanOrEqual(2);
    // A voice that never ends is a fault, not a person: after two minutes it no longer counts.
    await wait(115_000);
    const late = onActivity.mock.calls.length;
    await wait(30_000);
    expect(onActivity.mock.calls.length).toBe(late);
  });

  it('when her line ends, which is the last thing counted: after it, silence reports nothing', async () => {
    const onActivity = open();
    await wait(100);
    await finishSpeaking();
    await wait(100);
    const after = onActivity.mock.calls.length;
    await wait(60_000);
    expect(onActivity.mock.calls.length).toBe(after);
  });

  it('when speech is heard (hands-free), even before it is an answer', async () => {
    const onActivity = open();
    await wait(100);
    await finishSpeaking();
    await wait(100);
    const before = onActivity.mock.calls.length;
    await act(async () => current().onSpeechStart?.());
    expect(onActivity.mock.calls.length).toBeGreaterThan(before);
  });

  it('when an answer is heard', async () => {
    const onActivity = open();
    await wait(100);
    await finishSpeaking();
    await wait(100);
    const before = onActivity.mock.calls.length;
    await act(async () => {
      current().onTranscript('seven june 1990');
      current().onEnd();
    });
    await wait(500);
    expect(onActivity.mock.calls.length).toBeGreaterThan(before);
  });

  it('while a heard answer is being turned into words: every few seconds, so a slow tablet is never taken for nobody, but not beyond two minutes', async () => {
    const onActivity = open();
    await wait(100);
    await finishSpeaking();
    await wait(100);
    // They speak; the recording ends and is still being turned into words (no transcript, the capture is not over).
    await act(async () => current().onSpeechStart?.());
    const start = onActivity.mock.calls.length;
    await wait(60_000);
    // Every 5 seconds for a minute: twelve, give or take the edge.
    expect(onActivity.mock.calls.length - start).toBeGreaterThanOrEqual(11);
    // A stuck one is a fault: after two minutes it no longer counts.
    await wait(70_000);
    const late = onActivity.mock.calls.length;
    await wait(30_000);
    expect(onActivity.mock.calls.length).toBe(late);
  });

  it('and stops when the answer is in and the capture is over: silence after that reports nothing', async () => {
    const onActivity = open();
    await wait(100);
    await finishSpeaking();
    await wait(100);
    await act(async () => current().onSpeechStart?.());
    await wait(10_000);
    await act(async () => {
      current().onTranscript('seven june 1990');
      current().onEnd();
    });
    await wait(1_000);
    // (She asks the next question; when she has finished, nothing more is counted.)
    await finishSpeaking();
    await wait(1_000);
    const after = onActivity.mock.calls.length;
    await wait(30_000);
    expect(onActivity.mock.calls.length).toBe(after);
  });

  it('when something is typed, key by key', async () => {
    const onActivity = open({ handsFree: false });
    await wait(100);
    await finishSpeaking();
    await wait(100);
    const before = onActivity.mock.calls.length;
    const box = screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/);
    await userEvent.setup({ delay: null }).type(box, 'ab');
    expect(onActivity.mock.calls.length - before).toBeGreaterThanOrEqual(2);
  });

  it('never carries what was said or written: only whether the read-back is open', async () => {
    const onActivity = open();
    await wait(100);
    await act(async () => current().onSpeechStart?.());
    for (const call of onActivity.mock.calls) {
      expect(JSON.stringify(call)).not.toMatch(/june|1990|ab/);
      if (call[0] !== undefined) expect(Object.keys(call[0])).toEqual(['reading']);
    }
  });
});
