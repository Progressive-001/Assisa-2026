import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'

type CtaBandProps = {
  title: string
  desc: string
  cta?: string
  to?: string
}

/** A closing call to action at the end of a page. */
export default function CtaBand({ title, desc, cta = 'Book a pilot session', to = '/contact' }: CtaBandProps) {
  return (
    <section className="cta-section">
      <div className="wrap">
        <div className="mid-cta">
          <div>
            <b>{title}</b>
            <span>{desc}</span>
          </div>
          <Link className="btn btn-primary" to={to}>{cta} <ArrowIcon /></Link>
        </div>
      </div>
    </section>
  )
}
