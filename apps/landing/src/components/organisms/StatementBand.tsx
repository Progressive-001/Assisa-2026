// A full-width pause between the product sections and the pilot sections.
// The question is the PRD's final product principle (§33).
export default function StatementBand() {
  return (
    <section className="statement" aria-label="The question behind Assista">
      <div className="wrap">
        <p className="statement-pre">Every form a customer struggles with costs you time, errors and trust.</p>
        <blockquote className="statement-q">
          Why should the customer have to fill <em>this form</em> at all?
        </blockquote>
      </div>
    </section>
  )
}
