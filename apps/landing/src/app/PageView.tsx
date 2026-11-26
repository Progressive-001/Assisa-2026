import { createElement, useState } from 'react'
import { findPage } from './pages'

/**
 * The screen for a page's path. The caller keys it by the path, so each page is a fresh one.
 *
 * Once a screen's code is in, it is drawn straight away: links wait for the code before they change
 * the page (see `navigate`), so going from page to page never shows a waiting state. Only a page
 * drawn before its code has arrived (the back button to a page not yet opened in this visit) goes
 * through React's `lazy`, and shows the skeleton until it is in.
 */
export default function PageView({ path }: { path: string }) {
  // Decided once, as the page is drawn, so a screen is never swapped for itself part-way.
  const [found] = useState(() => {
    const page = findPage(path)
    return { page, ready: !!page.screen.ready() }
  })
  const { page, ready } = found
  if (page.kind === 'solution') return createElement((ready && page.screen.ready()) || page.screen.waiting, { solution: page.solution })
  return createElement((ready && page.screen.ready()) || page.screen.waiting)
}
