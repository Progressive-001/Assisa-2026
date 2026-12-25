// The phone's view of the /try form: the whole page fits the width (PhoneFill: 358 wide on a 390 phone, its top 54px under
// the row of buttons), then zooms and moves (PhoneZoom: the page at its own size, with a map in the corner).
import { describe, expect, it } from 'vitest';
import { PHONE_MAP_WIDTH, boxOnScreen, clampView, frameFor, isWhole, mapFor, panBy, phoneSpace, pinchView, showBox, wholeView, zoomAbout, zoomStep } from '../phoneZoom';

// The design's page: 760 wide and 1075 tall, on a 390 by 844 phone with her line ending at 145.
const space = phoneSpace({ viewportWidth: 390, viewportHeight: 844, headBottom: 145, pageW: 760, pageH: 1075 });
// The board's zoomed page: the page at its own size, moved 372px left and 62px up inside the frame (16px in, 199px down).
const ZOOMED = { scale: 1, tx: 16 - 372, ty: 199 - 62 };

describe('the whole page on a phone', () => {
  it('fits the width less 16px each side, small, with the design’s numbers', () => {
    expect(space.top).toBe(199);
    const whole = wholeView(space);
    expect(whole.scale * 760).toBeCloseTo(358, 5);
    expect(whole.scale).toBeCloseTo(0.4711, 3);
    expect(whole.tx).toBeCloseTo(16, 5);
    expect(whole.ty).toBe(199);
    expect(frameFor(space, whole).h).toBeCloseTo(506, 0);
    expect(isWhole(space, whole)).toBe(true);
  });

  it('keeps the whole page clear of the bar on a short phone, by making it narrower', () => {
    const short = phoneSpace({ viewportWidth: 375, viewportHeight: 667, headBottom: 145, pageW: 760, pageH: 1075 });
    const frame = frameFor(short, wholeView(short));
    expect(frame.y + frame.h + 40).toBeLessThanOrEqual(667 - 84);
    expect(frame.w).toBeLessThan(343);
    expect(frame.x + frame.w / 2).toBeCloseTo(375 / 2, 5);
  });

  it('keeps its size when her line is two lines: the page moves down, it does not shrink', () => {
    const two = phoneSpace({ viewportWidth: 390, viewportHeight: 844, headBottom: 166, pageW: 760, pageH: 1075 });
    expect(two.top).toBe(220);
    expect(two.fitScale).toBeCloseTo(space.fitScale, 8);
  });

  it('never makes the page smaller than a thumbnail', () => {
    const tiny = phoneSpace({ viewportWidth: 700, viewportHeight: 360, headBottom: 140, pageW: 760, pageH: 1075 });
    expect(tiny.fitScale * 760).toBe(200);
  });
});

describe('zooming', () => {
  it('a step in grows the page and keeps the point under the finger where it was', () => {
    const whole = wholeView(space);
    const ax = 195;
    const ay = 400;
    const px = (ax - whole.tx) / whole.scale;
    const py = (ay - whole.ty) / whole.scale;
    const next = zoomStep(space, whole, 1, ax, ay);
    expect(next.scale).toBeCloseTo(whole.scale * 1.6, 5);
    expect(next.tx + px * next.scale).toBeCloseTo(ax, 3);
    expect(next.ty + py * next.scale).toBeCloseTo(ay, 3);
  });

  it('never goes past the largest size, nor under the whole page', () => {
    const whole = wholeView(space);
    expect(zoomAbout(space, whole, 50, 195, 400).scale).toBe(space.maxScale);
    expect(zoomAbout(space, whole, 0.01, 195, 400)).toEqual(whole);
    expect(zoomStep(space, whole, -1, 195, 400)).toEqual(whole);
  });

  it('a step out from a size just above whole lands on the whole page', () => {
    const near = zoomStep(space, wholeView(space), 1, 195, 400);
    expect(isWhole(space, zoomStep(space, near, -1, 195, 400))).toBe(true);
  });

  it('two fingers moving apart stretch the page about their middle', () => {
    const whole = wholeView(space);
    const from: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 150, y: 400 }, { x: 250, y: 400 }];
    const to: [{ x: number; y: number }, { x: number; y: number }] = [{ x: 100, y: 400 }, { x: 300, y: 400 }];
    const next = pinchView(space, whole, from, to);
    expect(next.scale).toBeCloseTo(whole.scale * 2, 5);
    const px = (200 - whole.tx) / whole.scale;
    expect(next.tx + px * next.scale).toBeCloseTo(200, 3);
  });

  it('two fingers coming together cannot go under the whole page', () => {
    const near = zoomStep(space, wholeView(space), 1, 195, 400);
    const next = pinchView(space, near, [{ x: 100, y: 300 }, { x: 300, y: 300 }], [{ x: 195, y: 300 }, { x: 196, y: 300 }]);
    expect(isWhole(space, next)).toBe(true);
  });
});

describe('moving the zoomed page', () => {
  const zoomed = ZOOMED;

  it('a drag moves it, and it stops at the page’s edges so the page never leaves the screen', () => {
    const moved = panBy(space, zoomed, 40, 30);
    expect(moved.tx).toBe(ZOOMED.tx + 40);
    expect(moved.ty).toBe(ZOOMED.ty + 30);
    const far = panBy(space, zoomed, 5000, 5000);
    expect(far.tx).toBe(space.left);
    expect(far.ty).toBe(space.top);
    const farBack = panBy(space, zoomed, -5000, -5000);
    expect(farBack.tx).toBe(space.right - 760);
    expect(farBack.ty).toBe(space.barTop - 1075);
  });

  it('the whole page does not move', () => {
    expect(panBy(space, wholeView(space), 80, 80)).toEqual(wholeView(space));
    expect(clampView(space, { scale: 0.1, tx: 500, ty: -500 })).toEqual(wholeView(space));
  });

  it('brings a box into sight only when it is out of sight', () => {
    const inSight = { x: 400, y: 100, w: 100, h: 40 };
    const stays = showBox(space, ZOOMED, inSight);
    expect(stays).toEqual(ZOOMED);
    const low = { x: 400, y: 900, w: 100, h: 40 };
    const moved = showBox(space, ZOOMED, low);
    const on = boxOnScreen(moved, low);
    expect(on.y).toBeGreaterThanOrEqual(space.top);
    expect(on.y + on.h).toBeLessThanOrEqual(space.barTop);
    expect(moved.tx).toBe(ZOOMED.tx);
  });
});

describe('the frame and the map', () => {
  it('the frame is the page itself when whole, and the whole width down to the foot when zoomed', () => {
    const frame = frameFor(space, ZOOMED);
    expect(frame).toEqual({ x: 16, y: 199, w: 358, h: 645 });
  });

  it('the map is the page small, with a box for what is on screen: the design’s own numbers at its zoom', () => {
    const map = mapFor(space, ZOOMED);
    expect(map.w).toBe(PHONE_MAP_WIDTH);
    expect(map.h).toBeCloseTo(76.4, 0);
    // The board draws the box at left 26.4, top 4.4, 25.4 wide and 45.9 tall (the map is 54 wide).
    expect(map.box.x).toBeCloseTo(26.4, 1);
    expect(map.box.y).toBeCloseTo(4.4, 1);
    expect(map.box.w).toBeCloseTo(25.4, 1);
    expect(map.box.h).toBeCloseTo(45.9, 0);
  });

  it('the whole page fills the map', () => {
    const map = mapFor(space, wholeView(space));
    expect(map.box.x).toBeGreaterThanOrEqual(0);
    expect(map.box.w).toBeCloseTo(map.w, 0);
  });
});
