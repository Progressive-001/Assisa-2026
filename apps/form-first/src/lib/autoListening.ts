// "On this device if it can, else the cloud", for the public demo (`/try`).
//
// The bank's kiosk is always on the device (onDeviceListening.ts, Bank Privacy Mode). The demo is for anyone's own
// phone or laptop, so it decides once per visit, in the background after the Start tap, whether THIS device is
// good enough to turn a voice into words well. Until that is known, and for good if it is not, listening is the
// cloud: the visitor never waits for it. It is "capable" only when ALL of these hold:
//   - a graphics card answers (a WebGPU adapter);
//   - the device does not say it has less than 4 GB of memory;
//   - the model is ready within 25 s;
//   - one second of silence is turned into words (the proof) in under 2 s.
// Once on the device, a failure or a slow stretch (`slowOnDevice`) turns it back to the cloud for the rest of the
// visit (`fellBackToCloud`). Only audio goes through here: understanding an answer is unchanged (the hosted
// service may still be asked, as in the cloud demo).
//
// The model comes from Hugging Face (not this site's own server, to save its bandwidth), checked against the same
// pinned sizes and SHA-256 as everywhere. This never asks for "our own server only" (that is the bank's rule).

import { onDeviceClient, type ListenMode, type OnDeviceClient } from './onDeviceListening';

export const AUTO_MIN_MEMORY_GB = 4;
/** The model must be ready within this long, from the start of the decision (ms). */
export const AUTO_LOAD_MS = 25_000;
/** One second of silence must be turned into words in under this long (ms). */
export const AUTO_PROOF_MS = 2_000;

/** Why the demo listens in the cloud. */
export type AutoWhy = 'no-gpu' | 'low-memory' | 'slow-load' | 'slow-proof' | 'failed' | 'fell-back';

type Phase = 'idle' | 'deciding' | 'done';

let phase: Phase = 'idle';
let where: ListenMode = 'cloud';
let why: AutoWhy | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** Where recordings are turned into words now: the cloud until the device has proved itself. */
export const autoWhere = (): ListenMode => where;
/** Why it is the cloud, once decided (for tests and the console; never shown). */
export const autoWhy = () => why;
export const autoPhase = () => phase;

/** Tell `listener` whenever it changes. Returns how to stop. */
export function subscribeAuto(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What the decision looks at: the browser, and the staff app's on-device listening. Replaceable in a test. */
export type AutoEnv = {
  memoryGb: () => number | undefined;
  hasGpu: () => Promise<boolean>;
  client: () => Promise<OnDeviceClient>;
  now: () => number;
};

const realEnv = (): AutoEnv => ({
  memoryGb: () => (globalThis.navigator as unknown as { deviceMemory?: number } | undefined)?.deviceMemory,
  hasGpu: async () => {
    const gpu = (globalThis.navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown | null> } } | undefined)?.gpu;
    if (!gpu) return false;
    try {
      return !!(await gpu.requestAdapter());
    } catch {
      return false;
    }
  },
  client: onDeviceClient,
  now: () => Date.now(),
});

/** For a test, and a new page: the decision is open again. */
export function resetAutoListening() {
  phase = 'idle';
  where = 'cloud';
  why = null;
  tell();
}

function settle(next: ListenMode, because: AutoWhy | null) {
  phase = 'done';
  where = next;
  why = because;
  tell();
}

/** Wait for the model to be ready: resolves true when ready, false when it failed or `ms` passed. */
function readyWithin(client: OnDeviceClient, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const { whisperStatus } = client;
    const now = () => whisperStatus.get().state;
    if (now() === 'ready') return resolve(true);
    if (now() === 'error') return resolve(false);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      off();
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), ms);
    const off = whisperStatus.subscribe(() => {
      if (now() === 'ready') done(true);
      else if (now() === 'error') done(false);
    });
  });
}

/** Did `work` finish within `ms`? A late or failed one is false. */
function finishesWithin(work: Promise<unknown>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), ms);
    work.then(
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      () => {
        clearTimeout(timer);
        resolve(false);
      }
    );
  });
}

/**
 * Decide, once, whether this device listens for itself. Safe to call many times: the first call decides and the
 * rest get the same answer. The cloud is the answer on any doubt; the model is stopped when it is not wanted, so
 * nothing keeps downloading or holding the card.
 */
export async function decideAutoListening(env: AutoEnv = realEnv()): Promise<ListenMode> {
  if (phase !== 'idle') return where;
  phase = 'deciding';
  const memory = env.memoryGb();
  if (memory !== undefined && memory < AUTO_MIN_MEMORY_GB) {
    settle('cloud', 'low-memory');
    return where;
  }
  const gpu = await env.hasGpu().catch(() => false);
  if (!gpu) {
    settle('cloud', 'no-gpu');
    return where;
  }
  let client: OnDeviceClient | undefined;
  try {
    client = await env.client();
    // From Hugging Face only (the third argument), and never "our own server only" (the second).
    client.loadWhisper(false, false, true);
    if (!(await readyWithin(client, AUTO_LOAD_MS))) {
      client.stopWhisper?.();
      settle('cloud', client.whisperStatus.get().state === 'error' ? 'failed' : 'slow-load');
      return where;
    }
    const began = env.now();
    const proved = await finishesWithin(client.transcribe(new Float32Array(16_000)), AUTO_PROOF_MS);
    if (!proved || env.now() - began >= AUTO_PROOF_MS) {
      client.stopWhisper?.();
      settle('cloud', 'slow-proof');
      return where;
    }
    settle('on-device', null);
  } catch {
    try {
      client?.stopWhisper?.();
    } catch {
      // Already gone.
    }
    settle('cloud', 'failed');
  }
  return where;
}

/**
 * Listening on the device failed or was too slow: the cloud for the rest of the visit. Tells the screen at once, so
 * the menu says where the voice goes now.
 */
export function fellBackToCloud(because: AutoWhy = 'fell-back') {
  if (where === 'cloud' && phase === 'done') return;
  settle('cloud', because);
  void onDeviceClient().then(
    (client) => client.stopWhisper?.(),
    () => {}
  );
}
