import { askTwice, wordsWaitMs } from '../../../staff-app/src/features/voice/stt/askTwice';
import { canRecord, recordAnswer, type MicSession } from '../../../staff-app/src/features/voice/stt/micRecorder';
import { ListeningUnavailable, transcribeCloud } from '../../../staff-app/src/features/voice/stt/cloudStt';
import { mustStayOnDevice } from '../../../staff-app/src/features/privacy/bankMode';
import { voiceHeaders } from './demoMark';
import { NoListening, noListeningLine, transcribeOnDevice, type ListenMode, type NoListeningWhy } from './onDeviceListening';
import type { FormDefinition, FormStep, Language } from '../types/form';

export interface SpeechRecognitionHandle {
  stop: () => void;
}

type CaptureOptions = {
  /** Where the recording is turned into words. 'cloud' (the default) is OpenAI. 'on-device' (Bank Privacy
   *  Mode) is this tablet only: no audio and no words are ever sent anywhere, and it never falls back to
   *  the cloud. */
  listen?: ListenMode | (() => ListenMode);
  /** On-device only: listening cannot be used for the rest of the visit (the model is missing or will not
   *  load, or the tablet is too slow). The screen turns to typing. */
  onNoListening?: (why: NoListeningWhy) => void;
  /** The public demo, "on-device if capable" (lib/autoListening.ts): with `listen` on the device, a recording the
   *  device cannot turn into words (it errors, or is not done within a short wait) goes to the cloud at once, and
   *  this is called so the screen listens in the cloud for the rest of the visit. Never where Bank Privacy Mode may
   *  be on, and absent for the bank's kiosk: it never falls back there. */
  onDeviceFailed?: () => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
  onUnavailable?: (reason: string) => void;
  expect?: string;
  /** Hands-free listening. Without these, one tap records one answer, as it always did. */
  /** True while Assisa is talking: the microphone stays open, but only a clear cut-in by the
   *  customer starts an answer, and the wait for one starts when she stops. */
  hold?: () => boolean;
  /** The customer began to speak (a cut-in, if she was still talking). */
  onSpeechStart?: () => void;
  /** A recording is about to be sent to be written: a paid listen. Called for every attempt, a
   *  second try after a dropped connection included. */
  onHeard?: () => void;
  /** Hands-free: one microphone kept open across questions (see micRecorder `MicSession`). */
  mic?: MicSession;
  /** Nobody spoke within `waitMs`. */
  onSilence?: () => void;
  /** The microphone was refused, is missing, or did not open in time. */
  onDenied?: () => void;
  /** Words that are not the customer's (Assisa's own line, heard back): left out, not learned from. */
  reject?: (text: string) => boolean;
  onRejected?: () => void;
  /** How long to wait for the customer to start speaking (ms). */
  waitMs?: number;
  /** Give up if the microphone has not opened by then (a phone can hang on its permission). */
  openTimeoutMs?: number;
};

/** Use the staff app's focused microphone-turn detector and OpenAI transcription service. */
export async function transcribeFormAudio(audio: Float32Array, expect = 'general', onAttempt?: () => void): Promise<string> {
  // A signed-in tablet in Bank Privacy Mode, or one that does not know yet (the server has not answered): its
  // audio never goes to the cloud. Checked BEFORE the guest marker could be set: setGuest(true) is permanent for the
  // page, and it would end the privacy check for everything that follows.
  if (mustStayOnDevice()) throw new ListeningUnavailable('not-set-up');
  // The public demo's page marks its calls as a guest's (so the endpoint keeps the demo's limits); the branch kiosk
  // never does (demoMark.ts). The shared staff voice client attaches whatever the page is.
  voiceHeaders();
  return askTwice(
    (signal) => {
      // Every request is a paid one, so every one is counted, the second try too.
      onAttempt?.();
      return transcribeCloud(audio, { expect, names: [], topic: 'form' }, signal);
    },
    wordsWaitMs(audio.length),
    (error) => error instanceof ListeningUnavailable
  );
}

/** The one recorder that is open now. There is never a second: a tap to talk takes over from a
 *  hands-free capture (which is thrown away), and a hands-free one never takes over from a tap. */
let owner: SpeechRecognitionHandle | null = null;

/** Record one answer with the same focus/silence engine used by the kiosk, then call OpenAI STT. */
export function startVoiceCapture(options: CaptureOptions): SpeechRecognitionHandle | null {
  if (!canRecord) {
    if (options.onDenied) options.onDenied();
    else options.onUnavailable?.('Microphone recording is not available on this device. Please type your answer.');
    options.onEnd();
    return null;
  }

  const handsFree = Boolean(options.hold);
  if (owner) {
    if (handsFree) {
      options.onEnd();
      return null;
    }
    owner.stop();
  }
  let ended = false;
  let stopped = false;
  let opened = false;
  let abandoned = false;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(openTimer);
    if (owner === handle) owner = null;
    options.onEnd();
  };
  const handle: SpeechRecognitionHandle = {
    stop: () => {
      stopped = true;
      clearTimeout(openTimer);
      if (owner === handle) owner = null;
      if (!ended) recording.stop();
    },
  };
  owner = handle;
  const patient = options.expect === 'name' || options.expect === 'email';
  const recording = recordAnswer({
    // Tapped to speak: the voice at the screen is theirs. Hands-free: nobody tapped, so the voice
    // Assisa has learned for this conversation is followed, and others are left out.
    sure: !handsFree,
    silenceMs: patient ? 2_400 : 1_100,
    maxMs: patient ? 30_000 : 20_000,
    ...(options.waitMs ? { waitMs: options.waitMs } : {}),
    hold: options.hold,
    onSpeechStart: options.onSpeechStart,
    // Auto-gain stays off, as in the kiosk: loudness tells the customer apart from Assisa's own voice
    // coming back through the speaker, and auto-gain would flatten that.
    autoGain: false,
    mic: options.mic,
    onOpen: () => {
      opened = true;
      clearTimeout(openTimer);
      // It opened after it was given up on, or after listening was closed: close it again.
      if (abandoned || stopped) recording.stop();
    },
  });
  if (options.openTimeoutMs) {
    openTimer = setTimeout(() => {
      if (opened || ended) return;
      abandoned = true;
      if (options.onDenied) options.onDenied();
      else options.onUnavailable?.('The microphone did not open. Please type your answer.');
      end();
    }, options.openTimeoutMs);
  }
  void recording.done
    .then(async (turn) => {
      if (abandoned) return;
      if (!turn) {
        if (options.onSilence) {
          if (!stopped) options.onSilence();
        } else {
          options.onUnavailable?.('I did not hear an answer. Please try again or type it.');
        }
        return;
      }
      // Hands-free, and closed by us (listening off, typing, a box tapped, leaving, the page hidden):
      // the customer did not finish speaking, so what was heard so far is thrown away. It is never
      // written, sent or counted.
      if (handsFree && stopped) return;
      // On the device when the screen was told so, and also whenever Bank Privacy Mode might be on (the tablet is
      // signed in and the server has not said it is off): never the cloud on a guess.
      // Decided now, when the recording has ended, from the screen's mode at this moment: so a decision that landed
      // while it was open decides where it goes, and the menu's words and the route always agree.
      const mode = typeof options.listen === 'function' ? options.listen() : options.listen;
      const onDevice = mode === 'on-device' || mustStayOnDevice();
      try {
        // On the device: free, so it is not counted as a paid listen (`onHeard`), and the guest marker
        // that goes with a cloud request is never set.
        let text: string;
        // `onDeviceFailed` is the public demo's: its model comes from Hugging Face and it may fall back to the cloud.
        const demo = Boolean(options.onDeviceFailed);
        if (onDevice) {
          try {
            text = await transcribeOnDevice(turn.audio, demo);
          } catch (failure) {
            // The demo only: this recording goes to the cloud at once (it is never lost), counted as a paid listen,
            // and the rest of the visit follows. The first error or slow answer is enough.
            if (!options.onDeviceFailed || mustStayOnDevice()) throw failure;
            options.onDeviceFailed();
            text = await transcribeFormAudio(turn.audio, options.expect, options.onHeard);
          }
        } else {
          text = await transcribeFormAudio(turn.audio, options.expect, options.onHeard);
        }
        if (!text) {
          options.onUnavailable?.('No words were recognized. Please try again or type your answer.');
          return;
        }
        if (options.reject?.(text)) {
          options.onRejected?.();
          return;
        }
        turn.commit();
        options.onTranscript(text);
      } catch (error) {
        if (onDevice && error instanceof NoListening) {
          if (options.onNoListening) options.onNoListening(error.why);
          else options.onUnavailable?.(noListeningLine('en'));
          return;
        }
        options.onUnavailable?.(
          error instanceof ListeningUnavailable
            ? 'OpenAI listening is unavailable right now. Please type your answer or try the microphone again.'
            : 'I could not transcribe that recording. Please try again or type your answer.'
        );
      }
    })
    .catch((error) => {
      // Not a refusal: closed by us, or the shared microphone was let go of.
      if (abandoned || stopped || (error as Error | undefined)?.name === 'MicReleased') return;
      // The shared microphone was taken away: not a refusal. The next recording opens a fresh one.
      if ((error as Error | undefined)?.name === 'MicLost') {
        options.onUnavailable?.('The microphone was interrupted. Please try again or type your answer.');
        return;
      }
      if (options.onDenied) options.onDenied();
      else options.onUnavailable?.('Microphone access is blocked or recording failed. Allow access, or type your answer.');
    })
    .finally(end);

  return handle;
}


/** Ask the product's understanding service to interpret a non-sensitive single-field answer, and
 *  give back what it made of it: nothing when it could not be asked, is a practice stand-in, or
 *  did not understand. A sensitive answer, and a box of letter cells, are never sent. */
export async function askUnderstandingService(
  raw: string,
  form: FormDefinition,
  step: FormStep,
  language: Language,
  signal?: AbortSignal
): Promise<string | null> {
  const answer = raw.trim();
  if (!answer || step.sensitive || /bvn|id_number|accountnumber/i.test(step.primaryFieldId)) return null;
  const fields = step.fieldIds.map((id) => form.fields.find((field) => field.id === id)).filter(Boolean);
  if (!fields.length || fields.some((field) => field?.sensitive || field?.type === 'cells')) return null;
  const tickFields = fields.filter((field) => field?.type === 'tick');
  const isSingleTextField = fields.length === 1 && tickFields.length === 0;
  const isSingleChoiceGroup = tickFields.length === fields.length && tickFields.length > 0 &&
    tickFields.every((field) => field?.tickMode === 'single' && field.tickGroup === tickFields[0]?.tickGroup);
  // The shared interpretation contract returns one value per single-choice field. Keep multi-select
  // and mixed name/title answers on the local parser so no selected option or name is lost.
  if (!isSingleTextField && !isSingleChoiceGroup) return null;

  const primary = fields[0];
  if (!primary) return null;
  const optionGroups = new Set(tickFields.map((field) => field?.tickGroup).filter(Boolean));
  const options = optionGroups.size
    ? form.fields
        .filter((field) => field.type === 'tick' && field.tickGroup && optionGroups.has(field.tickGroup))
        .map((field) => field.tickOptionLabel ?? field.label)
    : undefined;
  const prompt = language === 'pcm' ? step.promptPidgin : step.promptEn;
  const context = {
    phase: 'form',
    asking: { key: 'answer', mode: 'answer' },
    assistant: [prompt],
    known: {},
    story: '',
    fields: [{ key: 'answer', label: prompt, kind: options ? 'choice' : primary.type, ...(options ? { options } : {}), required: true }],
    form: form.title,
    ...(language === 'pcm' ? { language: 'pcm' } : {}),
  };

  try {
    const response = await fetch('/api/understand', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
      body: JSON.stringify({ context, text: answer }),
      signal: signal ?? AbortSignal.timeout(12_000),
    });
    if (!response.ok) return null;
    const result = (await response.json()) as {
      mock?: boolean;
      ai?: { intent?: string; details?: Array<{ field?: string; value?: string }> } | null;
    };
    if (result.mock || !result.ai || !['answer', 'correction'].includes(result.ai.intent ?? '')) return null;
    const interpreted = result.ai.details?.find((detail) => detail.field === 'answer')?.value?.trim();
    if (!interpreted) return null;
    if (options && !options.some((option) => option.toLowerCase() === interpreted.toLowerCase())) return null;
    return interpreted;
  } catch {
    return null;
  }
}

/** The same, for the screen without a kiosk reader: what the service made of the answer, or the
 *  answer as it was. The deterministic step parser remains the safety net if the service is
 *  unavailable. */
export async function understandFormAnswer(
  raw: string,
  form: FormDefinition,
  step: FormStep,
  language: Language,
  signal?: AbortSignal
): Promise<string> {
  return (await askUnderstandingService(raw, form, step, language, signal)) ?? raw.trim();
}
