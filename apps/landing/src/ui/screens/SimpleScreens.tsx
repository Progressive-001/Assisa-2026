import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import CardGrid, { type Card } from '../molecules/CardGrid'
import ContactForm from '../molecules/ContactForm'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import SectionHead from '../molecules/SectionHead'
import FaqSection from '../organisms/FaqSection'
import { FAQ_GROUPS, FAQS } from '../../data/landingContent'
import { usePageTitle } from '../../app/router'

export function FaqScreen() {
  usePageTitle('FAQ · Assisa')
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Resources' }, { label: 'FAQ' }]}
        title="Questions institutions ask."
        lede="Straight answers on scope, data, identity, languages and what a pilot asks of your team."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Plan a trial <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/security">Security &amp; privacy</Link>
          </>
        }
      />
      {FAQ_GROUPS.map((group, index) => (
        <FaqSection
          key={group.id}
          id={`faq-${group.id}`}
          title={group.title}
          lede={group.lede}
          items={FAQS.filter((item) => item.group === group.id)}
          tight={index === 0}
        />
      ))}
      <PageEnd
        next={{ title: 'Security & privacy', desc: 'What AI may do, and what it never touches.', to: '/security' }}
        title="Still have a question?"
        desc="Bring it to the working session. We would rather hear it early."
      />
    </>
  )
}

const NEXT_STEPS: Card[] = [
  { key: '1', label: 'Step 1', title: 'We agree a time', body: 'With your sponsor and your compliance and operations leads.' },
  { key: '2', label: 'Step 2', title: 'We map one workflow', body: 'A 45-minute session: the request, its fields, and how it’s handled today.' },
  { key: '3', label: 'Step 3', title: 'You get a pilot plan', body: 'Scope, branches, approvals and what success must prove, so you can decide before you commit.' },
]

export function ContactScreen() {
  usePageTitle('Contact · Assisa')
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Contact' }]}
        title={<>Start with one workflow, <em>in one conversation.</em></>}
        lede="Try Assisa on one real workflow before anything is decided. In a 45-minute working session with your sponsor, compliance and operations leads, we map that workflow and agree what the pilot must prove, before it ever meets a real customer."
        aside={
          <div className="tile contact-card" id="pilot-contact">
            <div className="pc-label">Request a pilot discussion</div>
            <ContactForm />
          </div>
        }
      />
      <section className="tight-top">
        <div className="wrap">
          <SectionHead title="What happens next." lede="Three steps from a first conversation to a pilot plan you can take to your leadership." />
          <CardGrid columns={3} items={NEXT_STEPS} />
        </div>
      </section>
      <PageEnd next={{ title: 'Back to the home page', desc: 'See the live demo again, or start from the overview.', to: '/' }} />
    </>
  )
}

export function NotFoundScreen() {
  usePageTitle('Page not found · Assisa')
  return (
    <PageHero
      crumbs={[{ label: '404' }]}
      title="This page doesn’t exist."
      lede="It may have moved, or the link may be wrong."
      actions={
        <>
          <Link className="btn btn-primary" to="/">Go to the home page <ArrowIcon /></Link>
          <Link className="btn btn-ghost" to="/contact">Contact us</Link>
        </>
      }
    />
  )
}
