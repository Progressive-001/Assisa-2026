import { lazy, Suspense, useRef, type DOMAttributes } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { STAGE_BOTTOM_CLEAR, type CameraTarget, type PageLayout } from '../lib/camera';
import { AREA_INK, TEXT_INK, fitInk, realFontMeasure } from '../lib/ink';
import { isGovIdBox, maskedDigits } from '../lib/privateBox';
import type { FormDefinition, FormField, FormValues } from '../types/form';
import { BankFormPage } from './BankFormPage';
import { DrawnFormPage } from './DrawnFormPage';
const PdfFormPage = lazy(() => import('./PdfFormPage').then((module) => ({ default: module.PdfFormPage })));

interface FormStageProps {
  form: FormDefinition;
  layout: PageLayout;
  camera: CameraTarget;
  values: FormValues;
  animatedFieldIds: Record<string, number>;
  activeFieldId: string | null;
  activeSection: number | null;
  correctedFieldIds: string[];
  choosingCorrection: boolean;
  /** Any box, filled or empty, can be tapped to answer it there. */
  canTapAny?: boolean;
  /** A BVN or NIN box is shown masked (•••••••1234) unless the customer asked to see it for a moment. */
  revealedFieldIds?: string[];
  reducedMotion: boolean;
  /** Reading back: only this page (0-based) is drawn, at the layout's readable size. */
  onlyPage?: number | null;
  /** Room kept above the page when it scrolls (the caption, and the page controls when shown). */
  topInset?: number;
  /** Room kept below the page when it scrolls: the controls' height (the Yes and Change stack is about
   *  134 px), so the foot of the page can be scrolled fully into view above them. */
  bottomInset?: number;
  isManualScroll?: boolean;
  onManualScroll?: (deltaX: number, deltaY: number) => void;
  onFieldTap: (field: FormField) => void;
  /** The /try layout: one page on a rounded sheet with a soft lime glow behind its top. When the page changes the old one
   *  slides up and away and the next slides up in its place (not in reduced motion). */
  fit?: boolean;
  /** A phone: the part of the screen that shows the page (the page itself when whole, the whole width when zoomed). What is
   *  outside it is not drawn, and the soft glow sits behind it. */
  frame?: { x: number; y: number; w: number; h: number } | null;
  /** The /try layout: how far down the screen her line and the page buttons reach. The lime light behind the page
   *  starts under them and comes in softly, so what sits above the page never cuts it off in a straight line. */
  lightFrom?: number;
  /** How long a move of the page takes, in seconds: the zoom buttons are quick (0.2), a page following her is slower (0.8). */
  moveSeconds?: number;
  /** A phone's fingers on the page: pinch to zoom, drag to move. */
  gestures?: Pick<DOMAttributes<HTMLDivElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onWheel' | 'onClickCapture'>;
}

function renderCellCharacters(
  field: FormField,
  rawVal: string,
  animNonce: number,
  reducedMotion: boolean
) {
  const count = field.cellCount ?? 8;
  const isDate = field.cellFormat === 'date';
  const clean = rawVal.slice(0, count);
  const chars: Array<string | null> = Array.from({ length: count }, () => null);

  if (field.align === 'right') {
    const start = Math.max(0, count - clean.length);
    for (let i = 0; i < clean.length; i++) {
      chars[start + i] = clean[i];
    }
  } else {
    for (let i = 0; i < clean.length; i++) {
      chars[i] = clean[i];
    }
  }

  let visibleCharOrder = 0;

  return (
    <div
      key={animNonce}
      className="pointer-events-none flex h-full w-full items-center"
      style={{ paddingLeft: field.prefix ? 22 : 0 }}
    >
      {chars.map((ch, idx) => {
        const showSlashSpacer = isDate && (idx === 1 || idx === 3);
        const order = ch !== null ? visibleCharOrder++ : 0;
        return (
          <div key={idx} className="flex h-full flex-1 items-center">
            <div className="flex h-full flex-1 items-center justify-center">
              {ch !== null && (
                <span
                  className={`font-hand text-[22px] leading-none text-[#1F3FB0] ${
                    !reducedMotion && animNonce > 0 ? 'animate-cell-char' : ''
                  }`}
                  style={
                    !reducedMotion && animNonce > 0
                      ? { animationDelay: `${order * 70}ms` }
                      : undefined
                  }
                >
                  {ch}
                </span>
              )}
            </div>
            {showSlashSpacer && <span className="w-[10px] shrink-0" />}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Generates an expressive, natural handwritten signature SVG stroke path
 * deterministically from the signer's name.
 */
function SignatureInk({
  name,
  animNonce,
  reducedMotion,
}: {
  name: string;
  animNonce: number;
  reducedMotion: boolean;
}) {
  return (
    <div key={animNonce} className="pointer-events-none relative flex h-full w-full items-center px-3">
      <svg
        viewBox="0 0 240 54"
        className="h-[46px] w-[225px] overflow-visible"
        fill="none"
        aria-label={`Signature of ${name}`}
      >
        <path
          d="M 10 38 C 18 14, 30 6, 36 32 C 39 42, 24 38, 22 30 C 20 22, 46 21, 56 30 C 60 34, 65 20, 72 28 C 77 34, 83 22, 91 27 C 98 31, 108 16, 114 14 C 118 13, 106 36, 118 33 C 128 30, 136 17, 146 25 C 153 31, 162 21, 171 27 C 180 32, 192 22, 208 26 C 218 28, 224 27, 230 24 M 16 44 C 76 39, 152 38, 222 41"
          stroke="#1F3FB0"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={!reducedMotion && animNonce > 0 ? 'animate-signature-draw' : ''}
        />
      </svg>
    </div>
  );
}

/**
 * <FormStage> — Renders the full-size bank form (or uploaded PDF pages),
 * active Customer Focus field frame, ballpoint blue handwritten values, tick animations,
 * character-cell stagger, signature draw, and accessible tap targets.
 */
export function FormStage({
  form,
  layout,
  camera,
  values,
  animatedFieldIds,
  activeFieldId,
  activeSection,
  correctedFieldIds,
  choosingCorrection,
  canTapAny = false,
  revealedFieldIds = [],
  reducedMotion,
  onlyPage = null,
  topInset = 76,
  bottomInset = STAGE_BOTTOM_CLEAR,
  isManualScroll = false,
  onManualScroll,
  onFieldTap,
  fit = false,
  frame = null,
  lightFrom = 0,
  moveSeconds = 0.8,
  gestures,
}: FormStageProps) {
  const touchPointRef = useRef<{ x: number; y: number } | null>(null);
  const pages = Array.from({ length: form.pageCount }, (_, i) => i).filter((i) => onlyPage === null || i === onlyPage);

  const stageContent = (
    <div
      className="relative"
      style={{
        width: layout.worldWidth,
        height: layout.worldHeight,
      }}
    >
      {pages.map((pageIndex) => {
        const offset = layout.pageOffsets[pageIndex] ?? { x: 0, y: 0 };
        const pageFields = form.fields.filter((f) => f.page === pageIndex);
        const pdfDims = form.pdfData?.pageDimensions[pageIndex];
        const pageW = pdfDims?.width ?? form.pageWidth;
        const pageH = pdfDims?.height ?? form.pageHeight;

        return (
          <div
            key={pageIndex}
            className="absolute"
            data-form-page={pageIndex + 1}
            style={{
              left: offset.x,
              top: offset.y,
              width: pageW,
              height: pageH,
            }}
          >
            {form.kind === 'uploaded-pdf' && form.pdfData ? (
              <Suspense fallback={<div aria-label="Loading uploaded PDF" className="h-full w-full bg-white/50" />}>
                <PdfFormPage
                  pdfBytes={form.pdfData.pdfBytes}
                  pageIndex={pageIndex}
                  width={pageW}
                  height={pageH}
                />
              </Suspense>
            ) : form.drawings ? (
              /* A form read elsewhere (a bank's published form, or the visitor's own upload): its
                 own pages, as the reading kept them. */
              <DrawnFormPage
                drawing={form.drawings[pageIndex]}
                pageIndex={pageIndex}
                width={pageW}
                height={pageH}
              />
            ) : (
              <BankFormPage
                pageIndex={pageIndex}
                fields={form.fields}
                activeSection={activeSection}
              />
            )}

            {/* Interactive field & handwriting overlay layer */}
            {pageFields.map((field) => {
              const stored = values[field.id];
              // A BVN or NIN is drawn masked on the form, whatever is stored.
              const rawVal =
                typeof stored === 'string' && isGovIdBox(field) && !revealedFieldIds.includes(field.id)
                  ? maskedDigits(stored)
                  : stored;
              const isFilled =
                field.type === 'tick'
                  ? rawVal === true
                  : typeof rawVal === 'string' && rawVal.trim().length > 0;
              const isActive = activeFieldId === field.id;
              const animNonce = animatedFieldIds[field.id] ?? 0;
              const isCorrected = correctedFieldIds.includes(field.id);

              // Minimum 44px finger-friendly tap hit target even for 16px visual tick boxes
              const hitPadX = Math.max(0, Math.ceil((44 - field.w) / 2));
              const hitPadY = Math.max(0, Math.ceil((44 - field.h) / 2));
              const canTap = field.type === 'tick' || isFilled || choosingCorrection || canTapAny;

              const tickLabelExtraW = field.type === 'tick' ? 112 : 0;

              return (
                <div
                  key={field.id}
                  data-field-id={field.id}
                  data-field-active={isActive ? 'true' : 'false'}
                  className="absolute select-none"
                  style={{
                    left: field.x,
                    top: field.y,
                    width: field.w,
                    height: field.h,
                  }}
                >
                  {/* Active Assisa Acid Lime / Olive accent frame (exact Assisa live tokens) */}
                  {isActive && (
                    <div
                      aria-hidden="true"
                      data-testid="active-field-frame"
                      className="pointer-events-none absolute -inset-[2px] z-10 rounded-[3px] transition-all duration-200"
                      style={
                        reducedMotion
                          ? {
                              border: '2px solid #5a6b00',
                              backgroundColor: 'rgba(200, 214, 0, 0.26)',
                            }
                          : {
                              border: '1.5px solid #7a8f00',
                              backgroundColor: 'rgba(200, 214, 0, 0.16)',
                              boxShadow:
                                '0 0 0 4px rgba(228, 242, 34, 0.34), 0 4px 12px rgba(122, 143, 0, 0.16)',
                            }
                      }
                    />
                  )}

                  {/* Subtle guide outline during "Tap the field you want to change" */}
                  {choosingCorrection && !isActive && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-[1px] z-10 rounded-[2px] border border-dashed border-[#7a8f00]/80 bg-[#c8d600]/[0.10]"
                    />
                  )}

                  {/* Subtle Amber dot indicator if corrected (non-intrusive) */}
                  {isCorrected && !isActive && field.type !== 'tick' && (
                    <span
                      aria-hidden="true"
                      title="Edited"
                      className="pointer-events-none absolute -right-1 -top-1 z-10 h-[6px] w-[6px] rounded-full bg-[#e8a13a]"
                    />
                  )}

                  {/* Handwritten / Ticked / Cell / Signature Ink in ballpoint blue #1F3FB0 */}
                  {field.type === 'tick' && rawVal === true && (
                    <svg
                      key={animNonce}
                      aria-hidden="true"
                      viewBox="0 0 18 18"
                      className="pointer-events-none absolute -inset-[2px] z-20 h-[calc(100%+4px)] w-[calc(100%+4px)] overflow-visible"
                      fill="none"
                    >
                      <path
                        d="M3.2 9.4 L7.4 13.6 L15.4 3.4"
                        stroke="#1F3FB0"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={!reducedMotion && animNonce > 0 ? 'animate-tick-draw' : ''}
                      />
                    </svg>
                  )}

                  {field.type === 'text' && typeof rawVal === 'string' && rawVal.length > 0 && (() => {
                    const ink = fitInk(rawVal, field.w, field.h, TEXT_INK, realFontMeasure());
                    return (
                      <div
                        key={animNonce}
                        data-ink-size={ink.fontSize}
                        className={`font-hand pointer-events-none relative z-20 flex h-full w-full items-center overflow-hidden px-2 text-[#1F3FB0] ${
                          !reducedMotion && animNonce > 0 ? 'animate-handwrite' : ''
                        }`}
                        style={{
                          fontSize: ink.fontSize,
                          lineHeight: ink.wrap ? TEXT_INK.lineHeight : 1,
                          whiteSpace: ink.wrap ? 'normal' : 'nowrap',
                          // One long word (an email) breaks at the box's edge instead of running past it.
                          overflowWrap: 'anywhere',
                          wordBreak: 'break-word',
                        }}
                      >
                        {rawVal}
                      </div>
                    );
                  })()}

                  {field.type === 'textarea' && typeof rawVal === 'string' && rawVal.length > 0 && (() => {
                    const ink = fitInk(rawVal, field.w, field.h, AREA_INK, realFontMeasure());
                    return (
                      <div
                        key={animNonce}
                        data-ink-size={ink.fontSize}
                        className={`font-hand pointer-events-none relative z-20 h-full w-full overflow-hidden px-2 py-1 text-[#1F3FB0] ${
                          !reducedMotion && animNonce > 0 ? 'animate-handwrite' : ''
                        }`}
                        style={{ fontSize: ink.fontSize, lineHeight: AREA_INK.lineHeight, overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                      >
                        {rawVal}
                      </div>
                    );
                  })()}

                  {field.type === 'cells' && typeof rawVal === 'string' && rawVal.length > 0 && (
                    <div className="relative z-20 h-full w-full">
                      {renderCellCharacters(field, rawVal, animNonce, reducedMotion)}
                    </div>
                  )}

                  {field.type === 'signature' && typeof rawVal === 'string' && rawVal.length > 0 && (
                    <div className="relative z-20 h-full w-full">
                      <SignatureInk name={rawVal} animNonce={animNonce} reducedMotion={reducedMotion} />
                    </div>
                  )}

                  {/* Accessible real <button> for direct tick toggle & tap-to-correct (min 44px hit target) */}
                  {canTap && (
                    <button
                      type="button"
                      onClick={() => onFieldTap(field)}
                      aria-label={
                        field.type === 'tick'
                          ? `${rawVal === true ? 'Untick' : 'Tick'} ${field.label}`
                          : field.sensitive
                            ? `Edit ${field.label} (private)`
                            : `Edit ${field.label}${isFilled ? `: ${String(rawVal)}` : ''}`
                      }
                      aria-pressed={field.type === 'tick' ? rawVal === true : undefined}
                      className="absolute z-30 cursor-pointer rounded-[3px] border-0 bg-transparent transition-colors hover:bg-[#c8d600]/[0.12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b5fff]"
                      style={{
                        left: -hitPadX,
                        top: -hitPadY,
                        width: field.w + hitPadX * 2 + tickLabelExtraW,
                        height: field.h + hitPadY * 2,
                        minWidth: 44,
                        minHeight: 44,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );

  // Scrollable mode (phone read-back or reduced-motion overflow)
  if (camera.scrollable) {
    return (
      <div
        data-testid="form-stage"
        data-stage-mode="scrollable"
        data-stage-page={onlyPage === null ? undefined : onlyPage + 1}
        data-stage-scale={camera.scale.toFixed(3)}
        key={onlyPage === null ? 'all' : `page-${onlyPage}`}
        className="stage-scroll fixed inset-0 overflow-y-auto overflow-x-hidden"
      >
        <div
          className="relative mx-auto"
          style={{
            width: layout.worldWidth * camera.scale,
            // The room above (the caption and page controls), the page, and the room below (the controls).
            height: topInset + layout.worldHeight * camera.scale + bottomInset,
            boxSizing: 'border-box',
            paddingTop: topInset,
          }}
        >
          <div
            style={{
              width: layout.worldWidth,
              height: layout.worldHeight,
              transform: `scale(${camera.scale})`,
              transformOrigin: 'top left',
            }}
          >
            {stageContent}
          </div>
        </div>
      </div>
    );
  }

  // Animated pan/zoom camera mode using `motion` (never transitions in reduced motion),
  // with direct mouse-wheel, trackpad, and touch-drag scrolling enabled at all times.
  // Where the page's top edge is on the screen: the light sits behind it.
  const light = frame
    ? { x: frame.x, y: frame.y, w: frame.w, h: frame.h }
    : { x: camera.translateX, y: camera.translateY, w: layout.worldWidth * camera.scale, h: layout.worldHeight * camera.scale };
  const lightFade = `linear-gradient(to bottom, transparent ${Math.round(lightFrom)}px, #000 ${Math.round(lightFrom) + 56}px)`;

  return (
    <div
      data-testid="form-stage"
      data-stage-mode={fit ? 'fit' : 'camera'}
      className="fixed inset-0 touch-none overflow-hidden"
      data-phone-frame={frame ? 'true' : undefined}
      onWheel={(e) => {
        if (!onManualScroll) return;
        onManualScroll(-e.deltaX, -e.deltaY);
      }}
      {...gestures}
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          touchPointRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }
      }}
      onTouchMove={(e) => {
        if (!onManualScroll || e.touches.length !== 1 || !touchPointRef.current) return;
        const curr = e.touches[0];
        const dx = curr.clientX - touchPointRef.current.x;
        const dy = curr.clientY - touchPointRef.current.y;
        touchPointRef.current = { x: curr.clientX, y: curr.clientY };
        onManualScroll(dx, dy);
      }}
      onTouchEnd={() => {
        touchPointRef.current = null;
      }}
    >
      {fit ? (
        <>
        {/* The lime light around the page: the same travelling edge of light as on the welcome (index.css). */}
        {/* It comes in softly under her line and the page buttons, however little room there is above the
            page: the light is never cut off in a straight line. */}
        <div
          aria-hidden="true"
          data-testid="form-light"
          className="assisa-form-light"
          style={{
            maskImage: lightFade,
            WebkitMaskImage: lightFade,
          }}
        >
          {/* The page's own still glow. It is drawn here and not on the page, so it fades in under her line with
              the rest of the light. */}
          <span
            style={{
              position: 'absolute',
              left: light.x,
              top: light.y,
              width: light.w,
              height: light.h,
              borderRadius: frame ? '6px 6px 0 0' : '10px 10px 0 0',
              boxShadow: '0 -24px 80px -20px rgba(228, 242, 34, 0.22)',
            }}
          />
          {/* The edge of light that travels round the page: a little larger than the page, and blurred. */}
          <div
            style={{
              left: light.x - 12,
              top: light.y - 12,
              width: light.w + 24,
              height: light.h + 12,
              borderRadius: '20px 20px 0 0',
            }}
          >
            <i />
          </div>
        </div>
        {frame && (
          <div
            aria-hidden="true"
            data-testid="phone-frame"
            style={{
              position: 'absolute',
              left: frame.x,
              top: frame.y,
              width: frame.w,
              height: frame.h,
              borderRadius: '6px 6px 0 0',
              background: '#23252a',
              transition: reducedMotion ? 'none' : 'left 0.2s ease, top 0.2s ease, width 0.2s ease, height 0.2s ease',
            }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            clipPath: frame ? `inset(${frame.y}px calc(100% - ${frame.x + frame.w}px) calc(100% - ${frame.y + frame.h}px) ${frame.x}px round 6px 6px 0 0)` : undefined,
            transition: frame && !reducedMotion ? 'clip-path 0.2s ease' : undefined,
          }}
        >
        <AnimatePresence initial={false}>
          <motion.div
            key={onlyPage ?? 0}
            data-testid="form-sheet"
            data-form-sheet={(onlyPage ?? 0) + 1}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: layout.worldWidth,
              height: layout.worldHeight,
              transformOrigin: '0 0',
              borderRadius: frame ? 0 : '10px 10px 0 0',
              overflow: 'hidden',
            }}
            // A page that comes in rises from below; the one that goes out slides up and away (the design's .up and .leave).
            initial={reducedMotion ? false : { x: camera.translateX, y: camera.translateY + 640, scale: camera.scale }}
            animate={{ x: camera.translateX, y: camera.translateY, scale: camera.scale }}
            exit={reducedMotion ? { opacity: 0, transition: { duration: 0 } } : { y: camera.translateY - 680, opacity: 0, transition: { duration: 0.8, ease: [0.22, 1, 0.36, 1] } }}
            transition={reducedMotion || isManualScroll ? { duration: 0 } : { duration: moveSeconds, ease: [0.22, 1, 0.36, 1] }}
          >
            {stageContent}
          </motion.div>
        </AnimatePresence>
        </div>
        </>
      ) : (
        <motion.div
          style={{ transformOrigin: '0 0' }}
          initial={false}
          animate={{
            x: camera.translateX,
            y: camera.translateY,
            scale: camera.scale,
          }}
          transition={
            reducedMotion || isManualScroll
              ? { duration: 0 }
              : {
                  duration: 0.72,
                  ease: [0.22, 1, 0.36, 1],
                }
          }
        >
          {stageContent}
        </motion.div>
      )}
    </div>
  );
}
