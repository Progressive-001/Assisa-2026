// startVoiceCapture on the tablet (Bank Privacy Mode): the recorder and the model are fakes. No audio and
// no words reach any service, the guest marker of a cloud request is never set, and when listening cannot
// be had the capture says so and never turns to the cloud.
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
const setGuest = vi.fn();
// Is this page the public demo's address (…/try)? The branch kiosk is not.
let onDemoPage = false;
vi.mock('../../../../staff-app/src/features/guest/guest', () => ({
  setGuest: (on: boolean) => setGuest(on),
  isGuestPath: () => onDemoPage,
  guestHeaders: () => ({}),
}));
// Is this tablet signed in and in Bank Privacy Mode, or not known yet? (features/privacy/bankMode.ts: mustStayOnDevice)
let mustStay = false;
vi.mock('../../../../staff-app/src/features/privacy/bankMode', () => ({ mustStayOnDevice: () => mustStay }));

import { ListeningUnavailable } from '../../../../staff-app/src/features/voice/stt/cloudStt';
import { provideOnDeviceListening, resetOnDeviceListening, type OnDeviceClient } from '../onDeviceListening';
import { startVoiceCapture, transcribeFormAudio, type SpeechRecognitionHandle } from '../voiceEngine';

const open: SpeechRecognitionHandle[] = [];
const start: typeof startVoiceCapture = (options) => {
  const handle = startVoiceCapture(options);
  if (handle) open.push(handle);
  return handle;
};
const turn = () => ({ audio: new Float32Array(16_000), heard: {}, commit });
const flush = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const handlers = () => ({ onTranscript: vi.fn(), onEnd: vi.fn(), onUnavailable: vi.fn(), onNoListening: vi.fn(), onHeard: vi.fn() });

function model(state: 'ready' | 'error', words: () => Promise<string> = async () => 'seven june') {
  const client: OnDeviceClient = {
    loadWhisper: vi.fn(),
    transcribe: vi.fn(words),
    whisperStatus: { get: () => ({ state }), set: () => undefined, subscribe: () => () => undefined },
  };
  provideOnDeviceListening(async () => client);
  return client;
}

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  paid = 0;
  mustStay = false;
  onDemoPage = false;
  commit.mockReset();
  setGuest.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  resetOnDeviceListening();
});
afterEach(() => {
  open.splice(0).forEach((h) => h.stop());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('on the tablet', () => {
  it('turns the recording into words on the device: no cloud request, no fetch, no guest marker, not a paid listen', async () => {
    const client = model('ready');
    const h = handlers();
    start({ listen: 'on-device', expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(h.onTranscript).toHaveBeenCalledWith('seven june');
    expect(client.transcribe).toHaveBeenCalledOnce();
    expect(paid).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setGuest).not.toHaveBeenCalled();
    // A paid listen is counted for the cost cap; this one costs nothing.
    expect(h.onHeard).not.toHaveBeenCalled();
    expect(commit).toHaveBeenCalled();
  });

  it('a missing model is said as "no listening", not as a miss, and never turns to the cloud', async () => {
    model('error');
    const h = handlers();
    start({ listen: 'on-device', ...h });
    finish(turn());
    await flush();
    expect(h.onNoListening).toHaveBeenCalledWith('missing');
    expect(h.onUnavailable).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
    expect(paid).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(setGuest).not.toHaveBeenCalled();
  });

  it('without a handler for it, a missing model is said as the one calm line', async () => {
    model('error');
    const h = handlers();
    start({ listen: 'on-device', onTranscript: h.onTranscript, onEnd: h.onEnd, onUnavailable: h.onUnavailable });
    finish(turn());
    await flush();
    expect(h.onUnavailable).toHaveBeenCalledWith("Listening isn't available on this tablet; please type.");
    expect(paid).toBe(0);
  });

  it('a tablet that is too slow, twice running, is said as "no listening" (slow)', async () => {
    model('ready', () => new Promise<string>(() => undefined));
    for (const expected of ['miss', 'slow']) {
      const h = handlers();
      start({ listen: 'on-device', ...h });
      finish(turn());
      await vi.advanceTimersByTimeAsync(60_000);
      await flush();
      if (expected === 'miss') {
        expect(h.onNoListening).not.toHaveBeenCalled();
        expect(h.onUnavailable).toHaveBeenCalled();
      } else {
        expect(h.onNoListening).toHaveBeenCalledWith('slow');
      }
      open.splice(0).forEach((handle) => handle.stop());
    }
    expect(paid).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the cloud mode is unchanged', () => {
  it('sends the recording through the cloud service, counts it, and sets the guest marker on the public demo', async () => {
    onDemoPage = true;
    model('ready');
    const h = handlers();
    start({ expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(paid).toBe(1);
    expect(h.onHeard).toHaveBeenCalled();
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(setGuest).toHaveBeenCalledWith(true);
  });

  it('on the branch kiosk the guest marker is never set, so its later saves do not go out as a guest', async () => {
    model('ready');
    const h = handlers();
    start({ expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(paid).toBe(1);
    expect(h.onTranscript).toHaveBeenCalledWith('from the cloud');
    expect(setGuest).not.toHaveBeenCalled();
  });

  it('transcribeFormAudio is still the cloud one', async () => {
    expect(await transcribeFormAudio(new Float32Array(16_000))).toBe('from the cloud');
    expect(paid).toBe(1);
  });
});

describe('Bank Privacy Mode that is on, or not known yet, with the cloud asked for', () => {
  it('listens on the device all the same: the screen was told the cloud, but a signed-in tablet is never sent there on a guess', async () => {
    mustStay = true;
    const client = model('ready');
    const h = handlers();
    start({ listen: 'cloud', expect: 'general', ...h });
    finish(turn());
    await flush();
    expect(client.transcribe).toHaveBeenCalledOnce();
    expect(h.onTranscript).toHaveBeenCalledWith('seven june');
    expect(paid).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
    // The guest marker is permanent for the page: setting it once would end the privacy check for good.
    expect(setGuest).not.toHaveBeenCalled();
    expect(h.onHeard).not.toHaveBeenCalled();
  });

  it('transcribeFormAudio refuses the cloud BEFORE the guest marker is set', async () => {
    mustStay = true;
    await expect(transcribeFormAudio(new Float32Array(16_000))).rejects.toBeInstanceOf(ListeningUnavailable);
    expect(setGuest).not.toHaveBeenCalled();
    expect(paid).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a signed-in tablet that the server said is not in the mode, and the public demo, still use the cloud', async () => {
    mustStay = false;
    expect(await transcribeFormAudio(new Float32Array(16_000))).toBe('from the cloud');
    // The kiosk (a tablet the server said is not in the mode) is not the demo: no marker.
    expect(setGuest).not.toHaveBeenCalled();
    onDemoPage = true;
    expect(await transcribeFormAudio(new Float32Array(16_000))).toBe('from the cloud');
    expect(setGuest).toHaveBeenCalledWith(true);
  });
});
