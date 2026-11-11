import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { navigate } from '../../app/router'

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

/** An <a> that changes page without a reload; external links and modified clicks behave normally. */
export default function Link({ to, onClick, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const url = new URL(to, window.location.href)
    if (url.origin !== window.location.origin || rest.target) return
    event.preventDefault()
    // The router scrolls for its own links; this keeps Lenis's anchor handling (on window) out of it.
    event.nativeEvent.stopPropagation()
    navigate(to)
  }
  return <a href={to} onClick={handleClick} {...rest} />
}

