// A full-width pause between the product sections and the pilot sections.
// The question is the PRD's final product principle (§33).
export default function StatementBand() {
  return (
    <section className="statement" aria-label="The question behind Assista">
      <div className="wrap">
        <p className="statement-pre">The question is never how to make customers better at filling forms.</p>
        <blockquote className="statement-q">
          Why should the customer have to fill <em>this form</em> at all?
        </blockquote>
      </div>
    </section>
  )
}
