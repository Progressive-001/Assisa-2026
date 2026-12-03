import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { TRY_DEMO_URL } from '../../app/config'
import { NAV, type NavEntry, type NavItem } from '../../data/siteNav'
import Link from '../atoms/Link'
import { usePathname } from '../../app/router'
import ArrowIcon from '../atoms/ArrowIcon'
import NavIcon from '../atoms/NavIcon'
import ThemeToggle from '../atoms/ThemeToggle'
import BrandLogo from '../molecules/BrandLogo'
import { useScrollLock } from '../../lib/smoothScroll'

const pathOf = (to: string) => to.split('#')[0]

// Pages that have their own top-level link (Product, Solutions, Pilot) highlight only that link.
const TOP_LEVEL_PATHS = new Set(NAV.flatMap((entry) => ('to' in entry ? [entry.to] : [])))

function isActive(entry: NavEntry, path: string) {
  if ('to' in entry) return path === entry.to
  if (TOP_LEVEL_PATHS.has(path)) return false
  return entry.groups.some((group) => group.items.some((item) => pathOf(item.to) === path))
}

/** One link in a menu panel. */
function MegaLink({ item, onClick }: { item: NavItem; onClick: () => void }) {
  return (
    <Link to={item.to} className="mega-item" onClick={onClick}>
      <span className="mega-ic"><NavIcon name={item.icon} /></span>
      <span className="mega-txt">
        <b>{item.label}</b>
        <small>{item.desc}</small>
      </span>
    </Link>
  )
}

export default function SiteHeader() {
  const path = usePathname()
  const [open, setOpen] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [lastPath, setLastPath] = useState(path)
  const closeTimer = useRef<number | undefined>(undefined)
  // The menu a mouse opened by pointing at it. Pressing its button then keeps it open (the press is
  // meant to confirm it, not undo it); pressing again closes it.
  const openedByHover = useRef<string | null>(null)
  const headerRef = useRef<HTMLElement>(null)

  // Close every menu when the page changes (including the browser back button).
  if (path !== lastPath) {
    setLastPath(path)
    setOpen(null)
    setMobileOpen(false)
  }

  const closeAll = () => {
    openedByHover.current = null
    setOpen(null)
    setMobileOpen(false)
  }

  // Escape and clicks outside the header close an open menu.
  useEffect(() => {
    if (!open && !mobileOpen) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const trigger = open ? document.getElementById(`nav-trigger-${open}`) : document.getElementById('nav-burger')
      closeAll()
      trigger?.focus()
    }
    const onPointer = (event: globalThis.PointerEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) closeAll()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open, mobileOpen])

  // The phone menu covers the page, so the page behind it should not scroll. Lenis holds it; the body
  // style covers reduced motion, where Lenis is off.
  useScrollLock(mobileOpen)
  useEffect(() => {
    if (!mobileOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [mobileOpen])

  // While the phone menu is open, the page behind it cannot be reached with the Tab key or a screen reader.
  useEffect(() => {
    const header = headerRef.current
    if (!mobileOpen || !header?.parentElement) return
    const behind = [...header.parentElement.children].filter((el) => el !== header && !el.classList.contains('skip') && !el.hasAttribute('inert'))
    behind.forEach((el) => el.setAttribute('inert', ''))
    return () => behind.forEach((el) => el.removeAttribute('inert'))
  }, [mobileOpen])

  // The phone menu is only for narrow windows. If the window grows past that while it is open, close it,
  // so the page is not left locked with no menu to show for it. (980px: the same as the menu's CSS.)
  useEffect(() => {
    if (!mobileOpen) return
    const wide = window.matchMedia('(min-width: 981px)')
    const onChange = () => {
      if (wide.matches) setMobileOpen(false)
    }
    wide.addEventListener('change', onChange)
    return () => wide.removeEventListener('change', onChange)
  }, [mobileOpen])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  // At the top of the page the header is see-through; its background appears once the page scrolls.
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > 4)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Hover opens a panel for mouse users only; touch and keyboard use the button itself.
  const onEnter = (id: string) => (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    window.clearTimeout(closeTimer.current)
    if (open !== id) openedByHover.current = id
    setOpen(id)
  }
  const onLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => {
      openedByHover.current = null
      setOpen(null)
    }, 180)
  }
  const onTriggerClick = (id: string) => {
    if (open === id && openedByHover.current === id) {
      openedByHover.current = null
      return
    }
    openedByHover.current = null
    setOpen(open === id ? null : id)
  }
  const onTriggerKey = (id: string) => (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown') return
    event.preventDefault()
    setOpen(id)
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`#nav-panel-${id} a`)?.focus())
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className={`nav${open ? ' has-open' : ''}${scrolled || open || mobileOpen ? ' is-solid' : ''}`} ref={headerRef}>
        <div className="nav-in">
          <BrandLogo to="/" label="Assisa home" />

          <nav className="nav-menu" aria-label="Main">
            <ul>
              {NAV.map((entry) => {
                const active = isActive(entry, path)
                if ('to' in entry) {
                  return (
                    <li key={entry.id}>
                      <Link to={entry.to} className={`nav-link${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
                        {entry.label}
                      </Link>
                    </li>
                  )
                }
                const isOpen = open === entry.id
                return (
                  <li
                    key={entry.id}
                    className="nav-dd"
                    onPointerEnter={onEnter(entry.id)}
                    onPointerLeave={onLeave}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null) && open === entry.id) setOpen(null)
                    }}
                  >
                    <button
                      id={`nav-trigger-${entry.id}`}
                      className={`nav-link nav-trigger${active ? ' is-active' : ''}`}
                      aria-expanded={isOpen}
                      aria-controls={`nav-panel-${entry.id}`}
                      onClick={() => onTriggerClick(entry.id)}
                      onKeyDown={onTriggerKey(entry.id)}
                    >
                      {entry.label}
                      <svg className="nav-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" /></svg>
                    </button>

                    <div id={`nav-panel-${entry.id}`} className={`mega${isOpen ? ' is-open' : ''}`} hidden={!isOpen}>
                      <div className="mega-groups">
                        {entry.groups.map((group, index) => (
                          <div className="mega-group" key={index}>
                            <ul className="mega-items">
                              {group.items.map((item) => (
                                <li key={item.to}><MegaLink item={item} onClick={closeAll} /></li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                      <Link to={entry.feature.to} className="mega-feature" onClick={closeAll}>
                        <span className="mega-feature-art" aria-hidden="true"><q>₦50,000 left my account yesterday…</q><i /><i /><i /></span>
                        <b>{entry.feature.title}</b>
                        <small>{entry.feature.desc}</small>
                        <span className="mega-feature-cta">{entry.feature.cta} <ArrowIcon /></span>
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="nav-right">
            <ThemeToggle />
            <a className="btn btn-white" href={TRY_DEMO_URL}>Try the demo</a>
            <button
              id="nav-burger"
              className={`nav-burger${mobileOpen ? ' is-open' : ''}`}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <i /><i />
            </button>
          </div>
        </div>

        <div id="mobile-menu" className="mnav" hidden={!mobileOpen}>
          <div className="mnav-in">
            <Link to="/" className="mnav-top" onClick={closeAll}>Home</Link>
            {NAV.map((entry) =>
              'to' in entry ? (
                <Link key={entry.id} to={entry.to} className="mnav-top" onClick={closeAll}>{entry.label}</Link>
              ) : (
                <div className="mnav-group" key={entry.id}>
                  <h3>{entry.label}</h3>
                  {entry.groups.map((group, index) => (
                    <ul key={index}>
                      {group.items.map((item) => (
                        <li key={item.to}>
                          <Link to={item.to} onClick={closeAll}>
                            <NavIcon name={item.icon} />
                            {item.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              ),
            )}
            <div className="mnav-actions">
              <a className="btn btn-primary" href={TRY_DEMO_URL} onClick={closeAll}>Try the demo <ArrowIcon /></a>
            </div>
          </div>
        </div>
      </header>
    </>
  )
}
