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

describe('the page and the strip of pages (topBar)', () => {
  const screenSize = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
  };
  const bank = (props: Partial<TryPageProps> = {}) => render(<TryPage silent localOnly topBar={HOST_BAR} {...props} />);
  afterEach(() => screenSize(1024, 768));

  it('draws one page, 820 wide, in the design’s fit', async () => {
    screenSize(1712, 1000);
    bank();
    await wait(100);
    expect(document.querySelector('[data-stage-mode="fit"]')).not.toBeNull();
    const sheets = screen.getAllByTestId('form-sheet');
    expect(sheets).toHaveLength(1);
    expect(sheets[0].getAttribute('data-form-sheet')).toBe('1');
    // Only page 1 is drawn, at the width of the design's paper.
    expect(document.querySelectorAll('[data-form-page]')).toHaveLength(1);
    const width = parseFloat(sheets[0].style.width);
    const scale = /scale\(([\d.]+)\)/.exec(sheets[0].style.transform)?.[1];
    expect(scale).toBeTruthy();
    expect(width * Number(scale)).toBeCloseTo(820, 0);
  });

  it('a form of more than one page has a strip: page 1 is now and marked, page 2 is next, and a tap moves to it', async () => {
    screenSize(1712, 1000);
    const user = typist();
    bank();
    await wait(100);
    const strip = screen.getByTestId('page-strip');
    expect(strip.getAttribute('data-strip')).toBe('side');
    expect(within(strip).getByText('Page 1')).toBeTruthy();
    expect(within(strip).getByText('Now')).toBeTruthy();
    expect(within(strip).getByText('Page 2')).toBeTruthy();
    expect(within(strip).getByText('Next')).toBeTruthy();
    expect(strip.querySelector('[aria-current="step"]')?.getAttribute('data-page-tab')).toBe('1');
    await user.click(screen.getByLabelText('Show page 2'));
    expect(strip.querySelector('[aria-current="step"]')?.getAttribute('data-page-tab')).toBe('2');
    expect(screen.getAllByTestId('form-sheet').map((e) => e.getAttribute('data-form-sheet'))).toContain('2');
    // She is still on page 1: it still says Now there.
    expect(within(strip).getByText('Now')).toBeTruthy();
  });

  it('a lime light travels round the page, and comes in softly under her line: never cut in a straight line', async () => {
    screenSize(1712, 1000);
    bank();
    await wait(100);
    const light = screen.getByTestId('form-light');
    expect(light.getAttribute('aria-hidden')).toBe('true');
    // One edge of light that turns, and the page's own still glow with it (it is not on the page itself).
    expect(light.querySelectorAll('i')).toHaveLength(1);
    expect(light.querySelector('span')?.style.boxShadow).toContain('rgba(228, 242, 34');
    expect(screen.getAllByTestId('form-sheet')[0].style.boxShadow).toBe('');
    // It starts where her line ends (this test browser measures that as 0) and is whole 56px lower.
    expect(light.style.maskImage).toBe('linear-gradient(to bottom, transparent 0px, #000 56px)');
  });

  it('on a tablet the light starts under the strip of pages', async () => {
    screenSize(820, 1180);
    bank();
    await wait(100);
    // 86px lower than her line: the height of the strip.
    expect(screen.getByTestId('form-light').style.maskImage).toBe('linear-gradient(to bottom, transparent 86px, #000 142px)');
  });

  it('without topBar there is no light', async () => {
    render(<TryPage silent localOnly />);
    await wait(100);
    expect(screen.queryByTestId('form-light')).toBeNull();
  });

  it('on a tablet the strip lies above the page', async () => {
    screenSize(820, 1180);
    bank();
    await wait(100);
    expect(screen.getByTestId('page-strip').getAttribute('data-strip')).toBe('tablet');
  });

  it('a form of one page has no strip', async () => {
    screenSize(1712, 1000);
    open();
    await wait(100);
    expect(screen.queryByTestId('page-strip')).toBeNull();
  });

  it('without topBar the screen is as it was: the camera, both pages, and no strip or sheet', async () => {
    screenSize(1712, 1000);
    render(<TryPage silent localOnly />);
    await wait(100);
    expect(document.querySelector('[data-stage-mode="camera"]')).not.toBeNull();
    expect(document.querySelector('[data-stage-mode="fit"]')).toBeNull();
    expect(screen.queryByTestId('page-strip')).toBeNull();
    expect(screen.queryByTestId('form-sheet')).toBeNull();
    expect(document.querySelectorAll('[data-form-page]').length).toBeGreaterThan(1);
  });

  it('a long line of hers wraps to two centred lines instead of being cut with an ellipsis', async () => {
    open();
    await wait(100);
    const line = screen.getByTestId('assisa-caption').querySelector('p') as HTMLElement;
    expect(line.style.textOverflow).toBe('');
    expect(line.style.textAlign).toBe('center');
    expect(line.style.webkitLineClamp || line.style.getPropertyValue('-webkit-line-clamp')).toBe('2');
    expect(line.style.fontSize).toBe('17px');
    expect(line.style.fontWeight).toBe('600');
  });
});
