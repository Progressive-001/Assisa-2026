// The camera of the form screen: where the page sits, where the pointer is, and manual scrolling.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clamp, computeCameraTarget, computePageLayout, computeReviewLayout, getFieldCursorScreenPoint } from '../../lib/camera';
import { getFieldById } from '../../lib/choreography';
import { cursorShape, cursorTagSpot } from '../../lib/cursorTag';
import { fitCameraTarget, fitLayout, type FitSpec } from '../../lib/fitCamera';
import type { View } from '../../lib/phoneZoom';
import type { ChoreographyState, FormDefinition, FormField } from '../../types/form';

export function useCamera({ form, state, viewport, readablePage, shownReviewPage, isReadbackView, reducedMotion, fitWholeForm, showPager, embedded, fit = null, phoneView = null }: {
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
  /** The /try layout: one page, fitted and centred, moved only up and down (lib/fitCamera.ts). */
  fit?: FitSpec | null;
  /** A phone: the page as the customer has zoomed and moved it (lib/phoneZoom.ts). The whole page when left out. */
  phoneView?: View | null;
}) {
  const [scrollOffset, setScrollOffset] = useState({ x: 0, y: 0 });
  const [isManualScroll, setIsManualScroll] = useState(false);

  // Layout & page-follow camera (only changes between acts/steps, never while typing/reading)
  const layout = useMemo(
    () =>
      fit
        ? fitLayout(form, fit.width, fit.page)
        : readablePage
          ? computeReviewLayout(form, viewport.width, shownReviewPage)
          : computePageLayout(form, viewport.width, viewport.height),
    [form, viewport.width, viewport.height, readablePage, shownReviewPage, fit]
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
      fit
        ? fitCameraTarget({ layout, viewportWidth: viewport.width, fit, activeField: isReadbackView ? null : activeField })
        : computeCameraTarget({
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
      fit,
    ]
  );

  const camera = useMemo(() => {
    if (fit?.phone && phoneView) return { scale: phoneView.scale, translateX: phoneView.tx, translateY: phoneView.ty, scrollable: false };
    if (baseCamera.scrollable) return baseCamera;
    return {
      ...baseCamera,
      translateX: baseCamera.translateX + scrollOffset.x,
      translateY: baseCamera.translateY + scrollOffset.y,
    };
  }, [baseCamera, scrollOffset, fit, phoneView]);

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

  // On a phone's small page her cursor is drawn larger, so it stays the size of a finger: as large as the page is small.
  const cursorScale = fit?.phone ? clamp(1 / camera.scale, 1, 2.2) : 1;

  // Screen-space cursor position: translate + tip * scale
  const cursorPosition = useMemo(() => {
    if (!activeField || camera.scrollable || isReadbackView) return null;
    // The page on screen is not the one she is writing on (a page was looked at from the strip): no pointer.
    if (fit && activeField.page !== fit.page) return null;
    return getFieldCursorScreenPoint(activeField, layout, camera);
  }, [activeField, layout, camera, isReadbackView, fit]);

  // Where the "Assisa pilot" tag sits: on the bottom edge of the pointer, the same on every box.
  const cursorTag = useMemo(() => {
    if (!cursorPosition || !activeField) return undefined;
    const tick = activeField.type === 'tick';
    return cursorTagSpot({ tip: cursorPosition, tick, shape: cursorShape({ writing: Boolean(state.writingFieldId), tick }), viewport, scale: cursorScale });
  }, [activeField, cursorPosition, viewport, state.writingFieldId, cursorScale]);

  return { layout, activeField, camera, handleManualScroll, cursorPosition, cursorTag, cursorScale, isManualScroll };
}
