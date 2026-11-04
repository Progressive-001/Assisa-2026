export type SpectrumStop = { key: string; tag: string; title: string; body: string }

/** Options laid out along one line, from no integration to a direct connection. */
export default function Spectrum({ items, from, to }: { items: SpectrumStop[]; from: string; to: string }) {
  return (
    <div className="spec">
      <div className="spec-axis" aria-hidden="true"><span>{from}</span><span>{to}</span></div>
      <ol className="spec-track" style={{ ['--n' as string]: items.length }}>
        {items.map((item, index) => (
          <li key={item.key} className="spec-stop rv" style={{ ['--i' as string]: index, ['--d' as string]: `${index * 90}ms` }}>
            <span className="spec-dot" aria-hidden="true" />
            <span className="spec-tag">{item.tag}</span>
            <h3>{item.title}</h3>
            <p>{item.body}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
