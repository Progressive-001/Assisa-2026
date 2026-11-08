// A full-width pause between the product sections and the pilot sections.
// The question is the PRD's final product principle (§33).
export default function StatementBand() {
  return (
    <section className="statement" aria-label="The question behind Assisa">
      <div className="wrap">
        <p className="statement-pre">Every form a customer struggles with costs you time, errors and trust.</p>
        <blockquote className="statement-q">
          Why should filling in <em>this form</em> be the hard part?
        </blockquote>
      </div>
    </section>
  )
}
