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
 * The signature Assisa collaborator cursor.
 * - Lives in screen space (fixed, outside the scaled form stage) so it stays 22px tall at any zoom.
 * - Acid Lime #e4f222 arrow with 1.6px Void #08090a outline and soft shadow.
 * - Label pill "Assisa" (#e4f222 bg, #08090a text, Bricolage Grotesque 700, 12px, radius 3px 9px 9px 9px).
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

      {/* 22px tall Assisa Acid Lime arrow pointer with crisp Void outline & soft shadow */}
      <svg
        width="20"
        height="22"
        viewBox="0 0 20 22"
        fill="none"
        className="block overflow-visible"
        style={{
          filter: 'drop-shadow(0 2px 5px rgba(8, 9, 10, 0.28))',
          transform: isWriting ? 'scale(0.95)' : 'scale(1)',
          transition: 'transform 160ms ease',
        }}
      >
        <path
          d="M2.2 1.8L17.4 11.4L10.3 13.0L7.0 19.8L2.2 1.8Z"
          fill="#e4f222"
          stroke="#08090a"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>

      {/* "Assisa" collaborator pill matching Assisa's signature Void (#08090a) + Acid Lime (#e4f222) badge */}
      <div
        className="font-assisa-pill ml-[13px] mt-[-3px] inline-flex items-center whitespace-nowrap px-2 py-[2px] text-[12px] leading-[15px] tracking-[0.01em]"
        style={{
          backgroundColor: '#08090a',
          color: '#e4f222',
          border: '1px solid rgba(228, 242, 34, 0.38)',
          borderRadius: '3px 9px 9px 9px',
          boxShadow: '0 2px 6px rgba(8, 9, 10, 0.22)',
        }}
      >
        Assisa
      </div>
    </motion.div>
  );
}
