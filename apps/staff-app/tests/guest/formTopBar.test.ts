// @vitest-environment jsdom
// The bar above the form screen at /try: the welcome's own bar without the language switch (same classes, so the
// same pixels), the plain "N of 2 demos left", and Exit. Drawn for real; nothing is sent.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FormTopBar } from '../../src/ui/screens/kiosk/FormTopBar'

afterEach(cleanup)

describe('the bar above the form screen', () => {
  it('is the welcome’s bar: the same classes, the bank, the plain demos-left pill, and Exit', () => {
    const { container } = render(createElement(FormTopBar, { demosLeft: 2 }))
    const root = container.firstElementChild as HTMLElement
    expect(root.className).toBe('kiosk kb is-demo is-peek kf-top')
    expect(container.querySelector('header.kiosk-bar.kb-bar')).not.toBeNull()
    expect(container.querySelector('.kiosk-mark')?.textContent).toBe('A')
    expect(screen.getByText('Sandbox Bank')).toBeTruthy()
    expect(screen.getByText('Demo. Assisa helps you fill the form')).toBeTruthy()
    expect(container.querySelector('.kd-pill.is-plain')?.textContent).toBe('2 of 2 demos left')
    const exit = screen.getByRole('link', { name: 'Leave the demo' })
    expect(exit.textContent).toBe('Exit')
    // No language switch in it.
    expect(container.querySelector('.kb-langs, .kp-langslot, .kp-langpick')).toBeNull()
  })

  it('on a tablet or a phone keeps the language button in the bar (the one the welcome has), showing the form’s language and changing it', () => {
    const onLanguageChange = vi.fn()
    const { container } = render(createElement(FormTopBar, { demosLeft: 2, language: 'en', onLanguageChange }))
    // Drawn for every width; the stylesheet shows it from 1000px down (the bar's wide layout has no room for it).
    expect(container.querySelector('.kp-langslot.is-step .kp-langpick')).not.toBeNull()
    const select = screen.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement
    expect(select.value).toBe('en')
    fireEvent.change(select, { target: { value: 'pcm' } })
    expect(onLanguageChange).toHaveBeenCalledWith('pcm')
    // It sits before the demos pill and Exit, as the boards have it.
    const bar = container.querySelector('.kb-bar') as HTMLElement
    const order = [...bar.children].map((child) => child.className)
    expect(order.findIndex((c) => String(c).includes('kp-langslot'))).toBeLessThan(order.findIndex((c) => String(c).includes('kd-pill')))
  })

  it('counts down as demos are spent', () => {
    const { container } = render(createElement(FormTopBar, { demosLeft: 1 }))
    expect(container.querySelector('.kd-pill')?.textContent).toBe('1 of 2 demos left')
  })

  it('its stylesheet makes it one bar, not a whole screen: 81px with its hairline', () => {
    const css = readFileSync(join(__dirname, '../../src/styles/kiosk/kiosk-formbar.css'), 'utf8')
    expect(css).toMatch(/\.kb\.is-peek\.kf-top\s*{[^}]*height:\s*auto;/)
    expect(css).toMatch(/\.kb\.is-peek\.kf-top \.kb-bar\s*{[^}]*min-height:\s*0;/)
  })
})
