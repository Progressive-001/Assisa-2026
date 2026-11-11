// A thin ring: the share of today's settled cases Assisa solved without a person. The track is a
// faint step of the same lime, so the ring reads as one whole.
const R = 44
const AROUND = 2 * Math.PI * R

export default function ShareRing({ share, settled }: { share?: number; settled: number }) {
  const known = share !== undefined
  const said = known ? `${share}% of today’s ${settled} settled ${settled === 1 ? 'case' : 'cases'} solved without a person` : 'No cases settled yet today'
  return (
    <div className={`ring${known ? '' : ' is-empty'}`} role="img" aria-label={said} data-tip={said} tabIndex={0}>
      <svg viewBox="0 0 104 104" aria-hidden="true">
        <circle className="ring-track" cx="52" cy="52" r={R} />
        {known && share > 0 && <circle className="ring-fill" cx="52" cy="52" r={R} strokeDasharray={`${(AROUND * share) / 100} ${AROUND}`} />}
      </svg>
      <span className="ring-in" aria-hidden="true">
        <b>{known ? `${share}%` : '—'}</b>
      </span>
      <span className="ring-k" aria-hidden="true">solved without a person</span>
    </div>
  )
}
