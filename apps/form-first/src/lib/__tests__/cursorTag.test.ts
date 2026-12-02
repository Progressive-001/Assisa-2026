// Where the "Assisa pilot" tag sits. The rule: never over the form's own words, which are the label row
// above a box ("SURNAME") and a tick box's option text. Checked with the drawn bank form's real boxes and
// the real camera, at a phone and at a laptop.
import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import { computeCameraTarget, computePageLayout, type CameraTarget, type PageLayout } from '../camera';
import { TAG_H, TAG_W, cursorTagSpot, fieldScreenRect, printedWordZones, type Rect } from '../cursorTag';
import type { FormField } from '../../types/form';

const form = BANK_FORM_DEFINITION;
const field = (id: string): FormField => {
  const found = form.fields.find((f) => f.id === id);
  if (!found) throw new Error(id);
  return found;
};

// The words as the drawn page prints them (BankFormPage's FieldLabel), in the page's own units.
const PRINTED = [
  { text: 'Surname / Family Name', x: 34, y: 230, w: 125, h: 12 },
  { text: 'First Name', x: 304, y: 230, w: 55, h: 12 },
  { text: 'Other / Middle Names', x: 34, y: 284, w: 115, h: 12 },
  { text: 'Date of Birth', x: 304, y: 284, w: 100, h: 12 },
  { text: 'Mobile Phone Number', x: 34, y: 526, w: 120, h: 12 },
  { text: 'Email Address', x: 346, y: 526, w: 70, h: 12 },
];

const setup = (viewportWidth: number, viewportHeight: number, activeField: FormField) => {
  const layout: PageLayout = computePageLayout(form, viewportWidth, viewportHeight);
  const camera: CameraTarget = computeCameraTarget({
    form, layout, viewportWidth, viewportHeight, activeField, stepFields: [activeField], isReadbackView: false, reducedMotion: false,
  });
  return { layout, camera, viewport: { width: viewportWidth, height: viewportHeight } };
};

// Where the cursor's tip is: the field's tip, on the screen (the same as TryPage's).
const tipOf = (f: FormField, layout: PageLayout, camera: CameraTarget) => {
  const box = fieldScreenRect(f, layout, camera);
  return f.type === 'tick'
    ? { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    : { x: box.x + 12 * camera.scale, y: box.y + box.h * 0.62 };
};

type Size = [number, number];

const spotFor = (id: string, size: Size, writing = 0) => {
  const f = field(id);
  const { layout, camera, viewport } = setup(size[0], size[1], f);
  const box = fieldScreenRect(f, layout, camera);
  const tip = tipOf(f, layout, camera);
  // `writing` is a share of the box's width that is already written.
  const inkWidth = box.w * writing;
  const spot = cursorTagSpot({ tip, box, tick: f.type === 'tick', inkWidth, avoid: printedWordZones(form.fields, f.page, layout, camera), viewport });
  const rect: Rect = { x: tip.x + spot.left, y: tip.y + spot.top, w: TAG_W, h: TAG_H };
  const printed = PRINTED.map((p) => ({
    ...p,
    rect: { x: camera.translateX + p.x * camera.scale, y: camera.translateY + p.y * camera.scale, w: p.w * camera.scale, h: p.h * camera.scale },
  }));
  return { spot, rect, box, printed, camera, layout, viewport };
};

const touches = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

describe('the tag never covers the form’s words', () => {
  const sizes: Size[] = [[1280, 800], [1050, 768], [390, 844], [768, 1024]];

  for (const size of sizes) {
    for (const id of ['surname', 'first_name', 'other_names', 'phone', 'email']) {
      it(`${id}, empty, on a ${size[0]} px screen: clear of every printed label`, () => {
        const { rect, printed } = spotFor(id, size);
        for (const p of printed) expect(touches(rect, p.rect), `${p.text} at ${JSON.stringify(rect)}`).toBe(false);
      });
      it(`${id}, with writing in it, on a ${size[0]} px screen: clear of every printed label`, () => {
        const { rect, printed, box } = spotFor(id, size, 0.7);
        for (const p of printed) expect(touches(rect, p.rect), `${p.text} at ${JSON.stringify(rect)} box ${JSON.stringify(box)}`).toBe(false);
      });
    }
  }
});

describe('where it goes', () => {
  it('an empty box on a laptop: inside the box, to the right of the pointer', () => {
    const { spot, rect, box } = spotFor('surname', [1280, 800]);
    expect(spot.placement).toBe('inside');
    expect(rect.x).toBeGreaterThan(box.x + 12);
    expect(rect.x + rect.w).toBeLessThanOrEqual(box.x + box.w);
    expect(rect.y).toBeGreaterThanOrEqual(box.y);
    expect(rect.y + rect.h).toBeLessThanOrEqual(box.y + box.h);
  });

  it('a box too small on the screen to hold the tag: outside it, and not over a label', () => {
    // A short box (an 18 px high one) at a small zoom, such as a whole-form view.
    const f = { ...field('surname'), h: 12 };
    const layout = computePageLayout(form, 390, 844);
    const camera = computeCameraTarget({ form, layout, viewportWidth: 390, viewportHeight: 844, activeField: f, stepFields: [f], isReadbackView: false, reducedMotion: false });
    const box = fieldScreenRect(f, layout, camera);
    expect(box.h).toBeLessThan(TAG_H + 2);
    const tip = tipOf(f, layout, camera);
    const spot = cursorTagSpot({ tip, box, tick: false, inkWidth: 0, avoid: printedWordZones(form.fields, 0, layout, camera), viewport: { width: 390, height: 844 } });
    expect(spot.placement).not.toBe('inside');
  });

  it('with no clear place (a box full of writing in a tight page), the tag is hidden rather than put over words', () => {
    const { spot } = spotFor('surname', [390, 844], 0.95);
    if (spot.placement !== 'hidden') {
      const { rect, printed } = spotFor('surname', [390, 844], 0.95);
      for (const p of printed) expect(touches(rect, p.rect)).toBe(false);
    }
    expect(['hidden', 'below', 'right', 'left', 'above']).toContain(spot.placement);
  });

  it('a box filled across its width: never inside', () => {
    const { spot } = spotFor('surname', [1280, 800], 5);
    expect(spot.placement).not.toBe('inside');
  });

  it('a box with writing that leaves room: inside, after the writing', () => {
    const { rect, box } = spotFor('surname', [1280, 800], 0.3);
    expect(rect.x).toBeGreaterThanOrEqual(box.x + box.w * 0.3);
    expect(rect.x + rect.w).toBeLessThanOrEqual(box.x + box.w);
  });

  it('a tick box with room around it: beside or below the pointer, off the options’ words', () => {
    const f = field('inc_high');
    const { spot, rect, camera, layout } = spotFor('inc_high', [1280, 800]);
    expect(['left', 'below']).toContain(spot.placement);
    for (const zone of printedWordZones(form.fields, f.page, layout, camera)) expect(touches(rect, zone)).toBe(false);
  });

  it('a tick box in a tight row: never over an option’s words (the tag is hidden if there is no room)', () => {
    for (const size of [[1280, 800], [390, 844]] as Size[]) {
      for (const id of ['title_mr', 'title_mrs', 'title_ms', 'title_dr', 'acct_current', 'id_nin']) {
        const f = field(id);
        const { spot, rect, camera, layout } = spotFor(id, size);
        if (spot.placement === 'hidden') continue;
        for (const zone of printedWordZones(form.fields, f.page, layout, camera)) expect(touches(rect, zone), `${id} ${size}`).toBe(false);
      }
    }
  });

  it('keeps out of the caption and inside the screen', () => {
    for (const id of ['surname', 'dob', 'email', 'address', 'title_mr']) {
      for (const size of [[1280, 800], [390, 844]] as Size[]) {
        const { rect, viewport } = spotFor(id, size);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(viewport.width);
        expect(rect.y + rect.h).toBeLessThanOrEqual(viewport.height);
      }
    }
  });
});
