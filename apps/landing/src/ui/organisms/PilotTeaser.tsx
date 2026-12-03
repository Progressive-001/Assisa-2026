import ArrowIcon from '../atoms/ArrowIcon'
import Link from '../atoms/Link'
import SectionHead from '../molecules/SectionHead'

// The pilot on the home page is one line and a link. The timeline, the targets and what a pilot asks
// of a team are written once, on /pilot.
export default function PilotTeaser() {
  return (
    <section id="pilot">
      <div className="wrap">
        <SectionHead
          title="Try Assisa Agent in a few branches first."
          lede="A pilot is about 11 weeks in 2–3 branches, on the equipment you already have. If it isn’t better than the way you work today, we change it or stop."
        />
        <Link className="more-link" to="/pilot">See the full pilot plan <ArrowIcon /></Link>
      </div>
    </section>
  )
}
