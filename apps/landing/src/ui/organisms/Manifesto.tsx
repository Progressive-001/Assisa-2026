import { useEffect, useRef, useState } from 'react'

export type Principle = { key: string; label: string; title: string; body: string }

/** Principles as large statements. Each one lights up as it reaches the middle of the screen. */
export default function Manifesto({ items }: { items: Principle[] }) {
  const [lit, setLit] = useState(0)
  const refs = useRef<(HTMLLIElement | null)[]>([])

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setLit(Number((entry.target as HTMLElement).dataset.i))
        }
      },
      { rootMargin: '-40% 0px -40% 0px' },
    )
    refs.current.forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <ol className="mf">
      {items.map((item, index) => (
        <li
          key={item.key}
          ref={(el) => { refs.current[index] = el }}
          data-i={index}
          className={`mf-i${index <= lit ? ' is-lit' : ''}`}
        >
          <span className="mf-n">{String(index + 1).padStart(2, '0')} · {item.label}</span>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </li>
      ))}
    </ol>
  )
}
