// Hands-free conversation: Assisa asks, the microphone is already open, the customer answers, and the
// answer goes in with no tap. One capture is open for as long as one question is open. While she talks
// it only watches for a clear cut-in (the recorder's `hold`, see staff-app micRecorder.ts); when she
// finishes it waits for an answer; an answer ends the capture and the next question opens the next.
//
// Everything that costs money or touches privacy is decided here, on the device:
//  - never for a private box (the screen says `eligible: false`), never while typing;
//  - silence costs nothing: after a short wait it pauses and asks for a tap or typing;
//  - every recording that is sent to be written is counted; past the cap it is tap-to-talk only;
//  - a refused or hung microphone is never asked again.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isEcho, wordForWord } from '../../../staff-app/src/features/voice/echo';
import type { Language } from '../types/form';
import { startVoiceCapture } from './voiceEngine';

/** Nobody spoke for this long after she finished: listening pauses (ms). */
export const SILENCE_WAIT_MS = 8_000;
/** Recordings sent to be written, per form, before listening is tap-to-talk only. */
export const AUTO_LISTEN_CAP = 30;
/** The microphone has not opened by then: give up and let them type (ms). */
export const MIC_OPEN_TIMEOUT_MS = 30_000;
/** In a row: sent but not an answer (echo, no words, a failure). Then it pauses. */
export const MISS_LIMIT = 3;

export type HandsFreePause = 'silence' | 'cap' | 'denied';

/** The one calm line shown (and said, on the device) when listening pauses, and why. */
export function handsFreeLine(pause: HandsFreePause, language: Language): string {
  const pcm = language === 'pcm';
  if (pause === 'silence') return pcm ? 'Tap the mic or type your answer make we continue' : 'Tap the mic or type your answer';
  if (pause === 'cap') return pcm ? 'I don listen plenty. Tap the mic to talk, or type your answer.' : 'I have listened a lot. Tap the mic to talk, or type your answer.';
  return pcm ? 'Microphone no dey work. Abeg type your answer.' : 'The microphone is off, so please type your answer.';
}

/** Shown on a box that is only ever typed. */
export function typeThisOneLine(language: Language): string {
  return language === 'pcm' ? 'Abeg type this one' : 'Please type this one';
}

export interface HandsFreeOptions<Ctx> {
  /** The screen asked for hands-free (the kiosk). Off, nothing here ever opens the microphone. */
  enabled: boolean;
  /** A question is open and nothing is being written or understood, and it is not a private box. */
  eligible: boolean;
  /** Names the open question; a new one closes the old capture and opens the next. */
  questionKey: string;
  /** Assisa is talking. */
  speaking: boolean;
  /** The customer is typing. */
  typing: boolean;
  /** What kind of answer is expected ('name', 'email', 'phone', 'account', 'general'). */
  expect: string;
  /** Her line right now, so her own voice heard back is not taken for an answer. */
  line: string;
  /** What the answer must be tied to: read when listening opens, handed back with the answer. */
  readContext: () => Ctx;
  /** The customer started to speak. Over her voice, that is a cut-in: she stops. */
  onSpeechStart: () => void;
  /** A recording was understood as the customer's answer. */
  onAnswer: (text: string, openedFor: Ctx) => void;
  /** Listening paused by itself. */
  onPause?: (why: HandsFreePause) => void;
}

export function useHandsFree<Ctx>(options: HandsFreeOptions<Ctx>) {
  const { enabled, eligible, questionKey, speaking, typing } = options;
  const [userOn, setUserOn] = useState(true);
  const [pause, setPause] = useState<HandsFreePause | null>(null);
  const [listening, setListening] = useState(false);
  // Opens the next capture for the same question after one that came to nothing.
  const [again, setAgain] = useState(0);
  const heard = useRef(0);
  const misses = useRef(0);
  const [refused, setRefused] = useState(false);
  const gone = useRef(false);

  // The latest of everything a running capture reads, without restarting it.
  const latest = useRef(options);
  const speakingRef = useRef(speaking);
  const userOnRef = useRef(userOn);
  useLayoutEffect(() => {
    latest.current = options;
    speakingRef.current = speaking;
    userOnRef.current = userOn;
  });
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  const pauseWith = useCallback((why: HandsFreePause) => {
    setPause(why);
    latest.current.onPause?.(why);
  }, []);

  // A new question: a pause for silence is over (they answered another way, or the question moved on).
  useEffect(() => {
    setPause((p) => (p === 'silence' ? null : p));
    misses.current = 0;
  }, [questionKey]);

  const want = enabled && userOn && eligible && !typing && pause === null && !refused;

  useEffect(() => {
    if (!want) return;
    const o = latest.current;
    const openedFor = o.readContext();
    let live = true;
    let outcome: 'none' | 'answer' | 'miss' | 'silence' | 'denied' = 'none';
    let overHer = false;
    setListening(true);
    const handle = startVoiceCapture({
      expect: o.expect,
      hold: () => speakingRef.current,
      waitMs: SILENCE_WAIT_MS,
      openTimeoutMs: MIC_OPEN_TIMEOUT_MS,
      onSpeechStart: () => {
        if (!live) return;
        overHer = speakingRef.current;
        latest.current.onSpeechStart();
      },
      onHeard: () => {
        heard.current += 1;
      },
      // Her own voice heard back: a recording that began over her, and says her words. (A short answer
      // that happens to use words from her question, said after she finished, is the customer's.)
      reject: (text) => {
        const hers = latest.current.line;
        return (overHer && isEcho(text, hers)) || wordForWord(text, hers);
      },
      onRejected: () => {
        outcome = 'miss';
      },
      onUnavailable: () => {
        outcome = 'miss';
      },
      onSilence: () => {
        outcome = 'silence';
      },
      onDenied: () => {
        outcome = 'denied';
        setRefused(true);
      },
      onTranscript: (text) => {
        outcome = 'answer';
        misses.current = 0;
        // Closed for good (turned off, or left): the words are dropped. Otherwise they go to the
        // question they were recorded for, wherever the screen has moved on to.
        if (!userOnRef.current || gone.current) return;
        latest.current.onAnswer(text, openedFor);
      },
      onEnd: () => {
        if (!live || gone.current) return;
        setListening(false);
        if (outcome === 'denied') return pauseWith('denied');
        if (outcome === 'silence') return pauseWith('silence');
        if (outcome === 'answer' || outcome === 'miss') {
          if (outcome === 'miss') misses.current += 1;
          if (heard.current >= AUTO_LISTEN_CAP) return pauseWith('cap');
          if (misses.current >= MISS_LIMIT) return pauseWith('silence');
          setAgain((n) => n + 1);
        }
      },
    });
    return () => {
      live = false;
      handle?.stop();
      setListening(false);
    };
    // The capture lives for one question; everything else it reads comes from `latest`.
  }, [want, questionKey, again, pauseWith]);

  /** The mic button: listening off, on, or (after a pause) back on. */
  const toggle = useCallback(() => {
    if (!userOn || pause === 'silence') {
      misses.current = 0;
      setUserOn(true);
      setPause((p) => (p === 'silence' ? null : p));
      return;
    }
    setUserOn(false);
  }, [userOn, pause]);

  /** A new form: the count starts again. A refused microphone stays refused. */
  const reset = useCallback(() => {
    heard.current = 0;
    misses.current = 0;
    setPause((p) => (p === 'cap' || p === 'silence' ? null : p));
  }, []);

  return {
    /** Listening is on for this question: the microphone is open or opening. */
    listening,
    /** The customer has it switched on (the mic button's state). */
    on: userOn,
    /** Why it paused by itself, if it did. */
    pause,
    toggle,
    reset,
  };
}
