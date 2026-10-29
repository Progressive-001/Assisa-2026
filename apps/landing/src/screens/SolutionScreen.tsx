import ArrowIcon from '../components/atoms/ArrowIcon'
import Link from '../components/atoms/Link'
import PageEnd from '../components/molecules/PageEnd'
import PageHero from '../components/molecules/PageHero'
import SectionHead from '../components/molecules/SectionHead'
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
        <span className="s2f-foot">Read back to the customer to confirm · Synthetic example</span>
      </div>
    </div>
  )
}

function SolutionCards({ items }: { items: Solution[] }) {
  return (
    <ul className="sol-cards">
      {items.map((item) => (
        <li key={item.slug}>
          <Link to={`/solutions/${item.slug}`} className="tile sol-card">
            <span className="sol-top">
              <b>{item.name}</b>
              <span className={`status-badge${item.status === 'Planned' ? ' is-planned' : ''}`}>{item.status}</span>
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

export function SolutionScreen({ solution }: { solution: Solution }) {
  usePageTitle(`${solution.name} · Assista`)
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
            <Link className="btn btn-primary" to="/contact">{isPilot ? 'Book a pilot session' : 'Talk to us'} <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/">Try the live demo</Link>
          </>
        }
        note={isPilot ? undefined : `We are piloting with banks first. ${solution.name} follows once the first workflow is proven; if your institution would like to shape it, talk to us.`}
      />

      <section className="tight-top">
        <div className="wrap">
          <SectionHead title="Words in, form out." lede="What a customer might say, and what Assista prepares for staff to review and the customer to confirm." />
          <SaidToForm solution={solution} />
        </div>
      </section>

      <section>
        <div className="wrap">
          <SectionHead
            title={isPilot ? 'Requests it handles.' : 'Requests it could handle.'}
            lede={isPilot ? 'One workflow first, chosen with you. More services follow once it is proven.' : 'Examples of where Assista could help. Each one is scoped with the institution before it is built.'}
          />
          <ul className="req-grid">
            {solution.requests.map((request) => (
              <li key={request.title} className={`tile${request.phase === 'First pilot' ? ' is-first' : ''}`}>
                <span className="req-phase">{request.phase}</span>
                <b>{request.title}</b>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="tile yours">
            <SectionHead title="What stays yours." lede="Assista improves how customers enter your process. It does not replace the process." />
            <ul>
              {solution.yours.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="tight-top">
        <div className="wrap">
          <div className="tile safeguard-line">
            <div>
              <div className="pc-label">The same safeguards in every sector</div>
              <p className="tile-lede">The customer confirms before anything is sent. No PIN, password or OTP is ever requested. “Submitted” appears only when your system acknowledges it.</p>
            </div>
            <Link className="more-link" to="/security">Security &amp; privacy <ArrowIcon /></Link>
          </div>
          <nav className="sector-links" aria-label="Other sectors">
            <span>Other sectors</span>
            <ul>
              {others.map((item) => (
                <li key={item.slug}>
                  <Link to={`/solutions/${item.slug}`}>
                    {item.name}
                    {item.status === 'First pilot' && <em className="status-badge">First pilot</em>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </section>

      <PageEnd
        next={
          isPilot
            ? { title: 'Security & privacy', desc: 'What AI may do, and what it never touches.', to: '/security' }
            : { title: 'Banking, the first pilot', desc: 'See how the first workflow is being proven.', to: '/solutions/banking' }
        }
        title={isPilot ? 'Map your first workflow.' : `Shape Assista for ${solution.name.toLowerCase()}.`}
        desc={isPilot ? 'Choose the complaint type, and we will show how Assista would handle it.' : 'Early partners help decide which workflow comes first.'}
        cta={isPilot ? 'Book a pilot session' : 'Talk to us'}
      />
    </>
  )
}

export function SolutionsIndexScreen() {
  usePageTitle('Solutions · Assista')
  return (
    <>
      <PageHero
        crumbs={[{ label: 'Solutions' }]}
        title={<>Every institution runs on forms. <em>Assista works for all of them.</em></>}
        lede="Banks are our first pilot. The same assisted-service layer is designed for any institution where people must fill a form before they can get help."
        actions={
          <>
            <Link className="btn btn-primary" to="/contact">Book a pilot session <ArrowIcon /></Link>
            <Link className="btn btn-ghost" to="/solutions/banking">See banking</Link>
          </>
        }
      />
      <section className="tight-top">
        <div className="wrap">
          <SectionHead title="Choose your sector." lede="Banking is our first pilot. The others are planned, and each will start with one workflow." />
          <SolutionCards items={SOLUTIONS} />
        </div>
      </section>
      <PageEnd
        next={{ title: 'Banking, the first pilot', desc: 'Where Assista is being proven first.', to: '/solutions/banking' }}
        title="Don’t see your sector?"
        desc="If your customers fill forms to get help, the same approach applies. Tell us about your workflow."
        cta="Talk to us"
      />
    </>
  )
}
