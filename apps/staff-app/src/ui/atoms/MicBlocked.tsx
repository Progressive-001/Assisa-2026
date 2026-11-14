import { useState } from 'react'

// A small crossed-out microphone beside the typing box. What's wrong shows on hover, keyboard focus
// or a tap; a screen reader hears it once, when it happens.
export default function MicBlocked({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`mic-blocked${open ? ' is-open' : ''}`} aria-label={text} data-tip={text} onClick={() => setOpen((v) => !v)} onBlur={() => setOpen(false)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 11h-2c0 .74-.16 1.43-.43 2.05l1.47 1.47A6.9 6.9 0 0 0 19 11ZM15 11.17V5a3 3 0 0 0-5.94-.6L15 10.34v.83ZM4.27 3 3 4.27l6 6V11a3 3 0 0 0 4.52 2.59l1.66 1.66A4.95 4.95 0 0 1 7 11H5a7 7 0 0 0 6 6.92V21h2v-3.08c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3Z" fill="currentColor" />
        </svg>
      </button>
      <span className="sr-only" role="alert">{text}</span>
    </>
  )
}
