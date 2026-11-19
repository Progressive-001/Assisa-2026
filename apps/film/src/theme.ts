// The film's look: the same colours as the kiosk and the paper form (design-system/tokens.css,
// apps/staff-app/src/styles/request/complaint-form.css), so the film never drifts from the product.
import { loadFont } from '@remotion/google-fonts/Inter'

/** Inter, as the app uses it. Remotion waits for it before drawing a frame. */
const inter = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin', 'latin-ext'] })
export const SANS = inter.fontFamily
/**
 * Resolves once every weight of Inter is really here. Anything that measures words, or draws them
 * on a canvas, must wait for this (measured sooner, the widths are a stand-in font's).
 */
export const lettering = (): Promise<unknown> => inter.waitUntilDone()
export const MONO = '"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace'

export const C = {
  /** The stage: near-black, as the kiosk at night. */
  void: '#08090a',
  carbon: '#0f1011',
  graphite: '#23252a',
  fog: '#8a8f98',
  mist: '#d0d6e0',
  bone: '#e5e5e6',
  white: '#ffffff',
  /** Assisa's colour: her mark, her voice, the sound waves. */
  lime: '#e4f222',
  limeSoft: 'rgba(228, 242, 34, 0.18)',
  /** The paper form. */
  paper: '#fbf9f3',
  paperEdge: '#e9e3d4',
  paperLabel: '#4f4a40',
  navy: '#1d2b53',
  ink: '#1b2f78',
  serial: '#b4282e',
  ok: '#2fbf71',
} as const
