// The icons of the /try design's answer bar and settings sheet, drawn exactly as the design draws them
// (24 by 24, a 2px round stroke, in the colour of the text around them).
import type { ReactNode } from 'react';

function Glyph({ size, stroke, color, className, children }: { size: number; stroke?: number; color?: string; className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? 'currentColor'}
      strokeWidth={stroke ?? 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flex: 'none' }}
    >
      {children}
    </svg>
  );
}

export const MicGlyph = ({ off = false }: { off?: boolean }) => (
  <Glyph size={22}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3" />
    {off && <path d="M4 4l16 16" />}
  </Glyph>
);

export const SlidersGlyph = () => (
  <Glyph size={20}>
    <path d="M4 7h9" />
    <path d="M19 7h1" />
    <circle cx="16" cy="7" r="2.5" />
    <path d="M4 17h1" />
    <path d="M11 17h9" />
    <circle cx="8" cy="17" r="2.5" />
  </Glyph>
);

export const SendGlyph = () => (
  <Glyph size={20}>
    <path d="M12 19V5" />
    <path d="M6 11l6-6 6 6" />
  </Glyph>
);

export const ChevronGlyph = ({ size = 18, color, stroke }: { size?: number; color: string; stroke?: number }) => (
  <Glyph size={size} color={color} stroke={stroke}>
    <path d="M9 6l6 6-6 6" />
  </Glyph>
);

export const CloseGlyph = () => (
  <Glyph size={18} stroke={2.2}>
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </Glyph>
);

export const SpeakerGlyph = ({ color, off = false, size = 20 }: { color: string; off?: boolean; size?: number }) => (
  <Glyph size={size} color={color}>
    <path d="M4 10v4h3l5 4V6L7 10z" />
    {off ? (
      <>
        <path d="M16 9l5 6" />
        <path d="M21 9l-5 6" />
      </>
    ) : (
      <path d="M16 9a4 4 0 0 1 0 6" />
    )}
  </Glyph>
);

export const LanguageGlyph = ({ color }: { color: string }) => (
  <Glyph size={20} color={color}>
    <path d="M4 6h8" />
    <path d="M8 4v2" />
    <path d="M5 12c3-1 5-3 6-6" />
    <path d="M6 9c1 2 3 3 5 3" />
    <path d="M13 20l4-9 4 9" />
    <path d="M14.5 17h5" />
  </Glyph>
);

export const SunGlyph = ({ color }: { color: string }) => (
  <Glyph size={20} color={color}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2" />
    <path d="M12 19v2" />
    <path d="M3 12h2" />
    <path d="M19 12h2" />
    <path d="M5.6 5.6l1.4 1.4" />
    <path d="M17 17l1.4 1.4" />
    <path d="M5.6 18.4L7 17" />
    <path d="M17 7l1.4-1.4" />
  </Glyph>
);

export const UploadGlyph = ({ color }: { color: string }) => (
  <Glyph size={20} color={color}>
    <path d="M12 16V5" />
    <path d="M7 10l5-5 5 5" />
    <path d="M5 19h14" />
  </Glyph>
);

export const DocumentGlyph = ({ color }: { color: string }) => (
  <Glyph size={20} color={color}>
    <path d="M7 3h8l4 4v14H7z" />
    <path d="M15 3v4h4" />
    <path d="M10 13h6" />
    <path d="M10 17h6" />
  </Glyph>
);

export const ShieldGlyph = ({ color }: { color: string }) => (
  <Glyph size={18} color={color}>
    <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </Glyph>
);

/** A hand: the small note under a phone's whole page ("Pinch to zoom. Drag to move."). */
export const HandGlyph = () => (
  <Glyph size={16} color="#e4f222">
    <path d="M9 11V5a1.5 1.5 0 0 1 3 0v5" />
    <path d="M12 10V8a1.5 1.5 0 0 1 3 0v3" />
    <path d="M15 11v-1a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-4a1.4 1.4 0 0 1 2.4-1.4L9 15" />
  </Glyph>
);
