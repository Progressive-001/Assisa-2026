import { useEffect, useState, type ReactNode } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import PageEnd from '../molecules/PageEnd'
import PageHero from '../molecules/PageHero'
import { CONTACT_EMAIL } from '../../data/site'

// What this website and "Try the demo" do with a visitor's details. Every statement here is what the
// code does today: the forms (apps/staff-app/server/contact.ts), the demo's understanding and voice
// (server/understand.ts, server/voiceProxy.ts), the counts (server/demoStats.ts) and the feedback
// (server/feedbackStore.ts). Change this page when any of those change.

const UPDATED = { iso: '2026-12-03', label: '3 December 2026' }

const GLANCE = [
  { key: 'forms', label: 'Forms', title: 'Used only to reply to you', body: 'Emailed to our team. Not saved in a database, and never sold.' },
  { key: 'demo', label: 'The demo', title: 'Made-up details only', body: 'We don’t keep what you say or type in the demo.' },
  { key: 'feedback', label: 'Feedback', title: 'Kept up to 12 months', body: 'To improve Assisa Agent, then removed automatically.' },
  { key: 'rights', label: 'Your choice', title: 'Ask, and it’s done', body: 'A copy, a correction or deletion, whenever you like.' },
]

const PROVIDERS = [
  { name: 'Vercel', does: 'Hosts this website and our server', gets: 'Everything you send passes through it' },
  { name: 'Resend', does: 'Emails the forms and feedback to our team', gets: 'What you write in a form or in feedback' },
  { name: 'OpenAI', does: 'Understands, transcribes and speaks in the demo', gets: 'Your message with private details removed, your spoken answers (only when your device cannot listen itself, and always for Pidgin), Assisa Agent’s lines' },
  { name: 'Google (Gemini)', does: 'A second voice for Assisa Agent in the demo', gets: 'Assisa Agent’s lines' },
  { name: 'Upstash', does: 'Keeps the demo’s counts and feedback', gets: 'Counts, one-way codes, feedback' },
]

type Part = { id: string; kicker: string; title: string; body: ReactNode }

const PARTS: Part[] = [
  {
    id: 'who',
    kicker: 'Who we are',
    title: 'Who is responsible for your details',
    body: (
      <p>
        This website and the demo are run by Assisa Technologies Limited, a company registered in Nigeria with the Corporate Affairs
        Commission (RC 10018844). On this page, “we”, “us” and “Assisa” mean that company. It decides how the details described here are
        used, and it is responsible for them.
      </p>
    ),
  },
  {
    id: 'forms',
    kicker: 'Contact forms',
    title: 'When you write to us',
    body: (
      <>
        <dl className="pv-facts">
          <dt>What we collect</dt>
          <dd>
            From <b>Request a pilot discussion</b>: your institution, your name and role, and your work email. From <b>Get started</b>, at
            the end of the demo: the same, plus the request you would start with and how many locations. With each, the page you sent it from.
          </dd>
          <dt>Why</dt>
          <dd>To reply to you and plan a conversation about Assisa. Nothing else: no newsletters, no marketing lists.</dd>
          <dt>Where it goes</dt>
          <dd>
            Our server checks the form and sends it as an email to the Assisa team through Resend, our email service, with your email as the
            reply-to address. It is not saved in a database, and our server’s logs record only whether the email was sent.
          </dd>
          <dt>Stopping spam</dt>
          <dd>
            We count how many messages each visitor sends in an hour, using a one-way code made from your network address (never the address
            itself). The count is deleted after the hour.
          </dd>
          <dt>How long we keep it</dt>
          <dd>
            Up to 12 months after our last exchange with you, then we delete the email. If your institution goes on to a pilot, the pilot’s
            agreement sets what is kept from then on.
          </dd>
        </dl>
      </>
    ),
  },
  {
    id: 'demo',
    kicker: 'Try the demo',
    title: 'When you try the demo',
    body: (
      <>
        <p className="pv-callout">
          The demo is made for made-up details. Each situation to play comes with its own, so please don’t use your real account numbers,
          card details or anything private.
        </p>
        <dl className="pv-facts">
          <dt>What you type</dt>
          <dd>
            Assisa Agent first reads your message in your browser and removes card numbers, PINs, OTPs and passwords. A BVN or NIN is taken only when the form has that box: it is typed by default, masked, never sent to OpenAI or the cloud voice, and read back as “ending 1234”. To understand what you
            mean, a copy goes to OpenAI with long numbers replaced by “[number]”, and your phone, account number, email, address and reference
            shown only as “given”. Your name and what happened are sent, so Assisa Agent can follow the conversation. These requests ask OpenAI not
            to store them.
          </dd>
          <dt>What you say</dt>
          <dd>
            If you talk, the demo listens without a tap, and you can interrupt Assisa. When your device can handle it (English), listening
            happens on your device and your voice does not leave it; only the words of your answer may be sent to be understood. Otherwise
            your browser records each answer until you pause and sends it to OpenAI to be turned into text, and Nigerian Pidgin always goes
            this way. This happens before private numbers are removed, so a number you say aloud reaches the speech service: one more reason
            to use made-up details. We don’t keep the recording. If listening isn’t available, you can type instead.
          </dd>
          <dt>Assisa Agent’s voice</dt>
          <dd>
            What it says, which can include the name you gave, is sent to OpenAI, or to Google’s Gemini, to be spoken. Lines your browser
            saves so they play faster next time never contain your name or details.
          </dd>
          <dt>What we keep</dt>
          <dd>
            Nothing from the conversation. It lives in your browser tab and is gone when you close it. Our server’s logs record timings and
            sizes, never words.
          </dd>
          <dt>What we count</dt>
          <dd>
            How many demos start, how far they get (hello, explain, check, done) and how many different people try it. A demo is known by a
            random code made for that one demo, and a person by a one-way code made from their network address, never the address itself. No
            names, nothing said. The one-way codes that let us count each person once are kept for 12 months, daily counts for about 13
            months, and the all-time totals, which are only numbers, for 3 years. The same kind of code limits how much of the demo each visitor can use in an hour.
          </dd>
        </dl>
      </>
    ),
  },
  {
    id: 'feedback',
    kicker: 'Feedback',
    title: 'When you give feedback',
    body: (
      <dl className="pv-facts">
        <dt>What we collect</dt>
        <dd>
          Your answers to the questions after the demo, what you write, which describes you best, and your email only if you choose to give
          it. With them, a few facts about your demo: how it ended, how many details were filled in, how many messages, how long it took, the
          situation you played, and whether you used a phone or a computer. Never anything you said in the demo.
        </dd>
        <dt>Why</dt>
        <dd>To learn whether Assisa Agent works for people, and what to improve next. If you gave your email, we may ask you more.</dd>
        <dt>Where it goes</dt>
        <dd>Emailed to the Assisa team through Resend, and kept in our database (Upstash) for our team to read.</dd>
        <dt>How long we keep it</dt>
        <dd>Up to 12 months, then it is removed automatically.</dd>
      </dl>
    ),
  },
  {
    id: 'device',
    kicker: 'On your device',
    title: 'In your browser',
    body: (
      <p>
        No advertising or tracking cookies. This site remembers whether you chose the light or dark look, and the demo remembers your voice
        settings, in your browser’s own storage. Both stay on your device, and clearing your browser’s data removes them.
      </p>
    ),
  },
  {
    id: 'providers',
    kicker: 'Service providers',
    title: 'Who helps us',
    body: (
      <>
        <p>
          These companies process details on our behalf, only to do the job beside their name. Some of them process data outside Nigeria.
        </p>
        <div className="pv-table" role="table" aria-label="Service providers">
          <div className="pv-row is-head" role="row">
            <span role="columnheader">Provider</span>
            <span role="columnheader">What it does for us</span>
            <span role="columnheader">What it receives</span>
          </div>
          {PROVIDERS.map((p) => (
            <div className="pv-row" role="row" key={p.name}>
              <b role="cell">{p.name}</b>
              <span role="cell" data-k="Does">{p.does}</span>
              <span role="cell" data-k="Receives">{p.gets}</span>
            </div>
          ))}
        </div>
      </>
    ),
  },
  {
    id: 'rights',
    kicker: 'Your rights',
    title: 'Your rights, and how to use them',
    body: (
      <>
        <p>
          We follow the principles of the Nigeria Data Protection Act 2023: collect only what we need, use it only for the reason we gave,
          keep it no longer than needed, and protect it while we have it.
        </p>
        <ul className="pv-list">
          <li>Ask for a copy of the details we hold about you.</li>
          <li>Ask us to correct them, or to delete them.</li>
          <li>Object to how we use them, or withdraw a choice you made.</li>
        </ul>
        <p>
          To ask, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, reply to any email from us, or
          write to us from the <Link to="/contact">contact page</Link>, and say what you would like.
          We reply within two working days. If you are not satisfied with our answer, you can complain to the Nigeria Data Protection
          Commission.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    kicker: 'Changes',
    title: 'When this page changes',
    body: (
      <p>
        When what we do changes, we update this page and the date at the top. It covers this website and the demo. A pilot with your
        institution runs under its own data agreement, approved by your teams before any real customer data is used.
      </p>
    ),
  },
]

export default function PrivacyScreen() {
  const [active, setActive] = useState(PARTS[0].id)

  // The part in the middle of the screen is highlighted in the side menu.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
      },
      { rootMargin: '-35% 0px -55% 0px' },
    )
    document.querySelectorAll('.pv-part').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <PageHero
        crumbs={[{ label: 'Resources' }, { label: 'Privacy' }]}
        title={<>Your details, <em>and what we do with them.</em></>}
        lede="A plain account of what this website and “Try the demo” collect, why, where it goes and how long it is kept."
        note={<>Last updated <time dateTime={UPDATED.iso}>{UPDATED.label}</time></>}
      />

      <section className="ps is-first pv-glance-wrap" aria-labelledby="pv-glance-title">
        <div className="wrap">
          <div className="pv-glance rv">
            <h2 id="pv-glance-title" className="ps-kicker">At a glance</h2>
            <ul>
              {GLANCE.map((g) => (
                <li key={g.key}>
                  <span className="pv-glance-label">{g.label}</span>
                  <b>{g.title}</b>
                  <span>{g.body}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="ps pv">
        <div className="wrap pv-grid">
          <nav className="faqp-nav pv-nav" aria-label="On this page">
            <span className="ps-kicker">On this page</span>
            <ul>
              {PARTS.map((part) => (
                <li key={part.id}>
                  <Link to={`#${part.id}`} className={active === part.id ? 'is-active' : undefined} aria-current={active === part.id ? 'true' : undefined}>
                    {part.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="pv-parts">
            {PARTS.map((part) => (
              <article key={part.id} id={part.id} className="pv-part rv" aria-labelledby={`${part.id}-title`}>
                <span className="ps-kicker">{part.kicker}</span>
                <h2 id={`${part.id}-title`}>{part.title}</h2>
                {part.body}
              </article>
            ))}
            <p className="pv-more">
              How Assisa will handle customer data in a pilot, from redaction to the audit trail, is on{' '}
              <Link to="/security">Security <ArrowIcon /></Link>
            </p>
          </div>
        </div>
      </section>

      <PageEnd
        next={{ title: 'Security', desc: 'What Assisa Agent may do with customer data, and what it never touches.', to: '/security' }}
        title="A question about your details?"
        desc="Ask us. We would rather answer it before you need to."
        cta="Contact us"
      />
    </>
  )
}
