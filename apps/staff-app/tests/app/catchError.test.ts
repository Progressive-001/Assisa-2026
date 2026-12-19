// A fault while drawing becomes a card with a way back, never a blank page. The words and the class, in Node;
// the screen drawn for real is in catchError.dom.test.ts.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import CatchError from '../../src/ui/organisms/CatchError'
import { WentWrong } from '../../src/ui/screens/kiosk/WentWrong'

const props = { children: 'the form', fallback: (e: unknown) => `fallback for ${(e as Error).message}` }

describe('CatchError', () => {
  it('notes that something was caught', () => {
    const error = new Error('x')
    expect(CatchError.getDerivedStateFromError(error)).toEqual({ caught: true, error })
  })

  it('shows its children until something is caught, then the fallback', () => {
    const boundary = new CatchError(props)
    expect(boundary.render()).toBe('the form')
    boundary.state = CatchError.getDerivedStateFromError(new Error('boom'))
    expect(boundary.render()).toBe('fallback for boom')
  })
})

describe('the card in place of the form', () => {
  it('says what happened, in English', () => {
    const html = renderToStaticMarkup(createElement(WentWrong, { lang: 'en', reload: false, onBack: () => {} }))
    expect(html).toContain('role="alert"')
    expect(html).toContain('Something went wrong.')
    expect(html).toContain('Your form was not sent. Please start again.')
    expect(html).toContain('Back to the start')
    expect(html).not.toContain('Reload')
  })

  it('says it in Pidgin', () => {
    const html = renderToStaticMarkup(createElement(WentWrong, { lang: 'pcm', reload: false, onBack: () => {} }))
    expect(html).toContain('Something don go wrong.')
    expect(html).toContain('We never send your form. Abeg start again.')
    expect(html).toContain('Go back to the start')
  })

  it('offers a reload when the form’s code could not be loaded', () => {
    expect(renderToStaticMarkup(createElement(WentWrong, { lang: 'en', reload: true, onBack: () => {} }))).toContain('>Reload<')
    expect(renderToStaticMarkup(createElement(WentWrong, { lang: 'pcm', reload: true, onBack: () => {} }))).toContain('>Load am again<')
  })
})
