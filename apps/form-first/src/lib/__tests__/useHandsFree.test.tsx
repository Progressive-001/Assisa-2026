// @vitest-environment jsdom
// Hands-free listening, with a fake recorder: nothing here opens a microphone or calls the cloud.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_LISTEN_CAP, ECHO_TAIL_MS, HOLD_GRACE_MS, MISS_LIMIT, answerProgress, handsFreeLine, useHandsFree, type HandsFreeOptions } from '../useHandsFree';

type Capture = {
  hold?: () => boolean;
  mic?: unknown;
  waitMs?: number;
  openTimeoutMs?: number;
  expect?: string;
  onSpeechStart?: () => void;
  onHeard?: () => void;
  listen?: string;
  onDeviceFailed?: () => void;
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
// One shared microphone per form: a stand-in session that only records what was asked of it.
const sessions: Array<{ release: ReturnType<typeof vi.fn> }> = [];
vi.mock('../../../../staff-app/src/features/voice/stt/micRecorder', () => ({
  createMicSession: () => {
    const session = { open: vi.fn(), release: vi.fn() };
    sessions.push(session);
    return session;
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
  sessions.length = 0;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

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

  it('a customer who cuts in with a short answer in her words is heard; a run of three of her words is not', () => {
    open({ speaking: true, line: 'Is this a savings account or a current account?' });
    const c = last();
    act(() => c.onSpeechStart?.()); // began over her: the customer interrupts
    expect(c.reject?.('savings account')).toBe(false);
    expect(c.reject?.('savings')).toBe(false);
    expect(c.reject?.('savings account or a current')).toBe(true);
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
    const { result, rerender } = open({ onPause });
    for (let i = 0; i < AUTO_LISTEN_CAP - 1; i++) {
      await answered(`answer ${i}`);
      rerender({ ...base(), onPause, progressKey: `p${i}` }); // each was accepted: the form moved on
    }
    expect(result.current.pause).toBeNull();
    const before = captures.length;
    await answered('the last one');
    expect(result.current.pause).toBe('cap');
    expect(onPause).toHaveBeenCalledWith('cap');
    expect(captures).toHaveLength(before); // nothing opened after the cap
  });

  it('only cloud listens count: listens on the device (no paid request, so no onHeard) never reach the cap', async () => {
    const { result, rerender } = open({ listen: 'on-device', onDeviceFailed: vi.fn() });
    for (let i = 0; i < AUTO_LISTEN_CAP + 5; i++) {
      const c = last();
      // The engine calls onHeard only for a paid listen: a recording heard on the device never does.
      await act(async () => {
        c.onSpeechStart?.();
        c.onTranscript(`answer ${i}`);
        c.onEnd();
      });
      rerender({ ...base(), listen: 'on-device', onDeviceFailed: vi.fn(), progressKey: `p${i}` });
    }
    expect(result.current.pause).toBeNull();
  });

  it('hands the engine where to listen and what to do when the device cannot (the demo), and the next capture follows a change', async () => {
    const failed = vi.fn();
    const { rerender } = open({ listen: 'cloud', onDeviceFailed: failed });
    expect(last().listen).toBe('cloud');
    expect(last().onDeviceFailed).toBe(failed);
    await answered('7 june 1990');
    rerender({ ...base(), listen: 'on-device', onDeviceFailed: failed, progressKey: 'p1' });
    // The capture open now was opened before the change; the one after it follows the new place.
    await answered('another');
    expect(last().listen).toBe('on-device');
  });

  it('a new form starts the count again', async () => {
    const { result, rerender } = open();
    for (let i = 0; i < AUTO_LISTEN_CAP; i++) {
      await answered(`answer ${i}`);
      if (result.current.pause) break;
      rerender({ ...base(), progressKey: `p${i}` });
    }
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

describe('a capture closed by us applies nothing', () => {
  it('typing over it: the words that arrive afterwards are dropped', async () => {
    const onAnswer = vi.fn();
    const { rerender } = open({ onAnswer });
    const c = last();
    rerender({ ...base(), onAnswer, typing: true });
    expect(c.stopped).toBe(true);
    await act(async () => c.onTranscript('a fragment'));
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('a private box tapped mid-capture closes it and lets the microphone go', () => {
    const { rerender } = open();
    const c = last();
    rerender({ ...base(), eligible: false, typedOnly: true });
    expect(c.stopped).toBe(true);
    expect(sessions[0].release).toHaveBeenCalled();
    expect(captures).toHaveLength(1);
  });

  it('a refusal reported after it was closed is ignored (the next one asks again)', async () => {
    const onPause = vi.fn();
    const { result, rerender } = open({ onPause });
    const c = last();
    rerender({ ...base(), onPause, typing: true });
    await act(async () => {
      c.onDenied?.();
      c.onEnd();
    });
    expect(result.current.pause).toBeNull();
    rerender({ ...base(), onPause, typing: false });
    expect(captures).toHaveLength(2);
  });
});

describe('her voice still in the room', () => {
  const line = 'What is your date of birth, please?';

  it('a speech start up to a second after she stops is still over her; later, it is the customer', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const { rerender } = open({ speaking: true, line });
    vi.setSystemTime(Date.now() + 2_000);
    rerender({ ...base(), speaking: false, line });
    const c = last();
    // Half a second after she stopped: the end of her own sentence is hers, an answer is not.
    vi.setSystemTime(Date.now() + ECHO_TAIL_MS / 2);
    act(() => c.onSpeechStart?.());
    expect(c.reject?.('of birth please')).toBe(true);
    expect(c.reject?.('seventh of June 1990')).toBe(false);
    // Long after: the same words are not over her.
    vi.setSystemTime(Date.now() + 3_000);
    act(() => c.onSpeechStart?.());
    expect(c.reject?.('of birth please')).toBe(false);
  });

  it('in the echo tail, a real answer that uses words from her question is kept; only her last words are left out', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const asked = 'Is this a savings account or a current account?';
    const { rerender } = open({ speaking: true, line: asked });
    vi.setSystemTime(Date.now() + 4_000);
    rerender({ ...base(), speaking: false, line: asked });
    const c = last();
    const stoppedAt = Date.now();
    for (const after of [300, 600]) {
      vi.setSystemTime(stoppedAt + after);
      act(() => c.onSpeechStart?.());
      expect(c.reject?.('Savings account')).toBe(false);
      expect(c.reject?.('It is a savings account')).toBe(false);
      expect(c.reject?.('Current account')).toBe(false);
    }
    vi.setSystemTime(stoppedAt + 200);
    act(() => c.onSpeechStart?.());
    expect(c.reject?.('or a current account')).toBe(true);
    // Her whole line played back is hers wherever it began.
    expect(c.reject?.('is this a savings account or a current account')).toBe(true);
  });

  it('the hold lets go after her line should have ended, even if she never reports an end', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    open({ speaking: true, line });
    const c = last();
    expect(c.hold?.()).toBe(true);
    vi.setSystemTime(Date.now() + 3_000 + HOLD_GRACE_MS - 100);
    expect(c.hold?.()).toBe(true);
    vi.setSystemTime(Date.now() + 200);
    expect(c.hold?.()).toBe(false);
    // A start just after that is still over her.
    act(() => c.onSpeechStart?.());
    expect(c.reject?.('of birth please')).toBe(true);
  });
});

describe('room chatter cannot use up the listens', () => {
  it('three listens that were sent but not accepted in a row pause it, even if each had words', async () => {
    const { result } = open();
    for (let i = 0; i < MISS_LIMIT; i++) await answered(`so then he said ${i}`);
    expect(result.current.pause).toBe('silence');
    expect(captures).toHaveLength(MISS_LIMIT);
  });

  it('an answer that was accepted (the form moved on) starts the count again', async () => {
    const { result, rerender } = open();
    await answered('chatter one');
    await answered('chatter two');
    rerender({ ...base(), progressKey: 'next' });
    await answered('chatter three');
    expect(result.current.pause).toBeNull();
  });

  it('an answer that was accepted is not the third miss: the next listen opens, and the count starts again', async () => {
    const onPause = vi.fn();
    const { result, rerender } = open({ onPause });
    await answered('chatter one');
    await answered('chatter two');
    expect(captures).toHaveLength(3);
    // The third was a real answer: the box changed in the same render that the next listen is due.
    await act(async () => {
      last().onHeard?.();
      last().onTranscript('seventh of June');
      last().onEnd();
      rerender({ ...base(), onPause, progressKey: 'box written' });
    });
    expect(result.current.pause).toBeNull();
    expect(onPause).not.toHaveBeenCalled();
    expect(captures).toHaveLength(4);
    // And two more misses after it are still only two.
    await answered('chatter four');
    await answered('chatter five');
    expect(result.current.pause).toBeNull();
  });

  it('a third listen that was not accepted still pauses, when the next one would open', async () => {
    const onPause = vi.fn();
    const { result } = open({ onPause });
    for (let i = 0; i < MISS_LIMIT; i++) await answered(`so then he said ${i}`);
    expect(result.current.pause).toBe('silence');
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(captures).toHaveLength(MISS_LIMIT);
  });

  it('a capture that finishes after the question moved on cannot slip past the cap', async () => {
    const onPause = vi.fn();
    const { result, rerender } = open({ onPause });
    for (let i = 0; i < AUTO_LISTEN_CAP; i++) {
      const c = last();
      // The question moves on while this one is still being written: its end is no longer live.
      await act(async () => {
        c.onHeard?.();
        rerender({ ...base(), onPause, questionKey: `q${i + 2}`, progressKey: `p${i}`, readContext: () => `q${i + 2}` });
      });
      if (result.current.pause) break;
    }
    expect(result.current.pause).toBe('cap');
    expect(onPause).toHaveBeenCalledWith('cap');
    const opened = captures.length;
    rerender({ ...base(), onPause, questionKey: 'later', progressKey: 'later' });
    expect(captures).toHaveLength(opened);
  });

  it('every paid request counts toward the cap, a second try included', async () => {
    const { result, rerender } = open();
    for (let i = 0; i < AUTO_LISTEN_CAP / 2; i++) {
      await act(async () => {
        last().onHeard?.();
        last().onHeard?.(); // the same recording, asked for again
        last().onTranscript('words');
        last().onEnd();
      });
      rerender({ ...base(), progressKey: `p${i}` });
    }
    expect(result.current.pause).toBe('cap');
  });
});

describe('one microphone for the form', () => {
  it('is opened once and shared by every question', () => {
    const { rerender } = open();
    rerender({ ...base(), questionKey: 'q2' });
    rerender({ ...base(), questionKey: 'q3' });
    expect(captures).toHaveLength(3);
    expect(sessions).toHaveLength(1);
    expect(captures[0].mic).toBe(captures[2].mic);
    expect(sessions[0].release).not.toHaveBeenCalled();
  });

  it('every track is stopped when listening is switched off, and a new one is opened when it is switched on', () => {
    const { result } = open();
    act(() => result.current.toggle());
    expect(sessions[0].release).toHaveBeenCalledTimes(1);
    act(() => result.current.toggle());
    expect(sessions).toHaveLength(2);
  });

  it('is let go of when no question is open (the read-back, choosing a box, the ending), and opened again for the next', () => {
    const { rerender } = open({ open: true });
    expect(sessions).toHaveLength(1);
    expect(sessions[0].release).not.toHaveBeenCalled();
    // Busy being written or understood for a moment: still the same question, the microphone stays.
    rerender({ ...base(), open: true, eligible: false });
    expect(sessions[0].release).not.toHaveBeenCalled();
    // No question open: the shared stream is let go of.
    rerender({ ...base(), open: false, eligible: false });
    expect(sessions[0].release).toHaveBeenCalledTimes(1);
    expect(last().stopped).toBe(true);
    // A box was chosen: a question is open again, with one new stream.
    rerender({ ...base(), open: true, questionKey: 'fix:box' });
    expect(sessions).toHaveLength(2);
    expect(sessions[1].release).not.toHaveBeenCalled();
  });

  it('is stopped when listening pauses, when the screen shuts it, and when the customer leaves', async () => {
    const a = open();
    await act(async () => {
      last().onSilence?.();
      last().onEnd();
    });
    expect(sessions[0].release).toHaveBeenCalled();
    a.unmount();

    const b = open();
    const second = sessions[sessions.length - 1];
    act(() => b.result.current.shutdown());
    expect(second.release).toHaveBeenCalled();
    expect(last().stopped).toBe(true);

    const c = open();
    const third = sessions[sessions.length - 1];
    c.unmount();
    expect(third.release).toHaveBeenCalled();
    expect(last().stopped).toBe(true);
  });
});

describe('the page goes out of sight', () => {
  const show = (state: 'hidden' | 'visible') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('stops and discards at once, lets the microphone go, and opens again when it is back', async () => {
    const onAnswer = vi.fn();
    open({ onAnswer });
    const c = last();
    act(() => show('hidden'));
    expect(c.stopped).toBe(true);
    expect(sessions[0].release).toHaveBeenCalled();
    await act(async () => c.onTranscript('heard as it went'));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(captures).toHaveLength(1);
    act(() => show('visible'));
    expect(captures).toHaveLength(2);
  });

  it('pageshow does not bring back a page that is still hidden', () => {
    open();
    act(() => show('hidden'));
    expect(captures).toHaveLength(1);
    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(captures).toHaveLength(1);
    act(() => show('visible'));
    expect(captures).toHaveLength(2);
  });

  it('pagehide does the same', () => {
    open();
    const c = last();
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(c.stopped).toBe(true);
    expect(sessions[0].release).toHaveBeenCalled();
  });
});

describe('what counts as an answer accepted for the form', () => {
  const state = (over: Record<string, unknown> = {}) =>
    ({ stepIndex: 2, correctionFieldId: null, values: { a: 'x', b: true }, check: null, resumeOffer: false, skippedStepIds: [], forStaffFieldIds: [], ...over }) as never;
  it('changes when a box is written or changed, the step moves, or a guess is put up', () => {
    const before = answerProgress(state(), 'f');
    expect(answerProgress(state(), 'f')).toBe(before);
    expect(answerProgress(state({ values: { a: 'x', b: true, c: 'new' } }), 'f')).not.toBe(before);
    expect(answerProgress(state({ values: { a: 'changed', b: true } }), 'f')).not.toBe(before);
    expect(answerProgress(state({ stepIndex: 3 }), 'f')).not.toBe(before);
    expect(answerProgress(state({ check: { shown: '05/06/1990', acts: [], correctionFieldId: null } }), 'f')).not.toBe(before);
    expect(answerProgress(state({ forStaffFieldIds: ['bvn'] }), 'f')).not.toBe(before);
  });
});
