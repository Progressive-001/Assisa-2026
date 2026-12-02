// A countdown ring that empties, with the seconds in it.

/** A countdown you can see: a ring that empties, with the seconds in it. */
export function Dial({ left, total, big = false }: { left: number; total: number; big?: boolean }) {
  const ring = 2 * Math.PI * 44
  return (
    <span className={`kb-dial${big ? ' is-big' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <circle className="kb-dial-track" cx="50" cy="50" r="44" />
        <circle className="kb-dial-arc" cx="50" cy="50" r="44" strokeDasharray={ring} strokeDashoffset={ring * (1 - left / total)} />
      </svg>
      <b>{left}</b>
    </span>
  )
}
