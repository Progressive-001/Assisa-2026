import type { ReactNode } from 'react'
import NavIcon, { type NavIconName } from '../atoms/NavIcon'

export type Feature = {
  key: string
  icon?: NavIconName
  /** Short label above the title. */
  label?: string
  /** A mark shown first, above everything else in the column (for example the "Being built" badge). */
  badge?: ReactNode
  title: string
  body?: ReactNode
  /** Extra content under the body: points, a link. */
  children?: ReactNode
  id?: string
}

/** Open feature columns: an icon, a title and a paragraph, separated by space rather than boxes. */
export default function Features({ items, columns = 3 }: { items: Feature[]; columns?: 2 | 3 | 4 }) {
  return (
    <ul className={`feat cols-${columns}`}>
      {items.map((item, index) => (
        <li key={item.key} id={item.id} className="feat-i rv" style={{ ['--d' as string]: `${index * 70}ms` }}>
          {item.icon && (
            <span className="feat-ic" aria-hidden="true"><NavIcon name={item.icon} /></span>
          )}
          {item.badge && <div className="feat-badge">{item.badge}</div>}
          {item.label && <span className="feat-label">{item.label}</span>}
          <h3>{item.title}</h3>
          {item.body && <p>{item.body}</p>}
          {item.children}
        </li>
      ))}
    </ul>
  )
}

/** A short list of points with check marks, used under a feature. */
export function Points({ items, tone = 'yes' }: { items: string[]; tone?: 'yes' | 'no' }) {
  return (
    <ul className={`pts is-${tone}`}>
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  )
}
