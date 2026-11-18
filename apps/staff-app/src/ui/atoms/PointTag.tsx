// "Here": a small tag over the thing Assisa is talking about, with a hand that taps, so the customer
// sees where to tap or type (features/assistant/pointAt.ts). For the eye only: she says it aloud.

export default function PointTag({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={`point-tag${className ? ` ${className}` : ''}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="point-hand">
        <path d="M9.5 3.5a1.5 1.5 0 0 1 3 0V10l4.2.9a2.2 2.2 0 0 1 1.7 2.5l-.8 5.3A2.5 2.5 0 0 1 15.1 21h-4.6a2.5 2.5 0 0 1-2-1l-3.6-4.8a1.6 1.6 0 0 1 2.4-2.1L9.5 15V3.5Z" />
      </svg>
      {text}
    </span>
  )
}
