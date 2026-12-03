import { SOLUTIONS } from '../../data/solutions'
import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import NavIcon from '../atoms/NavIcon'
import { SECTOR_ICON } from '../atoms/sectorIcons'

// Banking is the first pilot and stays put; the sectors that come next drift past on a loop, out on
// the left and back in on the right, so the eye catches them. The motion pauses under the pointer or
// keyboard focus (to click one), and stops for visitors who ask for less motion. Banking links to its
// part of the Solutions page, and the others to "what comes next" on the same page.
const [first, ...rest] = SOLUTIONS

export default function SectorsStrip() {
  return (
    <div className="sectors" aria-label="Who Assisa Agent is for">
      <div className="wrap sectors-in">
        <p className="sectors-label">For every institution that runs on forms</p>
        <div className="sectors-row">
          <Link className="sectors-first" to="/solutions#banking">
            <span className="sectors-ic"><NavIcon name={SECTOR_ICON[first.slug] ?? 'question'} /></span>
            {first.name}
            <span className="sectors-badge">First pilot</span>
          </Link>
          <span className="sectors-next" aria-hidden="true">Next <ArrowIcon /></span>
          <div className="sectors-track">
            <div className="sectors-move">
              {[0, 1].map((copy) => (
                <ul key={copy} aria-hidden={copy === 1 || undefined}>
                  {rest.map((sector) => (
                    <li key={sector.slug}>
                      <Link to="/solutions#next" tabIndex={copy === 1 ? -1 : undefined}>
                        <span className="sectors-ic"><NavIcon name={SECTOR_ICON[sector.slug] ?? 'question'} /></span>
                        {sector.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
