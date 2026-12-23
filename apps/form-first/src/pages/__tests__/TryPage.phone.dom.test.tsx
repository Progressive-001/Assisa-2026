// @vitest-environment jsdom
// The /try layout on a phone (760 wide or less; the boards PhoneFill and PhoneZoom): the whole page small and fitted to the
// width, three zoom buttons with the page buttons, a map once it is zoomed. A tablet and a laptop keep the strip of pages.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { practiceReader } from '../../lib/__tests__/practiceForm';
import { TryPage, type TryPageProps } from '../TryPage';

vi.setConfig({ testTimeout: 60_000 });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const size = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};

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
  size(1024, 768);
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
const open = (props: Partial<TryPageProps> = {}) => render(<TryPage silent localOnly understand={practiceReader} topBar={HOST_BAR} {...props} />);
const frameWidth = () => parseFloat((screen.getByTestId('phone-frame') as HTMLElement).style.width);

describe('the /try layout on a phone', () => {
  it('shows the whole page fitted to the width, with the page buttons and the three zoom buttons, and no strip', async () => {
    size(390, 844);
    open();
    await wait(100);
    expect(frameWidth()).toBeCloseTo(358, 0);
    expect(screen.queryByTestId('page-strip')).toBeNull();
    const group = screen.getByRole('group', { name: 'Zoom' });
    expect(group.querySelectorAll('button')).toHaveLength(3);
    for (const name of ['Zoom out', 'Zoom in', 'Show the whole page']) {
      const button = screen.getByRole('button', { name });
      expect(button.getAttribute('title')).toBe(name);
    }
    expect(screen.getByRole('button', { name: 'Show the whole page' }).getAttribute('aria-pressed')).toBe('true');
    // Page 1 is where she is; Page 2 is a button.
    expect(screen.getByRole('navigation', { name: 'Pages of your form' }).querySelector('[aria-current="step"]')?.textContent).toBe('Page 1');
    expect(screen.getByRole('button', { name: 'Show page 2' })).toBeTruthy();
    // The row below her line is as the board has it: no "Back to the start" (Exit is in the host's bar).
    expect(screen.queryByText('Back to the start')).toBeNull();
    // The page sheet is still there for the screen that rises into it.
    expect(document.querySelector('[data-form-sheet="1"]')).not.toBeNull();
  });

  it('zooms in with the button, shows the map, and the whole-page button brings it back', async () => {
    const user = userEvent.setup({ delay: null, advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    size(390, 844);
    open();
    await wait(100);
    expect(screen.queryByTestId('phone-map')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await wait(300);
    expect(screen.getByRole('button', { name: 'Show the whole page' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('phone-map')).toBeTruthy();
    expect(screen.queryByTestId('pinch-note')).toBeNull();
    // Zoomed, the frame is the whole width and goes down to the foot of the screen.
    const frame = screen.getByTestId('phone-frame') as HTMLElement;
    expect(parseFloat(frame.style.width)).toBeCloseTo(358, 0);
    expect(parseFloat(frame.style.top) + parseFloat(frame.style.height)).toBeCloseTo(844, 0);
    await user.click(screen.getByRole('button', { name: 'Show the whole page' }));
    await wait(300);
    expect(screen.queryByTestId('phone-map')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show the whole page' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('Zoom out from the first step in lands on the whole page', async () => {
    const user = userEvent.setup({ delay: null, advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    size(390, 844);
    open();
    await wait(100);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await wait(300);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    await wait(300);
    expect(screen.queryByTestId('phone-map')).toBeNull();
  });

  it('a pinch on a trackpad (Ctrl and the wheel) zooms, and a drag on the stage moves the zoomed page without tapping a box', async () => {
    size(390, 844);
    open();
    await wait(100);
    const stage = screen.getByTestId('form-stage');
    fireEvent.wheel(stage, { ctrlKey: true, deltaY: -120, clientX: 195, clientY: 400 });
    await wait(100);
    expect(screen.getByTestId('phone-map')).toBeTruthy();
    const box = () => (screen.getByTestId('phone-map-box') as HTMLElement).style.top;
    const before = box();
    fireEvent.wheel(stage, { deltaX: 0, deltaY: 60, clientX: 195, clientY: 400 });
    await wait(100);
    expect(box()).not.toBe(before);
  });

  it('a page button shows the other page, whole again', async () => {
    const user = userEvent.setup({ delay: null, advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    size(390, 844);
    open();
    await wait(100);
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await wait(300);
    await user.click(screen.getByRole('button', { name: 'Show page 2' }));
    await wait(1000);
    expect(screen.getByRole('navigation', { name: 'Pages of your form' }).querySelector('[aria-current="step"]')?.textContent).toBe('Page 2');
    expect(screen.queryByTestId('phone-map')).toBeNull();
  });

  it('a tablet keeps the strip of pages, and a laptop too: no zoom buttons', async () => {
    for (const [width, height] of [
      [820, 1180],
      [1280, 800],
    ]) {
      size(width, height);
      const { unmount } = open();
      await wait(100);
      expect(screen.getByTestId('page-strip')).toBeTruthy();
      expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull();
      expect(screen.queryByTestId('phone-frame')).toBeNull();
      expect(screen.getByText('Back to the start')).toBeTruthy();
      unmount();
    }
  });

  it('the language the form is in is told to a bar given as a function, which can change it', async () => {
    const user = userEvent.setup({ delay: null, advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    size(820, 1180);
    open({
      topBar: ({ language, onLanguageChange }) => (
        <button type="button" data-testid="host-language" onClick={() => onLanguageChange(language === 'en' ? 'pcm' : 'en')}>
          {language}
        </button>
      ),
    });
    await wait(100);
    expect(screen.getByTestId('host-language').textContent).toBe('en');
    await user.click(screen.getByTestId('host-language'));
    expect(screen.getByTestId('host-language').textContent).toBe('pcm');
  });
});
