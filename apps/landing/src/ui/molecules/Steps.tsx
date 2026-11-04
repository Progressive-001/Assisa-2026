export type StepItem = { key: string; when: string; title: string; body: string }

type StepsProps = {
  items: StepItem[]
  label: string
  /** Index of the step that is happening now; earlier steps show as done, the line glows up to it. */
  current?: number
}

/** Numbered steps joined by one line, read left to right (top to bottom on phones). */
export default function Steps({ items, label, current }: StepsProps) {
  return (
    <ol className={`stp${current !== undefined ? ' has-now' : ''}`} aria-label={label} style={{ ['--n' as string]: items.length, ['--now' as string]: current ?? -1 }}>
      {items.map((item, index) => (
        <li
          key={item.key}
          className={['stp-i rv', current === index ? 'is-now' : '', current !== undefined && index < current ? 'is-done' : ''].filter(Boolean).join(' ')}
          style={{ ['--d' as string]: `${index * 90}ms` }}
        >
          <span className="stp-node" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <span className="stp-when">{item.when}{current === index && <em>Now</em>}</span>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </li>
      ))}
    </ol>
  )
}
