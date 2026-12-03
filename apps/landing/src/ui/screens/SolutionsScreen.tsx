import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import NavIcon from '../atoms/NavIcon'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import PageSection from '../molecules/PageSection'
import SectorExplorer from '../organisms/SectorExplorer'
import QuoteMarquee from '../organisms/visuals/QuoteMarquee'
import { BANKING, SOLUTIONS, type Solution } from '../../data/solutions'
import { TRY_DEMO_URL } from '../../app/config'

// One page for every sector: banking first and in full (the first pilot), then the sectors that come
// next as one short strip. (There used to be a page for each sector; the addresses redirect here.)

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

const [banking, ...others] = SOLUTIONS

export default function SolutionsScreen() {
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Solutions' }]}
        title={<>Banks first. <em>Then every institution that runs on forms.</em></>}
        lede="Banks are our first pilot. The same assisted-service layer is designed for any institution where people must fill a form before they can get help."
        actions={
          <>
            <Link className="btn btn-primary btn-lg" to="/contact">Discuss a pilot <ArrowIcon /></Link>
            <a className="btn btn-ghost btn-lg" href={TRY_DEMO_URL}>Try the demo</a>
          </>
        }
        visual={<QuoteMarquee />}
      />

      <PageSection id="banking" className="is-first" kicker="Banking · first pilot" title="Requests it handles." lede={BANKING.lede}>
        <SaidToForm solution={banking} />
        <ul className="reqs">
          {BANKING.requests.map((request, index) => (
            <li key={request.title} className={`rv${request.phase === 'First pilot' ? ' is-first' : ''}`} style={{ ['--d' as string]: `${index * 60}ms` }}>
              <span>{request.phase}</span>
              <b>{request.title}</b>
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection
        kicker="Boundaries"
        title="What stays yours."
        lede={
          <>
            Assisa Agent improves how customers enter your process. It does not replace the process. The data rules are on{' '}
            <Link className="inline-link" to="/security#sensitive">Security</Link>.
          </>
        }
      >
        <ul className="keeps">
          {BANKING.yours.map((item, index) => (
            <li key={item} className="rv" style={{ ['--d' as string]: `${index * 70}ms` }}>
              <span aria-hidden="true"><NavIcon name="shield" /></span>{item}
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection
        id="next"
        kicker="Other sectors"
        title="What comes next."
        lede="Each will start with one workflow, scoped with the institution before it is built. Point at a sector to see what Assisa Agent would fill in."
      >
        <SectorExplorer sectors={others} />
      </PageSection>

      <PageEnd
        next={{ title: 'Pilot programme', desc: 'How a first pilot runs, week by week.', to: '/pilot' }}
        title="Map your first workflow."
        desc="Choose the complaint type, and we will show how Assisa Agent would handle it. If your sector is not here, tell us about your workflow."
      />
    </>
  )
}
