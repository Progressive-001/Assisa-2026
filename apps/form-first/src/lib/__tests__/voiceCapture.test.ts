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
// A dropped connection is asked again once: `tries` is how many requests one recording made.
let tries = 1;
let paid = 0;
vi.mock('../../../../staff-app/src/features/voice/stt/askTwice', () => ({
  askTwice: async (ask: (signal: AbortSignal) => Promise<string>) => {
    let text = '';
    for (let i = 0; i < tries; i++) text = await ask(new AbortController().signal);
    return text;
  },
  wordsWaitMs: () => 0,
}));
vi.mock('../../../../staff-app/src/features/voice/stt/cloudStt', () => ({
  ListeningUnavailable: class extends Error {},
  transcribeCloud: async () => {
    paid += 1;
    return words;
  },
}));
vi.mock('../../../../staff-app/src/features/guest/guest', () => ({ setGuest: () => {}, isGuestPath: () => false, guestHeaders: () => ({}) }));
// The public demo's visitor: Bank Privacy Mode is never on.
vi.mock('../../../../staff-app/src/features/privacy/bankMode', () => ({ mustStayOnDevice: () => false }));

import { startVoiceCapture as start, type SpeechRecognitionHandle } from '../voiceEngine';

// Only one recorder is ever open (voiceEngine), so a test that leaves one open would block the next.
const openCaptures: SpeechRecognitionHandle[] = [];
const startVoiceCapture: typeof start = (options) => {
  const handle = start(options);
  if (handle) openCaptures.push(handle);
  return handle;
};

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
  tries = 1;
  paid = 0;
});
afterEach(() => {
  openCaptures.splice(0).forEach((h) => h.stop());
  vi.useRealTimers();
});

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

  it('every paid request is counted, the second try after a dropped connection too', async () => {
    tries = 2;
    const { h } = hands();
    recorderOptions.onOpen?.();
    finish(turn());
    await flush();
    expect(paid).toBe(2);
    expect(h.onHeard).toHaveBeenCalledTimes(2);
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

describe('closed by us, the audio is thrown away', () => {
  const hands = () => {
    const h = handlers();
    const handle = startVoiceCapture({ ...h, hold: () => false, waitMs: 8_000, openTimeoutMs: 30_000 });
    recorderOptions.onOpen?.();
    return { h, handle };
  };

  it('stopped mid-speech (listening off, typing, a box tapped, leaving): nothing is sent, counted or applied', async () => {
    const { h, handle } = hands();
    handle?.stop();
    expect(stopRecording).toHaveBeenCalled();
    // The recorder hands back what it heard so far, as the real one does when it is stopped.
    finish(turn());
    await flush();
    expect(paid).toBe(0);
    expect(h.onHeard).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
    expect(commit).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it('a tap to talk that is stopped is the customer finishing: it is still sent', async () => {
    const h = handlers();
    const handle = startVoiceCapture({ onTranscript: h.onTranscript, onEnd: h.onEnd, expect: 'general' });
    recorderOptions.onOpen?.();
    handle?.stop();
    finish(turn());
    await flush();
    expect(paid).toBe(1);
    expect(h.onTranscript).toHaveBeenCalledWith('seventh of June');
  });

  it('a denial that arrives after it was closed is not reported', async () => {
    const h = handlers();
    const handle = startVoiceCapture({ ...h, hold: () => false });
    handle?.stop();
    fail(new DOMException('no', 'NotAllowedError'));
    await flush();
    expect(h.onDenied).not.toHaveBeenCalled();
  });

  it('closing it before the microphone opened clears the timer: no refusal is reported afterwards', () => {
    const h = handlers();
    const handle = startVoiceCapture({ ...h, hold: () => false, openTimeoutMs: 30_000 });
    handle?.stop();
    vi.advanceTimersByTime(60_000);
    expect(h.onDenied).not.toHaveBeenCalled();
  });
});

describe('exactly one recorder at a time', () => {
  it('a hands-free capture does not open while another recorder is open', () => {
    const tap = handlers();
    startVoiceCapture({ onTranscript: tap.onTranscript, onEnd: tap.onEnd });
    const second = handlers();
    const handle = startVoiceCapture({ ...second, hold: () => false });
    expect(handle).toBeNull();
    expect(second.onEnd).toHaveBeenCalledTimes(1);
    expect(second.onDenied).not.toHaveBeenCalled();
    expect(tap.onEnd).not.toHaveBeenCalled();
  });

  it('a tap to talk takes over from a hands-free capture, which is thrown away', async () => {
    const first = handlers();
    startVoiceCapture({ ...first, hold: () => false });
    recorderOptions.onOpen?.();
    stopRecording.mockClear();
    const tap = handlers();
    startVoiceCapture({ onTranscript: tap.onTranscript, onEnd: tap.onEnd });
    expect(stopRecording).toHaveBeenCalledTimes(1);
    expect(first.onTranscript).not.toHaveBeenCalled();
  });

  it('once one ends, the next may open', async () => {
    const a = handlers();
    startVoiceCapture({ ...a, hold: () => false });
    finish(null);
    await flush();
    expect(a.onEnd).toHaveBeenCalledTimes(1);
    const b = handlers();
    expect(startVoiceCapture({ ...b, hold: () => false })).not.toBeNull();
  });
});
