import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'

type PageEndProps = {
  /** The next page in the story, so a visitor always knows where to go. */
  next?: { title: string; desc: string; to: string }
  /** Leave out title/desc to show only "Up next" (e.g. the Contact page, which is the call to action). */
  title?: string
  desc?: string
  cta?: string
  to?: string
}

/** Every inner page ends the same way: "Up next" on the left, the call to action on the right. */
export default function PageEnd({ next, title, desc, cta = 'Book a pilot session', to = '/contact' }: PageEndProps) {
  return (
    <section className="page-end">
      <div className="wrap">
        <div className={`page-end-grid${next && title ? '' : ' is-single'}`}>
          {next && (
            <Link to={next.to} className="tile page-next">
              <span className="pc-label">Up next</span>
              <b>{next.title}</b>
              <span className="page-next-desc">{next.desc}</span>
              <span className="page-next-go">Continue <ArrowIcon /></span>
            </Link>
          )}
          {title && (
            <div className="page-cta">
              <div>
                <b>{title}</b>
                <span>{desc}</span>
              </div>
              <Link className="btn btn-primary" to={to}>{cta} <ArrowIcon /></Link>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
