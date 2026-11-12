// Leaving the demo never lands a visitor on the staff sign-in: "Exit" and the privacy link go to the
// public site (the one set for the deployment, else the site they came from), and when the site
// isn't known, "Exit" starts the demo again and the privacy link is left out.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { cameFrom, exitUrl, privacyUrl, siteFrom } from '../../src/features/guest/site'
import PrivacyNote from '../../src/ui/atoms/PrivacyNote'

const APP = 'https://assisa-staff.example/try'

describe('where the demo’s links out go', () => {
  it('the site set for the deployment comes first', () => {
    expect(siteFrom({ set: 'https://assisa.example/', referrer: 'https://elsewhere.example/page', here: APP, dev: false })).toBe('https://assisa.example/')
  })

  it('not set: the home of the site the visitor came from', () => {
    expect(siteFrom({ referrer: 'https://assisa.example/pricing?x=1', here: APP, dev: false })).toBe('https://assisa.example/')
    expect(cameFrom('https://assisa.example/pricing', APP)).toBe('https://assisa.example/')
  })

  it('never this app itself: a reload, or a link from the staff console, is not "the site"', () => {
    expect(cameFrom('https://assisa-staff.example/', APP)).toBe('')
    expect(cameFrom('https://assisa-staff.example/try', APP)).toBe('')
    expect(cameFrom('', APP)).toBe('')
    expect(cameFrom('not a url', APP)).toBe('')
  })

  it('not known (opened directly on a deployment with no site set): no site at all', () => {
    expect(siteFrom({ referrer: '', here: APP, dev: false })).toBe('')
    // In development: the landing app's own server.
    expect(siteFrom({ referrer: '', here: 'http://localhost:5174/try', dev: true })).toBe('http://localhost:5173/')
  })

  it('"Exit" goes to the site; with no site known, the demo starts again (never the staff sign-in at "/")', () => {
    expect(exitUrl('https://assisa.example/', '/try')).toBe('https://assisa.example/')
    expect(exitUrl('', '/try')).toBe('/try')
    expect(exitUrl('', '/try')).not.toBe('/')
  })

  it('the privacy link: the site’s page, or left out when the site isn’t known (the line still says what happens)', () => {
    expect(privacyUrl('https://assisa.example')).toBe('https://assisa.example/privacy')
    expect(privacyUrl('')).toBe('')
    const html = renderToStaticMarkup(createElement(PrivacyNote, { href: '' }, 'We don’t save your conversation.'))
    expect(html).toContain('We don’t save your conversation.')
    expect(html).not.toContain('<a ')
    expect(renderToStaticMarkup(createElement(PrivacyNote, { href: 'https://assisa.example/privacy' }, 'x'))).toContain('How we handle your data')
  })
})
