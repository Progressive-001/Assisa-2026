// The demo's budget pill, beside the branch's name.
import { DEMOS_ALLOWED } from '../../../features/guest/spent'
import { formatTime } from '../../../lib/format'

/**
 * The demo's budget, beside the branch's name: "2 free demos", and a bar that shortens as they are
 * spent.
 *
 * It is counted in demos, because that is what a visitor can picture: a demo is one form started
 * (features/guest/spent.ts), so there are two to try. It used to be a five-minute clock, which turned
 * a slow reader into a failing one; and before this it counted answers.
 */
/** How many demos are left, in the words the /try welcome shows: "2 of 2 demos left". */
export const demosLeftLine = (demosLeft: number) => `${Math.max(0, Math.min(DEMOS_ALLOWED, demosLeft))} of ${DEMOS_ALLOWED} demos left`

export function DemoClock({ demosLeft, backAt = 0, plain = false }: { demosLeft: number; /** When the demos already spent are put back (0: nothing is spent). */ backAt?: number; /** The /try design: one plain line, "2 of 2 demos left", with no dot and no bar. */ plain?: boolean }) {
  const total = DEMOS_ALLOWED
  const left = Math.max(0, Math.min(total, demosLeft))
  // "2 free demos" is said only while it is true. A visitor who comes back, or starts over, with
  // some of them spent sees what is left from the first screen.
  const used = left < total
  // The last demo is marked, so it is not a surprise.
  const low = left === 1
  const done = used && left === 0
  const tip = done
    ? `Both demos are used for now.${backAt ? ` They are ready again at ${formatTime(backAt)}.` : ''}`
    : used
      ? `${left} of 2 demos left. Each demo is one form.`
      : 'A demo of the branch kiosk, with made-up details. Two demos to try, each one form.'
  if (plain)
    return (
      <span className={`kd-pill is-plain${low ? ' is-low' : ''}${done ? ' is-done' : ''}`} data-tip={tip} role="status" aria-live="polite">
        {demosLeftLine(left)}
      </span>
    )
  return (
    <span
      className={`kd-pill${used ? ' is-started' : ''}${low ? ' is-low' : ''}${done ? ' is-done' : ''}`}
      aria-label={tip}
      data-tip={tip}
      role="status"
      aria-live="polite"
    >
      <span className="kd-pill-dot" aria-hidden="true" />
      {/* Before and after they start, the plainest sentence wins: "2 free demos", "1 of 2 left". */}
      {used ? (
        <>
          <span className="kd-pill-count" aria-hidden="true">
            <b>{left}</b>
            <span className="kd-pill-of">of 2 left</span>
          </span>
          <span className="kd-pill-bar" aria-hidden="true">
            <i style={{ width: `${(left / total) * 100}%` }} />
          </span>
        </>
      ) : (
        <span className="kd-pill-count" aria-hidden="true">
          <b>2</b>
          <span className="kd-pill-of">free demos</span>
        </span>
      )}
    </span>
  )
}
