import { useStore } from '../../app/store'

// "On duty / On a break", in the top bar: while on duty, customers at the branch kiosk can choose this
// staff member ("Who is attending to you today?"). Signing in puts them on duty; this switch is theirs.
// Hidden until the server has answered (it keeps the switch, per staff member per day).
export default function DutySwitch() {
  const { duty, setDuty } = useStore()
  if (duty === undefined) return null
  const tip = duty ? 'Customers at the kiosk can choose you. Switch off for a break.' : 'The kiosk doesn’t offer you to customers. Switch on when you’re back.'
  return (
    <button type="button" role="switch" aria-checked={duty} aria-label="On duty" className={`duty${duty ? ' is-on' : ''}`} data-tip={tip} onClick={() => setDuty(!duty)}>
      <span className="duty-track" aria-hidden="true">
        <span className="duty-knob" />
      </span>
      <span className="duty-word" aria-hidden="true">{duty ? 'On duty' : 'On a break'}</span>
    </button>
  )
}
