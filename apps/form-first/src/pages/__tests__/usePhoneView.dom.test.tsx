// @vitest-environment jsdom
// A phone's fingers on the page: two fingers pinch, one finger drags, a drag is not a tap, and the page follows her.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { isWhole, phoneSpace, wholeView } from '../../lib/phoneZoom';
import { usePhoneView } from '../tryPage/usePhoneView';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const space = phoneSpace({ viewportWidth: 390, viewportHeight: 844, headBottom: 145, pageW: 760, pageH: 1075 });
type Gestures = ReturnType<typeof usePhoneView>['gestures'];
type PointerArg = Parameters<Gestures['onPointerDown']>[0];

const pointer = (pointerId: number, x: number, y: number): PointerArg =>
  ({ pointerId, clientX: x, clientY: y, pointerType: 'touch', button: 0, currentTarget: { setPointerCapture: () => undefined } }) as unknown as PointerArg;

const start = (activeBox: { x: number; y: number; w: number; h: number } | null = null, activeKey: string | null = null) =>
  renderHook((props: { box: typeof activeBox; key: string | null; page: number }) => usePhoneView({ space, pageKey: props.page, activeBox: props.box, activeKey: props.key, reducedMotion: false }), {
    initialProps: { box: activeBox, key: activeKey, page: 0 },
  });

describe('a phone’s view of the page', () => {
  it('begins whole', () => {
    const { result } = start();
    expect(result.current.whole).toBe(true);
    expect(result.current.view).toEqual(wholeView(space));
  });

  it('two fingers moving apart zoom in about their middle, and the page shows it is zoomed', () => {
    const { result } = start();
    act(() => {
      result.current.gestures.onPointerDown(pointer(1, 150, 400));
      result.current.gestures.onPointerDown(pointer(2, 250, 400));
    });
    act(() => {
      result.current.gestures.onPointerMove(pointer(1, 100, 400));
      result.current.gestures.onPointerMove(pointer(2, 300, 400));
    });
    expect(result.current.whole).toBe(false);
    expect(result.current.view!.scale).toBeGreaterThan(space.fitScale * 1.5);
    // The point of the page under their middle stays under it.
    const whole = wholeView(space);
    const px = (200 - whole.tx) / whole.scale;
    expect(result.current.view!.tx + px * result.current.view!.scale).toBeCloseTo(200, 3);
    // A pinch moves at once, with no easing.
    expect(result.current.ease).toBe(0);
    act(() => {
      result.current.gestures.onPointerUp(pointer(1, 100, 400));
      result.current.gestures.onPointerUp(pointer(2, 300, 400));
    });
    expect(result.current.dragging).toBe(false);
  });

  it('one finger drags the zoomed page, but a small move is a tap and moves nothing', () => {
    const { result } = start();
    act(() => result.current.zoomIn());
    const before = result.current.view!;
    act(() => result.current.gestures.onPointerDown(pointer(1, 200, 400)));
    act(() => result.current.gestures.onPointerMove(pointer(1, 203, 402)));
    expect(result.current.view).toBe(before);
    act(() => result.current.gestures.onPointerMove(pointer(1, 230, 440)));
    expect(result.current.view!.tx).toBeCloseTo(before.tx + 30, 3);
    expect(result.current.view!.ty).toBeCloseTo(Math.min(before.ty + 40, space.top), 3);
    expect(result.current.dragging).toBe(true);
    // The lifted finger over a box is not a tap on it.
    act(() => result.current.gestures.onPointerUp(pointer(1, 230, 440)));
    let stopped = false;
    result.current.gestures.onClickCapture({ stopPropagation: () => (stopped = true), preventDefault: () => undefined } as never);
    expect(stopped).toBe(true);
    stopped = false;
    result.current.gestures.onClickCapture({ stopPropagation: () => (stopped = true), preventDefault: () => undefined } as never);
    expect(stopped).toBe(false);
  });

  it('the buttons ease for a fifth of a second; the whole-page button comes back to the whole page', () => {
    const { result } = start();
    act(() => result.current.zoomIn());
    expect(result.current.ease).toBeCloseTo(0.2, 5);
    expect(result.current.whole).toBe(false);
    act(() => result.current.showWhole());
    expect(result.current.whole).toBe(true);
    expect(isWhole(space, result.current.view!)).toBe(true);
  });

  it('zooming in from the whole page goes toward the box she is on and keeps it in sight', () => {
    const { result } = start({ x: 300, y: 800, w: 200, h: 40 }, 'a');
    act(() => result.current.zoomIn());
    const v = result.current.view!;
    const top = v.ty + 800 * v.scale;
    const bottom = v.ty + 840 * v.scale;
    expect(top).toBeGreaterThanOrEqual(space.top);
    expect(bottom).toBeLessThanOrEqual(space.barTop);
  });

  it('follows her to a box that has gone out of sight, and leaves the page alone when the box is in sight', () => {
    const { result, rerender } = start({ x: 300, y: 100, w: 200, h: 40 }, 'a');
    act(() => result.current.zoomIn());
    const first = result.current.view!;
    rerender({ box: { x: 300, y: 110, w: 200, h: 40 }, key: 'b', page: 0 });
    expect(result.current.view).toBe(first);
    rerender({ box: { x: 300, y: 1000, w: 200, h: 40 }, key: 'c', page: 0 });
    const v = result.current.view!;
    expect(v.ty).toBeLessThan(first.ty);
    expect(v.ty + 1000 * v.scale).toBeLessThan(space.barTop);
    expect(result.current.ease).toBeCloseTo(0.8, 5);
  });

  it('another page starts whole again', () => {
    const { result, rerender } = start();
    act(() => result.current.zoomIn());
    expect(result.current.whole).toBe(false);
    rerender({ box: null, key: null, page: 1 });
    expect(result.current.whole).toBe(true);
  });

  it('is nothing at all when the screen is not a phone', () => {
    const { result } = renderHook(() => usePhoneView({ space: null, pageKey: 0, activeBox: null, activeKey: null, reducedMotion: false }));
    expect(result.current.view).toBeNull();
    expect(result.current.whole).toBe(true);
  });
});
