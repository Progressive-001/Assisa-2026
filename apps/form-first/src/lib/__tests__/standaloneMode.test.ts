// The standalone page, as a safety net for Bank Privacy Mode: typing only wherever the server says it is in the mode,
// or cannot be asked. The server is a fake: nothing is sent anywhere.
import { describe, expect, it, vi } from 'vitest';
import { askServerMode, standaloneListen } from '../standaloneMode';

describe('standaloneListen', () => {
  it('Bank Privacy Mode on: on the device, which on this page means typing (no listening is handed over)', () => {
    expect(standaloneListen({ privacy: { bank: true }, demo: { open: false } })).toEqual({ listen: 'on-device', bank: true });
  });

  it('the server could not be asked: nothing leaves on a guess', () => {
    expect(standaloneListen(null)).toEqual({ listen: 'on-device', bank: false });
    expect(standaloneListen(undefined)).toEqual({ listen: 'on-device', bank: false });
  });

  it('a server that answers and says it is not in the mode (or is older and says nothing): the public demo, in the cloud', () => {
    expect(standaloneListen({ privacy: { bank: false } })).toEqual({ listen: 'cloud', bank: false });
    expect(standaloneListen({ openai: { configured: true } })).toEqual({ listen: 'cloud', bank: false });
  });
});

describe('askServerMode', () => {
  const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as unknown as Response) as unknown as typeof fetch;

  it('reads the status from the same server', async () => {
    const fetcher = answer({ privacy: { bank: true } });
    expect(await askServerMode(fetcher)).toEqual({ listen: 'on-device', bank: true });
    expect(vi.mocked(fetcher).mock.calls[0][0]).toBe('/api/voice/status');
  });

  it('a refused, failed or broken answer is "not known": typing', async () => {
    expect(await askServerMode(answer({}, false))).toEqual({ listen: 'on-device', bank: false });
    expect(await askServerMode(vi.fn(async () => Promise.reject(new Error('offline'))) as unknown as typeof fetch)).toEqual({ listen: 'on-device', bank: false });
    const broken = vi.fn(async () => ({ ok: true, json: async () => Promise.reject(new Error('not json')) }) as unknown as Response) as unknown as typeof fetch;
    expect(await askServerMode(broken)).toEqual({ listen: 'on-device', bank: false });
  });
});
