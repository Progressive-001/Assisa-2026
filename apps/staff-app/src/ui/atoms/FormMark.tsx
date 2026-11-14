import type { FormStatus } from '../../features/forms/formsApi'

/** A form's mark: a sheet with its corner folded, in a soft square. Tinted by status; decorative. */
export default function FormMark({ status }: { status?: FormStatus | 'builtin' }) {
  return (
    <span className={`fo-mark is-${status ?? 'builtin'}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M7 3.5h7l4 4V20.5H7v-17ZM14 3.5V8h4M9.5 12h6M9.5 15.5h6" />
      </svg>
    </span>
  )
}
