import { useState } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import NavIcon from '../atoms/NavIcon'
import { SOLUTIONS } from '../../data/solutions'
import { SECTOR_ICON } from '../atoms/sectorIcons'

/**
 * Sectors as a large index on the left; pointing at one (or focusing it) shows, on the right, what a
 * customer there might say and what Assisa Agent would fill in. Each name links to its page. Synthetic examples.
 */
export default function SectorExplorer() {
  const [index, setIndex] = useState(0)
  const sector = SOLUTIONS[index]

  return (
    <div className="sx">
      <ul className="sx-list">
        {SOLUTIONS.map((item, i) => (
          <li key={item.slug}>
            <Link
              to={`/solutions/${item.slug}`}
              className={i === index ? 'is-active' : undefined}
              onMouseEnter={() => setIndex(i)}
              onFocus={() => setIndex(i)}
            >
              <span className="sx-ic" aria-hidden="true"><NavIcon name={SECTOR_ICON[item.slug] ?? 'question'} /></span>
              <b>{item.name}</b>
              <span className={`status-badge${item.status === 'Planned' ? ' is-planned' : ''}`}>{item.status}</span>
              <span className="sx-go" aria-hidden="true"><ArrowIcon /></span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="sx-preview" aria-live="polite">
        <div className="sx-sticky" key={sector.slug}>
          <span className="sx-k">{sector.blurb}</span>
          <p className="sx-said">“{sector.said}”</p>
          <div className="sx-form">
            <span className="sx-form-k">Assisa Agent fills</span>
            <dl>
              {sector.fields.map((field) => (
                <div key={field.label}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}{field.check && <em>check</em>}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Link className="more-link" to={`/solutions/${sector.slug}`}>Explore {sector.name.toLowerCase()} <ArrowIcon /></Link>
        </div>
      </div>
    </div>
  )
}
