import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import { TRY_DEMO_URL } from '../../app/config'

type PageEndProps = {
  /** The next page in the story, so a visitor always knows where to go. */
  next?: { title: string; desc: string; to: string }
  /** Leave out title/desc to show only "Up next" (e.g. the Contact page, which is the call to action). */
  title?: string
  desc?: string
  cta?: string
  to?: string
}

/** Every inner page ends the same way: a large, centred call to action, then a full-width "Up next" link. */
export default function PageEnd({ next, title, desc, cta = 'Discuss a pilot', to = '/contact' }: PageEndProps) {
  return (
    <section className="pe">
      {title && (
        <div className="pe-band">
          <div className="pe-glow" aria-hidden="true" />
          <div className="wrap rv">
            <h2>{title}</h2>
            {desc && <p>{desc}</p>}
            <div className="pe-actions">
              <Link className="btn btn-primary btn-lg" to={to}>{cta} <ArrowIcon /></Link>
              <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
            </div>
          </div>
        </div>
      )}
      {next && (
        <div className="wrap">
          <Link to={next.to} className="pe-next">
            <span className="pe-next-k">Up next</span>
            <span className="pe-next-t">
              <b>{next.title}</b>
              <span>{next.desc}</span>
            </span>
            <span className="pe-next-go" aria-hidden="true"><ArrowIcon /></span>
          </Link>
        </div>
      )}
    </section>
  )
}
