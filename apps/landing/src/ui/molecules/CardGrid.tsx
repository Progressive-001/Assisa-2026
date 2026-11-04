import type { ReactNode } from 'react'

export type Card = {
  key: string
  /** Short mono label above the title. Every item has one. */
  label: string
  title: string
  body?: ReactNode
  /** Extra content under the body: a list, chips, a link. */
  children?: ReactNode
  /** Optional icon beside the label. */
  icon?: ReactNode
  /** An id so menus can link straight to this item. */
  id?: string
  /** The item that matters most (the first pilot, the decision): lit from the start. */
  highlight?: boolean
  /** "list" gives ✓ rows, "never" gives × rows. */
  tone?: 'list' | 'never'
}

type CardGridProps = {
  items: Card[]
  columns: 2 | 3 | 4
}

/**
 * The inner pages' way of listing things, without boxes. Two or three items become a ledger: ruled
 * rows with a large index, the heading and the text side by side. Four become a rail: open columns
 * divided by hairlines. Hover or keyboard focus lights an item with a lime bar.
 */
export default function CardGrid({ items, columns }: CardGridProps) {
  const layout = columns === 4 ? 'rail' : 'ledger'

  return (
    <ol className={`ledger is-${layout}`}>
      {items.map((item, index) => (
        <li
          key={item.key}
          id={item.id}
          className={[
            'ledger-item',
            item.highlight ? 'is-key' : '',
            item.tone === 'list' ? 'sec-list' : '',
            item.tone === 'never' ? 'sec-list is-never' : '',
          ].filter(Boolean).join(' ')}
        >
          <span className="ledger-n" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <div className="ledger-head">
            <div className="pc-label ledger-label">{item.icon && <span className="part-ic">{item.icon}</span>}{item.label}</div>
            <h3>{item.title}</h3>
          </div>
          {(item.body || item.children) && (
            <div className="ledger-body">
              {item.body && <p>{item.body}</p>}
              {item.children}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
