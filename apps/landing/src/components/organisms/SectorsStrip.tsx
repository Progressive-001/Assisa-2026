import { SOLUTIONS } from '../../data/solutions'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'

// Banking is the first pilot; the other sectors are later roadmap phases. Each links to its page.
const [first, ...rest] = SOLUTIONS

export default function SectorsStrip() {
  return (
    <div className="sectors" aria-label="Who Assista is for">
      <div className="wrap sectors-in">
        <p className="sectors-label">One assisted-service layer for every institution that runs on forms</p>
        <ul className="sectors-list">
          <li className="is-first"><Link to={`/solutions/${first.slug}`}>{first.name} <span>First pilot</span></Link></li>
          <li className="sectors-next" aria-hidden="true">Next <ArrowIcon /></li>
          {rest.map((sector) => (
            <li key={sector.slug}><Link to={`/solutions/${sector.slug}`}>{sector.name}</Link></li>
          ))}
        </ul>
      </div>
    </div>
  )
}
