import type { AnchorHTMLAttributes, MouseEvent } from 'react'
import { preloadPage } from '../../app/pages'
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
  // Pointing at a link, or reaching it with the keyboard, starts fetching its page's code, so the
  // page is usually there by the time the link is pressed.
  const warm = () => {
    const url = new URL(to, window.location.href)
    if (url.origin === window.location.origin && url.pathname !== window.location.pathname && !rest.target) void preloadPage(url.pathname)
  }
  return <a href={to} onClick={handleClick} onPointerEnter={warm} onFocus={warm} {...rest} />
}

