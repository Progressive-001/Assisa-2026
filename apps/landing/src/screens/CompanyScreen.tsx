import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CardGrid, { type Card } from '../components/molecules/CardGrid'
import PageEnd from '../components/molecules/PageEnd'
import PageHero from '../components/molecules/PageHero'
import SectionHead from '../components/molecules/SectionHead'
import { usePageTitle } from '../router'

// Vision, principles and roadmap from PRD v1.2: §1, §6, §30, §31 and §33.

const PRINCIPLES: Card[] = [
  { key: 'access', label: 'Accessibility', title: 'Accessibility is the core', body: 'Built first for the people forms leave behind: elderly customers, low literacy, disabilities, unfamiliar language.' },
  { key: 'people', label: 'Human in the loop', title: 'AI assists, people decide', body: 'AI organises information. Staff review it, the customer confirms it, and the institution decides.' },
  { key: 'honest', label: 'Honesty', title: 'Honest by design', body: 'Never “Submitted” without acknowledgement, never an invented reference, never a guess shown as fact.' },
  { key: 'evidence', label: 'Evidence', title: 'Prove it, then grow', body: 'One workflow at a time, measured against today’s process, before anything expands.' },
]

const ROADMAP: Card[] = [
  { key: 'p1', label: 'Phase 1 · Now', title: 'Bank complaint intake', body: 'One complaint workflow in 2–3 bank branches, measured against the current manual process.', highlight: true },
  { key: 'p2', label: 'Phase 2 · Next', title: 'More bank services', body: 'Card replacement, account updates, transaction disputes, statement requests, and approved identity handoff.' },
  { key: 'p3', label: 'Phase 3 · Later', title: 'Other institutions', body: 'Insurance, healthcare, telecom, government, utilities and education.' },
  { key: 'p4', label: 'Phase 4 · Vision', title: 'Universal assisted service', body: 'An accessibility layer between people and every institution they depend on.' },
]

export default function CompanyScreen() {
  usePageTitle('Company · Assista')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Company' }]}
        title={<>People shouldn’t have to understand how an institution works <em>to get help from it.</em></>}
        lede="Assista is building an accessibility layer between people and institutions. The institution defines the information it needs. The customer explains what they need. Assista translates between the two."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Book a pilot session <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="#roadmap">See the roadmap</Link>
          </>
        }
      />

      <section className="tight-top">
        <div className="wrap">
          <SectionHead title="What we believe." lede="Four principles that decide what we build, and what we refuse to build." />
          <CardGrid columns={4} items={PRINCIPLES} />
        </div>
      </section>

      <section id="roadmap">
        <div className="wrap">
          <SectionHead title="Where we are going." lede="We start with one bank workflow and earn the right to grow, sector by sector." />
          <CardGrid columns={4} items={ROADMAP} />
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="tile about-note">
            <SectionHead title="Who we are." lede="Assista is a working name; the final brand will be decided later. The product is led by Emmanuel, Product Owner, and is preparing its first bank pilot." />
            <Link className="btn btn-ghost" to="/contact">Contact us <ArrowIcon /></Link>
          </div>
        </div>
      </section>

      <PageEnd
        next={{ title: 'Pilot programme', desc: 'How a first pilot runs, week by week.', to: '/pilot' }}
        title="Why should the customer have to fill this form at all?"
        desc="Help us prove there is a better way, starting with one workflow."
      />
    </>
  )
}
