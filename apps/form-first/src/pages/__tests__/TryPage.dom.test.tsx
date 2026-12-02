// @vitest-environment jsdom
// The screen drawn for real (jsdom, with React Testing Library), in normal motion, with a clock that
// moves in small steps so that the screen's own effects run: the cursor's move, the writing, the
// held-answer drain, the typing box's focus. Nothing is sent anywhere and no voice is used.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

// A transcript arrives when the test says so: the microphone itself is never opened.
const listening: Array<{ onTranscript: (text: string) => void; onEnd: () => void }> = [];
vi.mock('../../lib/voiceEngine', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/voiceEngine')>()),
  startVoiceCapture: (options: { onTranscript: (text: string) => void; onEnd: () => void }) => {
    listening.push(options);
    return { stop: () => options.onEnd() };
  },
}));

// Many small clock steps run here, and the whole suite runs beside other files: allow for a slow machine.
vi.setConfig({ testTimeout: 60_000 });

// React 19 only batches in `act` when told it is in a test.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  // Testing Library looks for Jest's fake clock to drain its own waits; Vitest's has the same shape.
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) })));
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
});

/** Time passes in small steps, each one let into React. */
const wait = async (ms: number) => {
  for (let spent = 0; spent < ms; spent += 50) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
  }
};

const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} silent localOnly understand={practiceReader} {...props} />);
const typingBox = () => screen.getByLabelText('Type your answer') as HTMLInputElement;
const caption = () => screen.getByTestId('assisa-caption').textContent ?? '';
const box = (id: string) => document.querySelector(`[data-field-id="${id}"]`)?.textContent ?? '';
const typist = () => userEvent.setup({ delay: null });

/** Type an answer and let Assisa read it and write it (about three seconds in normal motion). */
const answer = async (user: ReturnType<typeof typist>, said: string) => {
  await user.click(typingBox());
  await user.keyboard(said);
  await user.keyboard('{Enter}');
  await wait(4000);
};
const toBvn = async (user: ReturnType<typeof typist>) => {
  for (const said of ['5 june 1990', 'skip', 'skip', 'no', '12 Allen Avenue', '0803 123 4567', '0123456789']) await answer(user, said);
};

describe('an answer that arrives while Assisa is writing', () => {
  it('is held until she has finished, then goes to the question it was given for, not the open one', async () => {
    const user = typist();
    open();
    await wait(100);
    // The microphone is on for the date of birth question...
    await user.click(screen.getByLabelText('Talk to Assisa'));
    expect(listening).toHaveLength(1);
    // ...and the customer types the answer; Assisa starts writing it...
    await user.click(typingBox());
    await user.keyboard('5 june 1990');
    await user.keyboard('{Enter}');
    await wait(300);
    expect(caption()).toContain('Filling');
    // ...when a late spoken answer for that same question arrives.
    await act(async () => {
      listening[0].onTranscript('6 june 1990');
    });
    // Held: nothing of it is written while she writes.
    await wait(300);
    expect(caption()).toContain('Filling');
    expect(box('txnDate')).toBe('');
    // When she has finished, it is applied to the date of birth's own box; the open question is untouched.
    await wait(8000);
    expect(box('dateOfBirth')).toBe('06/06/1990');
    expect(box('txnDate')).toBe('');
    expect(caption()).toMatch(/carry on from Transaction date/i);
  });
});

describe('a BVN or NIN is typed masked, from a plain text box', () => {
  it('is a text input with masking, no autofill and no password type, and the give-to-staff button is there', async () => {
    const user = typist();
    open();
    await wait(100);
    // An ordinary question: an ordinary box, and none of the private actions.
    expect(typingBox().getAttribute('data-masked')).toBeNull();
    expect(typingBox().classList.contains('masked-input')).toBe(false);
    expect(screen.queryByTestId('give-to-staff')).toBeNull();
    await toBvn(user);
    const input = typingBox();
    expect(caption()).toMatch(/BVN/);
    expect(input.type).toBe('text');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('data-masked')).toBe('true');
    expect(input.classList.contains('masked-input')).toBe(true);
    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(document.querySelector('input[type="password"]')).toBeNull();
    const toStaff = screen.getByTestId('give-to-staff');
    expect(toStaff.textContent).toMatch(/give it to staff/i);
    // Typed, it goes on the form as dots with the last four digits.
    await user.click(input);
    await user.keyboard('22481905317');
    await user.keyboard('{Enter}');
    await wait(4000);
    expect(box('bvn')).toContain('5317');
    expect(box('bvn')).toContain('•');
    expect(document.body.textContent).not.toContain('22481905317');
  });

  it('can be left for staff with one tap, and the form goes on without it', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    await user.click(screen.getByTestId('give-to-staff'));
    await wait(500);
    expect(box('bvn')).toBe('');
    expect(caption()).not.toMatch(/BVN/);
    expect(screen.queryByTestId('give-to-staff')).toBeNull();
  });

  it('is masked at "carry on from BVN?" too, and 11 digits there go to the BVN box', async () => {
    const user = typist();
    open();
    await wait(100);
    await toBvn(user);
    // The customer taps another box and answers it: Assisa offers to carry on from the BVN.
    await user.click(screen.getByLabelText(/^Edit Phone number/));
    await wait(200);
    await answer(user, '0803 123 4568');
    expect(caption()).toMatch(/Shall we carry on from BVN\?/i);
    const input = typingBox();
    expect(input.getAttribute('data-masked')).toBe('true');
    expect(input.classList.contains('masked-input')).toBe(true);
    expect(input.type).toBe('text');
    await answer(user, '22481905317');
    expect(box('bvn')).toContain('5317');
    expect(box('bvn')).not.toContain('2248190');
    expect(box('phone')).toBe('08031234568');
    expect(document.body.textContent).not.toContain('22481905317');
  });
});

describe('the typing box keeps focus', () => {
  it('stays the focused box while Assisa reads and writes, with no click between answers', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(typingBox());
    for (const said of ['5 june 1990', 'skip']) {
      await user.keyboard(said);
      await user.keyboard('{Enter}');
      for (let spent = 0; spent < 4000; spent += 100) {
        await wait(100);
        expect(document.activeElement).toBe(typingBox());
        expect(typingBox().disabled).toBe(false);
      }
    }
    expect(box('dateOfBirth')).toBe('05/06/1990');
  });

  it('is not taken back when the customer chose to go elsewhere', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(typingBox());
    const details = screen.getByLabelText('Form details and Read it to me');
    await user.click(details);
    expect(document.activeElement).toBe(details);
    await wait(1500);
    expect(document.activeElement).toBe(details);
  });

  it('goes to the typing box when a box on the form is tapped to be answered', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText(/^Edit Home address/));
    await wait(100);
    expect(document.activeElement).toBe(typingBox());
    expect(caption()).toMatch(/home address/i);
  });
});
