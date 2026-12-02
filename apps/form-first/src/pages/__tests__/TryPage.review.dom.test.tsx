// @vitest-environment jsdom
// Batch C2, drawn for real (jsdom): at "Is this correct?" one page is read at a readable size, the page
// controls move between pages, the whole form can be shown small, and the landing film is left as it was.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

const listening: Array<{ onTranscript: (text: string) => void; onEnd: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: { onTranscript: (text: string) => void; onEnd: () => void }) => {
    listening.push(options);
    return { stop: () => options.onEnd() };
  },
}));

// Uploading a PDF reads it with pdf.js; here the upload simply gives the practice form.
vi.mock('../../lib/pdfFormLoader', async () => ({
  loadUploadedPdfForm: async () => (await import('../../lib/__tests__/practiceForm')).PRACTICE_WIRE,
}));

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fetchMock = vi.fn();
const speechCalls: string[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) }));
  vi.stubGlobal('fetch', fetchMock);
  speechCalls.length = 0;
  // The browser's own voice: every call to it is noted.
  vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text; } });
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      getVoices: () => {
        speechCalls.push('getVoices');
        return [];
      },
      cancel: () => speechCalls.push('cancel'),
      speak: () => speechCalls.push('speak'),
    },
  });
  listening.length = 0;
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

const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} silent localOnly understand={practiceReader} {...props} />);
const typingBox = () => screen.getByLabelText(/^(?:Type your answer|(?:BVN|NIN), 11 digits)$/) as HTMLInputElement;
const typist = () => userEvent.setup({ delay: null });

const answer = async (user: ReturnType<typeof typist>, said: string) => {
  await user.click(typingBox());
  await user.keyboard(said);
  await user.keyboard('{Enter}');
  await wait(4000);
};
const toBvn = async (user: ReturnType<typeof typist>) => {
  for (const said of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await answer(user, said);
};


const TWO_PAGES = {
  ...PRACTICE_WIRE,
  pageCount: 2,
  fields: PRACTICE_WIRE.fields.map((f) => ({ ...f, page: f.id.startsWith('services') ? 1 : 0 })),
};
const pagesDrawn = () => Array.from(document.querySelectorAll('[data-form-page]')).map((el) => el.getAttribute('data-form-page'));
const mode = () => screen.getByTestId('form-stage').getAttribute('data-stage-mode');
const place = () => screen.getByTestId('review-place').textContent;

const toReadback = async (user: ReturnType<typeof typist>, props: Partial<TryPageProps> = {}) => {
  open({ initialForm: TWO_PAGES, ...props });
  await wait(100);
  await toBvn(user);
  await user.click(screen.getByTestId('give-to-staff'));
  await wait(500);
  await answer(user, 'I am a woman');
  await answer(user, 'SMS and card please');
  expect(screen.getByTestId('readback-yes-btn')).toBeTruthy();
};

describe('reading the form back', () => {
  it('shows page 1 alone at a readable size, and the controls turn the page', async () => {
    const user = typist();
    await toReadback(user);
    expect(mode()).toBe('scrollable');
    expect(pagesDrawn()).toEqual(['1']);
    expect(place()).toBe('Page 1 of 2');
    // 1024 px wide: the page is drawn 900 px wide (595 -> about 1.51 times), not the small thumbnail.
    expect(Number(screen.getByTestId('form-stage').getAttribute('data-stage-scale'))).toBeCloseTo(900 / 595, 2);

    const previous = screen.getByLabelText('Previous page') as HTMLButtonElement;
    const next = screen.getByLabelText('Next page') as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    expect(previous.title).toBe('Previous page');
    expect(next.title).toBe('Next page');
    await user.click(next);
    expect(place()).toBe('Page 2 of 2');
    expect(pagesDrawn()).toEqual(['2']);
    expect(document.querySelector('[data-field-id="services:SMS"]')).not.toBeNull();
    expect(document.querySelector('[data-field-id="dateOfBirth"]')).toBeNull();
    expect((screen.getByLabelText('Next page') as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByLabelText('Previous page'));
    expect(place()).toBe('Page 1 of 2');
    expect(pagesDrawn()).toEqual(['1']);
  });

  it('keeps Yes, Change and Read it to me where they were', async () => {
    const user = typist();
    await toReadback(user);
    expect(screen.getByTestId('readback-yes-btn')).toBeTruthy();
    expect(screen.getByTestId('readback-change-btn')).toBeTruthy();
    expect(screen.getByLabelText('Read it to me')).toBeTruthy();
    await user.click(screen.getByLabelText('Next page'));
    expect(screen.getByTestId('readback-yes-btn')).toBeTruthy();
  });

  it('"Whole form" shows both pages small, and back again', async () => {
    const user = typist();
    await toReadback(user);
    const toggle = screen.getByLabelText('Whole form');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    await user.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(pagesDrawn()).toEqual(['1', '2']);
    expect(screen.queryByLabelText('Next page')).toBeNull();
    await user.click(toggle);
    expect(pagesDrawn()).toEqual(['1']);
    expect(place()).toBe('Page 1 of 2');
  });

  it('with reduced motion the page is still read one at a time, and nothing is animated', async () => {
    window.matchMedia = ((query: string) => ({
      matches: /reduced-motion/.test(query), media: query, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    const user = typist();
    await toReadback(user);
    expect(mode()).toBe('scrollable');
    await user.click(screen.getByLabelText('Next page'));
    expect(place()).toBe('Page 2 of 2');
  });

  it('the landing film (embedded) keeps the whole form and has no page controls', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} });
    const user = typist();
    await toReadback(user, { embedded: true });
    expect(pagesDrawn()).toEqual(['1', '2']);
    expect(screen.queryByTestId('review-pager')).toBeNull();
  });

  it('a one-page form has no page controls, and is read at the readable size', async () => {
    const user = typist();
    await toReadback(user, { initialForm: PRACTICE_WIRE });
    expect(screen.queryByTestId('review-pager')).toBeNull();
    expect(mode()).toBe('scrollable');
  });
});

describe('the read-back keeps its place', () => {
  const ADDRESS_ON_PAGE_2 = { ...TWO_PAGES, fields: TWO_PAGES.fields.map((f) => ({ ...f, page: f.id === 'address' ? 1 : f.page })) };

  it('opens on page 1, with the whole-form view off', async () => {
    const user = typist();
    await toReadback(user, { initialForm: ADDRESS_ON_PAGE_2 });
    expect(place()).toBe('Page 1 of 2');
    expect(screen.getByLabelText('Whole form').getAttribute('aria-pressed')).toBe('false');
  });

  it('after a Change, comes back on the page of the box that was changed', async () => {
    const user = typist();
    await toReadback(user, { initialForm: ADDRESS_ON_PAGE_2 });
    await user.click(screen.getByLabelText('Next page'));
    expect(place()).toBe('Page 2 of 2');
    await user.click(screen.getByTestId('readback-change-btn'));
    await user.click(screen.getByLabelText(/^Edit Home address/));
    await wait(500);
    await answer(user, '14 Broad Street');
    expect(screen.getByTestId('readback-yes-btn')).toBeTruthy();
    expect(place()).toBe('Page 2 of 2');
    expect(pagesDrawn()).toEqual(['2']);
  });

  it('in the tab order, the page controls and Yes/Change come before the boxes', async () => {
    const user = typist();
    await toReadback(user);
    const pager = screen.getByTestId('review-pager');
    const yes = screen.getByTestId('readback-yes-btn');
    const change = screen.getByTestId('readback-change-btn');
    const box = document.querySelector('[data-field-id] button') as HTMLElement;
    expect(box).toBeTruthy();
    const follows = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(pager, yes)).toBe(true);
    expect(follows(yes, change)).toBe(true);
    expect(follows(change, box)).toBe(true);
  });

  it('the controls speak Pidgin when the customer uses it', async () => {
    const user = typist();
    await toReadback(user, { initialLanguage: 'pcm' });
    expect(place()).toBe('Page 1 for 2');
    expect(screen.getByLabelText('Next page')).toBeTruthy();
    expect(screen.getByLabelText('Page wey dey back')).toBeTruthy();
    expect(screen.getByLabelText('Di whole form')).toBeTruthy();
  });
});

describe('a form started is told once, at its first answer', () => {
  it('nothing before an answer is written; one call after; none more as it goes on', async () => {
    const started = vi.fn();
    const user = typist();
    open({ onFormStarted: started });
    await wait(100);
    expect(started).not.toHaveBeenCalled();
    // A skipped box writes nothing: it is not an answer.
    await answer(user, 'skip');
    expect(started).not.toHaveBeenCalled();
    await answer(user, '5 june 1990');
    expect(started).toHaveBeenCalledTimes(1);
    await answer(user, '6 june 1990');
    await wait(500);
    expect(started).toHaveBeenCalledTimes(1);
  });

  it('"New Form" after a finished form is a new form: it is told again at its first answer', async () => {
    const started = vi.fn();
    const user = typist();
    await toReadback(user, { initialForm: PRACTICE_WIRE, onFormStarted: started, onConfirmed: () => undefined });
    expect(started).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('readback-yes-btn'));
    await wait(500);
    await user.click(screen.getByLabelText('Fill another form'));
    await wait(200);
    expect(started).toHaveBeenCalledTimes(1);
    await answer(user, '5 june 1990');
    expect(started).toHaveBeenCalledTimes(2);
  });

  it('with no demo left to give, the button after a finished form says Done and leaves', async () => {
    const onExit = vi.fn();
    const user = typist();
    await toReadback(user, { initialForm: PRACTICE_WIRE, onConfirmed: () => undefined, canFillAnother: false, onExit });
    await user.click(screen.getByTestId('readback-yes-btn'));
    await wait(500);
    expect(screen.queryByLabelText('Fill another form')).toBeNull();
    await user.click(screen.getByLabelText('Done', { selector: 'button' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});

describe('the details menu after a finished form', () => {
  // The details menu is opened first and left open (it stays while the answers go in), so it is still
  // there when the form is confirmed.
  const finish = async (user: ReturnType<typeof typist>, props: Partial<TryPageProps>) => {
    open({ initialForm: TWO_PAGES, onConfirmed: () => undefined, ...props });
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    await toBvn(user);
    await user.click(screen.getByTestId('give-to-staff'));
    await wait(500);
    await answer(user, 'I am a woman');
    await answer(user, 'SMS and card please');
    await user.click(screen.getByTestId('readback-yes-btn'));
    await wait(500);
  };
  const openDetails = async () => {
    expect(screen.getByRole('dialog', { name: /Form options/ })).toBeTruthy();
  };

  it('"Reset form" starts another form when one is left, and counts it again', async () => {
    const started = vi.fn();
    const onNewForm = vi.fn();
    const user = typist();
    await finish(user, { onFormStarted: started, onNewForm });
    await openDetails();
    await user.click(screen.getByLabelText(/Start over|Return to bank form/));
    await wait(200);
    expect(onNewForm).toHaveBeenCalledTimes(1);
    await answer(user, '5 june 1990');
    expect(started).toHaveBeenCalledTimes(2);
  });

  it('"Reset form" with no demo left does not start another form: it is Done', async () => {
    const onNewForm = vi.fn();
    const onExit = vi.fn();
    const user = typist();
    await finish(user, { canFillAnother: false, onNewForm, onExit });
    await openDetails();
    await user.click(screen.getByLabelText(/Start over|Return to bank form/));
    await wait(200);
    expect(onNewForm).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('"Upload PDF" after a finished form clears the ending and counts the new form at its first answer', async () => {
    const started = vi.fn();
    const onNewForm = vi.fn();
    const user = typist();
    await finish(user, { onFormStarted: started, onNewForm });
    expect(started).toHaveBeenCalledTimes(1);
    await openDetails();
    const input = screen.getByLabelText('Upload PDF form', { selector: 'input' }) as HTMLInputElement;
    await user.upload(input, new File(['%PDF-1.4'], 'form.pdf', { type: 'application/pdf' }));
    await wait(300);
    expect(onNewForm).toHaveBeenCalledTimes(1);
    await answer(user, '5 june 1990');
    expect(started).toHaveBeenCalledTimes(2);
  });
});
