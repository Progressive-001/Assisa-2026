import { useState } from 'react'
import { FAQS } from '../../data/landingContent'

export default function FaqSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(null)

  return (
    <section id="faq">
      <div className="wrap">
        <h2>Questions institutions ask.</h2>
        <div className="faq">
          {FAQS.map((item, index) => (
            <div className={`faq-item${openFaq === index ? ' open' : ''}`} key={item.q}>
              <button
                className="faq-q"
                aria-expanded={openFaq === index}
                onClick={() => setOpenFaq(openFaq === index ? null : index)}
              >
                <span>{item.q}</span><span>{openFaq === index ? '−' : '+'}</span>
              </button>
              {openFaq === index && <div className="faq-a">{item.a}</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
