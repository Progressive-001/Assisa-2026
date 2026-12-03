import { STAFF_APP_URL } from '../../app/config'
import { ASSISA_AGENT, PRODUCTS } from '../../data/products'
import Link from '../atoms/Link'
import BrandLogo from '../molecules/BrandLogo'

// The same pages as the top menu, in the same groups. Staff sign in is under the brand.
const COLUMNS = [
  {
    // Product, Solutions and Pilot together, in the menu's order (one column, so the footer keeps its three groups).
    title: 'Explore',
    links: [
      ...PRODUCTS.map((product) => ({ label: product.name, to: product.to })),
      { label: 'How it works', to: `${ASSISA_AGENT.to}#how` },
      { label: 'Live demo', to: '/#demo' },
      { label: 'Solutions', to: '/solutions' },
      { label: 'Pilot programme', to: '/pilot' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Security', to: '/security' },
      { label: 'FAQ', to: '/faq' },
      { label: 'Privacy notice', to: '/privacy' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/company' },
      { label: 'Roadmap', to: '/company#roadmap' },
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
