import type { ReactNode } from 'react'
import Link from '../atoms/Link'

export type Crumb = { label: string; to?: string }

type PageHeroProps = {
  /** Where this page sits in the site, e.g. Solutions / Banking. Earlier crumbs link back. */
  crumbs: Crumb[]
  /** Optional status shown beside the breadcrumb. */
  status?: 'First pilot' | 'Planned'
  title: ReactNode
  lede: ReactNode
  /** Primary button first, then one ghost button. */
  actions?: ReactNode
  /** A short notice under the buttons (e.g. a planned sector). */
  note?: ReactNode
  /** Optional panel on the right (the contact form). */
  aside?: ReactNode
}

/** The opening block of every inner page: same layout, same order, everywhere. */
export default function PageHero({ crumbs: pageCrumbs, status, title, lede, actions, note, aside }: PageHeroProps) {
  // Every breadcrumb starts at Home, so the way back is always one click and always in view.
  const crumbs: Crumb[] = [{ label: 'Home', to: '/' }, ...pageCrumbs]
  return (
    <div className="page-hero">
      <div className="wrap">
        <div className={`page-hero-grid${aside ? ' has-aside' : ''}`}>
          <div className="page-hero-copy">
            <div className="page-crumbs">
              <nav aria-label="Breadcrumb">
                <ol>
                  {crumbs.map((crumb, index) => (
                    <li key={crumb.label}>
                      {crumb.to && index < crumbs.length - 1 ? (
                        <Link to={crumb.to}>{crumb.label}</Link>
                      ) : (
                        <span aria-current={index === crumbs.length - 1 ? 'page' : undefined}>{crumb.label}</span>
                      )}
                    </li>
                  ))}
                </ol>
              </nav>
              {status && <span className={`status-badge${status === 'Planned' ? ' is-planned' : ''}`}>{status}</span>}
            </div>
            <h1>{title}</h1>
            <p className="lede">{lede}</p>
            {actions && <div className="hero-actions">{actions}</div>}
            {note && <p className="page-note">{note}</p>}
          </div>
          {aside && <div className="page-hero-aside">{aside}</div>}
        </div>
      </div>
    </div>
  )
}
