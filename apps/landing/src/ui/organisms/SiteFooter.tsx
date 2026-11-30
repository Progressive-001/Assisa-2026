import { STAFF_APP_URL } from '../../app/config'
import { ASSISA_AGENT, PRODUCTS } from '../../data/products'
import Link from '../atoms/Link'
import BrandLogo from '../molecules/BrandLogo'

const COLUMNS = [
  {
    title: 'Products',
    links: [
      ...PRODUCTS.map((product) => ({ label: product.name, to: product.to })),
      { label: 'How it works', to: `${ASSISA_AGENT.to}#how` },
      { label: 'Live demo', to: '/#demo' },
      { label: 'Integrations', to: `${ASSISA_AGENT.to}#connect` },
      { label: 'The conversation', to: `${ASSISA_AGENT.to}/conversation` },
      { label: 'Filing & tracking', to: `${ASSISA_AGENT.to}/filing` },
      { label: 'Security', to: '/security' },
    ],
  },
  {
    title: 'Solutions',
    links: [
      { label: 'Banking', to: '/solutions/banking' },
      { label: 'Insurance', to: '/solutions/insurance' },
      { label: 'Healthcare', to: '/solutions/healthcare' },
      { label: 'Government', to: '/solutions/government' },
      { label: 'All sectors', to: '/solutions' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Home', to: '/' },
      { label: 'About', to: '/company' },
      { label: 'Roadmap', to: '/company#roadmap' },
      { label: 'Pilot programme', to: '/pilot' },
      { label: 'FAQ', to: '/faq' },
      { label: 'Contact', to: '/contact' },
    ],
  },
]

export default function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot">
          <div className="foot-brand">
            <BrandLogo to="/" />
            <p>Assisa makes forms easy. Our first product, Assisa Agent, fills a bank’s form from what the customer says.</p>
            <a className="foot-signin" href={STAFF_APP_URL}>Staff sign in</a>
          </div>

          {COLUMNS.map((col) => (
            <nav className="foot-col" key={col.title} aria-label={col.title}>
              <h4>{col.title}</h4>
              <ul>
                {col.links.map((link) => (
                  <li key={link.label}><Link to={link.to}>{link.label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="foot-bottom">
          <span className="foot-legal">
            © 2026 Assisa Technologies Limited
            <Link to="/privacy">Privacy notice</Link>
          </span>
          <p>This site describes a product preparing for its first pilot. It does not constitute legal, regulatory, or security advice or certification.</p>
        </div>
      </div>
    </footer>
  )
}
