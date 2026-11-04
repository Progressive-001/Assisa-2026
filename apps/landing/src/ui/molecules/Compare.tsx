export type CompareSide = { label: string; title: string; items: string[]; tone: 'yes' | 'no' }

/** Two lists side by side with a divider between them: what AI may do and never decides, what you give and get. */
export default function Compare({ left, right, glyph = 'vs' }: { left: CompareSide; right: CompareSide; glyph?: 'vs' | 'swap' }) {
  return (
    <div className="cmp">
      {[left, right].map((side, index) => (
        <div key={side.label} className={`cmp-side is-${side.tone} rv`} style={{ ['--d' as string]: `${index * 120}ms` }}>
          <span className="cmp-label"><i aria-hidden="true">{side.tone === 'yes' ? '✓' : '×'}</i>{side.label}</span>
          <h3>{side.title}</h3>
          <ul>
            {side.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ))}
      <span className="cmp-mid" aria-hidden="true">{glyph === 'swap' ? '⇄' : 'vs'}</span>
    </div>
  )
}
