// @vitest-environment jsdom
// Listening on the tablet (Bank Privacy Mode), drawn for real (jsdom) with a fake recorder, a fake voice
// and a fake model: no audio and no words go to any service, a missing model or a slow tablet turns the
// screen to typing (never the cloud), two Pidgin answers in a row that are not understood suggest typing,
// and the cloud mode is what it was.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { provideOnDeviceListening, resetOnDeviceListening, type OnDeviceClient } from '../../lib/onDeviceListening';
import { TryPage, type TryPageProps } from '../TryPage';

type Capture = {
  listen?: string;
  onNoListening?: (why: string) => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
  stopped: boolean;
};
const captures: Capture[] = [];
const said: Array<{ text: string; cloud: boolean; end?: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: Capture) => {
    const capture = { ...options, stopped: false };
    captures.push(capture);
    return { stop: () => { capture.stopped = true; options.onEnd(); } };
  },
}));
vi.mock('../../lib/speech', () => ({
  speakAsAssisa: (text: string, end?: () => void, _language?: string, cloud = true) => {
    said.push({ text, end, cloud });
    return true;
  },
  stopSpeaking: () => undefined,
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A model that is in whatever state the test puts it in. */
function fakeModel(initial: 'idle' | 'loading' | 'ready' | 'error') {
  let status: { state: 'idle' | 'loading' | 'ready' | 'error' } = { state: initial };
  const listeners = new Set<() => void>();
  const client: OnDeviceClient = {
    loadWhisper: vi.fn(),
    transcribe: vi.fn(async () => 'seven june 1990'),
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
  return { client, set: (state: typeof status.state) => client.whisperStatus.set({ state } as { state: 'error'; message: string }) };
}

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) }));
  vi.stubGlobal('fetch', fetchMock);
  captures.length = 0;
  said.length = 0;
  resetOnDeviceListening();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};
// Not a practice run (no `localOnly`): this is where the hosted understanding service would be asked.
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} understand={practiceReader} handsFree {...props} />);
const typingBox = () => screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/) as HTMLInputElement;
const line = () => screen.getByTestId('listening-line').textContent ?? '';
const typist = () => userEvent.setup({ delay: null });
const current = () => captures[captures.length - 1];
/** She finishes saying her line. */
const finishSpeaking = async () => {
  await act(async () => said[said.length - 1].end?.());
};
const heard = async (c: Capture, text: string) => {
  await act(async () => {
    c.onTranscript(text);
    c.onEnd();
  });
  await wait(4000);
};
const urls = () => fetchMock.mock.calls.map((call) => String(call[0]));

describe('the menu', () => {
  it('says the voice stays on the tablet only when listening is on the tablet', async () => {
    const user = typist();
    const { unmount } = open({ listen: 'on-device', privacyMode: true });
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('privacy-note').textContent).toBe('Bank Privacy Mode: your voice stays on this tablet');
    unmount();

    // The cloud mode never says it, in either wording of the menu.
    open({ listen: 'cloud' });
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('privacy-note').textContent).toContain('sent to OpenAI');
    expect(document.body.textContent).not.toContain('stays on this tablet');
  });

  it('says it in Pidgin too', async () => {
    const user = typist();
    open({ listen: 'on-device', privacyMode: true, initialLanguage: 'pcm' });
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('privacy-note').textContent).toBe('Bank Privacy Mode: your voice dey stay for this tablet');
  });
});

describe('listening on the tablet', () => {
  it('opens the model once, from the form screen, and listens on the device', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device' });
    await wait(100);
    // Own server only: both flags.
    expect(model.client.loadWhisper).toHaveBeenCalledWith(true, true);
    expect(captures).toHaveLength(1);
    expect(current().listen).toBe('on-device');
  });

  it('sends nothing anywhere: no hosted understanding, not even for an answer the readers cannot read', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device' });
    await wait(100);
    await heard(current(), 'my birthday is a long time ago');
    // The readers could not read it: the question is asked again, with nothing sent out.
    expect(urls().filter((u) => u.includes('/api/'))).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    await heard(current(), '7 june 1990');
    expect(document.querySelector('[data-field-id="dateOfBirth"]')?.textContent).toContain('1990');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a small calm note while the first question waits for the model, and not after', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device' });
    await wait(100);
    await finishSpeaking();
    expect(line()).toContain('Getting listening ready…');
    await act(async () => model.set('ready'));
    await wait(100);
    expect(line()).not.toContain('Getting listening ready');
  });

  it('a model that is not there turns the screen to typing, with one line, and never the cloud', async () => {
    const model = fakeModel('error');
    provideOnDeviceListening(async () => model.client);
    const user = typist();
    open({ listen: 'on-device' });
    await wait(300);
    await finishSpeaking();
    await wait(100);
    expect(line()).toContain("Listening isn't available on this tablet; please type.");
    // Said once, on the device, never in a paid voice.
    expect(said.filter((s) => s.text.includes("Listening isn't available"))).toEqual([expect.objectContaining({ cloud: false })]);
    // No recording is ever opened, and a tap on the mic goes to the typing box.
    expect(captures).toHaveLength(0);
    await act(async () => {
      screen.getByTestId('mic-button').click();
    });
    expect(document.activeElement).toBe(typingBox());
    expect(captures).toHaveLength(0);
    await user.click(typingBox());
    await user.keyboard('7 june 1990{Enter}');
    await wait(4000);
    expect(document.querySelector('[data-field-id="dateOfBirth"]')?.textContent).toContain('1990');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('no on-device listening handed over (the standalone app) is the same: typing', async () => {
    provideOnDeviceListening(async () => {
      throw new Error('none');
    });
    open({ listen: 'on-device' });
    await wait(300);
    await finishSpeaking();
    expect(line()).toContain("Listening isn't available on this tablet; please type.");
    expect(captures).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a tablet too slow to listen turns to typing, and listening stays off', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device' });
    await wait(100);
    const c = current();
    await act(async () => {
      c.onNoListening?.('slow');
      c.onEnd();
    });
    // The capture said so by its own outcome, which is what the real engine does: see voiceCapture.
    await wait(100);
    await finishSpeaking();
    expect(line()).toContain("Listening isn't available on this tablet; please type.");
    const count = captures.length;
    await wait(5000);
    expect(captures).toHaveLength(count);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Pidgin, on a model that is English only', () => {
  it('still listens, and after two answers in a row that are not understood, suggests typing', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device', initialLanguage: 'pcm' });
    await wait(100);
    expect(captures).toHaveLength(1);
    await heard(current(), 'abeg wetin you talk');
    expect(screen.queryByText(/Abeg type your answer/)).toBeNull();
    await heard(current(), 'I no sabi am');
    expect(screen.getByText('I no follow Pidgin well for this tablet. Abeg type your answer.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('one answer that is understood in between starts the count again', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device', initialLanguage: 'pcm' });
    await wait(100);
    await heard(current(), 'abeg wetin you talk');
    await heard(current(), '7 june 1990');
    await heard(current(), 'I no sabi am');
    expect(screen.queryByText(/I no follow Pidgin well/)).toBeNull();
  });

  it('English never gets that suggestion', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device' });
    await wait(100);
    await heard(current(), 'abeg wetin you talk');
    await heard(current(), 'I no sabi am');
    expect(screen.queryByText(/I no follow Pidgin well/)).toBeNull();
  });
});

describe('Pidgin, with no kiosk reader on the screen', () => {
  // The screen's own rules take a sentence for a date or an address, so the first question is a choice they cannot guess.
  const choiceFirst = { ...PRACTICE_WIRE, steps: [PRACTICE_WIRE.steps[8], ...PRACTICE_WIRE.steps.filter((_, i) => i !== 8)] };
  it('counts two answers in a row that the screen could not use, and suggests typing', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device', initialLanguage: 'pcm', understand: undefined, initialForm: choiceFirst });
    await wait(100);
    expect(captures).toHaveLength(1);
    await heard(current(), 'abeg wetin you talk');
    expect(screen.queryByText(/Abeg type your answer/)).toBeNull();
    await heard(current(), 'I no sabi am');
    expect(screen.getByText('I no follow Pidgin well for this tablet. Abeg type your answer.')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('an answer that is used in between starts the count again', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'on-device', initialLanguage: 'pcm', understand: undefined, initialForm: choiceFirst });
    await wait(100);
    await heard(current(), 'abeg wetin you talk');
    await heard(current(), 'male');
    await heard(current(), 'I no sabi am');
    expect(screen.queryByText(/I no follow Pidgin well/)).toBeNull();
  });
});

describe('a new form, a new chance', () => {
  it('a model that failed to load for the last customer is tried again for this form, from our own server only', async () => {
    let status: { state: 'idle' | 'loading' | 'ready' | 'error' } = { state: 'error' };
    const listeners = new Set<() => void>();
    const tell = (state: typeof status.state) => {
      status = { state };
      listeners.forEach((l) => l());
    };
    const client: OnDeviceClient = {
      forgetLoadError: vi.fn(() => status.state === 'error' && tell('idle')),
      loadWhisper: vi.fn(() => status.state === 'idle' && tell('ready')),
      transcribe: vi.fn(async () => 'seven june 1990'),
      whisperStatus: {
        get: () => status,
        set: () => undefined,
        subscribe: (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
      },
    };
    provideOnDeviceListening(async () => client);
    open({ listen: 'on-device' });
    await wait(300);
    expect(client.forgetLoadError).toHaveBeenCalledTimes(1);
    expect(client.loadWhisper).toHaveBeenCalledWith(true, true);
    // It listens, and the "not available" line is not there.
    expect(captures.length).toBeGreaterThan(0);
    expect(line()).not.toContain("Listening isn't available");
  });
});

describe('the cloud mode is what it was', () => {
  it('opens no model, listens through the cloud, and asks the hosted service for an answer the readers cannot read', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    open({ listen: 'cloud' });
    await wait(100);
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(captures).toHaveLength(1);
    expect(current().listen).toBe('cloud');
    await heard(current(), 'my birthday is a long time ago');
    expect(urls().some((u) => u.includes('/api/understand'))).toBe(true);
  });

  it('without the prop it is the cloud mode', async () => {
    open();
    await wait(100);
    expect(current().listen).toBe('cloud');
  });
});
