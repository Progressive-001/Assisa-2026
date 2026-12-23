// A phone's view of the page on /try: whole and small to begin with, then zoomed and moved by the customer's fingers or by the
// three buttons (lib/phoneZoom.ts has the sums). Pinch with two fingers, drag with one; a mouse wheel moves it, and with
// Ctrl (a trackpad's pinch) zooms it. When she moves to a box that has gone out of sight, the page follows her.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent, type WheelEvent } from 'react';
import {
  boxOnScreen,
  clampView,
  isWhole,
  panBy,
  pinchView,
  showBox,
  wholeView,
  zoomAbout,
  zoomStep,
  type BoxRect,
  type Finger,
  type PhoneSpace,
  type View,
} from '../../lib/phoneZoom';

/** A drag shorter than this is a tap (a box can still be tapped). */
const DRAG_START = 6;
const BUTTON_SECONDS = 0.2;
const FOLLOW_SECONDS = 0.8;

export function usePhoneView({ space, pageKey, activeBox, activeKey, reducedMotion }: {
  /** Null when the screen is not a phone. */
  space: PhoneSpace | null;
  /** The page on screen: a new page starts whole again. */
  pageKey: number;
  /** The box she is on, in page pixels (on the page on screen), and a key that changes when she moves to another. */
  activeBox: BoxRect | null;
  activeKey: string | null;
  reducedMotion: boolean;
}) {
  const [custom, setCustom] = useState<View | null>(null);
  const [ease, setEase] = useState(FOLLOW_SECONDS);
  const [seenPage, setSeenPage] = useState(pageKey);
  if (seenPage !== pageKey) {
    setSeenPage(pageKey);
    setCustom(null);
    setEase(FOLLOW_SECONDS);
  }

  const view = useMemo<View | null>(() => (space ? (custom ? clampView(space, custom) : wholeView(space)) : null), [space, custom]);
  const whole = !space || !view || isWhole(space, view);

  const spaceRef = useRef(space);
  const viewRef = useRef(view);
  const boxRef = useRef(activeBox);
  // What the handlers below read is kept as of the last drawing (a layout effect runs before any event or other effect).
  useLayoutEffect(() => {
    spaceRef.current = space;
    viewRef.current = view;
    boxRef.current = activeBox;
  });

  const apply = useCallback((next: View, seconds: number) => {
    const s = spaceRef.current;
    if (!s) return;
    setEase(reducedMotion ? 0 : seconds);
    setCustom(isWhole(s, next) ? null : next);
  }, [reducedMotion]);

  // She moved to a box that is out of sight while the page is zoomed: the page moves to show it.
  useEffect(() => {
    const s = spaceRef.current;
    const v = viewRef.current;
    const box = boxRef.current;
    if (!s || !v || !box || isWhole(s, v)) return;
    const next = showBox(s, v, box);
    if (next !== v) apply(next, FOLLOW_SECONDS);
  }, [activeKey, apply]);

  const zoom = useCallback((direction: 1 | -1) => {
    const s = spaceRef.current;
    const v = viewRef.current;
    if (!s || !v) return;
    const box = boxRef.current;
    let ax = (s.left + s.right) / 2;
    let ay = (s.top + s.barTop) / 2;
    // From the whole page, in: toward the box she is on.
    if (direction > 0 && box && isWhole(s, v)) {
      const on = boxOnScreen(v, box);
      ax = on.x + on.w / 2;
      ay = on.y + on.h / 2;
    }
    let next = zoomStep(s, v, direction, ax, ay);
    if (direction > 0 && box) next = showBox(s, next, box);
    apply(next, BUTTON_SECONDS);
  }, [apply]);
  const zoomIn = useCallback(() => zoom(1), [zoom]);
  const zoomOut = useCallback(() => zoom(-1), [zoom]);
  const showWhole = useCallback(() => {
    const s = spaceRef.current;
    if (s) apply(wholeView(s), BUTTON_SECONDS);
  }, [apply]);

  // Fingers.
  const pointers = useRef(new Map<number, Finger>());
  const gesture = useRef<{ kind: 'drag' | 'pinch'; view: View; from: Finger[]; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [dragging, setDragging] = useState(false);

  const begin = useCallback(() => {
    const v = viewRef.current;
    const points = [...pointers.current.values()];
    if (!v || points.length === 0) {
      gesture.current = null;
      return;
    }
    gesture.current = points.length >= 2 ? { kind: 'pinch', view: v, from: points.slice(0, 2), moved: true } : { kind: 'drag', view: v, from: points, moved: false };
    if (points.length >= 2) setDragging(true);
  }, []);

  const gestures = useMemo(
    () => ({
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        if (!spaceRef.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        suppressClick.current = false;
        // A first finger starts afresh: one that lifted where this page never heard of it is forgotten.
        if (e.isPrimary) pointers.current.clear();
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        begin();
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        const s = spaceRef.current;
        const g = gesture.current;
        if (!s || !g || !pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const points = [...pointers.current.values()];
        if (g.kind === 'pinch' && points.length >= 2) {
          apply(pinchView(s, g.view, [g.from[0], g.from[1]], [points[0], points[1]]), 0);
        } else if (g.kind === 'drag' && points.length === 1) {
          const dx = points[0].x - g.from[0].x;
          const dy = points[0].y - g.from[0].y;
          if (!g.moved && Math.hypot(dx, dy) < DRAG_START) return;
          if (!g.moved) {
            g.moved = true;
            setDragging(true);
            try {
              e.currentTarget.setPointerCapture?.(e.pointerId);
            } catch {
              // A pointer that has already gone: the drag simply ends.
            }
          }
          apply(panBy(s, g.view, dx, dy), 0);
        }
      },
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.delete(e.pointerId)) return;
        if (gesture.current?.moved) {
          suppressClick.current = true;
          // The tap a drag ends with comes at once or not at all: a later press (a key, a screen reader) is a real one.
          window.setTimeout(() => {
            suppressClick.current = false;
          }, 350);
        }
        if (pointers.current.size > 0) begin();
        else {
          gesture.current = null;
          setDragging(false);
        }
      },
      onPointerCancel: (e: PointerEvent<HTMLDivElement>) => {
        if (!pointers.current.delete(e.pointerId)) return;
        if (pointers.current.size > 0) begin();
        else {
          gesture.current = null;
          setDragging(false);
        }
      },
      onWheel: (e: WheelEvent<HTMLDivElement>) => {
        const s = spaceRef.current;
        const v = viewRef.current;
        if (!s || !v) return;
        if (e.ctrlKey) apply(zoomAbout(s, v, v.scale * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY), 0);
        else apply(panBy(s, v, -e.deltaX, -e.deltaY), 0);
      },
      // After a drag the finger lifts over whatever box is under it: that is not a tap on the box.
      onClickCapture: (e: ReactMouseEvent<HTMLDivElement>) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        e.stopPropagation();
        e.preventDefault();
      },
    }),
    [apply, begin]
  );

  return { view, whole, ease, dragging, zoomIn, zoomOut, showWhole, gestures };
}
