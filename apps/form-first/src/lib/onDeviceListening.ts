// Listening on this tablet, for the form screen in Bank Privacy Mode.
//
// The recording is turned into words by the staff app's own on-device listening (Whisper in a
// background thread: `features/voice/stt/whisperClient.ts`), and nothing here ever asks a service
// anywhere else. If it cannot be had (the model is not on this tablet's server, it fails to load, or the
// tablet is too slow to hold a conversation by voice), `NoListening` says so and the screen turns to
// typing. It never falls back to the cloud.
//
// The model is English only (whisper-base.en). In Pidgin it still listens, because Pidgin shares much of
// English, but it follows it less well: a proper Pidgin model is needed (docs/FORM_FIRST_APP.md).
//
// The listening code itself (the staff app's `whisperClient`, with its background thread and its 21 MB
// WebAssembly) is NOT part of this app: the staff app hands it over with `provideOnDeviceListening`
// (features/guest/formFirstListening.ts). Where nothing was handed over (the standalone app, the landing
// film), this mode simply has no listening and the screen turns to typing.

import type { Language } from '../types/form';
import { autoWaitMs, cleanTranscript, onDeviceWaitMs, slowOnDevice, type SlowCount } from '../../../staff-app/src/features/voice/stt/onDevice';

export type ListenMode = 'cloud' | 'on-device';

/** What a screen may ask for. 'auto' (the public demo): on this device if it proves capable, else the cloud
 *  (lib/autoListening.ts). The recording itself is always 'cloud' or 'on-device'. */
export type ListenPref = ListenMode | 'auto';

/** The one calm line when listening on this tablet cannot be used. */
export const noListeningLine = (language: Language) =>
  language === 'pcm' ? 'Listening no dey work for this tablet. Abeg type your answer.' : "Listening isn't available on this tablet; please type.";

/** Shown while the model is still getting ready and a question is waiting to be heard. */
export const gettingReadyLine = (language: Language) => (language === 'pcm' ? 'I dey get listening ready…' : 'Getting listening ready…');

/** Said after two answers in a row were not understood in Pidgin: the listening model is English only. */
export const typeInPidginLine = (language: Language) =>
  language === 'pcm' ? 'I no follow Pidgin well for this tablet. Abeg type your answer.' : 'I am finding it hard to follow on this tablet. Please type your answer.';

/** Why listening cannot be used for the rest of this visit. */
export type NoListeningWhy = 'missing' | 'slow';

export class NoListening extends Error {
  readonly why: NoListeningWhy;
  constructor(why: NoListeningWhy) {
    super(why === 'slow' ? 'listening on this tablet is too slow' : 'the listening model is not available');
    this.name = 'NoListening';
    this.why = why;
  }
}

export class TookTooLong extends Error {
  constructor() {
    super('listening on the device took too long');
  }
}

export type ModelState = 'idle' | 'loading' | 'ready' | 'error';

/** How long to wait for the model to be ready before it is taken as not there (ms). From this app's own
 *  server it is a few seconds; this only stops a stuck load from holding a customer for ever. */
export const READY_WAIT_MS = 120_000;

/** What this needs of the staff app's on-device listening (features/voice/stt/whisperClient.ts). */
export type OnDeviceClient = {
  /** Start getting the model ready: (own: stays an error for the visit, ownServerOnly: every file from this
   *  app's own server, never a CDN). */
  loadWhisper: (own?: boolean, ownServerOnly?: boolean, remote?: boolean) => void;
  /** The demo's decision was "not capable": end the thread and drop what waits. */
  stopWhisper?: () => void;
  /** After a failed load, lets the next `loadWhisper` try again. */
  forgetLoadError?: () => void;
  transcribe: (audio: Float32Array) => Promise<string>;
  whisperStatus: {
    get: () => { state: ModelState };
    set: (next: { state: 'error'; message: string }) => void;
    subscribe: (listener: () => void) => () => void;
  };
};

let provided: (() => Promise<OnDeviceClient>) | null = null;

/** The staff app hands over its on-device listening, loaded only when it is first needed. */
export function provideOnDeviceListening(load: () => Promise<OnDeviceClient>) {
  provided = load;
}

/** The listening code. Throws where none was handed over. */
export const onDeviceClient = async (): Promise<OnDeviceClient> => {
  if (!provided) throw new Error('no on-device listening was provided');
  return provided();
};

let slow: SlowCount = { inARow: 0, tooSlow: false };

/** Forget that the tablet was slow (the count is for one customer: the next one may be on a quieter moment). */
export function resetOnDeviceListening() {
  slow = { inARow: 0, tooSlow: false };
}

/**
 * A new form (a new customer, or "New Form"): the slowness count starts again, and a model that failed to load is
 * tried again, once for each form, from this app's own server only. Then the model is got ready as ever.
 */
export async function startOnDeviceForm(): Promise<void> {
  resetOnDeviceListening();
  try {
    (await onDeviceClient()).forgetLoadError?.();
  } catch {
    // Nothing was handed over: prepareOnDevice says so.
  }
  await prepareOnDevice();
}

/** Has the tablet been found too slow to listen (twice running)? It does not get faster. */
export const tooSlowNow = () => slow.tooSlow;

/** Start getting the model ready in the background. Safe to call many times. Everything comes from this
 *  app's own server (never Hugging Face or any other address). When it cannot start, the status says
 *  so, and stays so for this visit. */
export async function prepareOnDevice(): Promise<void> {
  try {
    const { loadWhisper } = await onDeviceClient();
    loadWhisper(true, true);
  } catch {
    // No background thread here (an old browser), or the code did not load: the model is not there.
    try {
      (await onDeviceClient()).whisperStatus.set({ state: 'error', message: 'listening could not start' });
    } catch {
      // The status is for the screen's note; the next listen finds it out itself.
    }
  }
}

/** Tell `onChange` how the model is getting on (now, and on every change). Returns how to stop. */
export async function watchOnDevice(onChange: (state: ModelState) => void): Promise<() => void> {
  try {
    const { whisperStatus } = await onDeviceClient();
    const tell = () => onChange(whisperStatus.get().state);
    tell();
    return whisperStatus.subscribe(tell);
  } catch {
    onChange('error');
    return () => {};
  }
}

/** Wait for the model: ready, or not there (it failed, or took too long). `remote` (the public demo): the model was
 *  already got ready and proved by the capability check, so nothing is asked for here, and above all not our own
 *  server only. */
async function ready(remote: boolean): Promise<void> {
  const { loadWhisper, whisperStatus } = await onDeviceClient();
  if (!remote) loadWhisper(true, true);
  const settled = () => whisperStatus.get().state;
  if (settled() === 'ready') return;
  if (settled() === 'error' || remote) throw new NoListening('missing');
  await new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      off();
    };
    const timer = setTimeout(() => {
      stop();
      reject(new NoListening('missing'));
    }, READY_WAIT_MS);
    const off = whisperStatus.subscribe(() => {
      const now = settled();
      if (now === 'ready') {
        stop();
        resolve();
      } else if (now === 'error') {
        stop();
        reject(new NoListening('missing'));
      }
    });
  });
}

/**
 * The words for one recording, heard on this tablet. Throws `NoListening` when listening cannot be used for
 * the rest of the visit (the model is missing or fails to load, or the tablet was too slow twice running).
 * Any other failure is an ordinary miss: the customer is asked again.
 */
export async function transcribeOnDevice(audio: Float32Array, remote = false): Promise<string> {
  // The public demo (`remote`) is not the bank's: it waits only a short while, and its first slow answer is a
  // `TookTooLong` that the caller sends to the cloud at once. The two-in-a-row count is the bank's alone.
  if (!remote && slow.tooSlow) throw new NoListening('slow');
  try {
    await ready(remote);
  } catch (error) {
    throw error instanceof NoListening ? error : new NoListening('missing');
  }
  const { transcribe } = await onDeviceClient();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TookTooLong()), remote ? autoWaitMs(audio.length) : onDeviceWaitMs(audio.length));
  });
  try {
    const words = await Promise.race([transcribe(audio), late]);
    if (!remote) slow = slowOnDevice(slow, false);
    return cleanTranscript(words);
  } catch (error) {
    if (!remote && error instanceof TookTooLong) {
      slow = slowOnDevice(slow, true);
      if (slow.tooSlow) throw new NoListening('slow');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
