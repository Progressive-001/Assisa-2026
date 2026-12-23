// The /try page: its width, its top edge, and the camera that moves it only up and down. The numbers are the design
// boards' own: Upload4 (a laptop, 1712 wide: the page is 820 wide at x=446, its top at y=197) and TabletFill (820 wide:
// the page is 740 wide at x=40, its top at y=227).
import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import { fitCameraTarget, fitLayout, fitSpecFor } from '../fitCamera';
import type { FormField } from '../../types/form';

const form = BANK_FORM_DEFINITION;
const box = (page: number, y: number, h = 40): FormField => ({ ...form.fields[0], page, x: 20, y, w: 200, h, type: 'text' });

describe('the page of the /try layout', () => {
  it('on a laptop: 820 wide, centred, its top 44px under her line', () => {
    const fit = fitSpecFor({ viewportWidth: 1712, viewportHeight: 1000, headBottom: 153, page: 0 });
    expect(fit.width).toBe(820);
    expect(fit.restTop).toBe(197);
    const layout = fitLayout(form, fit.width, 0);
    const camera = fitCameraTarget({ layout, viewportWidth: 1712, fit, activeField: null });
    expect(camera.translateX).toBe(446);
    expect(camera.translateY).toBe(197);
    expect(camera.scale * layout.worldWidth).toBeCloseTo(820, 5);
    expect(camera.scrollable).toBe(false);
  });

  it('on a tablet: the screen’s width less 40px each side, its top under the strip of pages', () => {
    const fit = fitSpecFor({ viewportWidth: 820, viewportHeight: 1180, headBottom: 141, page: 0 });
    expect(fit.width).toBe(740);
    expect(fit.restTop).toBe(227);
    const layout = fitLayout(form, fit.width, 0);
    const camera = fitCameraTarget({ layout, viewportWidth: 820, fit, activeField: null });
    expect(camera.translateX).toBe(40);
  });

  it('shows one page alone, whichever page it is, so that pages never sit side by side', () => {
    const fit = fitSpecFor({ viewportWidth: 1712, viewportHeight: 1000, headBottom: 153, page: 1 });
    const layout = fitLayout(form, fit.width, 1);
    expect(layout.pageOffsets.every((o) => o.x === 0 && o.y === 0)).toBe(true);
    expect(layout.worldWidth).toBe(form.pageWidth);
  });

  it('stays put when the box she is on is in view', () => {
    const fit = fitSpecFor({ viewportWidth: 1712, viewportHeight: 1000, headBottom: 153, page: 0 });
    const layout = fitLayout(form, fit.width, 0);
    const camera = fitCameraTarget({ layout, viewportWidth: 1712, fit, activeField: box(0, 120) });
    expect(camera.translateY).toBe(fit.restTop);
  });

  it('moves up, never in or sideways, when the box is lower: it ends between her line and the bar, with room to spare', () => {
    const fit = fitSpecFor({ viewportWidth: 1712, viewportHeight: 1000, headBottom: 153, page: 0 });
    const layout = fitLayout(form, fit.width, 0);
    const rest = fitCameraTarget({ layout, viewportWidth: 1712, fit, activeField: null });
    for (const y of [500, 700, 900]) {
      const field = box(0, y);
      const camera = fitCameraTarget({ layout, viewportWidth: 1712, fit, activeField: field });
      expect(camera.scale).toBe(rest.scale);
      expect(camera.translateX).toBe(rest.translateX);
      expect(camera.translateY).toBeLessThanOrEqual(rest.translateY);
      const top = camera.translateY + field.y * camera.scale;
      const bottom = camera.translateY + (field.y + field.h) * camera.scale;
      expect(top).toBeGreaterThanOrEqual(fit.windowTop);
      expect(bottom).toBeLessThanOrEqual(fit.windowBottom);
      // The answer bar (and its note and chip) stay clear of the box.
      expect(bottom).toBeLessThan(1000 - 84 - 100);
    }
  });

  it('a box on another page does not move the page on screen', () => {
    const fit = fitSpecFor({ viewportWidth: 1712, viewportHeight: 1000, headBottom: 153, page: 0 });
    const layout = fitLayout(form, fit.width, 0);
    const camera = fitCameraTarget({ layout, viewportWidth: 1712, fit, activeField: box(1, 900) });
    expect(camera.translateY).toBe(fit.restTop);
  });
});
