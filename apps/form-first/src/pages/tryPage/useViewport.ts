// Two small hooks of the form screen: reduced motion, and the size of the screen it draws into.
import { useEffect, useState, type RefObject } from 'react';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useViewportSize(rootRef: RefObject<HTMLElement | null>, embedded: boolean): { width: number; height: number } {
  const [size, setSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const update = () => {
      const root = embedded ? rootRef.current : null;
      setSize({
        width: root?.clientWidth || window.innerWidth,
        height: root?.clientHeight || window.innerHeight,
      });
    };
    update();
    window.addEventListener('resize', update);
    const observer = embedded && rootRef.current ? new ResizeObserver(update) : null;
    if (rootRef.current) observer?.observe(rootRef.current);
    return () => {
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [embedded, rootRef]);

  return size;
}
