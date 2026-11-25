import { useEffect, useState } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import ContactForm from '../molecules/ContactForm'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import Steps, { type StepItem } from '../molecules/Steps'
import { FaqList } from '../organisms/FaqSection'
import { FAQ_GROUPS, FAQS } from '../../data/landingContent'
import { usePageTitle } from '../../app/router'

export function FaqScreen() {
  usePageTitle('FAQ · Assisa')
  const [active, setActive] = useState<string>(FAQ_GROUPS[0].id)

  // The topic in the middle of the screen is highlighted in the side menu.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive((entry.target as HTMLElement).dataset.group ?? '')
        }
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    document.querySelectorAll('.faqp-group').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Resources' }, { label: 'FAQ' }]}
        title={<>Questions institutions <em>ask.</em></>}
        lede="Straight answers on scope, data, identity, languages and what a pilot asks of your team."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Plan a trial <ArrowIcon /></Link>
            <Link className="btn btn-ghost btn-lg" to="/security">Security</Link>
          </>
        }
      />

      <section className="ps is-first faqp">
        <div className="wrap faqp-grid">
          <nav className="faqp-nav" aria-label="FAQ topics">
            <span className="ps-kicker">Topics</span>
            <ul>
              {FAQ_GROUPS.map((group) => (
                <li key={group.id}>
                  <Link to={`#faq-${group.id}`} className={active === group.id ? 'is-active' : undefined} aria-current={active === group.id ? 'true' : undefined}>
                    {group.title.replace(/\.$/, '')}
                    <span>{FAQS.filter((item) => item.group === group.id).length}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="faqp-groups">
            {FAQ_GROUPS.map((group) => (
              <div key={group.id} id={`faq-${group.id}`} data-group={group.id} className="faqp-group rv">
                <header>
                  <h2>{group.title}</h2>
                  <p>{group.lede}</p>
                </header>
                <FaqList items={FAQS.filter((item) => item.group === group.id)} id={`faq-${group.id}`} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <PageEnd
        next={{ title: 'Security', desc: 'What Assisa Agent may do with customer data, and what it never touches.', to: '/security' }}
        title="Still have a question?"
        desc="Bring it to the working session. We would rather hear it early."
      />
    </>
  )
}

const NEXT_STEPS: StepItem[] = [
  { key: '1', when: 'Step 1', title: 'We agree a time', body: 'With your sponsor and your compliance and operations leads.' },
  { key: '2', when: 'Step 2', title: 'We map one workflow', body: 'A 45-minute session: the request, its fields, and how it’s handled today.' },
  { key: '3', when: 'Step 3', title: 'You get a pilot plan', body: 'Scope, branches, approvals and what success must prove, so you can decide before you commit.' },
]

export function ContactScreen() {
  usePageTitle('Contact · Assisa')
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Contact' }]}
        title={<>Start with one workflow, <em>in one conversation.</em></>}
        lede="Try Assisa Agent on one real workflow before anything is decided. In a 45-minute working session with your sponsor, compliance and operations leads, we map that workflow and agree what the pilot must prove, before it ever meets a real customer."
        aside={
          <div className="contact-card" id="pilot-contact">
            <div className="pc-label">Request a pilot discussion</div>
            <ContactForm />
          </div>
        }
      />
      <PageSection className="is-first" kicker="After you write" title="What happens next." lede="Three steps from a first conversation to a pilot plan you can take to your leadership.">
        <Steps items={NEXT_STEPS} label="What happens next" />
      </PageSection>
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
          <Link className="btn btn-primary btn-lg" to="/">Go to the home page <ArrowIcon /></Link>
          <Link className="btn btn-ghost btn-lg" to="/contact">Contact us</Link>
        </>
      }
    />
  )
}
