// The kiosk's top bar, and the menu that holds everything else.
//
// The bar used to carry a language chip, a sound button, the three dots, "Start over" and "Exit" —
// five outlined controls in a row, which at arm's length on a tablet read as a control panel. It is
// now two facts (what this is, how many demos are left) and one place to go: the three dots. This
// test is here so the row cannot quietly grow back.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import KioskMenu, { Panel } from '../../src/ui/molecules/KioskMenu'
import { linesFor } from '../../src/features/language/lines'

const menu = (props: Partial<Parameters<typeof KioskMenu>[0]> = {}) =>
  renderToStaticMarkup(createElement(KioskMenu, { lang: 'en' as const, sound: true, sure: false, ...props }))

const panel = (props: Partial<Parameters<typeof Panel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(Panel, {
      lang: 'en' as const,
      sound: true,
      sure: false,
      voiceName: 'Nova',
      understood: linesFor('en').kioskMenuSmart,
      onPick: () => {},
      onClose: () => {},
      ...props,
    }),
  )

describe('the kiosk menu', () => {
  it('is one button on the bar, closed until it is opened', () => {
    const html = menu()
    // Nothing but the trigger: the panel is drawn only once it is asked for.
    expect(html.match(/<button/g)?.length).toBe(1)
    expect(html).toContain('aria-haspopup="true"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('kb-menu"')
  })

  it('holds the sound, her voice, and how she understands', () => {
    const T = linesFor('en')
    // The trigger's own name, not the long voice-settings title: it is a kiosk's menu now.
    expect(menu()).toContain(`aria-label="${T.kioskMenuBar}"`)
    expect(T.kioskMenuBarTip).toMatch(/language/i)
  })

  it('takes the language only when the kiosk offers it, and shows which one is on', () => {
    const without = panel()
    expect(without).not.toContain('Pidgin')
    const withLang = panel({ onLang: () => {} })
    expect(withLang).toContain('English')
    expect(withLang).toContain('Pidgin')
    expect(withLang).toContain('role="menuitemradio"')
    // Two choices, side by side, with the one on now marked — not a third full-width row.
    expect(withLang).toContain('kb-seg')
    expect(withLang).toContain('is-on')
  })

  it('puts starting over at the foot of the menu, asking twice', () => {
    const once = panel({ onStartOver: () => {} })
    expect(once).toContain(linesFor('en').kioskStartOver)
    expect(once).toContain('kb-set is-start')
    // …and says what it will do before it is tapped, not only after.
    expect(once).toContain(linesFor('en').kioskMenuStartOverHint)
    expect(once).not.toContain('is-sure')
    // The second tap says what it will do, and looks like a question rather than a choice.
    expect(panel({ onStartOver: () => {}, sure: true })).toContain('is-sure')
    expect(panel({ onStartOver: () => {}, sure: true })).toContain(linesFor('en').kioskStartOverSure)
    // And it is not there at all when there is nothing to start over from (the welcome).
    expect(panel()).not.toContain('is-start')
  })

  it('says the sound in Pidgin too, when Pidgin is chosen', () => {
    expect(menu({ lang: 'pcm' })).toContain(linesFor('pcm').kioskMenuBar)
  })
})
