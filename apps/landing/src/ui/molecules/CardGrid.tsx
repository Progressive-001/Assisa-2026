import type { ReactNode } from 'react'
import useSpotlight from '../../lib/hooks/useSpotlight'

export type Card = {
  key: string
  /** Short mono label above the title. Every card has one. */
  label: string
  title: string
  body?: ReactNode
  /** Extra content under the body: a list, chips, a link. */
  children?: ReactNode
  /** Optional icon beside the label. */
  icon?: ReactNode
  /** An id so menus can link straight to this card. */
  id?: string
  /** Lime outline for the card that matters most (the first pilot, the decision). */
  highlight?: boolean
  /** Card variant: "list" gives ✓ rows, "never" gives × rows. */
  tone?: 'list' | 'never'
}

type CardGridProps = {
  items: Card[]
  columns: 2 | 3 | 4
}

/**
 * The one card style for inner pages. Same surface, label, title size and spacing
 * as the home page cards, and the same spotlight: one card in focus at a time.
 */
export default function CardGrid({ items, columns }: CardGridProps) {
  const { ref, cardProps } = useSpotlight(items.length)

  return (
    <div ref={ref} className={`cards cols-${columns} spot`}>
      {items.map((item, index) => (
        <article
          key={item.key}
          id={item.id}
          className={[
            'mode mode-dark card',
            item.highlight ? 'is-decide' : '',
            item.tone === 'list' ? 'sec-list' : '',
            item.tone === 'never' ? 'sec-list is-never' : '',
          ].filter(Boolean).join(' ')}
          {...cardProps(index)}
        >
          <div className="card-head">
            {item.icon && <span className="part-ic">{item.icon}</span>}
            <div className="pc-label">{item.label}</div>
          </div>
          <h3>{item.title}</h3>
          {item.body && <p className="card-body">{item.body}</p>}
          {item.children}
        </article>
      ))}
    </div>
  )
}
