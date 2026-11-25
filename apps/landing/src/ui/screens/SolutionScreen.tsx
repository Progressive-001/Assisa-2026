import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import NavIcon from '../atoms/NavIcon'
import Features, { type Feature } from '../molecules/Features'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import SectorExplorer from '../organisms/SectorExplorer'
import QuoteMarquee from '../organisms/visuals/QuoteMarquee'
import { SECTOR_ICON } from '../atoms/sectorIcons'
import { SOLUTIONS, type Solution } from '../../data/solutions'
import { TRY_DEMO_URL } from '../../app/config'
import { usePageTitle } from '../../app/router'

const BARS = [8, 16, 24, 14, 28, 20, 10, 18, 26, 12, 6, 16]

/** "What the customer said" → "what Assisa Agent fills in", for one sector (synthetic). */
function SaidToForm({ solution }: { solution: Solution }) {
  return (
    <div className="s2f2" aria-label="Example: the customer’s words turned into form fields (synthetic data)">
      <div className="s2f2-said">
        <span className="s2f2-k"><i />Customer said</span>
        <p>“{solution.said}”</p>
        <div className="fv-wave" aria-hidden="true">
          {BARS.map((h, i) => <i key={i} style={{ ['--h' as string]: `${h}px`, ['--i' as string]: i }} />)}
        </div>
      </div>
      <div className="s2f2-beam" aria-hidden="true"><i /><ArrowIcon /></div>
      <div className="s2f2-form">
        <div className="s2f2-top"><span>{solution.name} · request form</span><em>Assisa Agent fills</em></div>
        <dl>
          {solution.fields.map((field, i) => (
            <div key={field.label} style={{ ['--i' as string]: i }}>
              <dt>{field.label}</dt>
              <dd>{field.value}{field.check && <em>check</em>}</dd>
            </div>
          ))}
        </dl>
        <span className="s2f2-foot">Read back to the customer to confirm · Synthetic example</span>
      </div>
    </div>
  )
}

const SAFEGUARDS: Feature[] = [
  { key: 'confirm', icon: 'check', title: 'The customer confirms first', body: 'Nothing is sent until the customer has seen or heard it and said yes.' },
  { key: 'secrets', icon: 'shield', title: 'No PIN, password or OTP', body: 'Never requested. If one is shared, it is removed before Assisa Agent reads it.' },
  { key: 'honest', icon: 'flag', title: 'Honest status', body: '“Submitted” appears only when your system acknowledges it.' },
]

export function SolutionScreen({ solution }: { solution: Solution }) {
  usePageTitle(`${solution.name} · Assisa`)
  const isPilot = solution.status === 'First pilot'
  const others = SOLUTIONS.filter((item) => item.slug !== solution.slug)

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Solutions', to: '/solutions' }, { label: solution.name }]}
        status={solution.status}
        title={solution.headline}
        lede={solution.lede}
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">{isPilot ? 'Plan a trial' : 'Talk to us'} <ArrowIcon /></Link>
            <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
          </>
        }
        note={isPilot ? undefined : `We are piloting with banks first. ${solution.name} follows once the first workflow is proven; if your institution would like to shape it, talk to us.`}
        visual={<SaidToForm solution={solution} />}
      />

      <PageSection
        className="is-first"
        kicker={isPilot ? 'Scope' : 'Possible scope'}
        title={isPilot ? 'Requests it handles.' : 'Requests it could handle.'}
        lede={isPilot ? 'One workflow first, chosen with you. More services follow once it is proven.' : 'Examples of where Assisa Agent could help. Each one is scoped with the institution before it is built.'}
      >
        <ul className="reqs">
          {solution.requests.map((request, index) => (
            <li key={request.title} className={`rv${request.phase === 'First pilot' ? ' is-first' : ''}`} style={{ ['--d' as string]: `${index * 60}ms` }}>
              <span>{request.phase}</span>
              <b>{request.title}</b>
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection kicker="Boundaries" title="What stays yours." lede="Assisa Agent improves how customers enter your process. It does not replace the process.">
        <ul className="keeps">
          {solution.yours.map((item, index) => (
            <li key={item} className="rv" style={{ ['--d' as string]: `${index * 70}ms` }}>
              <span aria-hidden="true"><NavIcon name="shield" /></span>{item}
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection
        kicker="In every sector"
        title="The same safeguards, everywhere."
        lede={<>The full detail is on <Link className="inline-link" to="/security">Security</Link>.</>}
      >
        <Features columns={3} items={SAFEGUARDS} />
        <nav className="sector-links rv" aria-label="Other sectors">
          <span>Other sectors</span>
          <ul>
            {others.map((item) => (
              <li key={item.slug}>
                <Link to={`/solutions/${item.slug}`}>
                  <NavIcon name={SECTOR_ICON[item.slug] ?? 'question'} />
                  {item.name}
                  {item.status === 'First pilot' && <em className="status-badge">First pilot</em>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </PageSection>

      <PageEnd
        next={
          isPilot
            ? { title: 'Security', desc: 'What Assisa Agent may do with customer data, and what it never touches.', to: '/security' }
            : { title: 'Banking, the first pilot', desc: 'See how the first workflow is being proven.', to: '/solutions/banking' }
        }
        title={isPilot ? 'Map your first workflow.' : `Shape Assisa Agent for ${solution.name.toLowerCase()}.`}
        desc={isPilot ? 'Choose the complaint type, and we will show how Assisa Agent would handle it.' : 'Early partners help decide which workflow comes first.'}
        cta={isPilot ? 'Plan a trial' : 'Talk to us'}
      />
    </>
  )
}

export function SolutionsIndexScreen() {
  usePageTitle('Solutions · Assisa')
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Solutions' }]}
        title={<>Every institution runs on forms. <em>Assisa works for all of them.</em></>}
        lede="Banks are our first pilot. The same assisted-service layer is designed for any institution where people must fill a form before they can get help."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Plan a trial <ArrowIcon /></Link>
            <Link className="btn btn-ghost btn-lg" to="/solutions/banking">See banking</Link>
          </>
        }
        visual={<QuoteMarquee />}
      />
      <PageSection
        className="is-first"
        kicker="Sectors"
        title="Choose your sector."
        lede="Banking is our first pilot. The others are planned, and each will start with one workflow. Point at a sector to see what Assisa Agent would fill in."
      >
        <SectorExplorer />
      </PageSection>
      <PageEnd
        next={{ title: 'Banking, the first pilot', desc: 'Where Assisa Agent is being proven first.', to: '/solutions/banking' }}
        title="Don’t see your sector?"
        desc="If your customers fill forms to get help, the same approach applies. Tell us about your workflow."
        cta="Talk to us"
      />
    </>
  )
}
