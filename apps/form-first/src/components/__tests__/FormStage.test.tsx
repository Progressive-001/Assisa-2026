// A BVN or NIN is drawn masked on the form (•••••••5317) unless the customer asked to see it for a
// moment. The form is drawn to markup in Node: no browser, no network.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { practiceForm } from '../../lib/__tests__/practiceForm';
import { STAGE_BOTTOM_CLEAR, computeCameraTarget, computePageLayout } from '../../lib/camera';
import { FormStage } from '../FormStage';

const layout = computePageLayout(practiceForm, 1280, 800);
const camera = computeCameraTarget({ form: practiceForm, layout, viewportWidth: 1280, viewportHeight: 800, activeField: null, stepFields: [], isReadbackView: true, reducedMotion: true });
const draw = (revealedFieldIds: string[]) =>
  renderToStaticMarkup(
    createElement(FormStage, {
      form: practiceForm,
      layout,
      camera,
      values: { bvn: '22481905317', accountNumber: '0123456789', dateOfBirth: '05/06/1990' },
      animatedFieldIds: {},
      activeFieldId: null,
      activeSection: null,
      correctedFieldIds: [],
      choosingCorrection: false,
      reducedMotion: true,
      revealedFieldIds,
      onFieldTap: () => undefined,
    })
  );

describe('a BVN on the form', () => {
  it('is drawn masked, all but its last four digits, and the number is nowhere in the page', () => {
    const html = draw([]);
    expect(html).not.toContain('22481905317');
    expect(html).toContain('•');
    for (const digit of '5317') expect(html).toContain(`>${digit}<`);
    // An ordinary box is drawn as it was written.
    expect(html).toContain('05/06/1990');
  });

  it('is drawn in full only while it is shown on request', () => {
    const html = draw(['bvn']);
    for (const digit of '22481905317') expect(html).toContain(`>${digit}<`);
    expect(html).not.toContain('•');
  });
});

describe('a long answer in a small box', () => {
  const drawWith = (values: Record<string, string>) =>
    renderToStaticMarkup(
      createElement(FormStage, {
        form: practiceForm, layout, camera, values, animatedFieldIds: {}, activeFieldId: null, activeSection: null,
        correctedFieldIds: [], choosingCorrection: false, reducedMotion: true, onFieldTap: () => undefined,
      })
    )

  it('is written smaller to fit its box, and a short answer keeps the normal size', () => {
    const long = drawWith({ address: '14 Adeola Odeku Street, Victoria Island, Lagos' })
    const short = drawWith({ address: 'Lagos' })
    expect(long).toContain('data-ink-size="11"')
    expect(short).toContain('data-ink-size="22"')
  })
})

describe('a long email in a text box', () => {
  it('may break anywhere at the box’s edge instead of running past it', () => {
    const html = renderToStaticMarkup(
      createElement(FormStage, {
        form: practiceForm, layout, camera, values: { email: 'oluwaseun.adebayo-williams.the.third@example-company-name.com.ng' }, animatedFieldIds: {}, activeFieldId: null, activeSection: null,
        correctedFieldIds: [], choosingCorrection: false, reducedMotion: true, onFieldTap: () => undefined,
      })
    )
    expect(html).toContain('overflow-wrap:anywhere')
  })
})

describe('a page that scrolls has room for the controls under its foot', () => {
  const scrollable = { ...camera, scrollable: true, scale: 1.5 }
  const heightOf = (topInset: number, bottomInset?: number) => {
    const html = renderToStaticMarkup(
      createElement(FormStage, {
        form: practiceForm, layout, camera: scrollable, values: {}, animatedFieldIds: {}, activeFieldId: null, activeSection: null,
        correctedFieldIds: [], choosingCorrection: false, reducedMotion: true, topInset, bottomInset, onFieldTap: () => undefined,
      })
    )
    return Number(/height:([\d.]+)px;box-sizing:border-box;padding-top:(\d+)px/.exec(html)?.[1])
  }

  it('is the room above, the page, and the room below (the Yes and Change stack is about 134 px)', () => {
    const page = layout.worldHeight * scrollable.scale
    expect(heightOf(116)).toBeCloseTo(116 + page + STAGE_BOTTOM_CLEAR, 5)
    // Below the page there is more than the 134 px stack, with the top room counted in the height.
    expect(heightOf(116) - 116 - page).toBeGreaterThanOrEqual(134)
    expect(heightOf(76) - 76 - page).toBeGreaterThanOrEqual(134)
    expect(heightOf(116, 200)).toBeCloseTo(116 + page + 200, 5)
  })
})
