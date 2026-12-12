// @vitest-environment jsdom
// The customer's own numbers in Assisa's recorded voice: said back once when written, then the next question;
// said again in "Read it to me"; with no listening open while she says them, and nothing sent anywhere.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpokenNumber } from '../../lib/numbersVoice';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

const captures: unknown[] = [];
/** Everything said, in order: a line, or a number's sound. */
const said: Array<{ what: string; end?: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: { onEnd: () => void }) => {
    captures.push(options);
    return { stop: () => options.onEnd() };
  },
}));
vi.mock('../../lib/speech', () => ({
  speakingLevel: () => 0,
  isSounding: () => false,
  onSoundChange: () => () => undefined,
  speakAsAssisa: (text: string, end?: () => void) => {
    said.push({ what: text, end });
    return true;
  },
  playSound: (_sound: Float32Array, end?: () => void) => void said.push({ what: 'NUMBER', end }),
  speakReadback: (text: string, _sound: Float32Array, end?: () => void) => void said.push({ what: `READBACK ${text}`, end }),
  stopSpeaking: () => undefined,
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const numbers = { prepare: vi.fn(), sound: vi.fn<(n: readonly SpokenNumber[], l: string) => Float32Array | null>() };
const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) }));
  vi.stubGlobal('fetch', fetchMock);
  numbers.prepare.mockReset();
  numbers.sound.mockReset();
  numbers.sound.mockReturnValue(new Float32Array(10));
  captures.length = 0;
  said.length = 0;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} localOnly understand={practiceReader} numbersVoice={numbers} {...props} />);
const typingBox = () => screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/) as HTMLInputElement;
const last = () => said[said.length - 1];
const finish = async () => {
  await act(async () => last().end?.());
};
const answer = async (...answers: string[]) => {
  const user = userEvent.setup({ delay: null });
  for (const text of answers) {
    await user.click(typingBox());
    await user.keyboard(text);
    await user.keyboard('{Enter}');
    await wait(4000);
  }
};
const TO_PHONE = ['7 june 1990', 'skip', 'skip', 'skip', '12 Allen Avenue'];

describe('a number just written', () => {
  it('is said back, then the next question; once only', async () => {
    open();
    await wait(100);
    expect(numbers.prepare).toHaveBeenCalledWith('en');
    await answer(...TO_PHONE);
    expect(numbers.sound).not.toHaveBeenCalled();
    await answer('0803 123 4567');
    expect(numbers.sound.mock.calls).toEqual([[[{ kind: 'phone', value: '08031234567' }], 'en']]);
    expect(last().what).toBe('NUMBER');
    await finish();
    expect(last().what).toMatch(/account number/i);
    await answer('0123456789');
    // Only the new one.
    expect(numbers.sound.mock.calls[1][0]).toEqual([{ kind: 'account', value: '0123456789' }]);
    await finish();
    await answer('22481905317');
    expect(numbers.sound.mock.calls[2][0]).toEqual([{ kind: 'bvn', value: '22481905317' }]);
    // The number itself is in no line given to any voice, and in no request.
    expect(JSON.stringify(said.map((s) => s.what))).not.toMatch(/5317/);
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(/5317/);
  });

  it('opens no listening while she says it, with hands-free on', async () => {
    open({ handsFree: true });
    await wait(100);
    await answer(...TO_PHONE, '0803 123 4567', '0123456789');
    await finish();
    await answer('22481905317');
    expect(last().what).toBe('NUMBER');
    const before = captures.length;
    await wait(5000);
    expect(captures).toHaveLength(before);
    // The next question (a spoken one) opens it again.
    await finish();
    expect(last().what).toMatch(/gender/i);
    await wait(3000);
    expect(captures.length).toBeGreaterThan(before);
  });

  it('a voice that cannot say it, or is off: straight on to the next question', async () => {
    numbers.sound.mockReturnValue(null);
    const { unmount } = open();
    await wait(100);
    await answer(...TO_PHONE, '0803 123 4567');
    expect(last().what).toMatch(/account number/i);
    unmount();
    said.length = 0;
    numbers.sound.mockClear();
    numbers.prepare.mockClear();
    open({ voiceOn: false });
    await wait(100);
    await answer(...TO_PHONE, '0803 123 4567');
    expect(said).toEqual([]);
    expect(numbers.sound).not.toHaveBeenCalled();
    expect(numbers.prepare).not.toHaveBeenCalled();
  });
});

describe('"Read it to me" on the read-back', () => {
  const FORM = { ...PRACTICE_WIRE, steps: PRACTICE_WIRE.steps.filter((s) => ['dateOfBirth-step', 'bvn-step'].includes(s.id)) };
  it('her voice says the numbers, and the words leave them out', async () => {
    open({ initialForm: FORM });
    await wait(100);
    await answer('7 june 1990', '22481905317');
    // The BVN was the last question: it is said back here, with no question after it.
    expect(last().what).toBe('NUMBER');
    await finish();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /read it to me/i }));
    });
    expect(last().what).toMatch(/^READBACK .*birth/i);
    expect(last().what).not.toMatch(/5317|BVN/);
  });
});
