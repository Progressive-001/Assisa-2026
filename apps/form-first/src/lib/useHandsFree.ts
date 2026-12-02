// Hands-free conversation: Assisa asks, the microphone is already open, the customer answers, and the
// answer goes in with no tap. One capture is open for as long as one question is open. While she talks
// it only watches for a clear cut-in (the recorder's `hold`, see staff-app micRecorder.ts); when she
// finishes it waits for an answer; an answer ends the capture and the next question opens the next.
//
// Everything that costs money or touches privacy is decided here, on the device:
//  - never for a private box (the screen says `eligible: false`), never while typing;
//  - silence costs nothing: after a short wait it pauses and asks for a tap or typing;
//  - every recording that is sent to be written is counted; past the cap it is tap-to-talk only;
//  - a refused or hung microphone is never asked again;
//  - on-device listening (Bank Privacy Mode) that cannot be had (no model, too slow) pauses for good: the
//    customer types, and nothing is ever sent to the cloud instead;
//  - a capture closed by anything but the customer finishing is thrown away (voiceEngine): nothing
//    is sent, nothing is applied;
//  - one microphone is opened per form and reused across questions (a phone may ask permission
//    again for each one). It is closed when listening is switched off, paused or refused, on a
//    private box, whenever no question is open (the read-back, choosing a box to correct, the
//    ending), when the page is hidden, and on leaving;
//  - an answer that was accepted (a box written or changed, the step or the check moved) starts the
//    count of listens that came to nothing again; whether to pause is decided only when the next
//    listen would open, after that.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { endsLine, insideLine, isEcho, wordForWord } from '../../../staff-app/src/features/voice/echo';
import { createMicSession, type MicSession } from '../../../staff-app/src/features/voice/stt/micRecorder';
import type { ChoreographyState, Language } from '../types/form';
import { noListeningLine, type ListenMode } from './onDeviceListening';
import { startVoiceCapture } from './voiceEngine';

/** A speech start this soon after she stopped is still in her echo tail: the last of her voice is still
 *  coming back through the microphone, so only the end of her line is taken for it (ms). */
export const ECHO_TAIL_MS = 1_000;
/** Her line is taken to be over this long after it should have finished, even if her voice never
 *  reports an end (ms). */
export const HOLD_GRACE_MS = 3_000;
/** About how long a line takes to say, per character (ms). */
const SAY_MS_PER_CHAR = 80;
/** How long her line should take to say. */
const sayMs = (line: string) => Math.max(3_000, line.length * SAY_MS_PER_CHAR);

/** Nobody spoke for this long after she finished: listening pauses (ms). */
export const SILENCE_WAIT_MS = 8_000;
/** Recordings sent to be written, per form, before listening is tap-to-talk only. */
export const AUTO_LISTEN_CAP = 30;
/** The microphone has not opened by then: give up and let them type (ms). */
export const MIC_OPEN_TIMEOUT_MS = 30_000;
/** In a row: sent but not an answer (echo, no words, a failure). Then it pauses. */
export const MISS_LIMIT = 3;

export type HandsFreePause = 'silence' | 'cap' | 'denied' | 'device';

/** Where the customer's speech began: over her voice, in the tail of her echo, or clear of her. */
type Over = 'voice' | 'tail' | null;

/** A short fingerprint of what the form holds, so it can be compared without keeping anyone's words. */
function fingerprint(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Changes whenever an answer was accepted for the form: a box written or changed (a correction too, not
 *  only a new box), the step or the box being corrected moved, a guess was put up for a yes or settled,
 *  or a step was skipped or left for staff. It is the `progressKey` of `useHandsFree`. */
export function answerProgress(state: ChoreographyState, formId: string): string {
  const boxes = fingerprint(Object.keys(state.values).sort().map((id) => `${id}=${String(state.values[id])}`).join('|'));
  const check = state.check ? fingerprint(state.check.shown) : '';
  return [formId, state.stepIndex, state.correctionFieldId ?? '', boxes, check, state.resumeOffer ? 'offer' : '', state.skippedStepIds.length, state.forStaffFieldIds.length].join('|');
}

/** The one calm line shown (and said, on the device) when listening pauses, and why. */
export function handsFreeLine(pause: HandsFreePause, language: Language): string {
  const pcm = language === 'pcm';
  // On-device listening cannot be used for the rest of the visit (Bank Privacy Mode): typing, never the cloud.
  if (pause === 'device') return noListeningLine(language);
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
  /** Where recordings are turned into words: 'cloud' (default) or 'on-device' (Bank Privacy Mode: this
   *  tablet only; if it cannot, listening pauses for good and the customer types). A function is read when each
   *  recording ENDS (the public demo, whose mode can change while one is open). */
  listen?: ListenMode | (() => ListenMode);
  /** The public demo, "on-device if capable": a recording the device cannot hear goes to the cloud, and this tells the
   *  screen to listen there from now on (see `startVoiceCapture`). Absent for the bank's kiosk. */
  onDeviceFailed?: () => void;
  /** A question is open and nothing is being written or understood, and it is not a private box. */
  eligible: boolean;
  /** A question is open (it may be busy being written or understood for a moment). The shared
   *  microphone is kept only while this is so: not in the read-back, the ending, or while a box is
   *  being chosen to correct. Defaults to `eligible`. */
  open?: boolean;
  /** Names the open question; a new one closes the old capture and opens the next. */
  questionKey: string;
  /** Changes when an answer was actually accepted for the box (the form moved on, or a box was
   *  filled or changed, the step or the check moved). Listens that were not answers are counted until
   *  then. Defaults to `questionKey`. */
  progressKey?: string;
  /** The open box is private (typed, never said): the microphone is let go of while it is open. */
  typedOnly?: boolean;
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
  // The page is out of sight: nothing listens. Closed: the screen said to stop for good (leaving).
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.visibilityState === 'hidden');
  const [closed, setClosed] = useState(false);
  const gone = useRef(false);
  // The open capture, and the one microphone kept for the form.
  const active = useRef<{ stop: () => void } | null>(null);
  const mic = useRef<MicSession | null>(null);
  // When her line began and ended, to tell her voice (and its echo) from the customer's.
  const spokeFrom = useRef(0);
  const spokeTo = useRef(0);
  const spokeLine = useRef<string | undefined>(undefined);
  const wasSpeaking = useRef(false);

  // The latest of everything a running capture reads, without restarting it.
  const latest = useRef(options);
  const speakingRef = useRef(speaking);
  const userOnRef = useRef(userOn);
  const awayRef = useRef(false);
  useLayoutEffect(() => {
    latest.current = options;
    speakingRef.current = speaking;
    userOnRef.current = userOn;
    awayRef.current = hidden || closed;
    if (speaking && (!wasSpeaking.current || spokeLine.current !== options.line)) {
      spokeFrom.current = Date.now();
      spokeLine.current = options.line;
    }
    if (!speaking && wasSpeaking.current) spokeTo.current = Date.now();
    wasSpeaking.current = speaking;
  });

  /** She is talking: her line is not over, and has not run past the time it should take. */
  const talking = useCallback(() => speakingRef.current && Date.now() - spokeFrom.current < sayMs(latest.current.line) + HOLD_GRACE_MS, []);
  /** Is her voice in the room: she is talking ('voice'), or stopped a moment ago ('tail'). */
  const overHerNow = useCallback((): Over => {
    if (talking()) return 'voice';
    const end = speakingRef.current ? spokeFrom.current + sayMs(latest.current.line) + HOLD_GRACE_MS : spokeTo.current;
    return Date.now() - end < ECHO_TAIL_MS ? 'tail' : null;
  }, [talking]);

  const dropMic = useCallback(() => {
    mic.current?.release();
    mic.current = null;
  }, []);
  /** Close the open capture now, throwing away what it heard, and let go of the microphone. */
  const shutNow = useCallback(() => {
    active.current?.stop();
    active.current = null;
    dropMic();
  }, [dropMic]);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      shutNow();
    };
  }, [shutNow]);

  // The page goes out of sight (a tab switch, a locked phone, leaving it): stop and discard at
  // once, and let the microphone go. Coming back opens listening again.
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const away = () => {
      shutNow();
      setHidden(true);
    };
    // Still hidden (a page restored in the background): it stays out of sight.
    const back = () => {
      if (document.visibilityState !== 'hidden') setHidden(false);
    };
    const onVisibility = () => (document.visibilityState === 'hidden' ? away() : back());
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', away);
    window.addEventListener('pageshow', back);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', away);
      window.removeEventListener('pageshow', back);
    };
  }, [shutNow]);

  const pauseWith = useCallback((why: HandsFreePause) => {
    setPause(why);
    latest.current.onPause?.(why);
  }, []);

  // A new question: a pause for silence is over (they answered another way, or the question moved on).
  // The question moving on is a fresh start for the count of listens that came to nothing.
  useEffect(() => {
    setPause((p) => (p === 'silence' ? null : p));
    misses.current = 0;
  }, [questionKey]);

  // Listens that were sent but were not an answer (room chatter, her echo, no words) are counted
  // until an answer is actually accepted for the box: the form moving on, or a box being filled.
  const progress = options.progressKey ?? questionKey;
  useEffect(() => {
    misses.current = 0;
  }, [progress]);

  const want = enabled && userOn && eligible && !typing && pause === null && !refused && !hidden && !closed;

  // The microphone is kept only while listening could open: switched on, not paused or refused,
  // the page in sight, not on a private box, a question open. Otherwise every track is stopped (a
  // tap to talk opens its own short-lived one, so there is only ever one).
  const keepMic = enabled && userOn && pause === null && !refused && !hidden && !closed && !options.typedOnly && (options.open ?? options.eligible);
  useEffect(() => {
    if (!keepMic) dropMic();
  }, [keepMic, dropMic]);

  useEffect(() => {
    if (!want) return;
    // Decided here, when the next listen would open: the progress reset has run by now, so an answer
    // that was accepted is never counted against the customer. Also the one place the cap is checked,
    // so a listen cannot slip past it by finishing after the question moved on.
    if (heard.current >= AUTO_LISTEN_CAP) return pauseWith('cap');
    if (misses.current >= MISS_LIMIT) return pauseWith('silence');
    const o = latest.current;
    const openedFor = o.readContext();
    let live = true;
    // Closed by us (listening off, typing, the page hidden, leaving) before its answer was applied:
    // a late answer is dropped. A question that merely moved on is not that.
    let dropped = false;
    let outcome: 'none' | 'answer' | 'miss' | 'silence' | 'denied' | 'device' = 'none';
    let overHer: Over = null;
    setListening(true);
    mic.current ??= createMicSession();
    let handle: ReturnType<typeof startVoiceCapture> = null;
    handle = startVoiceCapture({
      expect: o.expect,
      listen: o.listen,
      onDeviceFailed: o.onDeviceFailed,
      onNoListening: () => {
        outcome = 'device';
      },
      // Her line, but never for longer than it should take: a voice that never reports its end must
      // not keep the customer out for ever.
      hold: talking,
      mic: mic.current,
      waitMs: SILENCE_WAIT_MS,
      openTimeoutMs: MIC_OPEN_TIMEOUT_MS,
      onSpeechStart: () => {
        if (!live) return;
        overHer = overHerNow();
        latest.current.onSpeechStart();
      },
      // Counted for every paid request, the second try after a dropped connection included.
      // (The engine never calls this for a capture that was thrown away.)
      onHeard: () => {
        heard.current += 1;
      },
      // Her own voice heard back. Over her voice: three or more of her words (mostly hers, or a run of
      // her line), so a customer who cuts in with a short answer that uses her words ("savings
      // account!") is heard. In the tail just after she stopped: only the very end of her line (a
      // trailing echo). Anywhere: her words played back word for word.
      reject: (text) => {
        const hers = latest.current.line;
        const words = text.trim().split(/\s+/).filter(Boolean).length;
        if (overHer === 'voice' && words >= 3 && (isEcho(text, hers) || insideLine(text, hers))) return true;
        if (overHer === 'tail' && endsLine(text, hers)) return true;
        return wordForWord(text, hers);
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
        if (!live) return;
        outcome = 'denied';
        setRefused(true);
      },
      onTranscript: (text) => {
        outcome = 'answer';
        // Closed for good (turned off, typed over, hidden, or left): the words are dropped. Otherwise
        // they go to the question they were recorded for, wherever the screen has moved on to.
        if (dropped || awayRef.current || !userOnRef.current || gone.current) return;
        latest.current.onAnswer(text, openedFor);
      },
      onEnd: () => {
        if (active.current === handle) active.current = null;
        if (!live || gone.current) return;
        setListening(false);
        if (outcome === 'denied') return pauseWith('denied');
        if (outcome === 'device') return pauseWith('device');
        if (outcome === 'silence') return pauseWith('silence');
        if (outcome === 'answer' || outcome === 'miss') {
          // Not known to be an answer for the box yet: it counts as a miss until the form moves on.
          // Whether that is one too many is decided when the next listen would open.
          misses.current += 1;
          setAgain((n) => n + 1);
        }
      },
    });
    active.current = handle;
    return () => {
      live = false;
      dropped = !userOnRef.current || latest.current.typing || awayRef.current;
      handle?.stop();
      if (active.current === handle) active.current = null;
      setListening(false);
    };
    // The capture lives for one question; everything else it reads comes from `latest`.
  }, [want, questionKey, again, pauseWith, talking, overHerNow]);

  /** The mic button: listening off, on, or (after a pause) back on. */
  const toggle = useCallback(() => {
    if (closed) setClosed(false);
    if (!userOn || pause === 'silence') {
      misses.current = 0;
      setUserOn(true);
      setPause((p) => (p === 'silence' ? null : p));
      return;
    }
    setUserOn(false);
  }, [userOn, pause, closed]);

  /** A new form: the count starts again. A refused microphone stays refused. */
  const reset = useCallback(() => {
    heard.current = 0;
    misses.current = 0;
    setPause((p) => (p === 'cap' || p === 'silence' || p === 'device' ? null : p));
  }, []);

  /** The customer is leaving: close the capture, throw away what it heard, stop every track. */
  const shutdown = useCallback(() => {
    shutNow();
    setClosed(true);
  }, [shutNow]);

  return {
    /** Listening is on for this question: the microphone is open or opening. */
    listening,
    /** The customer has it switched on (the mic button's state). */
    on: userOn,
    /** Why it paused by itself, if it did. */
    pause,
    toggle,
    reset,
    shutdown,
  };
}
