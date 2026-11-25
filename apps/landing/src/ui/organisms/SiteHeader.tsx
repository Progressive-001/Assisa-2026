import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { STAFF_APP_URL, TRY_DEMO_URL } from '../../app/config'
import { NAV, type NavEntry, type NavItem } from '../../data/siteNav'
import Link from '../atoms/Link'
import { usePathname } from '../../app/router'
import ArrowIcon from '../atoms/ArrowIcon'
import NavIcon from '../atoms/NavIcon'
import ThemeToggle from '../atoms/ThemeToggle'
import BrandLogo from '../molecules/BrandLogo'
import { useScrollLock } from '../../lib/smoothScroll'

const pathOf = (to: string) => to.split('#')[0]

// Pages that have their own top-level link (Pilot, Company) highlight only that link,
// not also the dropdown that happens to list them.
const TOP_LEVEL_PATHS = new Set(NAV.flatMap((entry) => ('to' in entry ? [entry.to] : [])))

function isActive(entry: NavEntry, path: string) {
  if ('to' in entry) return path === entry.to
  if (TOP_LEVEL_PATHS.has(path)) return false
  return entry.groups.some((group) => [group.lead, ...group.items].some((item) => item && pathOf(item.to) === path))
}

/** One link in a menu panel. A product's own link (`lead`) stands above the parts of its page. */
function MegaLink({ item, lead, onClick }: { item: NavItem; lead?: boolean; onClick: () => void }) {
  return (
    <Link to={item.to} className={`mega-item${lead ? ' mega-lead' : ''}`} onClick={onClick}>
      <span className="mega-ic"><NavIcon name={item.icon} /></span>
      <span className="mega-txt">
        <b>
          {item.label}
          {item.badge && <em className="mega-badge">{item.badge}</em>}
        </b>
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
  const headerRef = useRef<HTMLElement>(null)

  // Close every menu when the page changes (including the browser back button).
  if (path !== lastPath) {
    setLastPath(path)
    setOpen(null)
    setMobileOpen(false)
  }

  const closeAll = () => {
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
    setOpen(id)
  }
  const onLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(null), 180)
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
                      onClick={() => setOpen(isOpen ? null : entry.id)}
                      onKeyDown={onTriggerKey(entry.id)}
                    >
                      {entry.label}
                      <svg className="nav-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" /></svg>
                    </button>

                    <div id={`nav-panel-${entry.id}`} className={`mega${isOpen ? ' is-open' : ''}`} hidden={!isOpen}>
                      <div className="mega-groups">
                        {entry.groups.map((group, index) => (
                          <div className="mega-group" key={group.lead?.to ?? index}>
                            {group.lead && <MegaLink item={group.lead} lead onClick={closeAll} />}
                            <ul className={`mega-items${entry.columns === 2 ? ' cols-2' : ''}`} aria-label={group.lead?.label}>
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
            <a className="nav-signin" href={STAFF_APP_URL}>Sign in</a>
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
                    <ul key={group.lead?.to ?? index} className={group.lead ? 'has-lead' : undefined}>
                      {[group.lead, ...group.items].map((item) => item && (
                        <li key={item.to}>
                          <Link to={item.to} onClick={closeAll}>
                            <NavIcon name={item.icon} />
                            {item.label}
                            {item.badge && <em className="mega-badge">{item.badge}</em>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              ),
            )}
            <div className="mnav-actions">
              <a className="btn btn-ghost" href={STAFF_APP_URL}>Sign in</a>
              <a className="btn btn-primary" href={TRY_DEMO_URL} onClick={closeAll}>Try the demo <ArrowIcon /></a>
            </div>
          </div>
        </div>
      </header>
    </>
  )
}
