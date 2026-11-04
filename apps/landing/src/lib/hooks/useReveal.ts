import { useEffect } from 'react'

/**
 * Fades elements marked `.rv` up into place as they scroll into view, once per page.
 * Everything stays visible when there is no IntersectionObserver or the visitor prefers reduced motion:
 * the hiding style only applies once `html.rv-on` is set here.
 */
export default function useReveal(key: string) {
  useEffect(() => {
    const root = document.documentElement
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduce || typeof IntersectionObserver === 'undefined') {
      root.classList.remove('rv-on')
      return
    }
    root.classList.add('rv-on')
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    document.querySelectorAll('.rv:not(.is-in)').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [key])
}
