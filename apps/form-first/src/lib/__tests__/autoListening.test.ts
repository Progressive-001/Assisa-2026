// The public demo's "on this device if it can" (lib/autoListening.ts): the gate, the switch, and the way back.
// The model, the worker and the graphics card are fakes: nothing is downloaded and nothing is heard.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_LOAD_MS,
  AUTO_MIN_DOWNLINK,
  AUTO_PROOF_MS,
  autoPhase,
  autoWhere,
  autoWhy,
  decideAutoListening,
  fellBackToCloud,
  resetAutoListening,
  subscribeAuto,
  type AutoEnv,
} from '../autoListening';
import { provideOnDeviceListening, type OnDeviceClient } from '../onDeviceListening';

type State = 'idle' | 'loading' | 'ready' | 'error';

function fakeClient(initial: State = 'idle', transcribe: OnDeviceClient['transcribe'] = async () => '') {
  let status: { state: State } = { state: initial };
  const listeners = new Set<() => void>();
  const set = (state: State) => {
    status = { state };
    listeners.forEach((l) => l());
  };
  const client: OnDeviceClient = {
    loadWhisper: vi.fn(),
    // As the real client does: stopping puts the status back to "idle".
    stopWhisper: vi.fn(() => set('idle')),
    transcribe: vi.fn(transcribe),
    whisperStatus: {
      get: () => status,
      set: (next) => set(next.state),
      subscribe: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    },
  };
  return { client, set };
}

const envFor = (client: OnDeviceClient, over: Partial<AutoEnv> = {}): AutoEnv => ({
  memoryGb: () => 8,
  hasGpu: async () => true,
  client: async () => client,
  now: () => Date.now(),
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers();
  resetAutoListening();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('until it is decided, and when it cannot', () => {
  it('starts as the cloud: the visitor never waits', () => {
    expect(autoWhere()).toBe('cloud');
    expect(autoPhase()).toBe('idle');
  });

  it('no graphics card: the cloud, and the model is never asked for', async () => {
    const { client } = fakeClient();
    expect(await decideAutoListening(envFor(client, { hasGpu: async () => false }))).toBe('cloud');
    expect(autoWhy()).toBe('no-gpu');
    expect(client.loadWhisper).not.toHaveBeenCalled();
  });

  it('a card that throws when asked is no card', async () => {
    const { client } = fakeClient();
    await decideAutoListening(envFor(client, { hasGpu: async () => { throw new Error('no'); } }));
    expect(autoWhere()).toBe('cloud');
  });

  it('less than 4 GB of memory: the cloud, and the model is never asked for', async () => {
    const { client } = fakeClient();
    expect(await decideAutoListening(envFor(client, { memoryGb: () => 2 }))).toBe('cloud');
    expect(autoWhy()).toBe('low-memory');
    expect(client.loadWhisper).not.toHaveBeenCalled();
  });

  it('a device that does not say how much memory it has is let through, and so is exactly 4 GB', async () => {
    const a = fakeClient('ready');
    expect(await decideAutoListening(envFor(a.client, { memoryGb: () => undefined }))).toBe('on-device');
    resetAutoListening();
    const b = fakeClient('ready');
    expect(await decideAutoListening(envFor(b.client, { memoryGb: () => 4 }))).toBe('on-device');
  });

  it('a model that is not ready in 25 s: the cloud meanwhile, and the download is NOT stopped half-way', async () => {
    const { client } = fakeClient('loading');
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS - 1);
    expect(autoPhase()).toBe('deciding');
    expect(autoWhere()).toBe('cloud');
    await vi.advanceTimersByTimeAsync(2);
    expect(await decided).toBe('cloud');
    expect(autoWhy()).toBe('slow-load');
    expect(client.stopWhisper).not.toHaveBeenCalled();
    expect(client.transcribe).not.toHaveBeenCalled();
  });

  it('a model that was only slow, and is ready later: it is proved then, and the visit moves to the device', async () => {
    const { client, set } = fakeClient('loading');
    const told = vi.fn();
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS + 10);
    await decided;
    subscribeAuto(told);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(autoWhere()).toBe('cloud');
    set('ready');
    await vi.advanceTimersByTimeAsync(10);
    expect(client.transcribe).toHaveBeenCalledTimes(1);
    expect(autoWhere()).toBe('on-device');
    expect(autoWhy()).toBeNull();
    expect(told).toHaveBeenCalled();
    expect(client.stopWhisper).not.toHaveBeenCalled();
  });

  it('a model ready late whose proof is slow: stays in the cloud and the thread is stopped', async () => {
    const { client, set } = fakeClient('loading', () => new Promise((resolve) => setTimeout(() => resolve(''), AUTO_PROOF_MS + 500)));
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS + 10);
    await decided;
    set('ready');
    await vi.advanceTimersByTimeAsync(AUTO_PROOF_MS + 600);
    expect(autoWhere()).toBe('cloud');
    expect(autoWhy()).toBe('slow-proof');
    expect(client.stopWhisper).toHaveBeenCalled();
  });

  it('a model that errors after the 25 s: stays in the cloud and the thread is stopped', async () => {
    const { client, set } = fakeClient('loading');
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS + 10);
    await decided;
    set('error');
    await vi.advanceTimersByTimeAsync(10);
    expect(autoWhere()).toBe('cloud');
    expect(client.stopWhisper).toHaveBeenCalled();
    expect(client.transcribe).not.toHaveBeenCalled();
  });

  it('a late proof from an earlier visit does not settle a new one', async () => {
    const { client, set } = fakeClient('loading');
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS + 10);
    await decided;
    resetAutoListening();
    set('ready');
    await vi.advanceTimersByTimeAsync(10);
    expect(autoPhase()).toBe('idle');
    expect(autoWhere()).toBe('cloud');
  });

  it('a model that fails to load: the cloud', async () => {
    const { client, set } = fakeClient('loading');
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(3_000);
    set('error');
    expect(await decided).toBe('cloud');
    // Even though stopping the real client puts its status back to "idle": the reason is read first.
    expect(autoWhy()).toBe('failed');
    expect(client.stopWhisper).toHaveBeenCalled();
  });

  it('a model whose status is already an error when the wait ends is "failed", not "slow-load"', async () => {
    const { client, set } = fakeClient('loading');
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_LOAD_MS - 100);
    set('error');
    expect(await decided).toBe('cloud');
    expect(autoWhy()).toBe('failed');
  });

  it('a proof that takes 2 s or more: the cloud', async () => {
    const { client } = fakeClient('ready', () => new Promise((resolve) => setTimeout(() => resolve(''), AUTO_PROOF_MS + 500)));
    const decided = decideAutoListening(envFor(client));
    await vi.advanceTimersByTimeAsync(AUTO_PROOF_MS + 600);
    expect(await decided).toBe('cloud');
    expect(autoWhy()).toBe('slow-proof');
    expect(client.stopWhisper).toHaveBeenCalled();
  });

  it('a proof that is measured at 2 s or more is slow even if it finished', async () => {
    const { client } = fakeClient('ready');
    let t = 0;
    expect(await decideAutoListening(envFor(client, { now: () => (t += AUTO_PROOF_MS) }))).toBe('cloud');
    expect(autoWhy()).toBe('slow-proof');
  });

  it('a proof that errors: the cloud', async () => {
    const { client } = fakeClient('ready', async () => {
      throw new Error('card lost');
    });
    expect(await decideAutoListening(envFor(client))).toBe('cloud');
    expect(autoWhy()).toBe('slow-proof');
  });

  it('no listening handed over at all (the standalone app): the cloud', async () => {
    expect(await decideAutoListening(envFor(fakeClient().client, { client: async () => { throw new Error('none'); } }))).toBe('cloud');
    expect(autoWhy()).toBe('failed');
  });
});

describe('the visitor data: nothing is downloaded over a slow or metered connection', () => {
  const cases: Array<[string, { saveData?: boolean; effectiveType?: string; downlink?: number }]> = [
    ['data saver on', { saveData: true, effectiveType: '4g', downlink: 50 }],
    ['slow-2g', { effectiveType: 'slow-2g' }],
    ['2g', { effectiveType: '2g' }],
    ['3g', { effectiveType: '3g', downlink: 8 }],
    ['under 5 Mbit/s', { effectiveType: '4g', downlink: AUTO_MIN_DOWNLINK - 0.1 }],
  ];
  it.each(cases)('%s: the cloud, no download, no thread', async (_name, connection) => {
    const { client } = fakeClient('ready');
    expect(await decideAutoListening(envFor(client, { connection: () => connection }))).toBe('cloud');
    expect(autoWhy()).toBe('slow-network');
    expect(client.loadWhisper).not.toHaveBeenCalled();
    expect(client.transcribe).not.toHaveBeenCalled();
  });

  it('a good connection, or a browser that does not say, is let through', async () => {
    const a = fakeClient('ready');
    expect(await decideAutoListening(envFor(a.client, { connection: () => ({ saveData: false, effectiveType: '4g', downlink: AUTO_MIN_DOWNLINK }) }))).toBe('on-device');
    resetAutoListening();
    const b = fakeClient('ready');
    expect(await decideAutoListening(envFor(b.client, { connection: () => undefined }))).toBe('on-device');
  });
});

describe('capable: the next answers are heard on the device', () => {
  it('a card, enough memory, a model in time and a quick proof: on the device, and the screen is told', async () => {
    const { client, set } = fakeClient('loading', async () => '');
    const told = vi.fn();
    subscribeAuto(told);
    const decided = decideAutoListening(envFor(client));
    expect(autoWhere()).toBe('cloud');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(autoWhere()).toBe('cloud');
    set('ready');
    expect(await decided).toBe('on-device');
    expect(autoWhere()).toBe('on-device');
    expect(autoWhy()).toBeNull();
    expect(told).toHaveBeenCalled();
    // The proof is one second of silence at 16 kHz.
    const proof = (client.transcribe as ReturnType<typeof vi.fn>).mock.calls[0][0] as Float32Array;
    expect(proof).toHaveLength(16_000);
    expect(proof.every((v) => v === 0)).toBe(true);
    expect(client.stopWhisper).not.toHaveBeenCalled();
  });

  it('asks for the model from Hugging Face only, and never for "our own server only"', async () => {
    const { client } = fakeClient('ready');
    await decideAutoListening(envFor(client));
    // (own, ownServerOnly, remote): not the bank's (true, true), and remote on.
    expect(client.loadWhisper).toHaveBeenCalledTimes(1);
    expect(client.loadWhisper).toHaveBeenCalledWith(false, false, true);
  });

  it('decides once per visit: a second ask gets the same answer and does no more work', async () => {
    const { client } = fakeClient('ready');
    const env = envFor(client);
    expect(await decideAutoListening(env)).toBe('on-device');
    expect(await decideAutoListening(env)).toBe('on-device');
    expect(client.loadWhisper).toHaveBeenCalledTimes(1);
    expect(client.transcribe).toHaveBeenCalledTimes(1);
  });

  it('two asks at once make one decision', async () => {
    const { client } = fakeClient('ready');
    const env = envFor(client);
    const [a, b] = await Promise.all([decideAutoListening(env), decideAutoListening(env)]);
    expect([a, b]).toEqual(['on-device', 'cloud']);
    expect(client.loadWhisper).toHaveBeenCalledTimes(1);
  });
});

describe('on the device, then slow or broken: the cloud for the rest of the visit', () => {
  it('falls back, tells the screen at once, and stops the thread', async () => {
    const { client } = fakeClient('ready');
    provideOnDeviceListening(async () => client);
    await decideAutoListening(envFor(client));
    expect(autoWhere()).toBe('on-device');
    const told = vi.fn();
    subscribeAuto(told);
    fellBackToCloud();
    expect(autoWhere()).toBe('cloud');
    expect(autoWhy()).toBe('fell-back');
    expect(told).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(client.stopWhisper).toHaveBeenCalled();
  });

  it('stays in the cloud: a later ask does not decide again', async () => {
    const { client } = fakeClient('ready');
    provideOnDeviceListening(async () => client);
    await decideAutoListening(envFor(client));
    fellBackToCloud();
    expect(await decideAutoListening(envFor(client))).toBe('cloud');
    expect(client.loadWhisper).toHaveBeenCalledTimes(1);
  });
});
