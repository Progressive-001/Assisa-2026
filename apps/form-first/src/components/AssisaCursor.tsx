import { motion } from 'motion/react';
import type { Point } from '../types/form';
import { CURSOR_MOVE_MS } from '../lib/choreography';
import { arrowRect, beamRect, cursorShape, type TagSpot } from '../lib/cursorTag';

interface AssisaCursorProps {
  position: Point | null;
  visible: boolean;
  reducedMotion: boolean;
  clickNonce: number;
  isWriting: boolean;
  centerInSmallBox?: boolean;
  immediate?: boolean;
  /** Where the tag sits (see `cursorTagSpot`): on the pointer's bottom edge. */
  tag?: TagSpot;
  /** How much larger than its own size the cursor is drawn: more than 1 on a phone's small page, so it stays finger-sized. */
  scale?: number;
}

/**
 * The Assisa collaborator cursor.
 * - Lives in screen space (fixed, outside the scaled form stage) so it stays 22px tall at any zoom.
 * - Keeps the original Acid Lime fill, dark outline, shadow, and Assisa label; only the arrow silhouette follows the supplied reference.
 * - Glides over ~0.95s with different X and Y easing so it traces a gentle arc.
 * - Completely hidden when reducedMotion is enabled.
 */
export function AssisaCursor({
  position,
  visible,
  reducedMotion,
  clickNonce,
  isWriting,
  centerInSmallBox = false,
  immediate = false,
  tag,
  scale = 1,
}: AssisaCursorProps) {
  if (reducedMotion || !visible || !position || !tag) {
    return null;
  }

  // While she writes into a text box her cursor is the typing cursor; at every other time, the arrow.
  const beam = cursorShape({ writing: isWriting, tick: centerInSmallBox }) === 'beam';
  // The cursor as drawn, and the tag on its bottom edge.
  const arrow = arrowRect(centerInSmallBox);
  const beamBox = beamRect();
  const spot = tag;

  const moveSeconds = immediate ? 0 : CURSOR_MOVE_MS / 1000;

  return (
    <motion.div
      aria-hidden="true"
      data-testid="assisa-cursor"
      className="pointer-events-none fixed left-0 top-0 z-40 select-none"
      style={{ transformOrigin: '0 0' }}
      initial={{ x: position.x, y: position.y, opacity: 0, scale: 0.9 * scale }}
      animate={{ x: position.x, y: position.y, opacity: 1, scale }}
      transition={{
        x: { duration: moveSeconds, ease: [0.22, 1, 0.36, 1] },
        y: { duration: moveSeconds, ease: [0.65, 0, 0.35, 1] },
        opacity: { duration: 0.25 },
        scale: { duration: 0.25 },
      }}
    >
      {/* Expanding click ring on tick box */}
      {clickNonce > 0 && (
        <span
          key={clickNonce}
          className="animate-click-ring absolute left-0 top-0 block h-6 w-6 rounded-full border-2 border-[#7a8f00]"
        />
      )}

      {/* Rounded arrow silhouette traced from the supplied reference; the rest of the cursor styling is unchanged. */}
      {beam ? (
        <svg
          data-testid="assisa-cursor-beam"
          width={beamBox.w}
          height={beamBox.h}
          viewBox="0 0 16 28"
          fill="none"
          className="block overflow-visible"
          style={{
            filter: 'drop-shadow(0 2px 5px rgba(8, 9, 10, 0.28))',
            transform: `translate(${beamBox.x}px, ${beamBox.y}px)`,
          }}
        >
          <path
            d="M2 2H6.5C7.4 2 8 2.5 8 3.2C8 2.5 8.6 2 9.5 2H14V5H9.5V23H14V26H9.5C8.6 26 8 25.5 8 24.8C8 25.5 7.4 26 6.5 26H2V23H6.5V5H2Z"
            fill="#e4f222"
            stroke="#08090a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg
          data-testid="assisa-cursor-arrow"
          width="20"
          height="22"
          viewBox="24 12 68 68"
          fill="none"
          className="block overflow-visible"
          style={{
            filter: 'drop-shadow(0 2px 5px rgba(8, 9, 10, 0.28))',
            transform: `translate(${arrow.x}px, ${arrow.y}px) scale(${isWriting ? 0.95 : 1})`,
            transition: 'transform 160ms ease',
          }}
        >
          <path
            d="M31.1 13.1C27.5 12.1 24.2 15.6 25.4 19.1L41.3 73.2C42.8 78.4 46.2 81.1 50.1 80.1C53.1 79.3 55 77.1 56.1 73.2L62.1 52.1L85.8 43.8C89.7 42.4 92.3 39.7 92.1 36.1C91.9 32.8 89.8 30.4 86.3 29.3L31.1 13.1Z"
            fill="#e4f222"
            stroke="#08090a"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {/* The Assisa label, on the pointer's bottom edge: see cursorTagSpot. */}
      <div
        data-testid="assisa-cursor-tag"
        data-placement={spot.placement}
        className="font-assisa-pill absolute inline-flex items-center whitespace-nowrap px-2 py-[2px] text-[12px] leading-[15px] tracking-[0.01em]"
        style={{
          top: spot.top,
          left: spot.left,
          backgroundColor: '#08090a',
          color: '#e4f222',
          border: '1px solid rgba(228, 242, 34, 0.38)',
          // The square corner is the one that touches the arrow.
          borderRadius: spot.placement === 'below' ? '3px 9px 9px 9px' : '9px 9px 9px 3px',
          boxShadow: '0 2px 6px rgba(8, 9, 10, 0.22)',
          // A larger pointer (a phone's small page) keeps its label the size it always is: only the
          // pointer has to be easy to find. It shrinks back about the corner that touches the pointer.
          transform: scale === 1 ? undefined : `scale(${1 / scale})`,
          transformOrigin: spot.placement === 'below' ? '0 0' : '0 100%',
        }}
      >
        Assisa pilot
      </div>
    </motion.div>
  );
}
