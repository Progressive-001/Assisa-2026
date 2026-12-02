import { askTwice, wordsWaitMs } from '../../../staff-app/src/features/voice/stt/askTwice';
import { canRecord, recordAnswer } from '../../../staff-app/src/features/voice/stt/micRecorder';
import { ListeningUnavailable, transcribeCloud } from '../../../staff-app/src/features/voice/stt/cloudStt';
import { setGuest } from '../../../staff-app/src/features/guest/guest';
import type { FormDefinition, FormStep, Language } from '../types/form';

export interface SpeechRecognitionHandle {
  stop: () => void;
}

type CaptureOptions = {
  onTranscript: (text: string) => void;
  onEnd: () => void;
  onUnavailable?: (reason: string) => void;
  expect?: string;
};

/** Use the staff app's focused microphone-turn detector and OpenAI transcription service. */
export async function transcribeFormAudio(audio: Float32Array, expect = 'general'): Promise<string> {
  // This screen is always the public demo; tell the shared staff voice client to attach its guest
  // marker so the protected endpoint enforces the public demo's existing limits.
  setGuest(true);
  return askTwice(
    (signal) => transcribeCloud(audio, { expect, names: [], topic: 'form' }, signal),
    wordsWaitMs(audio.length),
    (error) => error instanceof ListeningUnavailable
  );
}

/** Record one answer with the same focus/silence engine used by the kiosk, then call OpenAI STT. */
export function startVoiceCapture(options: CaptureOptions): SpeechRecognitionHandle | null {
  if (!canRecord) {
    options.onUnavailable?.('Microphone recording is not available on this device. Please type your answer.');
    options.onEnd();
    return null;
  }

  let ended = false;
  const patient = options.expect === 'name' || options.expect === 'email';
  const recording = recordAnswer({
    sure: true,
    silenceMs: patient ? 2_400 : 1_100,
    maxMs: patient ? 30_000 : 20_000,
  });
  void recording.done
    .then(async (turn) => {
      if (!turn) {
        options.onUnavailable?.('I did not hear an answer. Please try again or type it.');
        return;
      }
      try {
        const text = await transcribeFormAudio(turn.audio, options.expect);
        if (!text) {
          options.onUnavailable?.('No words were recognized. Please try again or type your answer.');
          return;
        }
        turn.commit();
        options.onTranscript(text);
      } catch (error) {
        options.onUnavailable?.(
          error instanceof ListeningUnavailable
            ? 'OpenAI listening is unavailable right now. Please type your answer or try the microphone again.'
            : 'I could not transcribe that recording. Please try again or type your answer.'
        );
      }
    })
    .catch(() => {
      options.onUnavailable?.('Microphone access is blocked or recording failed. Allow access, or type your answer.');
    })
    .finally(() => {
      ended = true;
      options.onEnd();
    });

  return {
    stop: () => {
      if (!ended) recording.stop();
    },
  };
}

const guestHeaders = { 'Content-Type': 'application/json', 'X-Assisa-Guest': '1' };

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
      headers: guestHeaders,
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
