import NavIcon, { type NavIconName } from '../atoms/NavIcon'

export type Principle = { key: string; icon: NavIconName; label: string; title: string; body: string }

/**
 * Principles as a ruled list: number and statement on the left, the explanation lined up with the
 * section's intro on the right. Every row is fully readable at all times; hovering one lights its rule.
 */
export default function Manifesto({ items }: { items: Principle[] }) {
  return (
    <ol className="pr">
      {items.map((item, index) => (
        <li key={item.key} className="pr-row rv" style={{ ['--d' as string]: `${index * 80}ms` }}>
          <div className="pr-main">
            <span className="pr-n" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className="pr-t">
              <span className="pr-k"><NavIcon name={item.icon} />{item.label}</span>
              <h3>{item.title}</h3>
            </div>
          </div>
          <p>{item.body}</p>
        </li>
      ))}
    </ol>
  )
}
