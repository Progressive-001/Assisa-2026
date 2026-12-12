// Playing a sound already on the device (a number in her recorded voice): it ends once, a stop ends it for
// good, and a device that blocks sound never leaves the form waiting.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSounding, onSoundChange, playSound, speakAsAssisa, speakingLevel, speakReadback, speechParts, stopSpeaking } from '../speech';

const SECOND = new Float32Array(24_000).fill(0.2);
const sources: Array<{ onended?: () => void; start: () => void; stop: () => void }> = [];
let resume: () => Promise<void>;
const asked: string[] = [];
let voice: () => Promise<Response>;

beforeEach(() => {
  vi.useFakeTimers();
  sources.length = 0;
  resume = async () => undefined;
  vi.stubGlobal('AudioContext', class {
    state = 'running';
    destination = {};
    resume = () => resume();
    close = async () => undefined;
    createBuffer = () => ({ copyToChannel: () => undefined });
    createAnalyser = () => ({ fftSize: 0, getFloatTimeDomainData: (wave: Float32Array) => wave.fill(0.1) });
    createBufferSource = () => {
      const source = { connect: () => undefined, start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    };
  });
  asked.length = 0;
  voice = async () => new Response(new ArrayBuffer(480), { headers: { 'Content-Type': 'audio/l16; rate=24000' } });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)).text);
    return voice();
  }));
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

  it('says when her voice is really heard: not while it is asked for, nor when it fails', async () => {
    const told: boolean[] = [];
    const off = onSoundChange(() => told.push(isSounding()));
    speakAsAssisa('What is your surname?');
    expect(isSounding()).toBe(false);
    await settle();
    expect(isSounding()).toBe(true);
    sources[0].onended?.();
    expect(isSounding()).toBe(false);
    voice = async () => new Response('{}', { status: 503 });
    told.length = 0;
    speakAsAssisa('What is your first name?');
    await settle();
    off();
    expect(told).not.toContain(true);
  });

  it('is measured only while it plays, for the voice bars', async () => {
    expect(speakingLevel()).toBe(0);
    playSound(SECOND);
    await settle();
    expect(speakingLevel()).toBeCloseTo(0.5);
    sources[0].onended?.();
    expect(speakingLevel()).toBe(0);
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
    expect(asked).toEqual(['Full name: Ada.']);
    expect(sources).toHaveLength(1);
    sources[0].onended?.();
    await settle();
    expect(sources).toHaveLength(2);
    expect(end).not.toHaveBeenCalled();
    sources[1].onended?.();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('stopped during the words: the numbers are not said', async () => {
    speakReadback('Full name: Ada.', SECOND);
    await settle();
    stopSpeaking();
    sources[0].onended?.();
    await settle();
    expect(sources).toHaveLength(1);
  });

  it('her voice cannot be had: it is reported, and the numbers on the device are still said', async () => {
    voice = async () => new Response('{}', { status: 503 });
    const unavailable = vi.fn();
    speakReadback('Full name: Ada.', SECOND, undefined, 'en', unavailable);
    await settle();
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
  });
});

describe('her voice never comes', () => {
  it('a request that hangs is given up on, and the numbers on the device are still said', async () => {
    voice = () => new Promise(() => undefined);
    const unavailable = vi.fn();
    const end = vi.fn();
    speakReadback('Full name: Ada.', SECOND, end, 'en', unavailable);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(unavailable).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_100);
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(sources).toHaveLength(1);
    sources[0].onended?.();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('a device that blocks sound and does not say so: the form goes on', async () => {
    resume = () => new Promise(() => undefined);
    const end = vi.fn();
    speakAsAssisa('What is your surname?', end);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('stopped while waiting: nothing follows', async () => {
    voice = () => new Promise(() => undefined);
    const end = vi.fn();
    speakAsAssisa('What is your surname?', end, 'en', end);
    stopSpeaking();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(end).not.toHaveBeenCalled();
  });
});

describe('a long text', () => {
  const long = Array.from({ length: 60 }, (_, i) => `Box ${i}: an answer of some length here.`).join(' ');

  it('is cut between sentences, with every word kept', () => {
    const parts = speechParts(long, 300);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((part) => part.length <= 300 && part.endsWith('.'))).toBe(true);
    expect(parts.join(' ')).toBe(long);
    expect(speechParts('word '.repeat(100), 50).every((part) => part.length <= 50)).toBe(true);
    expect(speechParts('  ')).toEqual([]);
  });

  it('is said part by part, and ends once', async () => {
    const end = vi.fn();
    speakAsAssisa(long, end);
    await settle();
    expect(asked).toHaveLength(1);
    for (let i = 0; i < speechParts(long).length; i++) {
      expect(end).not.toHaveBeenCalled();
      sources[i].onended?.();
      await settle();
    }
    expect(asked).toEqual(speechParts(long));
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('fails once: the parts after it are not asked for', async () => {
    voice = async () => new Response('{}', { status: 503 });
    const end = vi.fn();
    const unavailable = vi.fn();
    speakAsAssisa(long, end, 'en', unavailable);
    await settle();
    expect(asked).toHaveLength(1);
    expect(unavailable).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });
});
