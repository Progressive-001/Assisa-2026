/** Speech playback for the form screen. Assisa has one voice: the staff app's protected voice service
 * (`/api/tts`) and her own recordings. The browser's built-in voice is never used: when hers cannot be
 * had, the words are on the screen. */

import { voiceHeaders } from './demoMark';

/** The voice service takes this much at a time (MAX_TEXT, apps/staff-app/server/voiceProxy.ts). */
const MOST_AT_ONCE = 1000;

/** How long her voice is waited for before the words are left to the screen. */
const WAIT_FOR_VOICE_MS = 20_000;

type ActiveSpeech = {
  id: number;
  controller: AbortController;
  context?: AudioContext;
  source?: AudioBufferSourceNode;
  done: () => void;
};
let activeSpeech: ActiveSpeech | null = null;
let speechId = 0;

const soundListeners = new Set<() => void>();
const soundChanged = () => soundListeners.forEach((listener) => listener());

/** Is her voice really coming out of the speaker now? Not while it is only asked for, or could not be had. */
export const isSounding = (): boolean => Boolean(activeSpeech?.source);
/** Be told when that changes. */
export function onSoundChange(listener: () => void): () => void {
  soundListeners.add(listener);
  return () => void soundListeners.delete(listener);
}

export function stopSpeaking(): void {
  const active = activeSpeech;
  activeSpeech = null;
  active?.controller.abort();
  try {
    active?.source?.stop();
  } catch {
    // Already ended.
  }
  void active?.context?.close().catch(() => {});
  soundChanged();
}

/** Measures how loud she is as she plays. */
let meter: { node: AnalyserNode; wave: Float32Array<ArrayBuffer>; of: number } | null = null;

/** How loud Assisa is right now: 0 (silent) to 1. */
export function speakingLevel(): number {
  if (!meter || !activeSpeech || meter.of !== activeSpeech.id) return 0;
  meter.node.getFloatTimeDomainData(meter.wave);
  let sum = 0;
  for (const sample of meter.wave) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / meter.wave.length) * 5);
}

/** Play her voice (24 kHz, mono) as the active speech. It throws if this device will not play it. */
async function play(active: ActiveSpeech, samples: Float32Array<ArrayBuffer>): Promise<void> {
  const context = new AudioContext({ sampleRate: 24_000 });
  active.context = context;
  await context.resume();
  if (activeSpeech?.id !== active.id || active.controller.signal.aborted) {
    await context.close();
    return;
  }
  if (context.state !== 'running') throw new Error('Audio playback needs a tap on this device.');
  const buffer = context.createBuffer(1, samples.length, 24_000);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  // Listens in beside the speakers: the sound itself is untouched.
  const node = context.createAnalyser();
  node.fftSize = 1024;
  source.connect(node);
  meter = { node, wave: new Float32Array(node.fftSize), of: active.id };
  source.onended = () => {
    if (activeSpeech?.id !== active.id) return;
    activeSpeech = null;
    void context.close().catch(() => {});
    soundChanged();
    active.done();
  };
  active.source = source;
  source.start();
  soundChanged();
}

function startSound(sound: Float32Array, onEnd?: () => void): void {
  // It can't be played here: what comes next must not wait for it. (The number is on the screen.)
  const giveUp = () => {
    if (activeSpeech?.id !== active.id) return;
    stopSpeaking();
    active.done();
  };
  // A device that blocks sound may neither play it nor say so: the form never waits longer than the sound.
  const guard = setTimeout(giveUp, (sound.length / 24_000) * 1000 + 2000);
  const active: ActiveSpeech = {
    id: ++speechId,
    controller: new AbortController(),
    done: () => {
      clearTimeout(guard);
      onEnd?.();
    },
  };
  activeSpeech = active;
  void play(active, new Float32Array(sound)).catch(giveUp);
}

/** Play a sound already on this device (a number in her recorded voice). No request is made. `onEnd` is
 *  called when it ends or can't be played, and not when it is stopped. */
export function playSound(sound: Float32Array, onEnd?: () => void): void {
  stopSpeaking();
  startSound(sound, onEnd);
}

/** A long text in parts the voice service takes whole, cut between sentences (or words, in a very long one). */
export function speechParts(text: string, most = MOST_AT_ONCE): string[] {
  const parts: string[] = [];
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/)) {
    const pieces = sentence.length <= most ? [sentence] : sentence.match(new RegExp(`.{1,${most}}(?:\\s|$)|.{1,${most}}`, 'gs')) ?? [];
    for (const piece of pieces.map((p) => p.trim()).filter(Boolean)) {
      const last = parts[parts.length - 1];
      if (last !== undefined && last.length + piece.length + 1 <= most) parts[parts.length - 1] = `${last} ${piece}`;
      else parts.push(piece);
    }
  }
  return parts;
}

/** The read-back: the words in her voice, then the customer's own numbers from her recordings on this device.
 *  The numbers are said even when the words can't be. Stopping her stops both. */
export function speakReadback(
  text: string,
  numbers: Float32Array | null,
  onEnd?: () => void,
  language: 'en' | 'pcm' = 'en',
  onUnavailable?: (reason: string) => void
): void {
  speakAsAssisa(text, () => (numbers ? startSound(numbers, onEnd) : onEnd?.()), language, onUnavailable);
}

/** Say a line in her voice via `/api/tts`. If that service is unavailable it is reported, and nothing is
 *  said: never another voice. What is passed here leaves the device, so never a BVN, NIN, phone or account
 *  number (`speechPlan` and `buildReadbackText` see to it). `onEnd` is not called when she is stopped. */
export function speakAsAssisa(
  text: string,
  onEnd?: () => void,
  language: 'en' | 'pcm' = 'en',
  onUnavailable?: (reason: string) => void
): void {
  stopSpeaking();
  const [first, ...rest] = speechParts(text);
  if (first === undefined) {
    onEnd?.();
    return;
  }
  sayPart(first, rest, onEnd, language, onUnavailable);
}

function sayPart(text: string, rest: string[], onEnd: (() => void) | undefined, language: 'en' | 'pcm', onUnavailable?: (reason: string) => void): void {
  const id = ++speechId;
  const active: ActiveSpeech = {
    id,
    controller: new AbortController(),
    done: () => {
      clearTimeout(guard);
      if (rest.length) sayPart(rest[0], rest.slice(1), onEnd, language, onUnavailable);
      else onEnd?.();
    },
  };
  activeSpeech = active;
  const fail = (reason: string) => {
    if (activeSpeech?.id !== id || active.controller.signal.aborted) return;
    clearTimeout(guard);
    activeSpeech = null;
    active.controller.abort();
    try {
      active.source?.stop();
    } catch {
      // Not started, or already ended.
    }
    void active.context?.close().catch(() => {});
    soundChanged();
    onUnavailable?.(reason);
    // The parts after it would fail too: the words are on the screen.
    onEnd?.();
  };

  // A request that hangs, or a device that blocks sound without saying so, never leaves the form waiting.
  let guard = setTimeout(() => fail('The voice service took too long.'), WAIT_FOR_VOICE_MS);

  void (async () => {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
        // `whole`: played only when all of it is here, so the server checks every word before sending any.
        body: JSON.stringify({ provider: 'openai', voice: 'marin', codec: 'pcm', language, text, whole: true }),
        signal: active.controller.signal,
      });
      if (!response.ok || !response.body) throw new Error(`OpenAI voice service returned ${response.status}`);
      if (response.headers.get('X-TTS-Model') === 'practice-mode') {
        throw new Error('The voice service is in practice mode, not OpenAI mode.');
      }
      if (!/^audio\/l16\b/i.test(response.headers.get('Content-Type') ?? '')) {
        throw new Error('The voice service did not return speech audio.');
      }
      const bytes = await response.arrayBuffer();
      if (activeSpeech?.id !== id || active.controller.signal.aborted) return;
      const samples = new Float32Array(Math.floor(bytes.byteLength / 2));
      const view = new DataView(bytes);
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
      if (!samples.length) throw new Error('The voice service returned empty audio.');

      clearTimeout(guard);
      guard = setTimeout(() => fail('This device did not play the sound.'), (samples.length / 24_000) * 1000 + 2000);
      await play(active, samples);
    } catch (error) {
      if (!active.controller.signal.aborted) {
        fail(error instanceof Error ? error.message : 'The OpenAI voice service is unavailable.');
      }
    }
  })();
}
