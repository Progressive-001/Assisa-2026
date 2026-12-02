// A BVN or NIN is drawn masked on the form (•••••••5317) unless the customer asked to see it for a
// moment. The form is drawn to markup in Node: no browser, no network.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { practiceForm } from '../../lib/__tests__/practiceForm';
import { computeCameraTarget, computePageLayout } from '../../lib/camera';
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
