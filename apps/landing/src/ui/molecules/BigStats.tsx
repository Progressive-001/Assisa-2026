/** Large figures with a short line under each: the pilot's scope and its targets. */
export default function BigStats({ items, tone = 'plain' }: { items: { v: string; l: string }[]; tone?: 'plain' | 'target' }) {
  return (
    <ul className={`stats is-${tone} n-${items.length}`}>
      {items.map((item, index) => (
        <li key={item.l} className="rv" style={{ ['--d' as string]: `${index * 90}ms` }}>
          <b>{item.v}</b>
          <span>{item.l}</span>
        </li>
      ))}
    </ul>
  )
}
