import { Fragment } from 'react'
import Link from './Link'

const LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g

/**
 * A line of copy that may hold links, written as [words](/pilot). The data files are plain text (the
 * build reads them in Node), so this is how an FAQ answer points at the page where a fact is written
 * in full: "…see [the pilot plan](/pilot)." Only addresses on this site (starting with "/") are links.
 */
export default function RichText({ text }: { text: string }) {
  const parts: (string | { label: string; to: string })[] = []
  let last = 0
  for (const match of text.matchAll(LINK)) {
    const at = match.index ?? 0
    parts.push(text.slice(last, at), { label: match[1], to: match[2] })
    last = at + match[0].length
  }
  parts.push(text.slice(last))
  return (
    <>
      {parts.map((part, index) =>
        typeof part === 'string' ? (
          <Fragment key={index}>{part}</Fragment>
        ) : (
          <Link key={index} className="inline-link" to={part.to}>{part.label}</Link>
        ),
      )}
    </>
  )
}
