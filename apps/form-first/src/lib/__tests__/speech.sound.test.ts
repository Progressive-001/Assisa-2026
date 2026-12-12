// Playing a sound already on the device (a number in her recorded voice): it ends once, a stop ends it for
// good, and a device that blocks sound never leaves the form waiting.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playSound, speakReadback, stopSpeaking } from '../speech';

const SECOND = new Float32Array(24_000).fill(0.2);
const sources: Array<{ onended?: () => void; start: () => void; stop: () => void }> = [];
let resume: () => Promise<void>;
let utterance: { text: string; onend?: () => void } | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  utterance = undefined;
  resume = async () => undefined;
  vi.stubGlobal('AudioContext', class {
    state = 'running';
    destination = {};
    resume = () => resume();
    close = async () => undefined;
    createBuffer = () => ({ copyToChannel: () => undefined });
    createBufferSource = () => {
      const source = { connect: () => undefined, start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    };
  });
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string;
    constructor(text: string) {
      this.text = text;
    }
  });
  const speechSynthesis = {
    getVoices: () => [{ name: 'Local', lang: 'en-GB', voiceURI: 'l', localService: true }],
    speak: (u: typeof utterance) => void (utterance = u),
    // As browsers do: a cancelled line still says it ended.
    cancel: () => utterance?.onend?.(),
  };
  vi.stubGlobal('speechSynthesis', speechSynthesis);
  vi.stubGlobal('window', { speechSynthesis });
});
afterEach(() => {
  stopSpeaking();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('a sound on the device', () => {
  it('ends once', async () => {
    const end = vi.fn();
    playSound(SECOND, end);
    await settle();
    sources[0].onended?.();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('blocked, with no answer from the device: the form goes on just after it would have ended', async () => {
    resume = () => new Promise(() => undefined);
    const end = vi.fn();
    playSound(SECOND, end);
    await vi.advanceTimersByTimeAsync(2900);
    expect(end).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('refused: the form goes on at once', async () => {
    resume = () => Promise.reject(new Error('blocked'));
    const end = vi.fn();
    playSound(SECOND, end);
    await settle();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('stopped: it stops, and what was to follow never comes', async () => {
    const end = vi.fn();
    playSound(SECOND, end);
    await settle();
    stopSpeaking();
    expect(sources[0].stop).toHaveBeenCalled();
    sources[0].onended?.();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(end).not.toHaveBeenCalled();
  });
});

describe('the read-back: the words, then the numbers', () => {
  it('one after the other', async () => {
    const end = vi.fn();
    speakReadback('Full name: Ada.', SECOND, end);
    await settle();
    expect(sources).toHaveLength(0);
    utterance!.onend?.();
    await settle();
    expect(sources).toHaveLength(1);
    sources[0].onended?.();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('stopped during the words: the numbers are not said', async () => {
    speakReadback('Full name: Ada.', SECOND);
    stopSpeaking();
    await settle();
    expect(sources).toHaveLength(0);
  });
});
