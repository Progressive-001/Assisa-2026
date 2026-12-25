import { useEffect, useRef } from 'react';
import { barScale, createVoiceMeter, REST } from '../lib/voiceMeter';

const HEIGHTS = [10, 15, 18, 14, 9];
/** The /try design's wave: five taller, wider bars in a 24px row, beating gently (a CSS animation, as the design draws it). */
const DESIGN_HEIGHTS = [8, 18, 24, 14, 9];
const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The five voice bars. They move only with a real voice: `loudness` gives how loud it is now, the customer's
 *  at the microphone or Assisa's as she plays. Without it, or in silence, they are still. */
export function VoiceBars({ loudness, color, design = false }: { loudness?: () => number; color: string; design?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const bars = [...(root.current?.children ?? [])] as HTMLElement[];
    if (design || !loudness || !bars.length || reduceMotion()) return;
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
  }, [loudness, design]);

  return (
    <span ref={root} data-testid="voice-bars" aria-hidden="true" className={design ? 'inline-flex h-[24px] shrink-0 items-center gap-[3px]' : 'inline-flex h-[18px] items-center gap-[2.5px]'}>
      {(design ? DESIGN_HEIGHTS : HEIGHTS).map((height, i) => (
        <span
          key={i}
          className={design ? 'design-wave-bar w-[3px] rounded-[2px]' : 'w-[2.5px] rounded-full'}
          style={design ? { height, backgroundColor: color, animationDelay: `${i * 0.12}s` } : { height, backgroundColor: color, opacity: loudness ? 1 : 0.7, transform: `scaleY(${REST})` }}
        />
      ))}
    </span>
  );
}
