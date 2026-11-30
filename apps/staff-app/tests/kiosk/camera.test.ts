// The camera on the paper (features/kiosk/camera.ts): the arithmetic behind "the sheet fills the
// window and follows the box she is asking about".
//
// It is checked here because it cannot be checked by looking: a wrong sign in the fit makes the page
// a stamp in the middle of the window, and a wrong `slack` lets the desk show through the middle of
// the paper. Both were the screen before this file existed.
import { describe, expect, it } from 'vitest'
import { BOX_SHARE, READABLE_WIDTH, cameraFor, fitScale, frameToShow } from '../../src/features/kiosk/camera'

const A4 = 297 / 210
const view = { width: 1440, height: 747 }

describe('fit: a whole page in the window', () => {
  it('gives the page the window’s width when that is what runs out first', () => {
    // 1440 across, less the desk margin: ~1384. Down: 727 / 1.414 = 514 < 1384, so height runs out.
    const scale = fitScale(view, A4)
    expect(scale).toBeCloseTo((view.height - 20) / A4, 0)
    expect(scale * A4).toBeLessThanOrEqual(view.height)
  })

  it('never returns a scale that would draw the page off the bottom', () => {
    for (const v of [view, { width: 414, height: 400 }, { width: 900, height: 1200 }]) {
      const scale = fitScale(v, A4)
      expect(scale * A4).toBeLessThanOrEqual(Math.max(20, v.height) + 0.001)
    }
  })
})

describe('the camera on a box', () => {
  const box = { x: 0.5, y: 0.2, w: 0.42, h: 0.03 }

  it('draws the box at the share of the window it is meant to have', () => {
    const shot = cameraFor({ page: 0, box }, view, A4)
    const onScreen = box.w * shot.scale
    const fit = fitScale(view, A4)
    // Either the box got its share, or the sheet is already as large as it is ever drawn.
    const ceiling = Math.max(fit, Math.min(READABLE_WIDTH, view.width * 1.6))
    expect(onScreen).toBeCloseTo(Math.min(view.width * BOX_SHARE, ceiling * box.w), 0)
  })

  it('never draws the paper larger than it is legible, nor smaller than fitting it', () => {
    const tiny = cameraFor({ page: 0, box: { x: 0.1, y: 0.1, w: 0.02, h: 0.01 } }, view, A4)
    expect(tiny.scale).toBeLessThanOrEqual(Math.max(fitScale(view, A4), READABLE_WIDTH))
    const huge = cameraFor({ page: 0, box: { x: 0, y: 0, w: 0.95, h: 0.5 } }, view, A4)
    expect(huge.scale).toBeGreaterThanOrEqual(fitScale(view, A4) - 0.001)
  })

  it('leaves no desk showing through the middle of a sheet that is wider than the window', () => {
    // A phone: the paper is drawn wider than the window, so it must be held against its own edges.
    const phone = { width: 414, height: 780 }
    const shot = cameraFor({ page: 0, box: { x: 0, y: 0.2, w: 0.42, h: 0.03 } }, phone, A4)
    expect(shot.left).toBeLessThanOrEqual(0)
    expect(shot.left + shot.width).toBeGreaterThanOrEqual(phone.width - 0.001)
  })

  it('centres a sheet that fits across the window', () => {
    const shot = cameraFor({ page: 0, box: { x: 0.5, y: 0.2, w: 0.42, h: 0.03 } }, { width: 2000, height: 747 }, A4)
    if (shot.width <= 2000) expect(shot.left).toBeCloseTo((2000 - shot.width) / 2, 0)
  })

  it('shows the whole page, centred, when there is no box to follow', () => {
    const shot = cameraFor(null, view, A4)
    expect(shot.left).toBeCloseTo((view.width - shot.width) / 2, 0)
    expect(shot.height).toBeLessThanOrEqual(view.height)
  })
})

describe('which box to look at', () => {
  const places = {
    customerName: { page: 1 as const, box: { x: 0.06, y: 0.17, w: 0.42, h: 0.03 } },
    dateOfBirth: { page: 1 as const, box: { x: 0.51, y: 0.22, w: 0.42, h: 0.03 } },
  }

  it('follows the box she is asking about, before anything else', () => {
    const frame = frameToShow({ asked: 'dateOfBirth', written: ['customerName'], places })
    expect(frame?.box).toEqual(places.dateOfBirth.box)
  })

  it('shows the box an answer just landed in when nothing is being asked', () => {
    const frame = frameToShow({ asked: null, written: ['customerName'], places })
    expect(frame?.box).toEqual(places.customerName.box)
  })

  it('looks at the first question that has no answer yet, before anything is asked', () => {
    // The very first screen: no question is open and nothing has been written. Without this the
    // camera pulled back to the whole sheet at the one moment the customer is looking hardest.
    const frame = frameToShow({ asked: null, written: null, places, order: ['customerName', 'dateOfBirth'], answered: new Set() })
    expect(frame?.box).toEqual(places.customerName.box)
  })

  it('moves on to the next unanswered question', () => {
    const frame = frameToShow({ asked: null, written: null, places, order: ['customerName', 'dateOfBirth'], answered: new Set(['customerName']) })
    expect(frame?.box).toEqual(places.dateOfBirth.box)
  })

  it('has nowhere to look when the form records no places at all (a Word document)', () => {
    expect(frameToShow({ asked: 'anything', written: ['anything'], places: {} })).toBeNull()
  })
})
