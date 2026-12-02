// Small things the kiosk screen and its parts share: stages, initials, the lit-button time.

export type Stage = 'welcome' | 'thread' | 'staff' | 'finish' | 'bank'
/** One line Assisa says, with a smaller line under it. */
export type Said = { text: string; sub?: string }

export const initials = (name: string) =>
  name
    .replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '')
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('')

/** How long the Form button and the made-up answer stay lit after she mentions them, if not used. */
export const KIOSK_POINT_MS = 12000

export const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
