// (Lives in the staff app so it can read the recorded speech fixtures; it tests the form-first capture.)
// The microphone layer, with no recorder faked: a fake MediaStream and AudioContext hand real speech
// (the staff app's recorded fixtures) to the real recorder, the real focused-turn detector and the real
// capture. Only the network is a spy. Nothing here opens a microphone or calls a paid service.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FRAME, RATE } from '../../src/features/voice/focus/frames';
import { clip, mix, resetNoise } from './room';

class FakeTrack {
  stopped = false;
  ended: Array<() => void> = [];
  stop() {
    this.stopped = true;
  }
  addEventListener(type: string, fn: () => void) {
    if (type === 'ended') this.ended.push(fn);
  }
  /** The phone took the microphone back, or it was unplugged. */
  lose() {
    this.ended.forEach((fn) => fn());
  }
}
type FakeNode = { onaudioprocess: ((e: { inputBuffer: { getChannelData: () => Float32Array } }) => void) | null; disconnected: boolean };
class FakeContext {
  sampleRate = RATE;
  state = 'running';
  closed = false;
  destination = {};
  nodes: FakeNode[] = [];
  constructor() {
    contexts.push(this);
  }
  createMediaStreamSource() {
    return { connect() {}, disconnect() {} };
  }
  createScriptProcessor() {
    const node: FakeNode & { connect: () => void; disconnect: () => void } = {
      onaudioprocess: null,
      disconnected: false,
      connect() {},
      disconnect() {
        node.disconnected = true;
      },
    };
    this.nodes.push(node);
    return node;
  }
  resume() {
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
}
const contexts: FakeContext[] = [];
const tracks: FakeTrack[] = [];
const getUserMedia = vi.fn(async () => {
  const track = new FakeTrack();
  tracks.push(track);
  return { getTracks: () => [track], getAudioTracks: () => [track] };
});
const sent = vi.fn();
vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
vi.stubGlobal('AudioContext', FakeContext);
vi.stubGlobal('window', { location: { pathname: '/try' } });

// Imported after the stand-ins are in place: the recorder reads `navigator` when it loads.
const { createMicSession } = await import('../../src/features/voice/stt/micRecorder');
const { startVoiceCapture } = await import('../../../form-first/src/lib/voiceEngine');
type Handle = NonNullable<ReturnType<typeof startVoiceCapture>>;

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
/** The newest recording's listener. */
const listener = () => {
  const nodes = contexts.flatMap((c) => c.nodes);
  return nodes[nodes.length - 1];
};
/** Hands the recorder `audio` as the microphone would: blocks of one frame. */
const play = (audio: Float32Array, from = 0, to = audio.length) => {
  const node = listener();
  for (let at = from; at + FRAME <= to; at += FRAME) {
    const block = audio.subarray(at, at + FRAME);
    node.onaudioprocess?.({ inputBuffer: { getChannelData: () => block } });
  }
};
const hiss = (seconds: number) => mix(seconds);
const answer = () => mix(5, [clip('david-amount'), 0.4]);
const handlers = () => ({ onTranscript: vi.fn(), onEnd: vi.fn(), onUnavailable: vi.fn(), onSilence: vi.fn(), onDenied: vi.fn(), onHeard: vi.fn(), onSpeechStart: vi.fn() });
const open: Handle[] = [];
const begin = async (extra: Record<string, unknown> = {}) => {
  const h = handlers();
  const handle = startVoiceCapture({ ...h, hold: () => false, waitMs: 8_000, expect: 'general', ...extra });
  if (handle) open.push(handle);
  await settle();
  return { h, handle: handle as Handle };
};

beforeEach(() => {
  resetNoise(7);
  contexts.length = 0;
  tracks.length = 0;
  getUserMedia.mockClear();
  sent.mockReset();
  vi.stubGlobal('fetch', async (url: string) => {
    sent(String(url));
    return new Response(JSON.stringify({ text: 'five thousand naira' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
});
afterEach(() => {
  open.splice(0).forEach((h) => h.stop());
});

describe('stopped while the customer is speaking, nothing is sent', () => {
  it('mid-speech: not transcribed, not counted, not applied; the microphone is closed', async () => {
    const { h, handle } = await begin();
    const audio = answer();
    play(audio, 0, Math.round(1.1 * RATE)); // she is part-way through saying it
    expect(h.onSpeechStart).toHaveBeenCalled();
    handle.stop(); // listening off, typing, a box tapped, leaving
    await settle();
    expect(sent).not.toHaveBeenCalled();
    expect(h.onHeard).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(tracks.every((t) => t.stopped)).toBe(true);
    expect(contexts.every((c) => c.closed)).toBe(true);
  });

  it('control: the same speech, finished by the customer, is sent once', async () => {
    const { h } = await begin();
    const audio = answer();
    play(audio);
    play(hiss(2));
    await settle();
    await vi.waitFor(() => expect(h.onTranscript).toHaveBeenCalledWith('five thousand naira'));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(h.onHeard).toHaveBeenCalledTimes(1);
  });
});

describe('one microphone for the form', () => {
  it('is opened once, reused by every recording, and every track is stopped when it is released', async () => {
    const mic = createMicSession();
    const first = await begin({ mic });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    first.handle.stop();
    await settle();
    // The microphone stays open for the next question: no tracks stopped, nothing asked again.
    expect(tracks.every((t) => !t.stopped)).toBe(true);
    const second = await begin({ mic });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(contexts).toHaveLength(1);
    second.handle.stop();
    await settle();
    mic.release();
    await settle();
    expect(tracks).toHaveLength(1);
    expect(tracks.every((t) => t.stopped)).toBe(true);
    expect(contexts.every((c) => c.closed)).toBe(true);
  });

  it('a released microphone is never opened again by a late recording', async () => {
    const mic = createMicSession();
    mic.release();
    const { h } = await begin({ mic });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(h.onDenied).not.toHaveBeenCalled();
  });

  it('released while it was still opening: it is closed the moment it opens', async () => {
    const mic = createMicSession();
    const pending = mic.open();
    mic.release();
    await pending;
    await settle();
    expect(tracks.every((t) => t.stopped)).toBe(true);
    expect(contexts.every((c) => c.closed)).toBe(true);
  });

  it('a refusal is not remembered: the next recording asks again', async () => {
    const mic = createMicSession();
    getUserMedia.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    const first = await begin({ mic });
    expect(first.h.onDenied).toHaveBeenCalledTimes(1);
    await begin({ mic });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('taken away while a recording listens: that recording ends cleanly, sends nothing, and the next one asks again', async () => {
    const mic = createMicSession();
    const { h } = await begin({ mic });
    play(hiss(0.5));
    tracks[0].lose();
    await settle();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(h.onUnavailable).toHaveBeenCalledTimes(1);
    expect(h.onDenied).not.toHaveBeenCalled();
    expect(h.onSilence).not.toHaveBeenCalled();
    expect(h.onTranscript).not.toHaveBeenCalled();
    expect(sent).not.toHaveBeenCalled();
    expect(contexts.every((c) => c.closed)).toBe(true);
    // The session was marked: the next recording opens a fresh microphone.
    await begin({ mic });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('without a shared microphone, each recording opens its own and closes it when it ends (as before)', async () => {
    const { handle } = await begin();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    handle.stop();
    await settle();
    expect(tracks.every((t) => t.stopped)).toBe(true);
  });
});

describe('one recorder at a time, on the real recorder', () => {
  it('a hands-free capture never opens a second microphone while a tap-to-talk one is open', async () => {
    const tap = handlers();
    const tapHandle = startVoiceCapture({ onTranscript: tap.onTranscript, onEnd: tap.onEnd, expect: 'general' });
    if (tapHandle) open.push(tapHandle);
    await settle();
    const { handle, h } = await begin();
    expect(handle).toBeNull();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(contexts).toHaveLength(1);
  });
});
