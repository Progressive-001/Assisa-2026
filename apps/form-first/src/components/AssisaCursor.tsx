import { motion } from 'motion/react';
import { Point } from '../types/form';
import { CURSOR_MOVE_MS } from '../lib/choreography';

interface AssisaCursorProps {
  position: Point | null;
  visible: boolean;
  reducedMotion: boolean;
  clickNonce: number;
  isWriting: boolean;
  immediate?: boolean;
}

/**
 * The Assisa collaborator cursor, styled to match the supplied blue pointer reference.
 * - Lives in screen space (fixed, outside the scaled form stage) so it stays a consistent size at any zoom.
 * - Classic blue arrow silhouette with a dark outline and soft shadow; no name badge.
 * - Glides over ~0.95s with different X and Y easing so it traces a gentle arc.
 * - Completely hidden when reducedMotion is enabled.
 */
export function AssisaCursor({
  position,
  visible,
  reducedMotion,
  clickNonce,
  isWriting,
  immediate = false,
}: AssisaCursorProps) {
  if (reducedMotion || !visible || !position) {
    return null;
  }

  const moveSeconds = immediate ? 0 : CURSOR_MOVE_MS / 1000;

  return (
    <motion.div
      aria-hidden="true"
      data-testid="assisa-cursor"
      className="pointer-events-none fixed left-0 top-0 z-40 select-none"
      initial={{ x: position.x, y: position.y, opacity: 0, scale: 0.9 }}
      animate={{ x: position.x, y: position.y, opacity: 1, scale: 1 }}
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

      {/* Rounded arrow silhouette traced from the supplied cursor reference. */}
      <svg
        width="23"
        height="23"
        viewBox="24 12 68 68"
        fill="none"
        className="block overflow-visible"
        style={{
          transform: `translate(-23px, -8px) scale(${isWriting ? 0.95 : 1})`,
          transition: 'transform 160ms ease',
        }}
      >
        <path
          d="M31.1 13.1C27.5 12.1 24.2 15.6 25.4 19.1L41.3 73.2C42.8 78.4 46.2 81.1 50.1 80.1C53.1 79.3 55 77.1 56.1 73.2L62.1 52.1L85.8 43.8C89.7 42.4 92.3 39.7 92.1 36.1C91.9 32.8 89.8 30.4 86.3 29.3L31.1 13.1Z"
          fill="#6AABF1"
        />
      </svg>
    </motion.div>
  );
}
