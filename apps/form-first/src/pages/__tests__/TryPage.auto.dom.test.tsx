// @vitest-environment jsdom
// The public demo, "on-device if capable" (listen="auto"), drawn for real (jsdom) with a fake recorder, a fake voice,
// a fake graphics card and a fake model: the cloud until the device proves itself, then the device, and the cloud
// again if the device fails. The menu says which is in use, live, and never "Bank Privacy Mode". Nothing is downloaded.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { resetAutoListening } from '../../lib/autoListening';
import { provideOnDeviceListening, resetOnDeviceListening, type OnDeviceClient } from '../../lib/onDeviceListening';
import { FloatingControls } from '../../components/FloatingControls';
import { TryPage, type TryPageProps } from '../TryPage';

type Capture = {
  listen?: string | (() => string);
  onDeviceFailed?: () => void;
  onTranscript: (text: string) => void;
  onEnd: () => void;
  stopped: boolean;
};
const captures: Capture[] = [];
const said: Array<{ text: string; end?: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: Capture) => {
    const capture = { ...options, stopped: false };
    captures.push(capture);
    return { stop: () => { capture.stopped = true; options.onEnd(); } };
  },
}));
vi.mock('../../lib/speech', () => ({
  speakingLevel: () => 0,
  isSounding: () => false,
  onSoundChange: () => () => undefined,
  speakAsAssisa: (text: string, end?: () => void) => {
    said.push({ text, end });
    return true;
  },
  stopSpeaking: () => undefined,
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function fakeModel(initial: 'idle' | 'loading' | 'ready' | 'error') {
  let status: { state: 'idle' | 'loading' | 'ready' | 'error' } = { state: initial };
  const listeners = new Set<() => void>();
  const client: OnDeviceClient = {
    loadWhisper: vi.fn(),
    stopWhisper: vi.fn(),
    transcribe: vi.fn(async () => ''),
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

const DEVICE_LINE =
  "Your voice stays on this device. If this device can't understand it, it's sent to OpenAI instead. Only the words of your answer may be sent to be understood; the conversation is never kept.";
const CLOUD_LINE = 'Your voice is sent to OpenAI to be understood. Only the form’s answers are kept, never the conversation.';
const DEVICE_LINE_PCM =
  'Your voice dey stay for this device. If this device no fit understand am, dem go send am go OpenAI instead. Na only the words of your answer dem fit send make e understand am; dem no keep the talk.';
const CLOUD_LINE_PCM = 'Dem send your voice go OpenAI make e understand am. Dem keep only the form answers, dem no keep the talk.';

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
  resetAutoListening();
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

/** This device has (or has not) a graphics card that answers. */
const withGpu = (has: boolean) => {
  Object.defineProperty(window.navigator, 'gpu', { configurable: true, value: has ? { requestAdapter: async () => ({}) } : undefined });
};
const withMemory = (gb: number | undefined) => {
  Object.defineProperty(window.navigator, 'deviceMemory', { configurable: true, value: gb });
};

const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} understand={practiceReader} handsFree listen="auto" {...props} />);
const typist = () => userEvent.setup({ delay: null });
const current = () => captures[captures.length - 1];
const heard = async (c: Capture, text: string) => {
  await act(async () => {
    c.onTranscript(text);
    c.onEnd();
  });
  await wait(4000);
};
/** Where this recording would go, asked as the engine asks it: when the recording ends. */
const routeOf = (c: Capture) => (typeof c.listen === 'function' ? c.listen() : c.listen);
const note = () => screen.getByTestId('privacy-note').textContent;
const openMenu = async (user: ReturnType<typeof typist>) => {
  await user.click(screen.getByLabelText('Form details and Read it to me'));
};
const urls = () => fetchMock.mock.calls.map((call) => String(call[0]));

describe('the cloud first, then the device if it proves capable', () => {
  it('listens in the cloud at first, and the menu says where the voice goes', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    const user = typist();
    open();
    await wait(100);
    expect(routeOf(current())).toBe('cloud');
    await openMenu(user);
    expect(note()).toBe(CLOUD_LINE);
  });

  it('asks for the model from Hugging Face only (never own-server-only), once the visit has begun', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    open();
    await wait(200);
    expect(model.client.loadWhisper).toHaveBeenCalledTimes(1);
    expect(model.client.loadWhisper).toHaveBeenCalledWith(false, false, true);
  });

  it('once the model is ready and proved, the next answers are heard on the device, and the menu says so live', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    const user = typist();
    open();
    await wait(200);
    await openMenu(user);
    expect(note()).toBe(CLOUD_LINE);
    await act(async () => model.set('ready'));
    await wait(200);
    // The menu is still open, and it changed by itself.
    expect(note()).toBe(DEVICE_LINE);
    expect(document.body.textContent).not.toContain('Bank Privacy');
    await heard(current(), '7 june 1990');
    expect(routeOf(current())).toBe('on-device');
    expect(current().onDeviceFailed).toBeTypeOf('function');
  });

  it('a recording already open when the decision lands goes where the menu says, decided when it ends', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    const user = typist();
    open();
    await wait(200);
    await openMenu(user);
    // This capture was opened while the cloud listened.
    const opened = current();
    expect(note()).toBe(CLOUD_LINE);
    expect(routeOf(opened)).toBe('cloud');
    await act(async () => model.set('ready'));
    await wait(200);
    // The menu now says the voice stays here, and so does the route of the SAME open recording.
    expect(note()).toBe(DEVICE_LINE);
    expect(routeOf(opened)).toBe('on-device');
    await act(async () => current().onDeviceFailed?.());
    await wait(100);
    expect(note()).toBe(CLOUD_LINE);
    expect(routeOf(opened)).toBe('cloud');
  });

  it('says the cloud line in Pidgin (the model is English only, so it is never the device in Pidgin)', async () => {
    const user = typist();
    open({ initialLanguage: 'pcm' });
    await wait(200);
    await openMenu(user);
    expect(note()).toBe(CLOUD_LINE_PCM);
  });

  it('the menu can say the device line in Pidgin and in English, as drawn', async () => {
    const noop = () => undefined;
    for (const [language, line] of [['pcm', DEVICE_LINE_PCM], ['en', DEVICE_LINE]] as const) {
      const props = {
        phase: 'asking', progressPercent: 0, caption: '', suggestion: null, deviceVoice: true, language, theme: 'light',
        isListening: false, isSpeaking: false, isUnderstanding: false, voiceError: null, isUploadedPdf: false, inputValue: '',
        onInputChange: noop, onSubmitInput: noop, onTapSuggestion: noop, onToggleMic: noop, onReadToMe: noop, onConfirmYes: noop,
        onTapChange: noop, onCancelChoosing: noop, onToggleLanguage: noop, onToggleTheme: noop, onUploadPdf: noop, onResetForm: noop,
      } as unknown as React.ComponentProps<typeof FloatingControls>;
      const view = render(<FloatingControls {...props} />);
      await typist().click(screen.getByLabelText('Form details and Read it to me'));
      expect(note()).toBe(line);
      view.unmount();
    }
  });
});

describe('a device that is not capable stays in the cloud', () => {
  it('no graphics card: no model is asked for, and the menu says the cloud', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(false);
    withMemory(8);
    const user = typist();
    open();
    await wait(300);
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
    await openMenu(user);
    expect(note()).toBe(CLOUD_LINE);
  });

  it('little memory: the same', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(2);
    open();
    await wait(300);
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
  });

  it('a model that is not ready in time: the cloud meanwhile, the download goes on, and the device takes over once it is ready and proved', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    const user = typist();
    open();
    await wait(26_000);
    expect(model.client.stopWhisper).not.toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
    await openMenu(user);
    expect(note()).toBe(CLOUD_LINE);
    await act(async () => model.set('ready'));
    await wait(200);
    expect(routeOf(current())).toBe('on-device');
    expect(note()).toBe(DEVICE_LINE);
  });

  it('a model that fails after the wait: the cloud, and the model is stopped', async () => {
    const model = fakeModel('loading');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    open();
    await wait(26_000);
    await act(async () => model.set('error'));
    await wait(200);
    expect(model.client.stopWhisper).toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
  });

  it('a slow connection or data saver: no model is asked for, and the cloud listens', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    Object.defineProperty(window.navigator, 'connection', { configurable: true, value: { saveData: true, effectiveType: '4g', downlink: 50 } });
    open();
    await wait(300);
    Object.defineProperty(window.navigator, 'connection', { configurable: true, value: undefined });
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
  });

  it('in Pidgin the model (English only) is not even downloaded, and the cloud listens', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    open({ initialLanguage: 'pcm' });
    await wait(300);
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(routeOf(current())).toBe('cloud');
  });
});

describe('on the device, then it fails: the cloud for the rest of the visit', () => {
  it('the menu goes back to where the voice goes, and the next answers are heard in the cloud', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    const user = typist();
    open();
    await wait(300);
    await openMenu(user);
    expect(note()).toBe(DEVICE_LINE);
    await act(async () => current().onDeviceFailed?.());
    await wait(100);
    expect(note()).toBe(CLOUD_LINE);
    await heard(current(), '7 june 1990');
    expect(routeOf(current())).toBe('cloud');
  });
});

describe('understanding is unchanged', () => {
  it('on the device, an answer the readers cannot read may still be asked of the hosted service, as in the cloud demo', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    withMemory(8);
    open();
    await wait(300);
    // The first question was opened before the check finished; the next one is on the device.
    await heard(current(), '7 june 1990');
    expect(routeOf(current())).toBe('on-device');
    await heard(current(), 'my birthday is a long time ago');
    expect(urls().some((u) => u.includes('/api/understand'))).toBe(true);
  });
});

describe('the bank kiosk is not the demo', () => {
  it('on-device is the bank\'s: own server only, no fallback to the cloud, and "Bank Privacy Mode" in the menu', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    const user = typist();
    open({ listen: 'on-device', privacyMode: true });
    await wait(300);
    expect(model.client.loadWhisper).toHaveBeenCalledWith(true, true);
    expect(model.client.loadWhisper).not.toHaveBeenCalledWith(false, false, true);
    expect(current().listen).toBe('on-device');
    expect(current().onDeviceFailed).toBeUndefined();
    await openMenu(user);
    expect(note()).toBe('Bank Privacy Mode: your voice stays on this tablet');
  });

  it('the cloud mode never starts the check', async () => {
    const model = fakeModel('ready');
    provideOnDeviceListening(async () => model.client);
    withGpu(true);
    open({ listen: 'cloud' });
    await wait(300);
    expect(model.client.loadWhisper).not.toHaveBeenCalled();
    expect(current().onDeviceFailed).toBeUndefined();
  });
});
