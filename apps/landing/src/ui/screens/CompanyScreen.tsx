import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import Steps, { type StepItem } from '../molecules/Steps'
import Manifesto, { type Principle } from '../organisms/Manifesto'
import { usePageTitle } from '../../app/router'

// Vision, principles and roadmap from PRD v1.2: §1, §6, §30, §31 and §33.

const PRINCIPLES: Principle[] = [
  { key: 'access', icon: 'wave', label: 'Accessibility', title: 'Accessibility is the core.', body: 'Built first for people who find forms hard: elderly customers, low literacy, disabilities, unfamiliar language.' },
  { key: 'people', icon: 'check', label: 'Human in the loop', title: 'Assisa helps, people decide.', body: 'Assisa Agent organises information. Staff review it, the customer confirms it, and the institution decides.' },
  { key: 'honest', icon: 'flag', label: 'Honesty', title: 'Honest by design.', body: 'Never “Submitted” without acknowledgement, never an invented reference, never a guess shown as fact.' },
  { key: 'evidence', icon: 'chart', label: 'Evidence', title: 'Prove it, then grow.', body: 'One workflow at a time, measured against today’s process, before anything expands.' },
]

const ROADMAP: StepItem[] = [
  { key: 'p1', when: 'Phase 1', title: 'Bank complaint intake', body: 'One complaint workflow in 2–3 bank branches, measured against the current manual process.' },
  { key: 'p2', when: 'Phase 2 · Next', title: 'More bank services', body: 'Card replacement, account updates, transaction disputes, statement requests, and approved identity handoff.' },
  { key: 'p3', when: 'Phase 3 · Later', title: 'Other institutions', body: 'Insurance, healthcare, telecom, government, utilities and education.' },
  { key: 'p4', when: 'Phase 4 · Vision', title: 'Universal assisted service', body: 'An accessibility layer between people and every institution they depend on.' },
]

export default function CompanyScreen() {
  usePageTitle('Company · Assisa')

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Company' }]}
        title={<>People shouldn’t have to understand how an institution works <em>to get help from it.</em></>}
        lede="Assisa is building an accessibility layer between people and institutions. The institution defines the information it needs. The customer explains what they need. Assisa Agent, our first product, translates between the two."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Plan a trial <ArrowIcon /></Link>
            <Link className="btn btn-ghost btn-lg" to="#roadmap">See the roadmap</Link>
          </>
        }
      />

      <PageSection className="is-first" kicker="Principles" title="What we believe." lede="Four principles that decide what we build, and what we refuse to build.">
        <Manifesto items={PRINCIPLES} />
      </PageSection>

      <PageSection id="roadmap" kicker="Roadmap" title="Where we are going." lede="We start with one bank workflow and earn the right to grow, sector by sector.">
        <Steps items={ROADMAP} label="Roadmap" current={0} />
      </PageSection>

      <PageSection kicker="Who we are" title="A small team, preparing its first bank pilot." head="center">
        <div className="whois rv">
          <p>Assisa is a registered company, Assisa Technologies Limited.</p>
          <p>Our first product, Assisa Agent, makes forms easier for an institution’s customers: they say what they need, and the form is filled in as they speak.</p>
          <p>The product is led by Emmanuel, Product Owner.</p>
          <Link className="btn btn-ghost btn-lg" to="/contact">Contact us <ArrowIcon /></Link>
        </div>
      </PageSection>

      <PageEnd
        next={{ title: 'Pilot programme', desc: 'How a first pilot runs, week by week.', to: '/pilot' }}
        title="Why should filling in this form be the hard part?"
        desc="Help us prove there is a better way, starting with one workflow."
      />
    </>
  )
}
