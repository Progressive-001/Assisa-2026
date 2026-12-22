// Where the "Assisa pilot" tag sits: on the bottom edge of the pointer, the same on every box. Checked
// with the drawn bank form's real boxes and the real camera, at a phone and at a laptop.
import { describe, expect, it } from 'vitest';
import { BANK_FORM_DEFINITION } from '../../data/bankForm';
import { computeCameraTarget, computePageLayout, getFieldCursorScreenPoint } from '../camera';
import { TAG_H, TAG_W, arrowRect, beamRect, cursorShape, cursorTagSpot } from '../cursorTag';
import type { FormField } from '../../types/form';

const form = BANK_FORM_DEFINITION;

type Size = [number, number];
const SIZES: Size[] = [
  [390, 844],
  [1440, 900],
];

/** The tag for a box, with the pointer where the form screen puts it. */
const tagFor = (f: FormField, [width, height]: Size) => {
  const layout = computePageLayout(form, width, height);
  const camera = computeCameraTarget({
    form, layout, viewportWidth: width, viewportHeight: height, activeField: f, stepFields: [f], isReadbackView: false, reducedMotion: false,
  });
  const tip = getFieldCursorScreenPoint(f, layout, camera);
  const tick = f.type === 'tick';
  const spot = cursorTagSpot({ tip, tick, viewport: { width, height } });
  return { spot, tip, arrow: arrowRect(tick), x: tip.x + spot.left, y: tip.y + spot.top };
};

describe('the tag sits on the pointer', () => {
  for (const size of SIZES) {
    it(`every box of the form on a ${size[0]} px screen: on the arrow's bottom edge (or its top edge at the foot of the screen), all of it on the screen`, () => {
      for (const f of form.fields) {
        const { spot, tip, arrow, x, y } = tagFor(f, size);
        if (spot.placement === 'below') expect(y, f.id).toBeCloseTo(tip.y + arrow.y + arrow.h);
        else expect(y + TAG_H, f.id).toBeCloseTo(tip.y + arrow.y);
        expect(x, f.id).toBeGreaterThanOrEqual(0);
        expect(y, f.id).toBeGreaterThanOrEqual(0);
        expect(x + TAG_W, f.id).toBeLessThanOrEqual(size[0]);
        expect(y + TAG_H, f.id).toBeLessThanOrEqual(size[1]);
      }
    });
  }
});

describe('the typing cursor', () => {
  const viewport = { width: 1440, height: 900 };

  it('is the typing cursor only while she writes into a text box; the arrow at every other time', () => {
    expect(cursorShape({ writing: true, tick: false })).toBe('beam');
    expect(cursorShape({ writing: false, tick: false })).toBe('arrow');
    expect(cursorShape({ writing: true, tick: true })).toBe('arrow');
    expect(cursorShape({ writing: false, tick: true })).toBe('arrow');
  });

  it('has its own rectangle: 16 px by 28 px, centred on the box\'s point', () => {
    expect(beamRect()).toEqual({ x: -8, y: -14, w: 16, h: 28 });
  });

  it('the tag hangs from its bottom edge, starting just in from its left side', () => {
    const spot = cursorTagSpot({ tip: { x: 600, y: 400 }, tick: false, shape: 'beam', viewport });
    expect(spot).toEqual({ placement: 'below', left: 0, top: 14 });
  });

  it('at the foot of the screen: on its top edge, so the tag is not cut off', () => {
    const spot = cursorTagSpot({ tip: { x: 600, y: 880 }, tick: false, shape: 'beam', viewport });
    expect(spot.placement).toBe('above');
    expect(spot.top + TAG_H).toBe(-14);
  });

  it('every text box of the form: the tag is on the typing cursor\'s bottom edge (or its top edge at the foot of the screen), all on the screen', () => {
    for (const size of SIZES) {
      const [width, height] = size;
      for (const f of form.fields.filter((field) => field.type !== 'tick')) {
        const layout = computePageLayout(form, width, height);
        const camera = computeCameraTarget({ form, layout, viewportWidth: width, viewportHeight: height, activeField: f, stepFields: [f], isReadbackView: false, reducedMotion: false });
        const tip = getFieldCursorScreenPoint(f, layout, camera);
        const spot = cursorTagSpot({ tip, tick: false, shape: 'beam', viewport: { width, height } });
        const beam = beamRect();
        const y = tip.y + spot.top;
        if (spot.placement === 'below') expect(y, f.id).toBeCloseTo(tip.y + beam.y + beam.h);
        else expect(y + TAG_H, f.id).toBeCloseTo(tip.y + beam.y);
        expect(tip.x + spot.left, f.id).toBeGreaterThanOrEqual(0);
        expect(tip.x + spot.left + TAG_W, f.id).toBeLessThanOrEqual(width);
        expect(y + TAG_H, f.id).toBeLessThanOrEqual(height);
      }
    }
  });
});

describe('where it goes', () => {
  const viewport = { width: 1440, height: 900 };

  it('a box in the middle of the screen: under the arrow, starting just in from its left side', () => {
    const spot = cursorTagSpot({ tip: { x: 600, y: 400 }, tick: false, viewport });
    // The arrow is drawn from 20 px left of the cursor and ends 14 px below it.
    expect(spot).toEqual({ placement: 'below', left: -12, top: 14 });
  });

  it('a tick box: under the arrow, which is centred on the box', () => {
    const spot = cursorTagSpot({ tip: { x: 600, y: 400 }, tick: true, viewport });
    expect(spot).toEqual({ placement: 'below', left: -2, top: 11 });
  });

  it('is the same place wherever the pointer is on the screen', () => {
    const one = cursorTagSpot({ tip: { x: 200, y: 300 }, tick: false, viewport });
    const other = cursorTagSpot({ tip: { x: 900, y: 650 }, tick: false, viewport });
    expect(other).toEqual(one);
  });

  it('at the foot of the screen: on the arrow\'s top edge, so it is not cut off', () => {
    const spot = cursorTagSpot({ tip: { x: 600, y: 880 }, tick: false, viewport });
    expect(spot.placement).toBe('above');
    expect(spot.top + TAG_H).toBe(-8);
  });

  it('near the right or the left side: slides in so the whole tag is on the screen', () => {
    const right = cursorTagSpot({ tip: { x: 1430, y: 400 }, tick: false, viewport });
    expect(1430 + right.left + TAG_W).toBeLessThanOrEqual(1440);
    const left = cursorTagSpot({ tip: { x: 6, y: 400 }, tick: false, viewport });
    expect(6 + left.left).toBeGreaterThanOrEqual(0);
  });
});
