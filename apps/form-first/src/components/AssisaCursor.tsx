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

      {/* Blue, dark-edged pointer matching the supplied cursor shape */}
      <svg
        width="20"
        height="22"
        viewBox="0 0 20 22"
        fill="none"
        className="block overflow-visible"
        style={{
          filter: 'drop-shadow(0 2px 4px rgba(8, 9, 10, 0.35))',
          transform: isWriting ? 'scale(0.95)' : 'scale(1)',
          transition: 'transform 160ms ease',
        }}
      >
        <path
          d="M1.5 1.5L17.8 12.2L10.4 13.1L13.8 19.3L10.8 20.8L7.4 14.5L2.1 19.1L1.5 1.5Z"
          fill="#6AABF1"
          stroke="#1F1F1F"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </motion.div>
  );
}
