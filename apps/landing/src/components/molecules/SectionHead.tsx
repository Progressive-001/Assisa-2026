import type { ReactNode } from 'react'

/** Every section opens the same way: a heading and one line saying why it matters. */
export default function SectionHead({ title, lede }: { title: ReactNode; lede: ReactNode }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      <p className="lede">{lede}</p>
    </div>
  )
}
