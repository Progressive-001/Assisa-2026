import NavIcon from '../../atoms/NavIcon'
import { SECTOR_ICON } from '../../atoms/sectorIcons'
import { SOLUTIONS } from '../../../data/solutions'

// Solutions page picture: what people say in every sector, drifting past. Synthetic examples.


function Row({ reverse }: { reverse?: boolean }) {
  const items = reverse ? [...SOLUTIONS].reverse() : SOLUTIONS
  return (
    <div className={`qm-row${reverse ? ' is-rev' : ''}`}>
      {[0, 1].map((copy) => (
        <ul key={copy} aria-hidden={copy === 1 || undefined}>
          {items.map((item) => (
            <li key={item.slug} className={item.status === 'First pilot' ? 'is-first' : undefined}>
              <span className="qm-ic"><NavIcon name={SECTOR_ICON[item.slug] ?? 'question'} /></span>
              <q>{item.said}</q>
              <span className="qm-who">{item.name}</span>
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}

export default function QuoteMarquee() {
  return (
    <div className="qm marquee" aria-label="What customers say, by sector (synthetic examples)">
      <Row />
      <Row reverse />
    </div>
  )
}
