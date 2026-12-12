import { useEffect, useRef } from 'react';
import { barScale, createVoiceMeter, REST } from '../lib/voiceMeter';

const HEIGHTS = [10, 15, 18, 14, 9];
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The five voice bars. They move only with a real voice: `loudness` gives how loud it is now, the customer's
 *  at the microphone or Assisa's as she plays. Without it, or in silence, they are still. */
export function VoiceBars({ loudness, color }: { loudness?: () => number; color: string }) {
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const bars = [...(root.current?.children ?? [])] as HTMLElement[];
    if (!loudness || !bars.length || reduceMotion()) return;
    const meter = createVoiceMeter();
    let last = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const shown = meter.next(loudness(), Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now;
      bars.forEach((bar, i) => {
        bar.style.transform = `scaleY(${barScale(shown, i, now / 1000).toFixed(3)})`;
      });
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
      for (const bar of bars) bar.style.transform = `scaleY(${REST})`;
    };
  }, [loudness]);

  return (
    <span ref={root} data-testid="voice-bars" aria-hidden="true" className="inline-flex h-[18px] items-center gap-[2.5px]">
      {HEIGHTS.map((height, i) => (
        <span
          key={i}
          className="w-[2.5px] rounded-full"
          style={{ height, backgroundColor: color, opacity: loudness ? 1 : 0.7, transform: `scaleY(${REST})` }}
        />
      ))}
    </span>
  );
}
