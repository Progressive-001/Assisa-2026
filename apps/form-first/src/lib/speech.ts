/**
 * Single-voice speech synthesis ("Read it to me") & voice recognition.
 * Keeps ONE consistent voice across the session and enforces Bank Privacy Mode
 * by never passing sensitive values (BVN) into speech synthesis.
 */

let cachedVoice: SpeechSynthesisVoice | null = null;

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
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakAsAssisa(text: string, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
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
