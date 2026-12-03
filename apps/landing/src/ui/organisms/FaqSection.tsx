import { useState } from 'react'
import { FAQS } from '../../data/landingContent'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import RichText from '../atoms/RichText'
import SectionHead from '../molecules/SectionHead'

type FaqSectionProps = {
  items?: { q: string; a: string }[]
  title?: string
  lede?: string
  /** Link to the full FAQ page (shown on the home page). */
  more?: boolean
  /** Leave out the heading when the page header already says it. */
  headless?: boolean
  /** Section id, so several FAQ groups can sit on one page. */
  id?: string
  /** Less space above, for the first section under a page header. */
  tight?: boolean
}

/** The questions as an accordion: one answer open at a time. */
export function FaqList({ items, id }: { items: { q: string; a: string }[]; id: string }) {
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  return (
    <div className="faq">
      {items.map((item, index) => (
        <div className={`faq-item${openFaq === index ? ' open' : ''}`} key={item.q}>
          <button
            className="faq-q"
            aria-expanded={openFaq === index}
            aria-controls={`faq-answer-${id}-${index}`}
            onClick={() => setOpenFaq(openFaq === index ? null : index)}
          >
            <span>{item.q}</span><span>{openFaq === index ? '−' : '+'}</span>
          </button>
          <div className="faq-a" id={`faq-answer-${id}-${index}`} hidden={openFaq !== index}><RichText text={item.a} /></div>
        </div>
      ))}
    </div>
  )
}

export default function FaqSection({
  items = FAQS,
  title = 'Questions institutions ask.',
  lede = 'Straight answers on scope, data, identity and what a pilot asks of your team.',
  more = false,
  headless = false,
  id = 'faq',
  tight = false,
}: FaqSectionProps) {
  return (
    <section id={id} className={[headless || tight ? 'tight-top' : '', more ? 'faq-block' : ''].filter(Boolean).join(' ') || undefined}>
      <div className="wrap">
        {!headless && <SectionHead title={title} lede={lede} />}
        <FaqList items={items} id={id} />
        {more && <Link className="more-link" to="/faq">See all questions <ArrowIcon /></Link>}
      </div>
    </section>
  )
}
