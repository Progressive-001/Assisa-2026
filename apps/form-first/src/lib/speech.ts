/**
 * Single-voice speech synthesis ("Read it to me") & voice recognition.
 * Keeps ONE consistent voice across the session and enforces Bank Privacy Mode
 * by never passing sensitive values (BVN) into speech synthesis.
 */

let cachedVoice: SpeechSynthesisVoice | null = null;

/** The kiosk's same-origin TTS endpoint speaks as OpenAI on the server; its API key never reaches
 *  this app. `speechSynthesis` remains a graceful fallback (including the standalone reference app).
 *  Never send a read-back containing the customer's answers to cloud TTS. */
type ActiveSpeech = {
  id: number;
  controller: AbortController;
  context?: AudioContext;
  source?: AudioBufferSourceNode;
  utterance?: SpeechSynthesisUtterance;
  done: () => void;
};
let activeSpeech: ActiveSpeech | null = null;
let speechId = 0;

function pickConsistentVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedVoice;

  if (cachedVoice && voices.some((v) => v.voiceURI === cachedVoice?.voiceURI)) {
    return cachedVoice;
  }

  const preferred =
    voices.find((v) => /en-NG|en-GB/i.test(v.lang) && /female|samantha|martha|serena|kate|google uk english female/i.test(v.name)) ||
    voices.find((v) => /en-GB|en-NG/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0];

  cachedVoice = preferred ?? null;
  return cachedVoice;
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
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakInBrowser(text: string, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickConsistentVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

/**
 * Read a line in Assisa's OpenAI voice through the staff app's protected `/api/tts` proxy.
 * The practice preview returns its harmless synthetic chime; a configured deployment speaks with
 * OpenAI. If the proxy is unavailable (e.g. this reference app is opened on its own), use the
 * browser voice as before. `cloud=false` is required for read-backs containing customer answers.
 */
export function speakAsAssisa(
  text: string,
  onEnd?: () => void,
  language: 'en' | 'pcm' = 'en',
  cloud = true
): boolean {
  stopSpeaking();
  if (!cloud) return speakInBrowser(text, onEnd);

  const id = ++speechId;
  const active: ActiveSpeech = { id, controller: new AbortController(), done: () => onEnd?.() };
  activeSpeech = active;
  const fallback = () => {
    if (activeSpeech?.id !== id) return;
    activeSpeech = null;
    speakInBrowser(text, onEnd);
  };

  void (async () => {
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1' },
        body: JSON.stringify({ provider: 'openai', voice: 'marin', codec: 'pcm', language, text }),
        signal: active.controller.signal,
      });
      if (!response.ok || !response.body) throw new Error(`TTS unavailable (${response.status})`);
      const bytes = await response.arrayBuffer();
      if (activeSpeech?.id !== id || active.controller.signal.aborted) return;
      const samples = new Float32Array(Math.floor(bytes.byteLength / 2));
      const view = new DataView(bytes);
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
      if (!samples.length) throw new Error('TTS returned no audio');

      const context = new AudioContext({ sampleRate: 24000 });
      active.context = context;
      await context.resume();
      if (activeSpeech?.id !== id || active.controller.signal.aborted) {
        await context.close();
        return;
      }
      const buffer = context.createBuffer(1, samples.length, 24000);
      buffer.copyToChannel(samples, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => {
        if (activeSpeech?.id !== id) return;
        activeSpeech = null;
        void context.close().catch(() => {});
        active.done();
      };
      active.source = source;
      source.start();
    } catch {
      if (!active.controller.signal.aborted) fallback();
    }
  })();
  return true;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

export interface SpeechRecognitionHandle {
  stop: () => void;
}

export function isSpeechRecognitionAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function startVoiceCapture(options: {
  onTranscript: (text: string) => void;
  onEnd: () => void;
  onUnavailable?: () => void;
}): SpeechRecognitionHandle | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as Record<string, unknown>;
  const Ctor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
    | (new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: SpeechRecognitionEventLike) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      })
    | undefined;

  if (!Ctor) {
    options.onUnavailable?.();
    return null;
  }

  try {
    const rec = new Ctor();
    rec.lang = 'en-NG';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        options.onTranscript(transcript);
      }
    };
    rec.onerror = () => options.onEnd();
    rec.onend = () => options.onEnd();
    rec.start();
    return {
      stop: () => {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      },
    };
  } catch {
    options.onUnavailable?.();
    return null;
  }
}
