import type { ReactNode } from 'react'

/**
 * The mark for something the site describes that is not built yet: "Being built for the pilot".
 * Used on the manager dashboard, on integrations with a bank's own systems, and on the security
 * controls. On its own it is the small badge. With words it is a line: the badge, then what is true today.
 * When one of these is built, remove its mark where it is used and nothing else changes.
 */
export default function BeingBuilt({ children }: { children?: ReactNode }) {
  const badge = <em className="status-badge is-planned being-built">Being built for the pilot</em>
  if (!children) return badge
  return (
    <p className="being-built-line">
      {badge}
      <span>{children}</span>
    </p>
  )
}
