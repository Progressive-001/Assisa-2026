import { useEffect, useRef, useState } from 'react'
import { STEPS } from '../../data/landingContent'
import { scrollToTarget } from '../../lib/smoothScroll'

// The five steps as a scrolling story: the text scrolls on the left while one picture on the right
// stays in view and builds up the request, step by step. Synthetic example.

function StepPicture({ step }: { step: number }) {
  const at = (n: number) => (step >= n ? ' is-on' : '')
  return (
    <div className="sv" aria-hidden="true">
      <div className="sv-top">
        <span>Request · Unauthorised debit</span>
        <em className={`sv-state s${step}`}>{['Verifying', 'Listening', 'Filling', 'Confirming', 'Pending'][step]}</em>
      </div>

      <div className={`sv-row sv-id${at(0)}`}>
        <span className="sv-dot is-ok">✓</span>
        <div><b>Identity checked by staff</b><span>Your bank’s method · nothing stored by Assisa Agent</span></div>
      </div>
      <div className={`sv-row sv-mode${at(0)}`}>
        <span className="sv-chips"><i className="is-on">Voice</i><i>Text</i><i>Touch</i><i>Staff</i></span>
      </div>

      <div className={`sv-said${at(1)}`}>
        <span>Customer</span>
        <p>“₦50,000 was deducted from my account yesterday and I don’t know why.”</p>
      </div>

      <dl className={`sv-fields${at(2)}`}>
        <div style={{ ['--i' as string]: 0 }}><dt>Complaint</dt><dd>Unauthorised debit</dd></div>
        <div style={{ ['--i' as string]: 1 }}><dt>Amount</dt><dd>₦50,000</dd></div>
        <div style={{ ['--i' as string]: 2 }}><dt>Date</dt><dd>27 Oct 2026 <em>“yesterday” · check</em></dd></div>
      </dl>

      <div className={`sv-confirm${at(3)}`}>
        <span className="sv-yes">✓ Yes, this is correct</span>
        <span className="sv-no">Something is wrong</span>
      </div>

      <div className={`sv-hand${at(4)}`}>
        <span className="sv-pill is-pending">Pending</span>
        <span className="sv-arrow">→</span>
        <span className="sv-pill">Submitted only when your system says so</span>
      </div>
    </div>
  )
}

/** `first`: less space above, when it is the first section under the page's heading. */
export default function StepScroller({ first = false }: { first?: boolean }) {
  const [active, setActive] = useState(0)
  const stepRefs = useRef<(HTMLElement | null)[]>([])

  // The step crossing the middle of the screen is the active one.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step))
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    stepRefs.current.forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [])

  const goTo = (index: number) => {
    const step = stepRefs.current[index]
    if (step) scrollToTarget(step, { block: 'center' })
  }

  return (
    <section id="how" className={`ps scr-sec${first ? ' is-first' : ''}`}>
      <div className="wrap">
        <header className="ps-head is-split rv">
          <div>
            <span className="ps-kicker">How it works</span>
            <h2>Five steps. Nothing sends itself.</h2>
          </div>
          <p>Follow one real example: a customer reporting a debit they don’t recognise. Each step also says what Assisa Agent will <i>never</i> do.</p>
        </header>

        <div className="scr" style={{ ['--p' as string]: active / (STEPS.length - 1) }}>
          <div className="scr-steps">
            {STEPS.map((step, index) => (
              <article
                key={step.n}
                ref={(el) => { stepRefs.current[index] = el }}
                data-step={index}
                className={`scr-step${active === index ? ' is-active' : ''}`}
              >
                <span className="scr-n">{step.n}</span>
                <span className="scr-tab">{step.tab}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                <p className="scr-never"><b>Never</b>{step.never}</p>
                <div className="scr-pic-inline"><StepPicture step={index} /></div>
              </article>
            ))}
          </div>

          <div className="scr-side">
            <div className="scr-sticky">
              <nav className="scr-nav" aria-label="Steps">
                {STEPS.map((step, index) => (
                  <button
                    key={step.n}
                    type="button"
                    className={active === index ? 'is-active' : index < active ? 'is-done' : undefined}
                    aria-current={active === index ? 'step' : undefined}
                    onClick={() => goTo(index)}
                  >
                    <span>{step.n}</span>{step.tab}
                  </button>
                ))}
              </nav>
              <StepPicture step={active} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
