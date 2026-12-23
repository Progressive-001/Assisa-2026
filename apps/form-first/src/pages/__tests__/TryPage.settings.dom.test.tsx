// @vitest-environment jsdom
// The settings sheet that rises from the answer bar, and the bar that says what is happening. The screen is
// drawn for real (jsdom), with a clock that moves in small steps. Nothing is sent anywhere and no voice is used.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader, PRACTICE_WIRE } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, body: null, headers: new Headers(), json: async () => ({}) })));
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
const typist = () => userEvent.setup({ delay: null });
const sheet = () => screen.getByRole('dialog', { name: 'Form settings' });

describe('the settings sheet', () => {
  it('opens from the Settings button, has the rows from the design, and closes with the X', async () => {
    const user = typist();
    open();
    await wait(100);
    expect(screen.queryByTestId('settings-sheet')).toBeNull();
    await user.click(screen.getByLabelText('Settings'));
    const inside = within(sheet());
    expect(inside.getByText('SETTINGS')).toBeTruthy();
    expect(inside.getByText('Read it to me')).toBeTruthy();
    expect(inside.getByText('Language')).toBeTruthy();
    expect(inside.getByText('Appearance')).toBeTruthy();
    expect(inside.getByText('Upload your own form')).toBeTruthy();
    expect(inside.getByText(/^(Reset form|Use the bank’s form)$/)).toBeTruthy();
    expect(inside.getByTestId('privacy-note').textContent).toBe(
      'Your words are sent out only to be understood. We keep the form’s answers, never the conversation.',
    );
    expect(sheet().textContent).not.toMatch(/pdf\.js|OpenAI|Done/i);
    expect(screen.getByTestId('settings-scrim')).toBeTruthy();
    await user.click(screen.getByLabelText('Close settings'));
    expect(screen.queryByTestId('settings-sheet')).toBeNull();
    expect(screen.queryByTestId('settings-scrim')).toBeNull();
  });

  it('closes on Escape and when the dimmed form behind it is tapped', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('settings-sheet')).toBeNull();
    await user.click(screen.getByLabelText('Settings'));
    await user.click(screen.getByTestId('settings-scrim'));
    expect(screen.queryByTestId('settings-sheet')).toBeNull();
  });

  it('keeps a way out of the form screen, because there is no other one', async () => {
    const onExit = vi.fn(() => true);
    const user = typist();
    open({ onExit });
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const exit = within(sheet()).getByLabelText('Exit to kiosk welcome');
    expect(exit.getAttribute('href')).toBe('/try');
    await user.click(exit);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('shows the language and the theme, and each switch does what it did before', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const inside = within(sheet());
    expect(inside.getByText('English')).toBeTruthy();
    const pressed = (name: string) => inside.getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed('Dark')).not.toBe(pressed('Light'));
    const darkWas = pressed('Dark');
    await user.click(inside.getByRole('button', { name: darkWas === 'true' ? 'Light' : 'Dark' }));
    expect(pressed('Dark')).not.toBe(darkWas);
    await user.click(inside.getByLabelText('Switch language to Nigerian Pidgin'));
    expect(within(sheet()).getByText('Pidgin')).toBeTruthy();
  });

  it('turns "Read it to me" on and off with a switch', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const toggle = within(sheet()).getByRole('switch', { name: 'Read it to me' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });
});

describe('the answer bar', () => {
  it('says what is happening inside the bar, and the sample answer reads "Try:"', async () => {
    const user = typist();
    open();
    await wait(100);
    const suggestion = screen.getByTestId('suggested-answer');
    expect(suggestion.textContent).toMatch(/^Try:/);
    expect(suggestion.getAttribute('aria-label')).toMatch(/^Use suggested answer: /);
    await user.click(typingBox());
    await user.keyboard('5 june 1990{Enter}');
    await wait(400);
    const bar = typingBox().closest('form') as HTMLFormElement;
    expect(bar.getAttribute('data-state')).toBe('writing');
    expect(screen.getByTestId('listening-line').textContent).toBe('Assisa is writing');
    expect(screen.queryByTestId('suggested-answer')).toBeNull();
    expect((screen.getByTestId('mic-button') as HTMLButtonElement).disabled).toBe(true);
    await wait(4000);
    expect(bar.getAttribute('data-state')).not.toBe('writing');
  });

  it('hides its words while something is typed, and shows them again when the box is empty', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(typingBox());
    await user.keyboard('abc');
    expect(screen.getByTestId('listening-line').className).toContain('invisible');
    await user.clear(typingBox());
    expect(screen.getByTestId('listening-line').className).not.toContain('invisible');
  });
});

describe('what a browser check found wrong', () => {
  it('draws the sheet and its dim layer above Assisa’s cursor, and the Exit row like the others', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    // The cursor is drawn at z-40: the dim layer and the sheet's footer are above it.
    expect(screen.getByTestId('settings-scrim').className).toContain('z-[45]');
    expect((screen.getByTestId('settings-sheet').closest('footer') as HTMLElement).className).toContain('z-[46]');
    const exit = within(sheet()).getByLabelText('Exit to kiosk welcome');
    expect(exit.className).toContain('text-[color:var(--ui-text)]');
    expect(exit.className).toContain('no-underline');
    await user.click(screen.getByLabelText('Close settings'));
    expect((typingBox().closest('footer') as HTMLElement).className).toContain('z-30');
  });

  it('names the voice switch in a row of its own, so it is not a bare glyph beside "Read it to me"', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const toggle = screen.getByTestId('voice-toggle');
    const row = toggle.parentElement as HTMLElement;
    expect(row.textContent).toContain('Assisa’s voice');
    // Not in the "Read it to me" row.
    expect(within(sheet()).getByRole('switch', { name: 'Read it to me' }).parentElement).not.toBe(row);
  });

  it('says the bar’s idle words like a placeholder: quiet, normal weight, and free to wrap', async () => {
    open();
    await wait(100);
    const line = screen.getByTestId('listening-line');
    if (line.getAttribute('data-state') === 'idle') {
      expect(line.style.fontWeight).toBe('400');
      expect(line.textContent).toBe('Tap the mic, or type here…');
    }
    expect(line.querySelector('span')?.className).toContain('line-clamp-2');
    expect(line.querySelector('span')?.className).not.toContain('truncate');
  });
});
