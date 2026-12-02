// startVoiceCapture, hands-free: the recorder and the cloud are fakes. Nothing opens a microphone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type RecorderOptions = { sure?: boolean; hold?: () => boolean; waitMs?: number; autoGain?: boolean; onOpen?: () => void; onSpeechStart?: () => void };
let recorderOptions: RecorderOptions = {};
let finish: (turn: unknown) => void = () => {};
let fail: (error: unknown) => void = () => {};
const stopRecording = vi.fn();
let words = 'seventh of June';
const commit = vi.fn();

vi.mock('../../../../staff-app/src/features/voice/stt/micRecorder', () => ({
  canRecord: true,
  recordAnswer: (options: RecorderOptions) => {
    recorderOptions = options;
    return {
      done: new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
      stop: stopRecording,
    };
  },
}));
vi.mock('../../../../staff-app/src/features/voice/stt/askTwice', () => ({
  askTwice: async () => words,
  wordsWaitMs: () => 0,
}));
vi.mock('../../../../staff-app/src/features/voice/stt/cloudStt', () => ({
  ListeningUnavailable: class extends Error {},
  transcribeCloud: async () => words,
}));
vi.mock('../../../../staff-app/src/features/guest/guest', () => ({ setGuest: () => {} }));

import { startVoiceCapture } from '../voiceEngine';

const turn = () => ({ audio: new Float32Array(16_000), heard: {}, commit });
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
const handlers = () => ({
  onTranscript: vi.fn(),
  onEnd: vi.fn(),
  onUnavailable: vi.fn(),
  onSilence: vi.fn(),
  onDenied: vi.fn(),
  onHeard: vi.fn(),
  onRejected: vi.fn(),
});

beforeEach(() => {
  vi.useFakeTimers();
  words = 'seventh of June';
  stopRecording.mockReset();
  commit.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('one tap, one answer (unchanged)', () => {
  it('is followed as the customer’s own voice, and with no hands-free wait or hold', () => {
    startVoiceCapture({ onTranscript: vi.fn(), onEnd: vi.fn(), expect: 'general' });
    expect(recorderOptions.sure).toBe(true);
    expect(recorderOptions.hold).toBeUndefined();
    expect(recorderOptions.autoGain).toBe(false);
  });

  it('says nothing was heard in words, as it did', async () => {
    const h = handlers();
    startVoiceCapture({ onTranscript: h.onTranscript, onEnd: h.onEnd, onUnavailable: h.onUnavailable });
    finish(null);
    await flush();
    expect(h.onUnavailable).toHaveBeenCalledWith('I did not hear an answer. Please try again or type it.');
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('hands-free', () => {
  const hands = (extra = {}) => {
    const h = handlers();
    const hold = vi.fn(() => true);
    startVoiceCapture({ ...h, hold, waitMs: 8_000, openTimeoutMs: 30_000, ...extra });
    return { h, hold };
  };

  it('opens the recorder held while she talks, without auto-gain (it would hide her echo), and the 8 s wait', () => {
    const { hold } = hands();
    expect(recorderOptions.hold).toBe(hold);
    expect(recorderOptions.waitMs).toBe(8_000);
    expect(recorderOptions.autoGain).toBe(false);
    expect(recorderOptions.sure).toBe(false);
  });

  it('nobody spoke: silence is reported, not an error line', async () => {
    const { h } = hands();
    recorderOptions.onOpen?.();
    finish(null);
    await flush();
    expect(h.onSilence).toHaveBeenCalledTimes(1);
    expect(h.onUnavailable).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('an answer is counted as a listen, written, learned from and passed on', async () => {
    const { h } = hands();
    recorderOptions.onOpen?.();
    finish(turn());
    await flush();
    expect(h.onHeard).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(h.onTranscript).toHaveBeenCalledWith('seventh of June');
  });

  it('words that are rejected (her own voice) are not learned from or passed on', async () => {
    const { h } = hands({ reject: () => true });
    recorderOptions.onOpen?.();
    finish(turn());
    await flush();
    expect(h.onRejected).toHaveBeenCalledTimes(1);
    expect(commit).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('a refused microphone is reported as refused', async () => {
    const { h } = hands();
    fail(new DOMException('no', 'NotAllowedError'));
    await flush();
    expect(h.onDenied).toHaveBeenCalledTimes(1);
    expect(h.onUnavailable).not.toHaveBeenCalled();
  });

  it('a microphone that never opens is given up on after the wall-clock timeout, and closed if it opens late', async () => {
    const { h } = hands();
    vi.advanceTimersByTime(29_999);
    expect(h.onDenied).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(h.onDenied).toHaveBeenCalledTimes(1);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    // It opens at last: closed again at once, and nothing more is reported.
    recorderOptions.onOpen?.();
    expect(stopRecording).toHaveBeenCalledTimes(1);
    finish(null);
    await flush();
    expect(h.onSilence).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('opened in time: no timeout', () => {
    const { h } = hands();
    vi.advanceTimersByTime(10_000);
    recorderOptions.onOpen?.();
    vi.advanceTimersByTime(60_000);
    expect(h.onDenied).not.toHaveBeenCalled();
  });

  it('closed by us before it opened: it closes the moment it does, and reports nothing', async () => {
    const h = handlers();
    const handle = startVoiceCapture({ ...h, hold: () => false, openTimeoutMs: 30_000 });
    handle?.stop();
    recorderOptions.onOpen?.();
    expect(stopRecording).toHaveBeenCalled();
    finish(null);
    await flush();
    expect(h.onSilence).not.toHaveBeenCalled();
    expect(h.onUnavailable).not.toHaveBeenCalled();
  });
});
