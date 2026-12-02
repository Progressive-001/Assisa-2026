// The wrapper that draws one of the kiosk's icons.
import type { ReactNode } from 'react'

export const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
