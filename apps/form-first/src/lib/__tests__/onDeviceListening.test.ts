// Listening on this tablet (lib/onDeviceListening.ts): the model is fake, nothing reaches any network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autoWaitMs, onDeviceWaitMs } from '../../../../staff-app/src/features/voice/stt/onDevice';
import {
  NoListening,
  TookTooLong,
  provideOnDeviceListening,
  READY_WAIT_MS,
  resetOnDeviceListening,
  startOnDeviceForm,
  tooSlowNow,
  transcribeOnDevice,
  type OnDeviceClient,
} from '../onDeviceListening';

type State = 'idle' | 'loading' | 'ready' | 'error';
function model(initial: State, transcribe: OnDeviceClient['transcribe'] = async () => 'seven june 1990') {
  let status: { state: State } = { state: initial };
  const listeners = new Set<() => void>();
  const client: OnDeviceClient = {
    loadWhisper: vi.fn(),
    transcribe: vi.fn(transcribe),
    whisperStatus: {
      get: () => status,
      set: (next) => {
        status = next;
        listeners.forEach((l) => l());
      },
      subscribe: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    },
  };
  const set = (state: State) => client.whisperStatus.set({ state } as { state: 'error'; message: string });
  provideOnDeviceListening(async () => client);
  return { client, set };
}

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  resetOnDeviceListening();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const audio = () => new Float32Array(16_000);

describe('transcribeOnDevice', () => {
  it('hears on the device: asks for the model from this server only, sends nothing anywhere', async () => {
    const { client } = model('ready');
    expect(await transcribeOnDevice(audio())).toBe('seven june 1990');
    expect(client.loadWhisper).toHaveBeenCalledWith(true, true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('takes sound effects out of what was heard', async () => {
    model('ready', async () => ' [BLANK_AUDIO] (music) seven   june ');
    expect(await transcribeOnDevice(audio())).toBe('seven june');
  });

  it('waits for a model that is still getting ready, without counting that as slow', async () => {
    const { set } = model('loading');
    const heard = transcribeOnDevice(audio());
    await vi.advanceTimersByTimeAsync(60_000);
    set('ready');
    await expect(heard).resolves.toBe('seven june 1990');
    expect(tooSlowNow()).toBe(false);
  });

  it('a model that fails to load is "missing", at once and for good: never anywhere else', async () => {
    const { client } = model('error');
    await expect(transcribeOnDevice(audio())).rejects.toMatchObject({ name: 'NoListening', why: 'missing' });
    expect(client.transcribe).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a model that fails while it is being waited for is "missing"', async () => {
    const { set } = model('loading');
    const heard = transcribeOnDevice(audio());
    const failed = expect(heard).rejects.toMatchObject({ why: 'missing' });
    await vi.advanceTimersByTimeAsync(10);
    set('error');
    await failed;
  });

  it('a model that never gets ready is "missing" after a long wait', async () => {
    model('loading');
    const heard = transcribeOnDevice(audio());
    const failed = expect(heard).rejects.toBeInstanceOf(NoListening);
    await vi.advanceTimersByTimeAsync(READY_WAIT_MS + 1);
    await failed;
  });

  it('nothing handed over (the standalone app) is "missing"', async () => {
    provideOnDeviceListening(async () => {
      throw new Error('none');
    });
    await expect(transcribeOnDevice(audio())).rejects.toMatchObject({ why: 'missing' });
  });

  it('one slow answer is a blip; two running is "slow", for the rest of the visit', async () => {
    model('ready', () => new Promise<string>(() => undefined));
    const first = transcribeOnDevice(audio());
    const lostFirst = expect(first).rejects.toThrow('took too long');
    await vi.advanceTimersByTimeAsync(60_000);
    await lostFirst;
    expect(tooSlowNow()).toBe(false);

    const second = transcribeOnDevice(audio());
    const lostSecond = expect(second).rejects.toMatchObject({ why: 'slow' });
    await vi.advanceTimersByTimeAsync(60_000);
    await lostSecond;
    expect(tooSlowNow()).toBe(true);

    // It does not get faster: nothing is even asked now.
    await expect(transcribeOnDevice(audio())).rejects.toMatchObject({ why: 'slow' });
  });

  it('an answer in time between two slow ones starts the count again', async () => {
    let slow = true;
    model('ready', () => (slow ? new Promise<string>(() => undefined) : Promise.resolve('ok')));
    const first = transcribeOnDevice(audio());
    const lost = expect(first).rejects.toThrow('took too long');
    await vi.advanceTimersByTimeAsync(60_000);
    await lost;
    slow = false;
    expect(await transcribeOnDevice(audio())).toBe('ok');
    slow = true;
    const third = transcribeOnDevice(audio());
    const lostAgain = expect(third).rejects.toThrow('took too long');
    await vi.advanceTimersByTimeAsync(60_000);
    await lostAgain;
    expect(tooSlowNow()).toBe(false);
  });

  it('an ordinary failure is a miss (asked again), not "no listening"', async () => {
    model('ready', async () => {
      throw new Error('could not read the sound');
    });
    await expect(transcribeOnDevice(audio())).rejects.toThrow('could not read the sound');
    expect(tooSlowNow()).toBe(false);
  });
});

describe('the public demo (remote) is not the bank', () => {
  it('asks for no model here, and the bank loaders never ask for the remote source (exact arguments)', async () => {
    const { client } = model('ready');
    await transcribeOnDevice(audio(), true);
    expect(client.loadWhisper).not.toHaveBeenCalled();
    await transcribeOnDevice(audio());
    await startOnDeviceForm();
    expect((client.loadWhisper as ReturnType<typeof vi.fn>).mock.calls.every((call) => call.length === 2 && call[0] === true && call[1] === true)).toBe(true);
  });

  it('waits the short time, says it was too slow at once, and does not count toward "too slow twice"', async () => {
    model('ready', () => new Promise<string>(() => undefined));
    const lost = expect(transcribeOnDevice(audio(), true)).rejects.toBeInstanceOf(TookTooLong);
    await vi.advanceTimersByTimeAsync(autoWaitMs(16_000) + 10);
    await lost;
    expect(tooSlowNow()).toBe(false);
    expect(autoWaitMs(16_000)).toBeLessThan(onDeviceWaitMs(16_000));
  });

  it('the bank keeps the long wait: nothing at the short one', async () => {
    model('ready', () => new Promise<string>(() => undefined));
    let settled = false;
    const lost = transcribeOnDevice(audio()).catch((e) => (settled = true, e));
    await vi.advanceTimersByTimeAsync(autoWaitMs(16_000) + 10);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(onDeviceWaitMs(16_000));
    expect(await lost).toBeInstanceOf(TookTooLong);
  });
});

describe('a new form', () => {
  it('forgets that the tablet was slow, so the next customer is not sent to typing for it', async () => {
    model('ready', () => new Promise<string>(() => undefined));
    for (let i = 0; i < 2; i++) {
      const lost = expect(transcribeOnDevice(audio())).rejects.toBeDefined();
      await vi.advanceTimersByTimeAsync(60_000);
      await lost;
    }
    expect(tooSlowNow()).toBe(true);
    await startOnDeviceForm();
    expect(tooSlowNow()).toBe(false);
  });

  it('tries a model that failed to load again, once for the form, from our own server only', async () => {
    const { client } = model('error');
    client.forgetLoadError = vi.fn();
    await startOnDeviceForm();
    expect(client.forgetLoadError).toHaveBeenCalledTimes(1);
    expect(client.loadWhisper).toHaveBeenCalledTimes(1);
    expect(client.loadWhisper).toHaveBeenCalledWith(true, true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('with nothing handed over (the standalone app) it does not throw', async () => {
    provideOnDeviceListening(async () => {
      throw new Error('none');
    });
    await expect(startOnDeviceForm()).resolves.toBeUndefined();
  });
});
