import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import CtaBand from '../components/molecules/CtaBand'
import PageHero from '../components/molecules/PageHero'
import { SOLUTIONS, type Solution } from '../data/solutions'
import { usePageTitle } from '../router'

/** "What the customer said" → "what Assista fills in", for one sector (synthetic). */
function SaidToForm({ solution }: { solution: Solution }) {
  return (
    <div className="s2f" aria-label="Example: the customer’s words turned into form fields (synthetic data)">
      <div className="s2f-said">
        <span className="s2f-tag">Customer said</span>
        <p>“{solution.said}”</p>
      </div>
      <div className="s2f-arrow" aria-hidden="true"><ArrowIcon /></div>
      <div className="s2f-form">
        <span className="s2f-tag">Assista fills</span>
        <dl>
          {solution.fields.map((field) => (
            <div key={field.label}>
              <dt>{field.label}</dt>
              <dd>{field.value}{field.check && <em>check</em>}</dd>
            </div>
          ))}
        </dl>
        <span className="s2f-foot">Read back to the customer to confirm</span>
      </div>
    </div>
  )
}

const SAFEGUARDS = [
  { title: 'The customer confirms', body: 'Nothing is sent until the customer has seen or heard exactly what will be submitted.' },
  { title: 'No PIN, password or OTP', body: 'Never requested. Identity numbers go only through your approved secure process.' },
  { title: 'Submitted means submitted', body: 'Shown only after your system acknowledges it, with your own reference number.' },
]

export function SolutionScreen({ solution }: { solution: Solution }) {
  usePageTitle(`${solution.name} · Assista`)
  const isPilot = solution.status === 'First pilot'
  const others = SOLUTIONS.filter((item) => item.slug !== solution.slug)

  return (
    <>
      <PageHero
        kicker={`Solutions · ${solution.name} · ${isPilot ? 'First pilot' : 'Planned'}`}
        title={solution.headline}
        lede={solution.lede}
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">{isPilot ? 'Book a pilot session' : 'Become an early partner'} <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/product#demo">See the live demo</Link>
          </>
        }
        aside={<SaidToForm solution={solution} />}
      />

      {!isPilot && (
        <div className="wrap">
          <p className="planned-note">
            <span className="targets-tag">Planned</span>
            We are piloting with banks first. {solution.name} follows once the first workflow is proven. If your institution would like to shape it, talk to us.
          </p>
        </div>
      )}

      <section>
        <div className="wrap">
          <h2>Requests Assista can take{isPilot ? '' : ', once launched'}.</h2>
          <ul className="req-grid">
            {solution.requests.map((request) => (
              <li key={request.title} className={request.phase === 'First pilot' ? 'is-first' : ''}>
                <span className="req-phase">{request.phase}</span>
                <b>{request.title}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="yours">
            <div>
              <h2>What stays yours.</h2>
              <p className="lede">Assista improves how customers enter your process. It does not replace the process.</p>
            </div>
            <ul>
              {solution.yours.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <h2>The same safeguards in every sector.</h2>
          <div className="grid-3">
            {SAFEGUARDS.map((item) => (
              <article className="mode mode-dark tl-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
          <Link className="more-link" to="/security">How we handle security and privacy <ArrowIcon /></Link>
        </div>
      </section>

      <section>
        <div className="wrap">
          <h2>Other sectors.</h2>
          <SolutionCards items={others} />
        </div>
      </section>

      <CtaBand
        title={isPilot ? 'Map your first workflow with us.' : `Shape Assista for ${solution.name.toLowerCase()}.`}
        desc="A 45-minute working session with your sponsor, compliance and operations leads."
        cta={isPilot ? 'Book a pilot session' : 'Talk to us'}
      />
    </>
  )
}

function SolutionCards({ items }: { items: Solution[] }) {
  return (
    <ul className="sol-cards">
      {items.map((item) => (
        <li key={item.slug}>
          <Link to={`/solutions/${item.slug}`} className="sol-card">
            <span className="sol-top">
              <b>{item.name}</b>
              <em className={item.status === 'First pilot' ? 'is-first' : ''}>{item.status}</em>
            </span>
            <span className="sol-blurb">{item.blurb}</span>
            <span className="sol-said">“{item.said}”</span>
            <span className="sol-go">Explore <ArrowIcon /></span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function SolutionsIndexScreen() {
  usePageTitle('Solutions · Assista')
  return (
    <>
      <PageHero
        kicker="Solutions"
        title={<>Every institution runs on forms. <em>Assista works for all of them.</em></>}
        lede="Banks are our first pilot. The same assisted-service layer is designed for any institution where people must fill a form before they can get help."
      />
      <section className="tight-top">
        <div className="wrap">
          <SolutionCards items={SOLUTIONS} />
        </div>
      </section>
      <CtaBand title="Don’t see your sector?" desc="If your customers fill forms to get help, the same approach applies. Tell us about your workflow." cta="Talk to us" />
    </>
  )
}
