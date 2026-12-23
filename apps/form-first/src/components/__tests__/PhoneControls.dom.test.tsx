// @vitest-environment jsdom
// What a phone adds to the /try form screen: the buttons, the note under the whole page, and the map in the corner.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneControls, type PhoneControlsProps } from '../PhoneControls';
import { pinchNote } from '../../lib/phoneNote';

afterEach(cleanup);

const props = (extra: Partial<PhoneControlsProps> = {}): PhoneControlsProps => ({
  language: 'en',
  pageCount: 2,
  shown: 0,
  onShowPage: () => undefined,
  whole: true,
  onZoomIn: () => undefined,
  onZoomOut: () => undefined,
  onWhole: () => undefined,
  top: 145,
  left: 16,
  width: 358,
  noteTop: 715,
  map: { w: 54, h: 76.4, box: { x: 26.4, y: 4.4, w: 25.4, h: 45.9 } },
  ...extra,
});

describe('the phone’s buttons', () => {
  it('are the board’s: the page buttons, then three 44px round zoom buttons, each with a name and a tooltip', () => {
    render(<PhoneControls {...props()} />);
    const row = screen.getByTestId('phone-controls');
    expect(row.style.width).toBe('358px');
    expect(row.style.top).toBe('145px');
    const zoom = screen.getByRole('group', { name: 'Zoom' });
    const buttons = [...zoom.querySelectorAll('button')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Zoom out', 'Zoom in', 'Show the whole page']);
    expect(buttons.map((b) => b.getAttribute('title'))).toEqual(['Zoom out', 'Zoom in', 'Show the whole page']);
    for (const b of buttons) {
      expect(b.style.width).toBe('44px');
      expect(b.style.height).toBe('44px');
    }
    // Whole: the last button is lime and pressed.
    expect(buttons[2].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[2].style.background).toMatch(/rgb\(228, 242, 34\)|#e4f222/);
  });

  it('call back: zoom out, zoom in, show the whole page, and another page', async () => {
    const user = userEvent.setup();
    const handlers = { onZoomIn: vi.fn(), onZoomOut: vi.fn(), onWhole: vi.fn(), onShowPage: vi.fn() };
    render(<PhoneControls {...props(handlers)} />);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Show the whole page' }));
    await user.click(screen.getByRole('button', { name: 'Show page 2' }));
    expect(handlers.onZoomOut).toHaveBeenCalledTimes(1);
    expect(handlers.onZoomIn).toHaveBeenCalledTimes(1);
    expect(handlers.onWhole).toHaveBeenCalledTimes(1);
    expect(handlers.onShowPage).toHaveBeenCalledWith(1);
  });

  it('a one-page form has no page buttons, only the zoom', () => {
    render(<PhoneControls {...props({ pageCount: 1 })} />);
    expect(screen.queryByRole('navigation', { name: 'Pages of your form' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Zoom' })).toBeTruthy();
  });
});

describe('the note and the map', () => {
  it('the note is under the whole page, in English and in Pidgin, and waits when something else is using its place', () => {
    const { rerender } = render(<PhoneControls {...props()} />);
    expect(screen.getByTestId('pinch-note').textContent).toBe('Pinch to zoom. Drag to move.');
    expect(screen.queryByTestId('phone-map')).toBeNull();
    rerender(<PhoneControls {...props({ language: 'pcm' })} />);
    expect(screen.getByTestId('pinch-note').textContent).toBe(pinchNote('pcm'));
    rerender(<PhoneControls {...props({ showNote: false })} />);
    expect(screen.queryByTestId('pinch-note')).toBeNull();
  });

  it('zoomed in, the note goes and the map shows what is on screen, in the corner, 10px in and 96px up', () => {
    render(<PhoneControls {...props({ whole: false })} />);
    expect(screen.queryByTestId('pinch-note')).toBeNull();
    const map = screen.getByTestId('phone-map');
    expect(map.getAttribute('aria-hidden')).toBe('true');
    expect(map.style.left).toBe('26px');
    expect(map.style.bottom).toBe('96px');
    expect(map.style.width).toBe('54px');
    const box = screen.getByTestId('phone-map-box');
    expect(box.style.left).toBe('26.4px');
    expect(box.style.width).toBe('25.4px');
  });

  it('no long dash in the words people read', () => {
    expect(pinchNote('en')).not.toContain('\u2014');
    expect(pinchNote('pcm')).not.toContain('\u2014');
  });
});
