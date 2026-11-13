// A page opened by its address (a reload, a colleague's link) while what it shows is still on its
// way from the server: a quiet line, so the page never says "not found" about something it hasn't
// looked for yet.
export default function Opening({ what }: { what: 'request' | 'form' }) {
  return (
    <div className="rq-missing rq-opening" role="status">
      <span className="rq-opening-mark" aria-hidden="true" />
      <p className="muted">Opening the {what}…</p>
    </div>
  )
}
