import type { ReactNode } from 'react'

type PageSectionProps = {
  id?: string
  /** Small label above the heading. */
  kicker?: string
  title: ReactNode
  lede?: ReactNode
  /** "split": heading left, intro right (default). "center": both centred. */
  head?: 'split' | 'center'
  className?: string
  children?: ReactNode
}

/** An inner-page section: a kicker, a large heading with its intro, then the content. */
export default function PageSection({ id, kicker, title, lede, head = 'split', className, children }: PageSectionProps) {
  return (
    <section id={id} className={['ps', className].filter(Boolean).join(' ')}>
      <div className="wrap">
        <header className={`ps-head is-${head} rv`}>
          <div>
            {kicker && <span className="ps-kicker">{kicker}</span>}
            <h2>{title}</h2>
          </div>
          {lede && <p>{lede}</p>}
        </header>
        {children}
      </div>
    </section>
  )
}
