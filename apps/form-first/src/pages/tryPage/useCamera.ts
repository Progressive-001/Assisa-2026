// The camera of the form screen: where the page sits, where the pointer is, and manual scrolling.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clamp, computeCameraTarget, computePageLayout, computeReviewLayout, getFieldCursorScreenPoint } from '../../lib/camera';
import { getFieldById } from '../../lib/choreography';
import { fieldScreenRect, cursorTagSpot, printedWordZones } from '../../lib/cursorTag';
import { TEXT_INK, fitInk, inkWidth, realFontMeasure } from '../../lib/ink';
import type { ChoreographyState, FormDefinition, FormField } from '../../types/form';

export function useCamera({ form, state, viewport, readablePage, shownReviewPage, isReadbackView, reducedMotion, fitWholeForm, showPager, embedded }: {
  form: FormDefinition;
  state: ChoreographyState;
  viewport: { width: number; height: number };
  readablePage: boolean;
  shownReviewPage: number;
  isReadbackView: boolean;
  reducedMotion: boolean;
  fitWholeForm: boolean;
  showPager: boolean;
  embedded: boolean;
}) {
  const [scrollOffset, setScrollOffset] = useState({ x: 0, y: 0 });
  const [isManualScroll, setIsManualScroll] = useState(false);

  // Layout & page-follow camera (only changes between acts/steps, never while typing/reading)
  const layout = useMemo(
    () =>
      readablePage
        ? computeReviewLayout(form, viewport.width, shownReviewPage)
        : computePageLayout(form, viewport.width, viewport.height),
    [form, viewport.width, viewport.height, readablePage, shownReviewPage]
  );

  const activeField = useMemo(
    () => getFieldById(form, state.activeFieldId) ?? null,
    [form, state.activeFieldId]
  );

  const stepFields = useMemo(() => {
    if (state.phase === 'correcting' && activeField) return [activeField];
    const step = form.steps[state.stepIndex];
    if (!step) return activeField ? [activeField] : [];
    return step.fieldIds
      .map((id) => getFieldById(form, id))
      .filter((f): f is FormField => Boolean(f));
  }, [form, state.phase, state.stepIndex, activeField]);

  // Reset manual scroll offset when Assisa moves to a new field or phase
  useEffect(() => {
    setScrollOffset({ x: 0, y: 0 });
    setIsManualScroll(false);
  }, [state.activeFieldId, state.phase, form.id]);

  const baseCamera = useMemo(
    () =>
      computeCameraTarget({
        form,
        layout,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        activeField,
        stepFields,
        isReadbackView,
        reducedMotion,
        fitWholeForm,
        readablePage,
        reviewBar: showPager,
        embedded,
      }),
    [
      form,
      layout,
      viewport.width,
      viewport.height,
      activeField,
      stepFields,
      isReadbackView,
      reducedMotion,
      fitWholeForm,
      readablePage,
      showPager,
      embedded,
    ]
  );

  const camera = useMemo(() => {
    if (baseCamera.scrollable) return baseCamera;
    return {
      ...baseCamera,
      translateX: baseCamera.translateX + scrollOffset.x,
      translateY: baseCamera.translateY + scrollOffset.y,
    };
  }, [baseCamera, scrollOffset]);

  const handleManualScroll = useCallback(
    (deltaX: number, deltaY: number) => {
      if (baseCamera.scrollable) return;
      const scaledW = layout.worldWidth * baseCamera.scale;
      const scaledH = layout.worldHeight * baseCamera.scale;

      setIsManualScroll(true);
      setScrollOffset((prev) => {
        // Vertical bounds: allow scrolling from top of Page 1 to bottom of last page
        const maxTy = Math.max(84, baseCamera.translateY);
        const minTy = Math.min(viewport.height - 210 - scaledH, baseCamera.translateY);
        const nextTy = clamp(baseCamera.translateY + prev.y + deltaY, minTy, maxTy);

        // Horizontal bounds: allow panning horizontally when scaled pages exceed viewport width
        let nextTx = baseCamera.translateX;
        if (scaledW > viewport.width - 32) {
          const maxTx = Math.max(24, baseCamera.translateX);
          const minTx = Math.min(viewport.width - 24 - scaledW, baseCamera.translateX);
          nextTx = clamp(baseCamera.translateX + prev.x + deltaX, minTx, maxTx);
        }

        return {
          x: nextTx - baseCamera.translateX,
          y: nextTy - baseCamera.translateY,
        };
      });
    },
    [baseCamera, layout.worldWidth, layout.worldHeight, viewport.width, viewport.height]
  );

  // Screen-space cursor position: translate + tip * scale
  const cursorPosition = useMemo(() => {
    if (!activeField || camera.scrollable || isReadbackView) return null;
    return getFieldCursorScreenPoint(activeField, layout, camera);
  }, [activeField, layout, camera, isReadbackView]);

  // Where the "Assisa pilot" tag sits beside the pointer: inside the box, in its empty part to the right
  // of the pointer, or below the box once it has writing; never over the label row or an option's words.
  const cursorTag = useMemo(() => {
    if (!cursorPosition || !activeField) return undefined;
    const box = fieldScreenRect(activeField, layout, camera);
    const written = state.values[activeField.id];
    let writing = 0;
    if (typeof written === 'string' && written.length > 0) {
      if (activeField.type === 'text') {
        const options = TEXT_INK;
        const fit = fitInk(written, activeField.w, activeField.h, options, realFontMeasure());
        writing = fit.wrap ? box.w : (inkWidth(written, fit.fontSize, options, realFontMeasure()) + 8) * camera.scale;
      } else {
        // A paragraph, cells and a signature fill their box's width as far as the tag is concerned.
        writing = box.w;
      }
    }
    return cursorTagSpot({
      tip: cursorPosition,
      box,
      tick: activeField.type === 'tick',
      inkWidth: writing,
      avoid: printedWordZones(form.fields, activeField.page, layout, camera),
      viewport,
    });
  }, [activeField, cursorPosition, layout, camera, form.fields, state.values, viewport]);

  return { layout, activeField, camera, handleManualScroll, cursorPosition, cursorTag, isManualScroll };
}
