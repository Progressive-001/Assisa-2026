// The paper and the camera: the arithmetic behind the form-first kiosk.
//
// Built from the agon-agent reference design (docs/PAPER_ON_SCREEN.md). These are the parts that
// cannot be checked by looking at a screenshot, and the parts that were wrong in the first attempt:
// a page that stopped two-thirds of the way down, a label printed over the box beneath it, a camera
// that pulled back to the whole sheet at the first question.
import { describe, expect, it } from 'vitest'
import { SAMPLE_FORM } from '../../src/data/sampleForm'
import { PAGE_HEIGHT, PAGE_RATIO, PAGE_WIDTH, layOutPaper } from '../../src/features/forms/paper'
import {
  BOX_SHARE,
  READABLE_WIDTH,
  cameraFor,
  frameToShow,
  layOutPaperPages,
  type View,
} from '../../src/features/kiosk/camera'
import { progressOf } from '../../src/ui/screens/PaperKiosk'

const desk: View = { width: 1440, height: 879 }
const phone: View = { width: 414, height: 823 }

describe('the page', () => {
  it('is A4, the size the reference draws and every bank prints', () => {
    expect(PAGE_WIDTH).toBe(595)
    expect(PAGE_HEIGHT).toBe(842)
    expect(PAGE_RATIO).toBeCloseTo(297 / 210, 2)
  })

  it('puts every question somewhere on it', () => {
    const paper = layOutPaper(SAMPLE_FORM)
    for (const def of SAMPLE_FORM.fields) {
      expect(paper.at[def.key], `${def.key} has no box on the form`).toBeTruthy()
    }
  })

  it('keeps every box inside the sheet, clear of the margin', () => {
    const paper = layOutPaper(SAMPLE_FORM)
    for (const page of paper.pages) {
      for (const place of page.places) {
        const { x, y, w, h } = place.rect
        expect(x, `${place.key} runs off the left`).toBeGreaterThanOrEqual(20)
        expect(x + w, `${place.key} runs off the right`).toBeLessThanOrEqual(PAGE_WIDTH - 20)
        expect(y, `${place.key} runs off the top`).toBeGreaterThan(0)
        expect(y + h, `${place.key} runs off the bottom`).toBeLessThanOrEqual(PAGE_HEIGHT - 40)
      }
    }
  })

  it('never prints one box on top of another', () => {
    // The bug this exists for: a tick group printed its label once per option, so four copies of
    // "Marital status" landed on each other and over the boxes below.
    const paper = layOutPaper(SAMPLE_FORM)
    for (const page of paper.pages) {
      const boxes = page.places.filter((p) => p.as !== 'tick')
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!.rect
          const b = boxes[j]!.rect
          const apart = a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1
          expect(apart, `${boxes[i]!.key} overlaps ${boxes[j]!.key}`).toBe(true)
        }
      }
    }
  })

  it('numbers its sections across the whole form, not once per sheet', () => {
    // A section that lands on page two is section five, not section one again.
    const paper = layOutPaper(SAMPLE_FORM)
    const numbers = paper.pages.flatMap((p) => p.sections.map((s) => s.number))
    expect(new Set(numbers).size).toBe(numbers.length)
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b))
  })

  it('marks the section being asked about, and no other', () => {
    const paper = layOutPaper(SAMPLE_FORM, 'phone')
    const active = paper.pages.flatMap((p) => p.sections).filter((s) => s.active)
    expect(active).toHaveLength(1)
    expect(active[0]!.title.toLowerCase()).toContain('contact')
  })

  it('fills its sheets rather than stopping part-way down', () => {
    // The first attempt laid page one out to two-thirds of its height and left the rest blank.
    const paper = layOutPaper(SAMPLE_FORM)
    for (const page of paper.pages) {
      const last = Math.max(...page.places.map((p) => p.rect.y + p.rect.h))
      expect(last, `page ${page.index + 1} ends high on the sheet`).toBeGreaterThan(PAGE_HEIGHT - 300)
    }
  })
})

describe('the camera on the paper', () => {
  const paper = layOutPaper(SAMPLE_FORM)

  it('draws the sheet across the window, never as a stamp in the middle', () => {
    const layout = layOutPaperPages(paper, desk)
    const shot = cameraFor(frameToShow({ asked: 'customerName', paper }), paper, desk, layout)
    // A whole two-page form fitted to the height would be ~470px of paper on a 1440px screen: the
    // reason nobody could read the screen before the camera existed.
    expect(PAGE_WIDTH * shot.scale).toBeGreaterThan(600)
  })

  it('never draws the paper larger than it is legible', () => {
    const layout = layOutPaperPages(paper, desk)
    for (const key of paper.order) {
      const shot = cameraFor(frameToShow({ asked: key, paper }), paper, desk, layout)
      expect(PAGE_WIDTH * shot.scale).toBeLessThanOrEqual(READABLE_WIDTH + 0.5)
    }
  })

  it('gives a narrow box most of the window, as far as the paper can be enlarged', () => {
    // A half-width box is the reason the camera exists: fitted to the whole sheet it is ~180px of
    // print. The camera enlarges until the box has its share OR the paper reaches its legible width,
    // whichever comes first — so the measure is the box, and the ceiling is the sheet.
    const layout = layOutPaperPages(paper, desk)
    const target = frameToShow({ asked: 'phone', paper })!
    const shot = cameraFor(target, paper, desk, layout)
    const boxOnScreen = target.rect.w * shot.scale
    const sheetOnScreen = PAGE_WIDTH * shot.scale
    expect(sheetOnScreen).toBeGreaterThan(desk.width * 0.7)
    expect(boxOnScreen >= desk.width * BOX_SHARE || sheetOnScreen >= READABLE_WIDTH - 0.5).toBe(true)
  })

  it('does not blow up a box that is already the width of the sheet', () => {
    // A full-width row taken to 72% of the window would put one line of the form across the screen.
    const layout = layOutPaperPages(paper, desk)
    const target = frameToShow({ asked: 'customerName', paper })!
    const shot = cameraFor(target, paper, desk, layout)
    expect(target.rect.w * shot.scale).toBeLessThanOrEqual(READABLE_WIDTH + 0.5)
  })

  it('follows the question to a different part of the form', () => {
    const layout = layOutPaperPages(paper, desk)
    const first = cameraFor(frameToShow({ asked: 'customerName', paper }), paper, desk, layout)
    const later = cameraFor(frameToShow({ asked: 'occupation', paper }), paper, desk, layout)
    expect(later.x).not.toBeCloseTo(first.x, 1)
  })

  it('has nowhere to go when the form is not drawn from pages (a Word document)', () => {
    const flat = layOutPaper({ ...SAMPLE_FORM, fields: [] })
    expect(frameToShow({ asked: 'anything', paper: flat })).toBeNull()
  })

  it('shows the whole sheet at the read-back', () => {
    const layout = layOutPaperPages(paper, desk)
    const shot = cameraFor(null, paper, desk, layout)
    expect(PAGE_HEIGHT * shot.scale).toBeLessThanOrEqual(desk.height)
  })

  it('bleeds off the edges of a phone, as the reference does', () => {
    const layout = layOutPaperPages(paper, phone)
    expect(layout.desktop).toBe(false)
    const shot = cameraFor(null, paper, phone, layout)
    const width = PAGE_WIDTH * shot.scale
    expect(shot.x).toBeLessThanOrEqual(phone.width * 0.06)
    expect(shot.x + width).toBeGreaterThanOrEqual(phone.width * 0.94)
  })

  it('stacks the pages on a phone and sets them two across on a desk', () => {
    expect(layOutPaperPages(paper, phone).offsets[1]!.x).toBe(0)
    expect(layOutPaperPages(paper, desk).offsets[1]!.x).toBeGreaterThan(0)
  })
})

describe('which box to look at', () => {
  const paper = layOutPaper(SAMPLE_FORM)

  it('the one being asked about, first', () => {
    expect(frameToShow({ asked: 'phone', paper })!.key).toBe('phone')
  })

  it('the one an answer just landed in, when nothing is being asked', () => {
    expect(frameToShow({ asked: null, written: ['email'], paper })!.key).toBe('email')
  })

  it('the first question with no answer yet, before anything is asked', () => {
    // Without this the camera pulled back to the whole sheet at the first question — the one moment
    // a customer is looking hardest at the screen.
    expect(frameToShow({ asked: null, paper, answered: new Set() })!.key).toBe(paper.order[0])
  })

  it('moves on to the next unanswered question', () => {
    const answered = new Set([paper.order[0]!])
    expect(frameToShow({ asked: null, paper, answered })!.key).toBe(paper.order[1])
  })
})

describe('the progress hairline', () => {
  it('counts the answers written, out of the questions the form asks', () => {
    const paper = layOutPaper(SAMPLE_FORM)
    expect(progressOf(paper, new Map())).toBe(0)
    expect(progressOf(paper, new Map([[paper.order[0]!, 'x']]))).toBeCloseTo(100 / paper.order.length, 5)
    expect(progressOf(paper, new Map(paper.order.map((k) => [k, 'x'])))).toBe(100)
  })

  it('is zero for a form with no questions, rather than dividing by nothing', () => {
    expect(progressOf({ order: [] }, new Map())).toBe(0)
  })
})
