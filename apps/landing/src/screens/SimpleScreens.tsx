import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CtaBand from '../components/molecules/CtaBand'
import PageHero from '../components/molecules/PageHero'
import ContactSection from '../components/organisms/ContactSection'
import FaqSection from '../components/organisms/FaqSection'
import { FAQS, FAQS_MORE } from '../data/landingContent'
import { usePageTitle } from '../router'
import { useToast } from '../toast'

export function FaqScreen() {
  usePageTitle('FAQ · Assista')
  return (
    <>
      <PageHero
        kicker="Resources · FAQ"
        title="Questions institutions ask."
        lede="Straight answers on scope, data, identity, languages and what a pilot asks of your team."
      />
      <FaqSection items={[...FAQS, ...FAQS_MORE]} title="Everything in one place." />
      <CtaBand title="Have a question that isn’t here?" desc="Bring it to a 45-minute working session with your team." cta="Talk to us" />
    </>
  )
}

const NEXT_STEPS = [
  { n: '1', title: 'We agree a time', body: 'With your sponsor, compliance and operations leads.' },
  { n: '2', title: 'We map one workflow', body: 'A 45-minute session: the request, its fields, and today’s process.' },
  { n: '3', title: 'You get a pilot plan', body: 'Scope, branches, approvals and what success must prove.' },
]

export function ContactScreen() {
  usePageTitle('Contact · Assista')
  const showToast = useToast()
  return (
    <>
      <ContactSection showToast={showToast} />
      <section className="tight-top">
        <div className="wrap">
          <ol className="next-steps">
            {NEXT_STEPS.map((step) => (
              <li key={step.n}>
                <span>{step.n}</span>
                <b>{step.title}</b>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}

export function NotFoundScreen() {
  usePageTitle('Page not found · Assista')
  return (
    <div className="page-hero not-found">
      <div className="wrap">
        <div className="kicker">404</div>
        <h1>This page doesn’t exist.</h1>
        <p className="lede">It may have moved, or the link may be wrong.</p>
        <div className="hero-actions">
          <Link className="btn btn-primary" to="/">Go to the home page <ArrowIcon /></Link>
        </div>
      </div>
    </div>
  )
}
