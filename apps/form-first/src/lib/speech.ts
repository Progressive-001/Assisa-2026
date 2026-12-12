/** Speech playback for the form-first pilot. Question audio must come from the staff app's
 * protected OpenAI voice endpoint; the browser voice is used only for private read-back text. */

import { voiceHeaders } from './demoMark';

let cachedVoice: SpeechSynthesisVoice | null = null;

type ActiveSpeech = {
  id: number;
  controller: AbortController;
  context?: AudioContext;
  source?: AudioBufferSourceNode;
  done: () => void;
};
let activeSpeech: ActiveSpeech | null = null;
let speechId = 0;
// Whether the browser's own voice was ever asked to speak. When Assisa's voice is turned off it never
// is, and then the browser's speech service is not touched at all, not even to cancel.
let browserVoiceUsed = false;
// Goes up each time she is stopped or starts something new: a part that was to follow is then dropped.
let stops = 0;

/** The browser's voices that speak on this device. A voice with `localService` false (Chrome's "Google UK English
 *  Female" is one) sends the text to be spoken to a server, so in Bank Privacy Mode it is never used. */
export function localVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter((voice) => voice.localService === true);
}

function pickConsistentVoice(localOnly = false): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const all = window.speechSynthesis.getVoices();
  const voices = localOnly ? localVoices(all) : all;
  if (!voices.length) return localOnly ? null : cachedVoice;
  if (cachedVoice && voices.some((voice) => voice.voiceURI === cachedVoice?.voiceURI)) return cachedVoice;

  cachedVoice =
    voices.find((voice) => /en-NG|en-GB/i.test(voice.lang) && /female|samantha|martha|serena|kate|google uk english female/i.test(voice.name)) ??
    voices.find((voice) => /en-GB|en-NG/i.test(voice.lang)) ??
    voices.find((voice) => /^en/i.test(voice.lang)) ??
    voices[0] ??
    null;
  return cachedVoice;
}

export function stopSpeaking(): void {
  stops++;
  const active = activeSpeech;
  activeSpeech = null;
  active?.controller.abort();
  try {
    active?.source?.stop();
  } catch {
    // Already ended.
  }
  void active?.context?.close().catch(() => {});
  if (browserVoiceUsed && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    browserVoiceUsed = false;
    window.speechSynthesis.cancel();
  }
}

function speakInBrowser(text: string, onEnd?: () => void, localOnly = false): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }
  try {
    const voice = pickConsistentVoice(localOnly);
    // On the device only, and no voice here speaks on the device: silent. The caption is on the screen.
    if (localOnly && !voice) {
      onEnd?.();
      return false;
    }
    browserVoiceUsed = true;
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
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
  source.onended = () => {
    if (activeSpeech?.id !== active.id) return;
    activeSpeech = null;
    void context.close().catch(() => {});
    active.done();
  };
  active.source = source;
  source.start();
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

/** The read-back, all on this device: the words in the device's own voice, then the customer's numbers in
 *  her recorded voice. Stopping her stops both. */
export function speakReadback(text: string, numbers: Float32Array, onEnd?: () => void, localVoiceOnly = false): void {
  stopSpeaking();
  const at = stops;
  const thenNumbers = () => {
    if (stops === at) startSound(numbers, onEnd);
  };
  if (text) speakInBrowser(text, thenNumbers, localVoiceOnly);
  else thenNumbers();
}

/** Read a question in OpenAI's voice via `/api/tts`. If that service is unavailable, report it
 * instead of silently switching to a different browser voice. `cloud=false` is reserved for private
 * read-backs that contain customer answers and must stay on-device. `localVoiceOnly` (Bank Privacy Mode): the
 * browser's voice is used only if it is one that speaks on this device; otherwise nothing is said aloud. */
export function speakAsAssisa(
  text: string,
  onEnd?: () => void,
  language: 'en' | 'pcm' = 'en',
  cloud = true,
  onUnavailable?: (reason: string) => void,
  localVoiceOnly = false
): boolean {
  stopSpeaking();
  if (!cloud) return speakInBrowser(text, onEnd, localVoiceOnly);

  const id = ++speechId;
  const active: ActiveSpeech = { id, controller: new AbortController(), done: () => onEnd?.() };
  activeSpeech = active;
  const fail = (reason: string) => {
    if (activeSpeech?.id !== id || active.controller.signal.aborted) return;
    activeSpeech = null;
    try {
      active.source?.stop();
    } catch {
      // Not started, or already ended.
    }
    void active.context?.close().catch(() => {});
    onUnavailable?.(reason);
    active.done();
  };

  void (async () => {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
        body: JSON.stringify({ provider: 'openai', voice: 'marin', codec: 'pcm', language, text }),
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

      await play(active, samples);
    } catch (error) {
      if (!active.controller.signal.aborted) {
        fail(error instanceof Error ? error.message : 'The OpenAI voice service is unavailable.');
      }
    }
  })();
  return true;
}
