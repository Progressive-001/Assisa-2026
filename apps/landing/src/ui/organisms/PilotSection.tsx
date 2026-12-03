import { METRICS } from '../../data/landingContent'
import BigStats from '../molecules/BigStats'
import PageSection from '../molecules/PageSection'
import Steps, { type StepItem } from '../molecules/Steps'

const FACTS = [
  { v: '2–3', l: 'branches, one type of request' },
  { v: '~11', l: 'weeks: 1–2 to prepare, 6–8 live, then review' },
  { v: '150–300', l: 'assisted requests' },
  { v: '0', l: 'new hardware: your laptops and tablets' },
]

const PHASES: StepItem[] = [
  {
    key: 'setup',
    when: 'Weeks 1–2 · Set up',
    title: 'We learn your process',
    body: 'We map one type of request and every field it needs, time how long it takes today, get your approvals, and train the branch staff.',
  },
  {
    key: 'live',
    when: 'Weeks 3–10 · Live',
    title: 'Real customers, real branches',
    body: 'Staff use Assisa Agent with real customers in 2–3 branches. Every week we review together: requests completed, accuracy, and whether customers understood.',
  },
  {
    key: 'decide',
    when: 'Week 11 · Decide',
    title: 'See the results, then decide',
    body: 'A written decision made together, based on the numbers: roll out further, adjust, or stop. Nothing expands until this first workflow works.',
  },
]

/** The full pilot facts, targets and phases, on the Pilot page. The home page shows PilotTeaser. */
export default function PilotSection() {
  return (
    <>
      <PageSection id="pilot" className="is-first" kicker="At a glance" title="The pilot at a glance." lede="Small enough to run safely, large enough to prove something. It starts on paper or staff entry. A direct connection to your system is being built.">
        <BigStats items={FACTS} />
      </PageSection>

      <PageSection
        id="measure"
        kicker="Targets, not results"
        title="What we measure."
        lede="Measured against your current manual process. If Assisa Agent does not beat it, we revise or stop."
      >
        <BigStats items={METRICS} tone="target" />
      </PageSection>

      <PageSection id="pilot-plan" kicker="Timeline" title="About 11 weeks, agreed with your team." lede="Plan for 1–2 weeks to prepare, 6–8 weeks live with real customers, and a decision review. The final timeline is agreed with the pilot institution.">
        <Steps items={PHASES} label="Pilot phases" />
      </PageSection>
    </>
  )
}
