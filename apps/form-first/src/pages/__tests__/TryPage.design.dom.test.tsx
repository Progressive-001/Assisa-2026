// @vitest-environment jsdom
// The /try demo's layout (the `topBar` prop): the host's bar above the form, her line under it with "Back to the
// start", the design's answer bar, and the settings sheet with only the rows on the design board. The branch kiosk
// and the landing film do not pass `topBar`, so they keep the screen as it was (the other test files here).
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
const HOST_BAR = <div data-testid="host-bar">Sandbox Bank</div>;
const open = (props: Partial<TryPageProps> = {}) =>
  render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} silent localOnly understand={practiceReader} topBar={HOST_BAR} {...props} />);
const typist = () => userEvent.setup({ delay: null });
const sheet = () => screen.getByRole('dialog', { name: 'Form settings' });

describe('the /try layout (topBar)', () => {
  it('puts the host bar above her line, with "Back to the start", and has no progress strip or fade', async () => {
    const { container } = open();
    await wait(100);
    expect(screen.getByTestId('host-bar')).toBeTruthy();
    expect(screen.getByTestId('assisa-caption').textContent).toMatch(/^Assisa pilot/);
    expect(screen.getByText('Back to the start')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(container.querySelector('.floating-fade-top, .floating-fade-bottom')).toBeNull();
  });

  it('leaves the screen as it was without topBar: the progress strip and the old caption', async () => {
    render(<TryPage formId="practice" initialForm={PRACTICE_WIRE} silent localOnly understand={practiceReader} />);
    await wait(100);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Back to the start')).toBeNull();
  });

  it('"Back to the start" goes where the screen exit goes, without leaving the page', async () => {
    const user = typist();
    const onExit = vi.fn();
    open({ onExit });
    await wait(100);
    await user.click(screen.getByText('Back to the start'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('the sheet has the design board’s rows and no "Assisa’s voice" or "Exit" row', async () => {
    const user = typist();
    open();
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const inside = within(sheet());
    for (const row of ['SETTINGS', 'Read it to me', 'Language', 'Appearance', 'Upload your own form', 'Use the bank’s form']) {
      expect(inside.getByText(row)).toBeTruthy();
    }
    expect(inside.getByTestId('privacy-note').textContent).toBe(
      'Your words are sent out only to be understood. We keep the form’s answers, never the conversation.',
    );
    expect(inside.queryByText(/Assisa’s voice|Assisa voice/)).toBeNull();
    expect(inside.queryByText(/^Exit$|Returning/)).toBeNull();
    expect(inside.queryByLabelText(/Exit to kiosk welcome/)).toBeNull();
    // The buttons: the header's X, the language row, the two Appearance buttons, the upload and the bank-form rows (the voice switch is a switch).
    expect(inside.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'Close settings',
      'Switch language to Nigerian Pidgin',
      'Dark',
      'Light',
      'Upload your own form',
      'Use the bank’s form',
    ]);
  });

  it('"Read it to me" is the one switch for her voice', async () => {
    const user = typist();
    const onVoiceOnChange = vi.fn();
    open({ voiceOn: true, onVoiceOnChange });
    await wait(100);
    await user.click(screen.getByLabelText('Settings'));
    const toggle = within(sheet()).getByRole('switch', { name: 'Read it to me' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    await user.click(toggle);
    expect(onVoiceOnChange).toHaveBeenCalledWith(false);
  });

  it('while the sheet is open the voice note is hidden; shut, it is one small note above the bar', async () => {
    const user = typist();
    open({ silent: false, voiceOn: false, onVoiceOnChange: () => undefined });
    await wait(100);
    expect(screen.getByTestId('voice-notice').textContent).toBe('Voice is off. Read the question at the top.');
    await user.click(screen.getByLabelText('Settings'));
    expect(screen.queryByTestId('voice-notice')).toBeNull();
    await user.click(screen.getByLabelText('Close settings'));
    expect(screen.getByTestId('voice-notice')).toBeTruthy();
  });

  it('the bar asks for a typed answer when her voice is off', async () => {
    open({ silent: false, voiceOn: false, onVoiceOnChange: () => undefined });
    await wait(100);
    expect(screen.getByTestId('listening-line').textContent).toMatch(/Type your answer…|microphone/i);
  });

  it('the answer bar is the design’s: 460px wide, a 48px mic and 44px buttons', async () => {
    open();
    await wait(100);
    const bar = screen.getByLabelText('Type your answer').closest('form') as HTMLFormElement;
    expect(bar.style.maxWidth).toBe('460px');
    expect(bar.style.padding).toBe('6px 8px');
    expect(bar.style.borderRadius).toBe('999px');
    expect(screen.getByTestId('mic-button').className).toContain('h-[48px]');
    expect(screen.getByLabelText('Settings').className).toContain('h-[44px]');
    expect(screen.getByLabelText('Send answer').className).toContain('h-[44px]');
  });
});
