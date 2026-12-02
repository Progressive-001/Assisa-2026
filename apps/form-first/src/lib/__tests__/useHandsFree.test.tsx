// @vitest-environment jsdom
// Hands-free listening, with a fake recorder: nothing here opens a microphone or calls the cloud.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_LISTEN_CAP, MISS_LIMIT, handsFreeLine, useHandsFree, type HandsFreeOptions } from '../useHandsFree';

type Capture = {
  hold?: () => boolean;
  waitMs?: number;
  openTimeoutMs?: number;
  expect?: string;
  onSpeechStart?: () => void;
  onHeard?: () => void;
  onSilence?: () => void;
  onDenied?: () => void;
  reject?: (text: string) => boolean;
  onRejected?: () => void;
  onUnavailable?: (why: string) => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
  stopped: boolean;
};
const captures: Capture[] = [];
vi.mock('../voiceEngine', () => ({
  startVoiceCapture: (options: Capture) => {
    const capture = { ...options, stopped: false };
    captures.push(capture);
    return { stop: () => { capture.stopped = true; } };
  },
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base = (): HandsFreeOptions<string> => ({
  enabled: true,
  eligible: true,
  questionKey: 'q1',
  speaking: false,
  typing: false,
  expect: 'general',
  line: 'What is your date of birth?',
  readContext: () => 'q1',
  onSpeechStart: vi.fn(),
  onAnswer: vi.fn(),
  onPause: vi.fn(),
});

const open = (over: Partial<HandsFreeOptions<string>> = {}) =>
  renderHook((props: HandsFreeOptions<string>) => useHandsFree(props), { initialProps: { ...base(), ...over } });
const last = () => captures[captures.length - 1];
/** A recording that was heard, written, and ended. */
const answered = async (text: string) => {
  const c = last();
  await act(async () => {
    c.onSpeechStart?.();
    c.onHeard?.();
    c.onTranscript(text);
    c.onEnd();
  });
};

beforeEach(() => {
  captures.length = 0;
});
afterEach(() => vi.clearAllMocks());

describe('hands-free listening opens by itself', () => {
  it('opens when a question is open, with the 8 s wait and a timeout on the microphone', () => {
    const { result } = open();
    expect(captures).toHaveLength(1);
    expect(last().waitMs).toBe(8_000);
    expect(last().openTimeoutMs).toBeGreaterThan(8_000);
    expect(result.current.listening).toBe(true);
  });

  it('never opens without the prop (the landing film, /form-first/try)', () => {
    const { result } = open({ enabled: false });
    expect(captures).toHaveLength(0);
    expect(result.current.listening).toBe(false);
  });

  it('never opens for a private box, or while Assisa is writing or understanding', () => {
    open({ eligible: false });
    expect(captures).toHaveLength(0);
  });

  it('closes when the question changes and opens the next', () => {
    const { rerender } = open();
    const first = last();
    rerender({ ...base(), questionKey: 'q2', readContext: () => 'q2' });
    expect(first.stopped).toBe(true);
    expect(captures).toHaveLength(2);
  });

  it('closes when the question stops being open (read-back, ending, a private box)', () => {
    const { rerender } = open();
    const first = last();
    rerender({ ...base(), eligible: false });
    expect(first.stopped).toBe(true);
    expect(captures).toHaveLength(1);
  });
});

describe('while she speaks', () => {
  it('only watches for a cut-in: the recorder is held while she is talking, and free when she stops', () => {
    const { rerender } = open({ speaking: true });
    expect(captures).toHaveLength(1);
    expect(last().hold?.()).toBe(true);
    rerender({ ...base(), speaking: false });
    expect(captures).toHaveLength(1); // the same capture: it was open all along, not restarted
    expect(last().hold?.()).toBe(false);
  });

  it('a cut-in stops her at once', () => {
    const onSpeechStart = vi.fn();
    open({ speaking: true, onSpeechStart });
    act(() => last().onSpeechStart?.());
    expect(onSpeechStart).toHaveBeenCalledTimes(1);
  });

  it('her own voice heard back is left out, and listening carries on', async () => {
    const onAnswer = vi.fn();
    open({ speaking: true, onAnswer, line: 'What is your date of birth?' });
    const c = last();
    act(() => c.onSpeechStart?.()); // began over her
    expect(c.reject?.('what is your date of birth')).toBe(true);
    expect(c.reject?.('seventh of June 1990')).toBe(false);
    await act(async () => {
      c.onHeard?.();
      c.onRejected?.();
      c.onEnd();
    });
    expect(onAnswer).not.toHaveBeenCalled();
    expect(captures).toHaveLength(2); // listening opened again for the same question
  });

  it('a short answer in her own words, said after she finished, is the customer’s', () => {
    open({ line: 'Which account: savings or current?' });
    const c = last();
    act(() => c.onSpeechStart?.()); // she was not speaking
    expect(c.reject?.('savings account')).toBe(false);
  });
});

describe('the answer', () => {
  it('goes to the question it was recorded for, not the one on screen when it arrives', async () => {
    const onAnswer = vi.fn();
    let context = 'dob';
    const { rerender } = open({ onAnswer, readContext: () => context });
    const c = last();
    context = 'amount'; // the screen moves on while the recording is being written
    rerender({ ...base(), onAnswer, questionKey: 'q2', readContext: () => context });
    await act(async () => {
      c.onTranscript('7 june 1990');
    });
    expect(onAnswer).toHaveBeenCalledWith('7 june 1990', 'dob');
  });

  it('listens again for the same question when an answer was refused and the question stayed open', async () => {
    open();
    await answered('my pin is 1234');
    expect(captures).toHaveLength(2);
  });
});

describe('silence costs nothing', () => {
  it('pauses after the wait, says so once, and does not listen again', async () => {
    const onPause = vi.fn();
    const { result } = open({ onPause });
    await act(async () => {
      last().onSilence?.();
      last().onEnd();
    });
    expect(result.current.pause).toBe('silence');
    expect(onPause).toHaveBeenCalledWith('silence');
    expect(captures).toHaveLength(1);
    expect(handsFreeLine('silence', 'en')).toBe('Tap the mic or type your answer');
    expect(handsFreeLine('silence', 'pcm')).toBe('Tap the mic or type your answer make we continue');
  });

  it('the mic button brings it back; so does the next question', async () => {
    const { result, rerender } = open();
    await act(async () => {
      last().onSilence?.();
      last().onEnd();
    });
    act(() => result.current.toggle());
    expect(result.current.pause).toBeNull();
    expect(captures).toHaveLength(2);

    await act(async () => {
      last().onSilence?.();
      last().onEnd();
    });
    expect(result.current.pause).toBe('silence');
    rerender({ ...base(), questionKey: 'q2' });
    expect(result.current.pause).toBeNull();
    expect(captures).toHaveLength(3);
  });

  it('a stopped recording is not silence', async () => {
    const { result } = open();
    // (the recorder is closed by us, so onSilence is never called for it: see voiceEngine)
    await act(async () => last().onEnd());
    expect(result.current.pause).toBeNull();
  });
});

describe('the cost cap', () => {
  it('after the cap, listening falls back to tap-to-talk with one line, and never loops', async () => {
    const onPause = vi.fn();
    const { result } = open({ onPause });
    for (let i = 0; i < AUTO_LISTEN_CAP - 1; i++) await answered(`answer ${i}`);
    expect(result.current.pause).toBeNull();
    const before = captures.length;
    await answered('the last one');
    expect(result.current.pause).toBe('cap');
    expect(onPause).toHaveBeenCalledWith('cap');
    expect(captures).toHaveLength(before); // nothing opened after the cap
  });

  it('a new form starts the count again', async () => {
    const { result } = open();
    for (let i = 0; i < AUTO_LISTEN_CAP; i++) await answered(`answer ${i}`);
    expect(result.current.pause).toBe('cap');
    act(() => result.current.reset());
    expect(result.current.pause).toBeNull();
  });

  it('listens that heard nothing useful in a row pause it too', async () => {
    const { result } = open();
    for (let i = 0; i < MISS_LIMIT; i++) {
      const c = last();
      await act(async () => {
        c.onHeard?.();
        c.onUnavailable?.('No words were recognized.');
        c.onEnd();
      });
    }
    expect(result.current.pause).toBe('silence');
  });
});

describe('typing, switching off, the microphone refused', () => {
  it('typing pauses listening, and clearing the box brings it back', () => {
    const { rerender } = open();
    const first = last();
    rerender({ ...base(), typing: true });
    expect(first.stopped).toBe(true);
    expect(captures).toHaveLength(1);
    rerender({ ...base(), typing: false });
    expect(captures).toHaveLength(2);
  });

  it('the mic button switches hands-free off and on; off drops a late answer', async () => {
    const onAnswer = vi.fn();
    const { result } = open({ onAnswer });
    const c = last();
    act(() => result.current.toggle());
    expect(result.current.on).toBe(false);
    expect(c.stopped).toBe(true);
    await act(async () => {
      c.onTranscript('late words');
    });
    expect(onAnswer).not.toHaveBeenCalled();
    act(() => result.current.toggle());
    expect(result.current.on).toBe(true);
    expect(captures).toHaveLength(2);
  });

  it('a refused microphone is said once and never asked for again', async () => {
    const onPause = vi.fn();
    const { result, rerender } = open({ onPause });
    await act(async () => {
      last().onDenied?.();
      last().onEnd();
    });
    expect(result.current.pause).toBe('denied');
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledWith('denied');
    // The next question, a new form, another tap on the switch: still not asked.
    rerender({ ...base(), questionKey: 'q2' });
    act(() => result.current.reset());
    rerender({ ...base(), questionKey: 'q3' });
    expect(captures).toHaveLength(1);
  });
});
