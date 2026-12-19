// @vitest-environment jsdom
// A fault while drawing, drawn for real (jsdom): a child that throws, and a screen whose code fails to load,
// both end at the card, never at a blank page or at "Opening your form…" for ever.
import { createElement, lazy, Suspense, type ComponentType } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isFailedLoad, loadingCode } from '../../src/lib/failedLoad'
import CatchError from '../../src/ui/organisms/CatchError'
import { WentWrong } from '../../src/ui/screens/kiosk/WentWrong'

// React 19 only batches in `act` when told it is in a test.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// React notes every caught error in the console: kept out of the test's own output.
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** The form screen in a boundary, as the kiosk and the demo draw it. */
const drawn = (Screen: ComponentType, onBack: () => void, onReload: () => void) =>
  createElement(
    CatchError,
    {
      fallback: (error: unknown) => {
        const reload = isFailedLoad(error)
        return createElement(WentWrong, { lang: 'en', reload, onBack: reload ? onReload : onBack })
      },
    },
    createElement(Suspense, { fallback: 'Opening your form…' }, createElement(Screen)),
  )

describe('the form screen fails', () => {
  it('shows the card with a way back when the screen throws', () => {
    const Broken = () => {
      throw new Error('x is not a function')
    }
    const back = vi.fn()
    const reload = vi.fn()
    render(drawn(Broken, back, reload))
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong.')
    fireEvent.click(screen.getByRole('button', { name: 'Back to the start' }))
    expect(back).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
  })

  it('offers a reload when the screen’s code could not be loaded, whatever the browser said', async () => {
    const Lost = lazy(loadingCode<{ default: ComponentType }>(() => Promise.reject(new Error('Unable to preload CSS for /assets/TryPage-abc.css'))))
    const back = vi.fn()
    const reload = vi.fn()
    await act(async () => {
      render(drawn(Lost, back, reload))
    })
    expect(screen.queryByText('Opening your form…')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(back).not.toHaveBeenCalled()
  })

  it('draws the screen when nothing is wrong', () => {
    render(drawn(() => createElement('p', null, 'the form'), vi.fn(), vi.fn()))
    expect(screen.getByText('the form')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
