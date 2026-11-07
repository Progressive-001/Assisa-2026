// The privacy line under the demo's forms: what we promise, and the link to the site's privacy page.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PrivacyNote, { PRIVACY_PROMISE } from '../../src/ui/atoms/PrivacyNote'
import { privacyUrl } from '../../src/features/guest/site'

describe('privacy note', () => {
  it('links to the privacy page on the public site', () => {
    expect(privacyUrl('https://assisa-site.vercel.app')).toBe('https://assisa-site.vercel.app/privacy')
    expect(privacyUrl('https://assisa-site.vercel.app/')).toBe('https://assisa-site.vercel.app/privacy')
    expect(privacyUrl('/')).toBe('/privacy')
  })

  it('says how the details are used, then links to the page in a new tab (the form keeps its details)', () => {
    const html = renderToStaticMarkup(createElement(PrivacyNote, { href: 'https://assisa-site.vercel.app/privacy', className: 'ob-privacy' }))
    expect(html).toContain('We use these details only to reply to you about Assisa.')
    expect(html).toContain('We never sell them or share them for marketing.')
    expect(html).toMatch(/<a href="https:\/\/assisa-site\.vercel\.app\/privacy" target="_blank" rel="noopener">How we handle your data<\/a>/)
    expect(html).toContain('class="privacy-note ob-privacy"')
  })

  it('can carry a form’s own words, still with the link', () => {
    const html = renderToStaticMarkup(createElement(PrivacyNote, { href: '/privacy' }, 'Kept for up to 12 months.'))
    expect(html).toContain('Kept for up to 12 months.')
    expect(html).not.toContain(PRIVACY_PROMISE)
    expect(html).toContain('How we handle your data')
  })

  it('never says “AI”', () => {
    expect(renderToStaticMarkup(createElement(PrivacyNote))).not.toMatch(/\bAI\b/)
  })
})
