import type { ReactNode } from 'react'
import Link from '../atoms/Link'

export type Crumb = { label: string; to?: string }

type PageHeroProps = {
  /** Where this page sits in the site, e.g. Solutions / Banking. Earlier crumbs link back. */
  crumbs: Crumb[]
  /** Optional status shown beside the breadcrumb. */
  status?: 'First pilot' | 'Planned'
  title: ReactNode
  /** The page's opening words. Only the "not found" page has none. */
  lede?: ReactNode
  /** Primary button first, then one ghost button. */
  actions?: ReactNode
  /** A short notice under the buttons (e.g. a planned sector). */
  note?: ReactNode
  /** A picture of the page's idea, shown large under the centred heading. */
  visual?: ReactNode
  /** A panel on the right instead (the contact form); the heading then sits on the left. */
  aside?: ReactNode
}

/** The opening of every inner page: a centred heading with a large visual under it, or a heading beside a form. */
export default function PageHero({ crumbs: pageCrumbs, status, title, lede, actions, note, visual, aside }: PageHeroProps) {
  // Every breadcrumb starts at Home, so the way back is always one click and always in view.
  const crumbs: Crumb[] = [{ label: 'Home', to: '/' }, ...pageCrumbs]
  return (
    <div className={`page-hero ${aside ? 'is-split' : 'is-center'}`}>
      <div className="ph-glow" aria-hidden="true" />
      <div className="wrap">
        <div className="ph-grid">
          <div className="ph-copy">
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
            {lede && <p className="lede">{lede}</p>}
            {actions && <div className="hero-actions">{actions}</div>}
            {note && <p className="page-note">{note}</p>}
          </div>
          {aside && <div className="page-hero-aside">{aside}</div>}
        </div>
        {visual && <div className="ph-visual">{visual}</div>}
      </div>
    </div>
  )
}
