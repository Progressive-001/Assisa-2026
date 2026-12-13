// @vitest-environment jsdom
// Batch C1, drawn for real (jsdom): a BVN or NIN never appears in the page, however it is typed, pasted,
// selected, left or typed ahead; Assisa's voice can be turned off; the notices are calm; a spoken answer
// is held, not dropped; no suggestion line without a suggestion; and with no props it is the screen it was.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import type { ConfirmedForm } from '../../types/form';
import { TryPage, type TryPageProps } from '../TryPage';

const listening: Array<{ onTranscript: (text: string) => void; onEnd: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: { onTranscript: (text: string) => void; onEnd: () => void }) => {
    listening.push(options);
    return { stop: () => options.onEnd() };
  },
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
const caption = () => screen.getByTestId('assisa-caption').textContent ?? '';
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? '';
const typist = () => userEvent.setup({ delay: null });
const tts = () => fetchMock.mock.calls.filter(([url]) => url === '/api/tts');

const answer = async (user: ReturnType<typeof typist>, said: string) => {
  await user.click(typingBox());
  await user.keyboard(said);
  await user.keyboard('{Enter}');
  await wait(4000);
};
const toBvn = async (user: ReturnType<typeof typist>) => {
  for (const said of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await answer(user, said);
};

const BVN = '22481905317';
/** No run of six of the BVN's digits is anywhere on the page: not in any text, any input's value or
 *  attribute, nor the markup. (The last four are shown on purpose, so only longer runs count.) */
const expectNoBvn = (where: string, bvn = BVN) => {
  const everywhere = [
    document.body.textContent ?? '',
    document.body.innerHTML,
    ...Array.from(document.querySelectorAll('input, textarea')).flatMap((el) => [(el as HTMLInputElement).value, el.getAttribute('value') ?? '']),
  ].join(' | ');
  for (let i = 0; i + 6 <= bvn.length; i++) expect(everywhere.includes(bvn.slice(i, i + 6)), `${where}: ${bvn.slice(i, i + 6)}`).toBe(false);
};
const count = () => screen.getByTestId('masked-count').textContent;

describe('a BVN is never in the page, however it is given', () => {
  it('typing, select-all and typing again, a partial selection, a caret in the middle', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);

    await user.keyboard('1111');
    expect(count()).toBe('4 of 11 digits entered');
    expectNoBvn('typing', '1111');
    // Select all, then type: it replaces, it does not append.
    input.setSelectionRange(0, input.value.length);
    await user.keyboard(BVN);
    expect(input.value).toBe('•'.repeat(11));
    expect(count()).toBe('11 of 11 digits entered');
    expectNoBvn('select-all and retype');
    await user.keyboard('{Enter}');
    await wait(4000);
    expect(box('bvn')).toContain('5317');
    expect(box('bvn')).not.toContain('1111');
    expectNoBvn('after sending');
  });

  it('a digit typed at the start goes at the start, and a partial selection is removed as selected', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.keyboard('2248190531');
    input.setSelectionRange(0, 0);
    await user.keyboard('9');
    expect(count()).toBe('11 of 11 digits entered');
    await user.keyboard('{Enter}');
    await wait(4000);
    // Spliced in at the start: it ends 0531 (appending would have ended 5319).
    expect(box('bvn')).toContain('0531');
    expectNoBvn('splice at the start', '22481905310');
  });

  it('a selection of the first digits is deleted by Backspace, not the last digit', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.keyboard('22481905318');
    input.setSelectionRange(0, 4);
    await user.keyboard('{Backspace}');
    expect(count()).toBe('7 of 11 digits entered');
    expect(input.value).toBe('•'.repeat(7));
    await user.keyboard('4567');
    await user.keyboard('{Enter}');
    await wait(4000);
    // 1905318, the caret at the start, then 4567 in front: it ends 5318 (taking only the last digit
    // off would have left 2248190 and ended 4567).
    expect(box('bvn').slice(-4)).toBe('5318');
  });

  it('a caret in the middle removes the digit before it', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.keyboard('2248190531');
    input.setSelectionRange(3, 3);
    await user.keyboard('{Backspace}');
    expect(count()).toBe('9 of 11 digits entered');
    await user.keyboard('77');
    await user.keyboard('{Enter}');
    await wait(4000);
    // The 4 before the caret is gone and 77 goes in at the caret: 22778190531. Taking the last digit
    // off and appending would have ended 3077.
    expect(box('bvn').slice(-4)).toBe('0531');
  });

  it('a paste goes to the digits and is never shown', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.paste('2248 1905 317');
    expect(input.value).toBe('•'.repeat(11));
    expectNoBvn('paste');
    await user.keyboard('{Enter}');
    await wait(4000);
    expect(box('bvn')).toContain('5317');
    expectNoBvn('paste, sent');
  });

  it('tapping another box after typing it shows nothing, in the same breath', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.keyboard(BVN);
    // The page is watched for every change while another box is tapped.
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(document.body.innerHTML + Array.from(document.querySelectorAll('input')).map((i) => i.value).join('|')));
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    await user.click(screen.getByLabelText(/^Edit Phone number/));
    await wait(200);
    watch.disconnect();
    for (const html of seen) for (let i = 0; i + 6 <= BVN.length; i++) expect(html.includes(BVN.slice(i, i + 6))).toBe(false);
    expect(typingBox().value).toBe('');
    expect(typingBox().getAttribute('data-masked')).toBeNull();
    expectNoBvn('another box tapped');
    // And a tick tap leaves a BVN box masked when it is still the open one.
  });

  it('typed ahead while Assisa writes the answer before it, it is dots from the first digit', async () => {
    const user = typist();
    open();
    await wait(100);
    for (const said of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567']) await answer(user, said);
    // The account number question: send it, and at once start typing the BVN.
    await user.click(typingBox());
    await user.keyboard('0123456789');
    await user.keyboard('{Enter}');
    await wait(300);
    expect(caption()).toMatch(/Filling|Entering/);
    const input = typingBox();
    expect(input.getAttribute('data-masked')).toBe('true');
    await user.click(input);
    await user.keyboard('22481');
    expect(input.value).toBe('•'.repeat(5));
    expectNoBvn('typed ahead', '2248190');
    await user.keyboard('905317');
    expectNoBvn('typed ahead, all', BVN);
    await user.keyboard('{Enter}');
    await wait(9000);
    expect(box('bvn')).toContain('5317');
    expectNoBvn('typed ahead, sent');
  });

  it('text typed in a plain box is cleared when the next box turns out to be the BVN', async () => {
    const user = typist();
    // A short form: the date of birth, then the BVN.
    const short = { ...PRACTICE_WIRE, steps: [PRACTICE_WIRE.steps[0], PRACTICE_WIRE.steps[7]] };
    open({ initialForm: short });
    await wait(100);
    await user.click(screen.getByLabelText('Talk to Assisa'));
    await user.click(typingBox());
    await user.keyboard('22481');
    expect(typingBox().value).toBe('22481');
    // The date is said (the microphone), and the BVN is next.
    await act(async () => {
      listening[0].onTranscript('5 june 1990');
    });
    await wait(300);
    expect(typingBox().getAttribute('data-masked')).toBe('true');
    expect(typingBox().value).toBe('');
    await wait(5000);
    expect(typingBox().value).toBe('');
    expectNoBvn('plain box, then the BVN', '2248190');
  });

  it('at "carry on from BVN?" it is masked from the first digit, and never shown', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    await user.click(screen.getByLabelText(/^Edit Phone number/));
    await wait(200);
    await answer(user, '0803 123 4568');
    expect(caption()).toMatch(/Shall we carry on from BVN\?/i);
    const input = typingBox();
    expect(input.getAttribute('data-masked')).toBe('true');
    await user.click(input);
    await user.keyboard('2248');
    expect(input.value).toBe('••••');
    expectNoBvn('carry on', '2248190');
    await user.keyboard('1905317');
    await user.keyboard('{Enter}');
    await wait(4000);
    expect(box('bvn')).toContain('5317');
    expectNoBvn('carry on, sent');
  });

  it('a keyboard that composes the digits (Android) counts only the final digits', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    await user.keyboard('55');
    // The keyboard composes "2", "22", "224": each step is the whole text so far, none can be stopped.
    fireEvent.compositionStart(input);
    for (const text of ['2', '22', '224']) {
      fireEvent(input, new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: text, isComposing: true, bubbles: true }));
      fireEvent.change(input, { target: { value: '••' + text } });
    }
    fireEvent.compositionEnd(input, { data: '224' });
    // Five digits, not "5" + "2" + "22" + "224" more: 55 and 224.
    expect(count()).toBe('5 of 11 digits entered');
    expect(input.value).toBe('•'.repeat(5));
    expectNoBvn('composition', '55224');
    // An ordinary key goes on after it.
    await user.keyboard('8');
    expect(count()).toBe('6 of 11 digits entered');
    await user.keyboard('1905317');
    await user.keyboard('{Enter}');
    await wait(4000);
    // 55 224 8 1905 -> 11 digits: 5522481905 and one more: it ends in the typed digits, once each.
    expect(box('bvn').slice(-4)).toBe('9053');
  });

  it('during a composition the digits are never in the box, its attribute or the markup, at any step', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    const input = typingBox();
    await user.click(input);
    fireEvent.compositionStart(input);
    const steps = ['2', '22', '224', '2248', '22481', '224819', '2248190', '22481905'];
    for (const text of steps) {
      fireEvent(input, new InputEvent('beforeinput', { inputType: 'insertCompositionText', data: text, isComposing: true, bubbles: true }));
      fireEvent.compositionUpdate(input, { data: text });
      expectNoBvn(`update ${text}`, '22481905');
      fireEvent.change(input, { target: { value: text } });
      expectNoBvn(`change ${text}`, '22481905');
      expect(/\d/.test(input.value), `value at ${text}`).toBe(false);
      expect(/\d/.test(input.getAttribute('value') ?? ''), `attribute at ${text}`).toBe(false);
    }
    fireEvent.compositionEnd(input, { data: '22481905' });
    expect(count()).toBe('8 of 11 digits entered');
    expect(input.value).toBe('•'.repeat(8));
    expectNoBvn('after the composition', '22481905');
  });
});

describe('Assisa’s voice can be turned off', () => {
  const noVoice = () => {
    expect(tts()).toHaveLength(0);
    expect(speechCalls).toHaveLength(0);
  };

  it('off by the kiosk’s setting: no voice service is asked and the browser’s voice is never touched', async () => {
    const user = typist();
    open({ silent: false, voiceOn: false });
    await wait(300);
    noVoice();
    await answer(user, '5 june 1990');
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('voice-toggle').getAttribute('aria-label')).toBe('Turn Assisa’s voice on');
    expect(screen.getByTestId('voice-notice').textContent).toBe('Voice is off right now. Read along on the form.');
    await wait(300);
    // Still on the screen: captions only.
    expect(caption()).toMatch(/transaction date/i);
    noVoice();
  });

  it('with no prop it is the screen’s own choice: tooltip, off, nothing asked, listening goes on', async () => {
    const user = typist();
    const changed = vi.fn();
    open({ silent: false, onVoiceOnChange: changed });
    await wait(300);
    expect(tts().length).toBeGreaterThan(0);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    const toggle = screen.getByTestId('voice-toggle');
    expect(toggle.getAttribute('title')).toBe('Turn Assisa’s voice off');
    await user.click(toggle);
    expect(changed).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('voice-toggle').getAttribute('title')).toBe('Turn Assisa’s voice on');
    fetchMock.mockClear();
    speechCalls.length = 0;
    await user.click(screen.getByText('Done'));
    await answer(user, '5 june 1990');
    await answer(user, 'skip');
    noVoice();
    // She still listens.
    await user.click(screen.getByLabelText('Talk to Assisa'));
    expect(listening).toHaveLength(1);
    noVoice();
  });
});

describe('"Read it to me" while the voice is off', () => {
  it('turns the voice on and the question is spoken once, not twice', async () => {
    const user = typist();
    const Muted = () => {
      const [on, setOn] = React.useState(false);
      return <TryPage formId="practice" initialForm={PRACTICE_WIRE} localOnly understand={practiceReader} voiceOn={on} onVoiceOnChange={setOn} />;
    };
    render(<Muted />);
    await wait(300);
    expect(tts()).toHaveLength(0);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    await user.click(screen.getByLabelText('Read it to me'));
    await wait(500);
    expect(tts()).toHaveLength(1);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('voice-toggle').getAttribute('title')).toBe('Turn Assisa’s voice off');
  });
});

describe('the notices are calm', () => {
  it('a voice service that does not answer is one grey line, not an alarm, and the reason goes to the console', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    open({ silent: false });
    await wait(500);
    const notice = screen.getByTestId('voice-notice');
    expect(notice.textContent).toBe('Voice is off right now. Read along on the form.');
    expect(document.body.textContent).not.toMatch(/OpenAI voice unavailable|practice mode/i);
    expect(screen.getByTestId('listening-line').textContent).not.toMatch(/unavailable|practice mode|OpenAI/i);
    // She is silent, so the screen does not say that she is speaking.
    expect(screen.getByTestId('listening-line').textContent).not.toMatch(/speaking/i);
    expect(info.mock.calls.some((call) => /voice unavailable/i.test(String(call[0])))).toBe(true);
    // Pidgin says it in Pidgin.
    await userEvent.setup({ delay: null }).click(screen.getByLabelText('Form details and Read it to me'));
    await userEvent.setup({ delay: null }).click(screen.getByLabelText(/Switch language to Nigerian Pidgin/));
    await wait(500);
    expect(screen.getByTestId('voice-notice').textContent).toBe('Voice no dey now. Read am for the form.');
  });

  it('the menu says "Bank Privacy Mode" only in privacy mode; otherwise where the voice goes', async () => {
    const user = typist();
    const { unmount } = open();
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('privacy-note').textContent).toBe('Your voice is sent to OpenAI to be understood. Only the form’s answers are kept, never the conversation.');
    expect(document.body.textContent).not.toContain('Bank Privacy Mode');
    unmount();
    open({ privacyMode: true });
    await wait(100);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('privacy-note').textContent).toBe('Bank Privacy Mode');
  });
});

describe('a spoken answer that arrives while another is being understood', () => {
  it('is held, in order, for the question it came for, not dropped', async () => {
    const user = typist();
    // Understanding is slow: the hosted service does not answer until the test says so.
    let release: (() => void) | undefined;
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/understand') await new Promise<void>((resolve) => { release = resolve; });
      return { ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) };
    });
    open({ localOnly: false });
    await wait(100);
    await user.click(screen.getByLabelText('Talk to Assisa'));
    expect(listening).toHaveLength(1);
    // A typed answer the reader cannot read is sent to the service, and waits there.
    await user.click(typingBox());
    await user.keyboard('blah blah');
    await user.keyboard('{Enter}');
    await wait(100);
    expect(release).toBeDefined();
    expect(screen.getByTestId('listening-line').textContent).toMatch(/Understanding/);
    // The spoken answer comes in meanwhile.
    await act(async () => {
      listening[0].onTranscript('5 june 1990');
    });
    await wait(300);
    expect(box('dateOfBirth')).toBe('');
    release?.();
    await wait(6000);
    expect(box('dateOfBirth')).toBe('05/06/1990');
  });
});

describe('a spoken answer belongs to the question on the screen when it comes', () => {
  it('mic on at the first question, the first typed, then spoken: it goes to the second, not the first', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Talk to Assisa'));
    expect(listening).toHaveLength(1);
    await answer(user, '5 june 1990');
    expect(box('dateOfBirth')).toBe('05/06/1990');
    await act(async () => {
      listening[0].onTranscript('8 june 1990');
    });
    await wait(4000);
    // The first box is not written over: the spoken date is for the second question.
    expect(box('dateOfBirth')).toBe('05/06/1990');
    expect(box('txnDate')).toBe('08/06/1990');
  });
});

describe('a refused recording still counts as given by voice', () => {
  const finish = async (user: ReturnType<typeof typist>) => {
    await toBvn(user);
    await user.click(screen.getByTestId('give-to-staff'));
    await wait(500);
    await answer(user, 'I am a woman');
    await answer(user, 'SMS and card please');
    await user.click(screen.getByTestId('readback-yes-btn'));
    await wait(300);
  };

  it('a spoken PIN is refused, and the rest typed is "both"', async () => {
    const done = vi.fn<(r: ConfirmedForm) => void>();
    const user = typist();
    open({ onConfirmed: done });
    await wait(100);
    await user.click(screen.getByLabelText('Talk to Assisa'));
    await act(async () => {
      listening[0].onTranscript('my pin na 4821');
    });
    await wait(300);
    expect(box('dateOfBirth')).toBe('');
    await answer(user, '5 june 1990');
    await finish(user);
    expect(done).toHaveBeenCalledTimes(1);
    expect(done.mock.calls[0][0].how).toBe('both');
  });

  it('starting over forgets it: the next form is "text"', async () => {
    const done = vi.fn<(r: ConfirmedForm) => void>();
    const user = typist();
    open({ onConfirmed: done });
    await wait(100);
    await user.click(screen.getByLabelText('Talk to Assisa'));
    await act(async () => {
      listening[0].onTranscript('5 june 1990');
    });
    await wait(300);
    await user.click(screen.getByLabelText('Form details and Read it to me'));
    await user.click(screen.getByLabelText(/Start over|Return to bank form/));
    await wait(500);
    await answer(user, '5 june 1990');
    await finish(user);
    expect(done).toHaveBeenCalledTimes(1);
    expect(done.mock.calls[0][0].how).toBe('text');
  });
});

describe('a question with no suggestion has no suggestion line', () => {
  it('the one-tap line is not drawn when the step offers nothing, and is when it does', async () => {
    const user = typist();
    open();
    await wait(100);
    expect(screen.queryByTestId('suggested-answer')).not.toBeNull();
    cleanup();
    const bare = { ...PRACTICE_WIRE, steps: PRACTICE_WIRE.steps.map((s) => ({ ...s, suggestionEn: '', suggestionPidgin: '' })) };
    render(<TryPage formId="practice" initialForm={bare} silent localOnly understand={practiceReader} />);
    await wait(100);
    expect(screen.queryByTestId('suggested-answer')).toBeNull();
    await answer(user, '5 june 1990');
    expect(screen.queryByTestId('suggested-answer')).toBeNull();
    // Tapping a box to answer it offers none either.
    await user.click(screen.getByLabelText(/^Edit Home address/));
    await wait(200);
    expect(screen.queryByTestId('suggested-answer')).toBeNull();
  });
});

describe('how the answers were given is reported', () => {
  const allTheWay = async (user: ReturnType<typeof typist>, spoken: boolean) => {
    await toBvn(user);
    await user.click(screen.getByTestId('give-to-staff'));
    await wait(500);
    if (spoken) {
      await user.click(screen.getByLabelText('Talk to Assisa'));
      await act(async () => {
        listening[0].onTranscript('I am a woman');
      });
      await wait(4000);
    } else {
      await answer(user, 'I am a woman');
    }
    await answer(user, 'SMS and card please');
    await user.click(screen.getByTestId('readback-yes-btn'));
    await wait(300);
  };

  it('typed answers are "text"; a spoken one with typed ones is "both"', async () => {
    const typed = vi.fn<(r: ConfirmedForm) => void>();
    const user = typist();
    const first = open({ onConfirmed: typed });
    await wait(100);
    await allTheWay(user, false);
    expect(typed).toHaveBeenCalledTimes(1);
    expect(typed.mock.calls[0][0].how).toBe('text');
    first.unmount();

    const mixed = vi.fn<(r: ConfirmedForm) => void>();
    open({ onConfirmed: mixed });
    await wait(100);
    await allTheWay(user, true);
    expect(mixed).toHaveBeenCalledTimes(1);
    expect(mixed.mock.calls[0][0].how).toBe('both');
  });
});

describe('with no props it is the screen it always was', () => {
  it('opens the drawn bank form, asks its first question aloud, offers its suggestion, and masks nothing', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    render(<TryPage />);
    await wait(300);
    expect(screen.getByLabelText('Assisa guided bank form')).toBeTruthy();
    expect(caption().length).toBeGreaterThan(5);
    expect(screen.getByTestId('suggested-answer')).toBeTruthy();
    expect(typingBox().getAttribute('data-masked')).toBeNull();
    expect(screen.queryByTestId('give-to-staff')).toBeNull();
    // Its question is spoken in the cloud voice (the practice build answers 503, so one calm line shows).
    expect(tts().length).toBeGreaterThan(0);
    // The voice switch is there, on, and the menu is the same menu.
    await userEvent.setup({ delay: null }).click(screen.getByLabelText('Form details and Read it to me'));
    expect(screen.getByTestId('voice-toggle').getAttribute('title')).toBe('Turn Assisa’s voice off');
    expect(screen.getByLabelText('Read it to me')).toBeTruthy();
    expect(screen.getByLabelText(/Switch language to/)).toBeTruthy();
  });
});
