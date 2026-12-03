import { Component, Suspense, useEffect, type ReactNode } from 'react'
import SiteLayout from '../ui/organisms/SiteLayout'
import PageView from './PageView'
import { findPage, movedTo, pagePath } from './pages'
import { correctAddress, openAtAddressPart, usePageTitle, usePathname } from './router'
import useReveal from '../lib/hooks/useReveal'

/**
 * Shown for the moment a page's code is still arriving (going back to a page not yet opened in this
 * visit; links wait for the code before they change the page). It is the first-load skeleton's own
 * hero, whose styles index.html carries, so a waiting page looks the same whenever it is seen.
 */
function PageWait() {
  return (
    <div className="boot" role="status" aria-label="Loading">
      <div className="boot-hero">
        <div className="boot-text"><i className="k" /><i className="h" /><i className="h" /><i className="h s" /><i className="p" /><i className="p" /><i className="p s" /><i className="c" /></div>
        <i className="boot-photo" />
      </div>
    </div>
  )
}

const RELOADED = 'assisa.reloaded'

/**
 * A page whose code would not download (the connection dropped, or the site was updated while this
 * tab was open and the old files are gone). The address is loaded afresh, once: the server sends the
 * page's own HTML and current files. If that fails too, the waiting skeleton stays rather than a
 * blank page.
 */
class PageGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    try {
      const at = location.pathname
      if (sessionStorage.getItem(RELOADED) === at) return
      sessionStorage.setItem(RELOADED, at)
    } catch {
      // No session storage (private mode): do not risk reloading in a loop.
      return
    }
    location.reload()
  }
  render() {
    return this.state.failed ? <PageWait /> : this.props.children
  }
}

/**
 * Runs once the page itself is on screen (it sits after the page, inside the same wait): its parts
 * fade in as they are scrolled to, and a later failed download may reload again.
 */
function PageDrawn({ path }: { path: string }) {
  useReveal(path)
  useEffect(() => {
    try {
      sessionStorage.removeItem(RELOADED)
    } catch {
      // Nothing to clear.
    }
  }, [])
  return null
}

export default function App() {
  const asked = usePathname().replace(/\/+$/, '') || '/'
  // A moved address is its new one.
  const path = pagePath(asked)
  useEffect(() => {
    const moved = movedTo(asked)
    if (moved) correctAddress(moved)
  }, [asked])
  useEffect(openAtAddressPart, [])
  // The tab's title, from the same list that writes each page's own HTML (data/pages.ts).
  usePageTitle(findPage(path).page.title)
  return (
    <SiteLayout>
      {/* Keyed by path so each page fades in when you arrive on it. */}
      <div className="page-anim" key={path}>
        <PageGuard>
          <Suspense fallback={<PageWait />}>
            <PageView path={path} />
            <PageDrawn path={path} />
          </Suspense>
        </PageGuard>
      </div>
    </SiteLayout>
  )
}
