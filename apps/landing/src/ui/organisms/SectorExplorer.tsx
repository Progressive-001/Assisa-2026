import { useState } from 'react'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import NavIcon from '../atoms/NavIcon'
import { SECTOR_ICON } from '../atoms/sectorIcons'
import type { Solution } from '../../data/solutions'

/**
 * The sectors as a large index on the left; pointing at one (or focusing or pressing it) shows, on the
 * right, what a customer there might say and what Assisa Agent would fill in. Synthetic examples.
 * The names are buttons, not links: a sector has no page of its own, only this example.
 */
export default function SectorExplorer({ sectors }: { sectors: Solution[] }) {
  const [index, setIndex] = useState(0)
  const sector = sectors[index]

  return (
    <div className="sx">
      <ul className="sx-list">
        {sectors.map((item, i) => (
          <li key={item.slug}>
            <button
              type="button"
              className={i === index ? 'is-active' : undefined}
              aria-current={i === index ? 'true' : undefined}
              onMouseEnter={() => setIndex(i)}
              onFocus={() => setIndex(i)}
              onClick={() => setIndex(i)}
            >
              <span className="sx-ic" aria-hidden="true"><NavIcon name={SECTOR_ICON[item.slug] ?? 'question'} /></span>
              <b>{item.name}</b>
              <span className={`status-badge${item.status === 'Planned' ? ' is-planned' : ''}`}>{item.status}</span>
            </button>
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
          <Link className="more-link" to="/contact">Discuss a pilot <ArrowIcon /></Link>
        </div>
      </div>
    </div>
  )
}
