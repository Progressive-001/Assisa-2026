import { useStore } from '../../app/store'
import { needsLine } from '../../features/case/caseList'

const greeting = (now: Date) => {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// The top of the dashboard: where and when, the greeting, and, big, who needs this staff member.
// Assisa's live workspace follows it.
export default function DashHero({ now, count, loading, examples }: { now: Date; count: number; loading: boolean; examples: boolean }) {
  const { session } = useStore()
  const where = session?.access === 'manager' ? 'All branches' : session?.branch
  const day = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <header className="hero">
      <p className="hero-where">
        <span>{where} · {day}</span>
        {examples && (
          <span className="hero-chip" data-tip="Made up to show the console: nothing here is a real customer" tabIndex={0}>
            Example data
          </span>
        )}
      </p>
      <h1 className="hero-hello">{greeting(now)}, {session?.name}</h1>
      <p id="needs-line" className={`hero-need ${count ? 'is-waiting' : 'is-clear'}`} aria-live="polite">
        {loading ? 'Loading…' : needsLine(count)}
      </p>
    </header>
  )
}
