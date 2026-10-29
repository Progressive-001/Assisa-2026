import type { ReactNode } from 'react'

type PageHeroProps = {
  kicker: string
  title: ReactNode
  lede: ReactNode
  actions?: ReactNode
  /** Optional visual on the right (stacks below on small screens). */
  aside?: ReactNode
}

/** The opening block of every inner page. */
export default function PageHero({ kicker, title, lede, actions, aside }: PageHeroProps) {
  return (
    <div className="page-hero">
      <div className="wrap">
        <div className={`page-hero-grid${aside ? ' has-aside' : ''}`}>
          <div className="page-hero-copy">
            <div className="kicker">{kicker}</div>
            <h1>{title}</h1>
            <p className="lede">{lede}</p>
            {actions && <div className="hero-actions">{actions}</div>}
          </div>
          {aside && <div className="page-hero-aside">{aside}</div>}
        </div>
      </div>
    </div>
  )
}
