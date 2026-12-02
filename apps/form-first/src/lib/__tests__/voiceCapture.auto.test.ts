// startVoiceCapture on the public demo, "on-device if capable": the recorder, the cloud and the model are fakes.
// A recording the device hears is free (not a paid listen, so not counted for the hands-free cap); one it cannot
// hear goes to the cloud and is counted; and the bank's kiosk, which never passes `onDeviceFailed`, still never
// reaches the cloud.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let finish: (turn: unknown) => void = () => {};
const commit = vi.fn();
vi.mock('../../../../staff-app/src/features/voice/stt/micRecorder', () => ({
  canRecord: true,
  recordAnswer: () => ({
    done: new Promise((resolve) => {
      finish = resolve;
    }),
    stop: vi.fn(),
  }),
}));
let paid = 0;
vi.mock('../../../../staff-app/src/features/voice/stt/cloudStt', () => ({
  ListeningUnavailable: class extends Error {},
  transcribeCloud: async () => {
    paid += 1;
    return 'from the cloud';
  },
}));
vi.mock('../../../../staff-app/src/features/guest/guest', () => ({
  setGuest: () => undefined,
  isGuestPath: () => true,
  guestHeaders: () => ({}),
}));
let mustStay = false;
vi.mock('../../../../staff-app/src/features/privacy/bankMode', () => ({ mustStayOnDevice: () => mustStay }));

import { autoWaitMs, onDeviceWaitMs } from '../../../../staff-app/src/features/voice/stt/onDevice';
import { provideOnDeviceListening, resetOnDeviceListening, type OnDeviceClient } from '../onDeviceListening';
import { startVoiceCapture, type SpeechRecognitionHandle } from '../voiceEngine';

const open: SpeechRecognitionHandle[] = [];
const start: typeof startVoiceCapture = (options) => {
  const handle = startVoiceCapture(options);
  if (handle) open.push(handle);
  return handle;
};
const turn = () => ({ audio: new Float32Array(16_000), heard: {}, commit });
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const handlers = () => ({
  onTranscript: vi.fn(),
  onEnd: vi.fn(),
  onUnavailable: vi.fn(),
  onNoListening: vi.fn(),
  onHeard: vi.fn(),
  onDeviceFailed: vi.fn(),
});

function model(transcribe: () => Promise<string>, state: 'ready' | 'error' | 'idle' = 'ready') {
  const loadWhisper = vi.fn();
  const client: OnDeviceClient = {
    loadWhisper,
    transcribe: vi.fn(transcribe),
    whisperStatus: { get: () => ({ state }), set: () => undefined, subscribe: () => () => undefined },
  };
  provideOnDeviceListening(async () => client);
  return client;
}

beforeEach(() => {
  vi.useFakeTimers();
  paid = 0;
  mustStay = false;
  commit.mockReset();
  resetOnDeviceListening();
});
afterEach(() => {
  open.splice(0).forEach((h) => h.stop());
  vi.useRealTimers();
});

describe('capable: heard on the device', () => {
  it('turns the recording into words here: not a paid listen, no cloud, no fallback', async () => {
    const client = model(async () => 'seven june');
    const h = handlers();
    start({ listen: 'on-device', expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(h.onTranscript).toHaveBeenCalledWith('seven june');
    expect(paid).toBe(0);
    // Only cloud listens count toward the hands-free cap: this one is free.
    expect(h.onHeard).not.toHaveBeenCalled();
    expect(h.onDeviceFailed).not.toHaveBeenCalled();
    expect(client.transcribe).toHaveBeenCalledOnce();
  });

  it('never asks for our own server only: the demo loads nothing here, the model was got ready by the check', async () => {
    const client = model(async () => 'seven june');
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    expect(client.loadWhisper).not.toHaveBeenCalled();
  });
});

describe('the cloud listens', () => {
  it('is a paid listen: counted once for the cap', async () => {
    model(async () => 'not used');
    const h = handlers();
    start({ listen: 'cloud', expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(paid).toBe(1);
    expect(h.onHeard).toHaveBeenCalledTimes(1);
  });
});

describe('on the device, then it cannot: this recording goes to the cloud', () => {
  it('a model that errors: the cloud hears it, it is counted, and the screen is told to stay in the cloud', async () => {
    model(async () => {
      throw new Error('card lost');
    });
    const h = handlers();
    start({ listen: 'on-device', expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(h.onDeviceFailed).toHaveBeenCalledOnce();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(paid).toBe(1);
    expect(h.onHeard).toHaveBeenCalledTimes(1);
    // Not said as "no listening": the visitor loses nothing.
    expect(h.onNoListening).not.toHaveBeenCalled();
    expect(h.onUnavailable).not.toHaveBeenCalled();
  });

  it('a model that is no longer there: the same', async () => {
    model(async () => 'unused', 'error');
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    expect(h.onDeviceFailed).toHaveBeenCalledOnce();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(h.onNoListening).not.toHaveBeenCalled();
  });

  it('the first slow answer, after a short wait, goes to the cloud at once, and the visit follows', async () => {
    model(() => new Promise(() => undefined));
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    // Not the bank's long wait: about 4 s plus 1.5 s for each second of audio.
    expect(autoWaitMs(16_000)).toBe(5_500);
    expect(autoWaitMs(16_000)).toBeLessThan(onDeviceWaitMs(16_000) / 4);
    await vi.advanceTimersByTimeAsync(autoWaitMs(16_000) + 10);
    await flush();
    expect(h.onDeviceFailed).toHaveBeenCalledOnce();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(paid).toBe(1);
    expect(h.onHeard).toHaveBeenCalledTimes(1);
    expect(h.onNoListening).not.toHaveBeenCalled();
    expect(h.onUnavailable).not.toHaveBeenCalled();
  });

  it('a recording that is answered within the short wait is not sent anywhere', async () => {
    model(() => new Promise((resolve) => setTimeout(() => resolve('quick'), autoWaitMs(16_000) - 500)));
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    await vi.advanceTimersByTimeAsync(autoWaitMs(16_000));
    await flush();
    expect(h.onTranscript).toHaveBeenCalledWith('quick');
    expect(h.onDeviceFailed).not.toHaveBeenCalled();
    expect(paid).toBe(0);
  });
});

describe('where a recording goes is decided when it ends', () => {
  it('opened in the cloud, the device was decided on while it was open: the device hears it, free', async () => {
    const client = model(async () => 'on the device');
    let now: 'cloud' | 'on-device' = 'cloud';
    const h = handlers();
    start({ listen: () => now, ...h });
    now = 'on-device';
    finish(turn());
    await flush();
    expect(h.onTranscript).toHaveBeenCalledWith('on the device');
    expect(client.transcribe).toHaveBeenCalledOnce();
    expect(paid).toBe(0);
    expect(h.onHeard).not.toHaveBeenCalled();
  });

  it('opened on the device, the visit fell back while it was open: it goes to the cloud, and is counted', async () => {
    const client = model(async () => 'on the device');
    let now: 'cloud' | 'on-device' = 'on-device';
    const h = handlers();
    start({ listen: () => now, ...h });
    now = 'cloud';
    finish(turn());
    await flush();
    expect(client.transcribe).not.toHaveBeenCalled();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(paid).toBe(1);
    expect(h.onHeard).toHaveBeenCalledTimes(1);
  });
});

describe('the bank kiosk is not the demo', () => {
  it('without onDeviceFailed a model that errors is "no listening", never the cloud', async () => {
    model(async () => {
      throw new Error('card lost');
    });
    const h = handlers();
    start({ listen: 'on-device', expect: 'general', onTranscript: h.onTranscript, onEnd: h.onEnd, onUnavailable: h.onUnavailable, onNoListening: h.onNoListening, onHeard: h.onHeard });
    finish(turn());
    await flush();
    expect(paid).toBe(0);
    expect(h.onHeard).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
  });

  it('without onDeviceFailed a missing model is said as "no listening"', async () => {
    model(async () => 'unused', 'error');
    const h = handlers();
    start({ listen: 'on-device', onTranscript: h.onTranscript, onEnd: h.onEnd, onUnavailable: h.onUnavailable, onNoListening: h.onNoListening, onHeard: h.onHeard });
    finish(turn());
    await flush();
    expect(h.onNoListening).toHaveBeenCalledWith('missing');
    expect(paid).toBe(0);
  });

  it('even with onDeviceFailed, where Bank Privacy Mode may be on, nothing goes to the cloud', async () => {
    mustStay = true;
    model(async () => 'unused', 'error');
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    expect(paid).toBe(0);
    expect(h.onDeviceFailed).not.toHaveBeenCalled();
    expect(h.onNoListening).toHaveBeenCalledWith('missing');
  });

  it('without onDeviceFailed the bank keeps its long wait: nothing at the short one, and it never falls back to the cloud', async () => {
    model(() => new Promise(() => undefined));
    const h = handlers();
    start({ listen: 'on-device', onTranscript: h.onTranscript, onEnd: h.onEnd, onUnavailable: h.onUnavailable, onNoListening: h.onNoListening, onHeard: h.onHeard });
    finish(turn());
    await flush();
    await vi.advanceTimersByTimeAsync(autoWaitMs(16_000) + 100);
    await flush();
    expect(h.onUnavailable).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(onDeviceWaitMs(16_000));
    await flush();
    expect(h.onUnavailable).toHaveBeenCalled();
    expect(paid).toBe(0);
    expect(h.onTranscript).not.toHaveBeenCalled();
  });
});
