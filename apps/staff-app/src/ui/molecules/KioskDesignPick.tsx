import type { DesignPin } from '../../features/kiosk/measure'

// Staff, starting the kiosk: which of the two designs customers see. By default they alternate, so
// both are tried by real customers; staff can keep one for this session (to show it, or test it).

const PINS: { pin: DesignPin; name: string; about: string }[] = [
  { pin: 'alternate', name: 'Alternate', about: 'A, B, A, B… each customer gets the other one, so both are tried fairly.' },
  { pin: 'A', name: 'Always A', about: 'Step by step: one choice on each screen.' },
  { pin: 'B', name: 'Always B', about: 'One conversation: Assisa asks each choice herself.' },
]

export default function KioskDesignPick({ pin, onPin }: { pin: DesignPin; onPin: (pin: DesignPin) => void }) {
  return (
    <fieldset className="ks-designs">
      <legend>Which design customers see</legend>
      <div className="ks-pins" role="radiogroup" aria-label="Which design customers see">
        {PINS.map((p) => (
          <button key={p.pin} type="button" role="radio" aria-checked={pin === p.pin} className={`ks-pin${pin === p.pin ? ' is-on' : ''}`} onClick={() => onPin(p.pin)}>
            <b>{p.name}</b>
            <small>{p.about}</small>
          </button>
        ))}
      </div>
      <p className="ks-note">For this session only. Only counts and times are kept for each design (never what a customer says), with one tap at the end: “How easy was this?”</p>
    </fieldset>
  )
}
