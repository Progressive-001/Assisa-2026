import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import '../index.css';
import { AssisaCursor } from '../components/AssisaCursor';
import { FloatingControls } from '../components/FloatingControls';
import { FormStage } from '../components/FormStage';
import { ReviewPager } from '../components/ReviewPager';
import { BANK_FORM_DEFINITION } from '../data/bankForm';
import {
  clamp,
  REVIEW_TOP_CLEAR,
  STAGE_BOTTOM_CLEAR,
  computeCameraTarget,
  computePageLayout,
  computeReviewLayout,
  getFieldCursorScreenPoint,
} from '../lib/camera';
import {
  ACT_SETTLE_MS,
  actMoveMs,
  beginFieldCorrection,
  buildPrivacySafeReadbackText,
  canTapAnyBox,
  completeCurrentAct,
  confirmReadback,
  createInitialChoreographyState,
  enterChoosingCorrection,
  getAssisaCaption,
  getCurrentSuggestion,
  getFieldById,
  getQuestionSpeechText,
  getFieldWriteDurationMs,
  inputBoxOf,
  giveToStaff,
  isFieldFilled,
  isSkipIntent,
  markCurrentActWriting,
  openBoxOfStep,
  slotOf,
  speechPlan,
} from '../lib/choreography';
import { fieldScreenRect, cursorTagSpot, printedWordZones } from '../lib/cursorTag';
import { TEXT_INK, fitInk, inkWidth, realFontMeasure } from '../lib/ink';
import { REVEAL_S, boxName, isGovIdBox, isTypedOnlyBox, maskedDigits, typeItCaption } from '../lib/privateBox';
import { clearStoredHandoff, fromHandedForm, fromStoredHandoff } from '../lib/handedForm';
import { screenAnswer, type AnswerGuard } from '../lib/secrets';
import { speakAsAssisa, stopSpeaking } from '../lib/speech';
import { answerProgress, handsFreeLine, typeThisOneLine, useHandsFree } from '../lib/useHandsFree';
import { gettingReadyLine, startOnDeviceForm, typeInPidginLine, watchOnDevice, type ListenMode, type ModelState } from '../lib/onDeviceListening';
import { applyResolved, confirmedForm, drainQueued, notUnderstoodAfter, resolveAnswer, wasNotUnderstood } from '../lib/understanding';
import { askUnderstandingService, startVoiceCapture, understandFormAnswer, type SpeechRecognitionHandle } from '../lib/voiceEngine';
import type { AnswerHow, AnswerUnderstander, ChoreographyState, ConfirmedForm, FormDefinition, FormField, FormStep, Language, ThemeMode } from '../types/form';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function useViewportSize(rootRef: RefObject<HTMLElement | null>, embedded: boolean): { width: number; height: number } {
  const [size, setSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const update = () => {
      const root = embedded ? rootRef.current : null;
      setSize({
        width: root?.clientWidth || window.innerWidth,
        height: root?.clientHeight || window.innerHeight,
      });
    };
    update();
    window.addEventListener('resize', update);
    const observer = embedded && rootRef.current ? new ResizeObserver(update) : null;
    if (rootRef.current) observer?.observe(rootRef.current);
    return () => {
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [embedded, rootRef]);

  return size;
}

export interface TryPageProps {
  /** Set when this screen is mounted directly inside the kiosk React tree. */
  formId?: string;
  /** The kiosk can hand an uploaded form directly across in the same React tree. */
  initialForm?: unknown;
  /** Keep the visitor's language choice when the kiosk hands the form over. */
  initialLanguage?: Language;
  /** Fit inside an embedded stage instead of taking over the browser viewport. */
  embedded?: boolean;
  /** Keep the automatic landing-page walkthrough silent; it supplies its own audio bed. */
  silent?: boolean;
  /** Keep both A4 pages visible while the embedded landing walkthrough fills the form. */
  fitWholeForm?: boolean;
  /** A bundled practice run: answer locally and do not call the hosted understanding service. */
  localOnly?: boolean;
  /** The kiosk's own check for a secret in an answer (PIN, OTP, password, card code). When it refuses,
   *  nothing is written, kept or sent, and `line` is the one kind line shown. Without it, a plain
   *  built-in check is used. */
  guard?: AnswerGuard;
  /** The kiosk's own reader of an answer: dates, amounts, phone numbers, emails, names and ticks, in
   *  English and Pidgin. Without it, an answer is written as it was said (today's behaviour). With
   *  it, a sentence is never written into a short box: the reader first, then the hosted service
   *  (not in a practice run), then the question again in simpler words. */
  understand?: AnswerUnderstander;
  /** Called once, when the customer says yes to the read-back: the boxes as they stand, which were
   *  corrected, and when. Never the conversation. Without it, the screen ends as it always did. */
  onConfirmed?: (result: ConfirmedForm) => void;
  /** Called once for each form, when its first answer is written (never for a form that failed to open,
   *  or one left before any answer). "New Form" after a finished form is a new form: it calls again at
   *  its first answer. The kiosk counts a demo here. */
  onFormStarted?: () => void;
  /** Called when "New Form" starts another form after a finished one. */
  onNewForm?: () => void;
  /** After a finished form, "New Form" starts another. Set false when the kiosk has none to give: the
   *  button then says "Done" and leaves. Default true. */
  canFillAnother?: boolean;
  /** The last line once confirmed, for a kiosk that knows whether the form really went anywhere.
   *  With `onConfirmed` and no line, the screen claims nothing beyond "confirmed". */
  confirmedLine?: string;
  /** Returning to the kiosk is a state change, not a browser navigation. */
  onExit?: () => void;
  /** Assisa's voice is on. The kiosk's own voice setting is passed here so that one choice rules both;
   *  without it the screen keeps the choice itself. Off, she is silent (no voice service is asked and the
   *  browser's voice is not used) and the screen is captions only. It never stops her listening. */
  voiceOn?: boolean;
  /** The visitor turned Assisa's voice off or on from the form screen. */
  onVoiceOnChange?: (on: boolean) => void;
  /** The app really is in Bank Privacy Mode. Otherwise the menu says plainly where the voice goes. */
  privacyMode?: boolean;
  /** Where the customer's voice is turned into words. 'cloud' (the default): OpenAI. 'on-device' (the
   *  bank's kiosk in Bank Privacy Mode): on this tablet only. Then no audio and no words are sent to any
   *  service, the hosted understanding service is never asked, and if listening cannot be had (no model,
   *  too slow) the screen turns to typing. It never falls back to the cloud. The menu says the voice
   *  stays on the tablet only in this mode. */
  listen?: ListenMode;
  /** Hands-free conversation (the kiosk): after Assisa asks, listening opens by itself, the end of the
   *  answer is heard and goes in with no tap, and the customer can talk over her. Without it (the
   *  landing film, `/form-first/try`) the microphone only ever opens when it is tapped. */
  handsFree?: boolean;
  /** Someone is at the screen: called when Assisa speaks (while she does), an answer is heard or typed, a box is
   *  tapped, and when hands-free hears speech. `reading` is true while the read-back is open (the customer reads
   *  slowly and quietly there). The kiosk uses it to tell a customer who walked away from one who is there: it
   *  never carries what was said or written. */
  onActivity?: (state?: { reading: boolean }) => void;
}

export function TryPage({ formId: selectedFormId, initialForm: handedFormData, initialLanguage = 'en', embedded = false, silent = false, fitWholeForm = false, localOnly = false, guard, understand, onConfirmed, onFormStarted, onNewForm, canFillAnother = true, confirmedLine, onExit, voiceOn: voiceOnProp, onVoiceOnChange, privacyMode = false, listen = 'cloud', handsFree = false, onActivity }: TryPageProps = {}) {
  const requestedFormId = useMemo(
    () => selectedFormId ?? (typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('form') ?? ''),
    [selectedFormId]
  );
  // Own uploads are handed across in session storage before navigating away from the kiosk. This is
  // synchronous on purpose: do not flash the default A4 form or start its questions while the real
  // uploaded form is being retrieved.
  const initialHandedForm = useMemo(() => {
    if (!requestedFormId || requestedFormId === 'bank') return null;
    const direct = fromHandedForm(handedFormData);
    if (direct?.id === requestedFormId) return direct;
    return fromStoredHandoff(requestedFormId);
  }, [requestedFormId, handedFormData]);

  // The kiosk (apps/staff-app, /try) is where a form is chosen: "What did you come for?" offers the
  // bank's own forms, the other example, a published form, and the visitor's own upload — and any of
  // them lands here, where it has the whole screen. `?form=<id>` names it and the kiosk serves its
  // definition (features/guest/formFirstForm.ts there translates it; this app draws it). No `?form`,
  // or the drawn Meridian form's own id: the bank form drawn in this app, as it always was.
  const [form, setForm] = useState<FormDefinition>(() => initialHandedForm ?? BANK_FORM_DEFINITION);
  const [handedFormSettled, setHandedFormSettled] = useState(
    () => !requestedFormId || requestedFormId === 'bank' || requestedFormId === BANK_FORM_DEFINITION.id || Boolean(initialHandedForm)
  );
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const [state, setState] = useState<ChoreographyState>(() =>
    createInitialChoreographyState(initialHandedForm ?? BANK_FORM_DEFINITION)
  );
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light';
    const params = new URLSearchParams(window.location.search);
    const paramTheme = params.get('theme');
    if (paramTheme === 'dark' || paramTheme === 'light') return paramTheme;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [inputValue, setInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isUnderstanding, setIsUnderstanding] = useState(false);
  // Speech was heard and its answer is not in yet (the recording is being turned into words, then understood).
  const [heardSpeech, setHeardSpeech] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  // Listening on this tablet (Bank Privacy Mode): how the model is getting on, and whether a tap on the mic
  // found it cannot be used. Never read in the cloud mode.
  const onDevice = listen === 'on-device';
  // Read inside the effects that speak, which must not start again (and say a line twice) when the kiosk's answer to
  // "is this Bank Privacy Mode?" arrives and changes `listen` a moment after the screen opened.
  const onDeviceRef = useRef(onDevice);
  useLayoutEffect(() => {
    onDeviceRef.current = onDevice;
  }, [onDevice]);
  const [deviceModel, setDeviceModel] = useState<ModelState>('idle');
  const [tapListeningOff, setTapListeningOff] = useState(false);
  // The voice service did not answer: one calm line is shown, and the reason goes to the console only.
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const [localVoiceOn, setLocalVoiceOn] = useState(true);
  const voiceOn = voiceOnProp ?? localVoiceOn;
  const [clickNonce, setClickNonce] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // The kind line shown when an answer was a secret and was left out. Nothing was written or sent.
  const [refusal, setRefusal] = useState<string | null>(null);
  // Counts the boxes the customer tapped on the form: the typing box takes focus for each.
  const [focusNonce, setFocusNonce] = useState(0);
  const [scrollOffset, setScrollOffset] = useState({ x: 0, y: 0 });
  const [isManualScroll, setIsManualScroll] = useState(false);
  // "Is this correct?": the page being read (from 0), and whether both pages are shown small instead.
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewWhole, setReviewWhole] = useState(false);

  const rootRef = useRef<HTMLElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const viewport = useViewportSize(rootRef, embedded);
  const recognitionRef = useRef<SpeechRecognitionHandle | null>(null);

  // Sync system dark-mode changes (supports Playwright emulateMedia colorScheme)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Stop voice on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  // Timed choreography runner for multi-act steps & corrections
  const currentPendingAct =
    state.phase === 'performing' ? state.pendingActs[state.pendingActIndex] ?? null : null;

  useEffect(() => {
    if (state.phase !== 'performing' || !currentPendingAct) return;

    const field = getFieldById(form, currentPendingAct[0]);
    if (!field) {
      setState((prev) => completeCurrentAct(prev, form));
      return;
    }

    // The cursor goes to a group of tick boxes once; the next box of the same group is a short hop.
    const previousAct = state.pendingActIndex > 0 ? state.pendingActs[state.pendingActIndex - 1] : undefined;
    const moveMs = actMoveMs(previousAct ? getFieldById(form, previousAct[0]) : undefined, field, reducedMotion);
    const writeMs = getFieldWriteDurationMs(field, currentPendingAct[1], reducedMotion);
    const settleMs = reducedMotion ? 0 : ACT_SETTLE_MS;

    const writeTimer = window.setTimeout(() => {
      if (field.type === 'tick' && !reducedMotion) {
        setClickNonce((n) => n + 1);
      }
      setState((prev) => markCurrentActWriting(prev, form));
    }, moveMs);

    const completeTimer = window.setTimeout(() => {
      setState((prev) => completeCurrentAct(prev, form));
    }, moveMs + writeMs + settleMs);

    return () => {
      window.clearTimeout(writeTimer);
      window.clearTimeout(completeTimer);
    };
  }, [state.phase, state.pendingActIndex, state.pendingActs, currentPendingAct, form, reducedMotion]);

  // An answer that came in while Assisa was writing goes to the question it was given for, now that
  // she has finished.
  useEffect(() => {
    if (state.phase === 'performing' || state.queued.length === 0) return;
    setState((prev) => drainQueued(prev, form));
  }, [state.phase, state.queued, form]);

  const isReadbackView =
    state.phase === 'readback' ||
    state.phase === 'choosing_correction' ||
    state.phase === 'confirmed';
  // At "Is this correct?" the page is read at a readable size, one at a time. The landing film (embedded
  // or fitting the whole form) keeps its whole-form view.
  const reviewing = isReadbackView && !embedded && !fitWholeForm;
  // The read-back opens on page 1, whole-form off. After "Change" (a box tapped there), it opens again on
  // the page of the box that was changed (set when the box was tapped).
  const [seenPhase, setSeenPhase] = useState(state.phase);
  const [returningToPage, setReturningToPage] = useState(false);
  if (seenPhase !== state.phase) {
    setSeenPhase(state.phase);
    if (state.phase === 'readback') {
      if (returningToPage) setReturningToPage(false);
      else if (seenPhase !== 'choosing_correction') {
        setReviewPage(0);
        setReviewWhole(false);
      }
    }
  }
  const readablePage = reviewing && !reviewWhole;
  const showPager = reviewing && form.pageCount > 1;
  const shownReviewPage = Math.min(reviewPage, Math.max(0, form.pageCount - 1));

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

  const cursorVisible =
    !reducedMotion &&
    !isReadbackView &&
    !camera.scrollable &&
    Boolean(cursorPosition) &&
    (state.phase === 'asking' || state.phase === 'performing' || state.phase === 'correcting');

  const activeSection = activeField?.section ?? null;

  // Once confirmed, the line is the kiosk's own. With a kiosk that hears about the confirmation but
  // gave no line, it only says what is true: the form is confirmed.
  const closing = confirmedLine ?? (onConfirmed ? (language === 'pcm' ? 'Your form don confirm.' : 'Your form is confirmed.') : undefined);
  const caption = uploadError ?? refusal ?? getAssisaCaption(state, form, language, closing);
  // What is said aloud, and by which voice: a line with any of the customer's answers in it stays on the
  // device; the guess check says only its fixed part ("Is that right?") and shows the value in the caption.
  const speech = useMemo(() => speechPlan(state, form, language), [state, form, language]);
  const spokenQuestion = speech.text;
  const speakInCloud = speech.cloud;
  const suggestion = getCurrentSuggestion(state, form, language);

  // The box being answered right now, and whether it is a BVN or NIN (typed, masked, never said).
  const answeringField = useMemo(() => {
    if (state.phase === 'correcting') return getFieldById(form, state.correctionFieldId) ?? null;
    const step = form.steps[state.stepIndex];
    if ((state.phase === 'asking' && !state.resumeOffer) && step) return openBoxOfStep(state, form, step) ?? null;
    return null;
  }, [state, form]);
  const privateNow = isGovIdBox(answeringField);
  // What is typed is masked for a BVN or NIN from the moment its question is the next one: also at the
  // offer to carry on from it, and while Assisa is still writing the answer before it (a BVN typed ahead
  // is dots from its first digit). The digits typed there go to that box.
  const inputBox = useMemo(() => inputBoxOf(state, form), [state, form]);
  const inputMasked = isGovIdBox(inputBox);
  // Whatever is typed is cleared, in the same render, whenever masking turns on or off or the masked
  // box changes (a BVN typed, then another box tapped; a number typed ahead of its box): the digits
  // are never drawn in a plain box, not even for a frame. No effect: an effect runs after the draw.
  const maskKey = inputMasked ? `masked:${inputBox?.id}` : 'plain';
  const [seenMaskKey, setSeenMaskKey] = useState(maskKey);
  let typed = inputValue;
  if (seenMaskKey !== maskKey) {
    setSeenMaskKey(maskKey);
    setInputValue('');
    typed = '';
  }

  // A BVN or NIN is masked on the form; the customer can see it for a few seconds, then it hides again.
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => setRevealed(false), REVEAL_S * 1000);
    return () => window.clearTimeout(timer);
  }, [revealed]);
  const govIdFields = useMemo(() => form.fields.filter((f) => isGovIdBox(f)), [form]);
  const hasGovIdValue = govIdFields.some((f) => isFieldFilled(f, state.values));
  const revealNow = revealed && state.phase !== 'confirmed';
  const revealedFieldIds = useMemo(
    () => (revealNow ? govIdFields.map((f) => f.id) : []),
    [revealNow, govIdFields]
  );

  // The kiosk's reader is for the form the kiosk handed over. If the visitor switches to another form
  // on this screen (an upload), it does not apply to that form's boxes.
  const reader = understand && form.id === requestedFormId ? understand : undefined;

  // Speak each open form question (and correction prompt) once, as the kiosk does. Do not read the
  // temporary built-in form while a selected form is still being handed over from the kiosk.
  useEffect(() => {
    const isQuestionPhase = state.phase === 'asking' || state.phase === 'correcting';
    // Turned off: nothing is said, no voice service is asked and the browser's voice is not used.
    if (silent || !voiceOn || !handedFormSettled || !isQuestionPhase || uploadError || !spokenQuestion.trim()) return;

    let live = true;
    let failed = false;
    setVoiceError(null);
    setIsSpeaking(true);
    speakAsAssisa(
      spokenQuestion,
      () => {
        if (!live) return;
        setIsSpeaking(false);
        if (!failed) setVoiceUnavailable(false);
      },
      language,
      speakInCloud,
      (reason) => {
        // The technical reason is for the console; the visitor sees one calm line.
        console.info('Assisa voice unavailable:', reason);
        failed = true;
        if (live) setVoiceUnavailable(true);
      },
      onDeviceRef.current
    );

    return () => {
      live = false;
      stopSpeaking();
      setIsSpeaking(false);
    };
  }, [silent, voiceOn, handedFormSettled, state.phase, state.stepIndex, state.correctionFieldId, form, spokenQuestion, speakInCloud, uploadError, language]);

  const progressPercent = useMemo(() => {
    if (state.phase === 'confirmed' || state.phase === 'readback' || state.phase === 'choosing_correction') {
      return 100;
    }
    const total = Math.max(1, form.steps.length);
    return (Math.min(state.stepIndex, total) / total) * 100;
  }, [state.phase, state.stepIndex, form.steps.length]);

  // The latest state, and the answers in flight. An answer that arrives while another is being
  // understood is not dropped: it waits its turn, in the order given, and is tied to the question that
  // was on the screen when it came.
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);
  // Someone is at the screen (see `onActivity`). Held in a ref: the kiosk's function may change on every render.
  const activityRef = useRef(onActivity);
  useLayoutEffect(() => {
    activityRef.current = onActivity;
  }, [onActivity]);
  const noteActivity = useCallback(() => {
    const phase = stateRef.current.phase;
    activityRef.current?.({ reading: phase === 'readback' || phase === 'choosing_correction' });
  }, []);
  // While she speaks someone is there, and for the moment she stops. A voice that never stops is a fault, not a
  // person: after two minutes it no longer counts.
  useEffect(() => {
    noteActivity();
    if (!isSpeaking) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - startedAt < 120_000) noteActivity();
    }, 5_000);
    return () => clearInterval(timer);
  }, [isSpeaking, noteActivity]);
  // The customer spoke and the answer is not in yet: a slow tablet, or a stalled card being recovered (45 s), is
  // someone waiting, not someone gone. Counted every few seconds from the speech until the answer is in, and not
  // beyond two minutes for one answer.
  const answerPending = heardSpeech || isUnderstanding;
  useEffect(() => {
    if (!answerPending) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - startedAt < 120_000) noteActivity();
    }, 5_000);
    return () => clearInterval(timer);
  }, [answerPending, noteActivity]);
  // Typing counts, key by key.
  useEffect(() => {
    if (inputValue) noteActivity();
  }, [inputValue, noteActivity]);
  // The read-back opening, or closing, is the screen moving on: it counts, and tells the kiosk it may wait longer.
  useEffect(() => {
    noteActivity();
  }, [state.phase, noteActivity]);
  const understandingRef = useRef(0);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  // How the answers were really given, for the kiosk (never what was said).
  const howRef = useRef({ voice: false, text: false });
  // How many answers were given (typed, said or tapped from a suggestion): a count, never the words.
  const answersRef = useRef(0);

  // In Pidgin, on a tablet whose listening is English only: answers by voice that were not understood, in a
  // row. Two, and typing is suggested.
  const pidginMisses = useRef(0);
  const countPidginMiss = useCallback(
    (missed: boolean, via: 'voice' | 'text') => {
      if (!onDevice || language !== 'pcm' || via !== 'voice') return;
      pidginMisses.current = missed ? pidginMisses.current + 1 : 0;
      if (pidginMisses.current >= 2) {
        pidginMisses.current = 0;
        setVoiceError(typeInPidginLine(language));
      }
    },
    [onDevice, language]
  );

  const answerAt = useCallback(
    async (trimmed: string, at: ChoreographyState, via: 'voice' | 'text' = 'text') => {
      try {
        // Never in Bank Privacy Mode: what was said or typed goes to no hosted service, only to the readers
        // here. What they cannot read is asked again.
        const hosted = !localOnly && !onDevice;
        if (reader) {
          // The kiosk's reader first; the hosted service only if it found nothing (never in a
          // practice run, never for a private box); then, for a short box, the question again. See
          // lib/understanding.ts. The answer is tied to the question on the screen as it was given.
          const resolved = await resolveAnswer(at, form, trimmed, language, {
            understand: reader,
            remote: hosted
              ? (said, target) => (target.step ? askUnderstandingService(said, form, target.step, language) : Promise.resolve(null))
              : undefined,
          });
          countPidginMiss(wasNotUnderstood(resolved, trimmed), via);
          setState((prev) => applyResolved(prev, form, trimmed, resolved));
          return;
        }
        // A skip, or a yes to the offer to carry on, is not an answer to understand.
        const currentStep = at.phase === 'asking' && !at.resumeOffer && !isSkipIntent(trimmed) ? form.steps[at.stepIndex] : undefined;
        const interpreted = currentStep && hosted
          ? await understandFormAnswer(trimmed, form, currentStep, language)
          : trimmed;
        // Tied to the question that was on the screen when it was given, like every other answer.
        const resolved = { kind: 'plain' as const, slot: slotOf(at, form) };
        // No kiosk reader: the screen's own rules decide. An answer they could not use is a miss all the same
        // (not while she is writing: what that answer did is not known until she has finished).
        if (stateRef.current.phase !== 'performing') countPidginMiss(notUnderstoodAfter(applyResolved(stateRef.current, form, interpreted, resolved)), via);
        setState((prev) => applyResolved(prev, form, interpreted, resolved));
      } catch {
        // Nothing is written for an answer that could not be read.
      }
    },
    [form, language, localOnly, onDevice, reader, countPidginMiss]
  );

  const handleSubmitText = useCallback(
    async (raw: string, via: 'voice' | 'text' = 'text', openedFor?: ChoreographyState) => {
      const trimmed = raw.trim();
      if (!trimmed) return;
      noteActivity();
      stopSpeaking();
      setIsSpeaking(false);
      // What was typed is sent: the box empties. A spoken answer leaves what is typed alone.
      if (via === 'text') setInputValue('');
      // Before anything is written, kept or sent: a PIN, OTP, password or card code is never taken.
      // The same question stays open and the caption says why, kindly.
      const refused = screenAnswer(trimmed, language, guard);
      if (refused) {
        setRefusal(refused);
        return;
      }
      setRefusal(null);
      howRef.current[via] = true;
      answersRef.current += 1;
      setVoiceError(null);
      setUploadError(null);
      window.getSelection()?.removeAllRanges();
      // Held behind the answer in flight, if there is one. A spoken answer comes from a callback made when
      // the microphone was switched on, so it is tied to the question on the screen now, never the one
      // it had then. A typed or tapped one is tied to the screen it was given on, unless it is held.
      const held = understandingRef.current > 0;
      // A hands-free answer is tied to the question it was recorded for, even if the screen has moved on.
      const at = openedFor ?? (held || via === 'voice' ? stateRef.current : state);
      understandingRef.current += 1;
      setIsUnderstanding(true);
      const turn = (held ? chainRef.current.then(() => answerAt(trimmed, at, via)) : answerAt(trimmed, at, via)).then(() => {
        understandingRef.current -= 1;
        if (understandingRef.current === 0) setIsUnderstanding(false);
      });
      chainRef.current = turn;
      await turn;
    },
    [answerAt, guard, language, noteActivity, state]
  );

  // The customer said yes to the read-back: tell the kiosk once, with the boxes as they stand and
  // which were corrected. Never the words they said.
  const confirmedSent = useRef(false);
  useEffect(() => {
    if (state.phase !== 'confirmed') {
      confirmedSent.current = false;
      return;
    }
    if (confirmedSent.current || !onConfirmed) return;
    confirmedSent.current = true;
    // The language in use now, not only the one the visitor started in.
    const how: AnswerHow = howRef.current.voice && howRef.current.text ? 'both' : howRef.current.voice ? 'voice' : 'text';
    const result = confirmedForm(state, form, language, how, answersRef.current);
    if (result) onConfirmed(result);
  }, [state, form, language, onConfirmed]);

  // One demo is one form started: the kiosk is told once, at the first answer written to the form.
  const startedSent = useRef(false);
  const anyAnswerWritten = Object.values(state.values).some((v) => v === true || (typeof v === 'string' && v.trim().length > 0));
  useEffect(() => {
    if (startedSent.current || !anyAnswerWritten) return;
    startedSent.current = true;
    onFormStarted?.();
  }, [anyAnswerWritten, onFormStarted]);

  const handleFieldTap = useCallback(
    (field: FormField) => {
      noteActivity();
      stopSpeaking();
      setIsSpeaking(false);
      setUploadError(null);
      setRefusal(null);
      // A box changed at the read-back: when it is done, the read-back is on that box's page.
      const fromReadback = stateRef.current.phase === 'readback' || stateRef.current.phase === 'choosing_correction';
      if (fromReadback && field.type !== 'tick') {
        setReviewPage(field.page);
        setReturningToPage(true);
      }
      // Touching a box is giving an answer by touch: it counts with the typed ones.
      howRef.current.text = true;
      // A tick is toggled, not answered: what is typed stays, and focus is left where it is. Only a
      // box that takes typed text sends the customer to the typing box.
      if (field.type === 'text' || field.type === 'textarea' || field.type === 'cells') {
        setInputValue('');
        setFocusNonce((n) => n + 1);
      }
      setState((prev) => beginFieldCorrection(prev, form, field.id));
    },
    [form, noteActivity]
  );

  // The kind of answer the open box takes, so listening knows what it is hearing.
  const expectOf = useCallback((field: FormField | null | undefined, step: FormStep | undefined) =>
    field?.id === 'email'
      ? 'email'
      : field?.cellFormat === 'phone'
        ? 'phone'
        : step?.id === 'step_full_name' || field?.type === 'signature' || /name/i.test(field?.label ?? '')
          ? 'name'
          : /accountnumber/i.test(field?.id ?? '')
            ? 'account'
            : 'general', []);

  // Hands-free: a question is open, nothing is being written or understood, and it is not a private box
  // (a BVN or NIN, or any box flagged sensitive: those are typed, never said).
  const listenStep = form.steps[state.stepIndex];
  const listenField = answeringField ?? inputBox ?? (listenStep ? getFieldById(form, listenStep.primaryFieldId) ?? null : null);
  const typedOnly = inputMasked || isTypedOnlyBox(listenField, listenStep) || Boolean(listenStep?.fieldIds.some((id) => getFieldById(form, id)?.sensitive));
  const questionOpen = state.phase === 'asking' || state.phase === 'correcting';
  // Changes when an answer was accepted: any box written or changed (not just a new one), the step or
  // the correction moved, a guess was put up for a yes, or a box was skipped or left for staff. Only a
  // fingerprint of the boxes is kept, never the words.
  const progressKey = answerProgress(state, form.id);
  // Bank Privacy Mode: the listening model is got ready once for the page, in the background, as soon as the
  // form screen opens (the visitor has tapped Start). From this app's own server only.
  useEffect(() => {
    if (!onDevice || silent) return;
    let live = true;
    let stop: (() => void) | undefined;
    void watchOnDevice(setDeviceModel).then((off) => {
      if (live) stop = off;
      else off();
    });
    // A new form: the slowness count starts again, and a model that failed to load is tried again, once.
    void startOnDeviceForm();
    return () => {
      live = false;
      stop?.();
    };
  }, [onDevice, silent]);
  // The model failed to load (or is not on the server): no recording is made at all, since it could not be heard.
  const modelMissing = onDevice && deviceModel === 'error';
  // Not asked yet (the first moment): nothing is recorded until it is known whether it could be heard.
  const modelUnknown = onDevice && !silent && deviceModel === 'idle';
  const hf = useHandsFree<{ at: ChoreographyState; form: FormDefinition }>({
    enabled: handsFree && !silent && !modelMissing && !modelUnknown,
    listen,
    // One recorder at a time: never while a tap-to-talk recording is open (it would be a second one).
    eligible: questionOpen && handedFormSettled && !handoffError && !uploadError && !isUnderstanding && !typedOnly && !isListening,
    questionKey: `${form.id}|${slotOf(state, form)}`,
    // An answer was accepted when the form moved on or a box was written or changed; until then,
    // listens that were not answers are counted.
    progressKey,
    // Between questions (Assisa writing an answer) the one microphone is kept. The read-back, choosing a
    // box to correct, and the ending have no question: no microphone is held.
    open: questionOpen || state.phase === 'performing',
    typedOnly,
    speaking: isSpeaking,
    typing: typed.length > 0,
    expect: expectOf(listenField, listenStep),
    line: spokenQuestion,
    readContext: () => ({ at: stateRef.current, form }),
    // They talked over her: she stops at once and the answer is heard.
    onSpeechStart: () => {
      noteActivity();
      setHeardSpeech(true);
      stopSpeaking();
      setIsSpeaking(false);
    },
    onAnswer: (text, opened) => {
      noteActivity();
      if (opened.form !== form) return;
      // A recording was sent: the answer was given by voice, even if it is refused or not understood.
      howRef.current.voice = true;
      window.getSelection()?.removeAllRanges();
      void handleSubmitText(text, 'voice', opened.at);
    },
    // Said on the device, once, and only if her voice is on and she is not already talking (the line is
    // on the screen too). Never a paid voice.
    onPause: (why) => {
      if (silent || !voiceOn || isSpeaking) return;
      speakAsAssisa(handsFreeLine(why, language), undefined, language, false, undefined, onDevice);
    },
  });
  const { reset: resetListening, shutdown: shutListening } = hf;
  // The recording ended (its words came, or it was dropped): nothing is pending from the speech any more.
  const recordingOpen = isListening || hf.listening;
  useEffect(() => {
    if (!recordingOpen) setHeardSpeech(false);
  }, [recordingOpen]);
  // A new form on this screen ("New Form", another upload): "listening is not available" and "too slow" were for the
  // last customer. The count starts again, and the model is tried again once, from this app's own server.
  const newOnDeviceForm = useCallback(() => {
    pidginMisses.current = 0;
    if (!onDevice || silent) return;
    setTapListeningOff(false);
    void startOnDeviceForm();
  }, [onDevice, silent]);
  // Listening on this tablet cannot be used (no model, or too slow): typing, for the rest of the visit.
  const deviceGone = onDevice && !silent && (modelMissing || tapListeningOff || hf.pause === 'device');
  // The microphone was refused, or there is nothing to listen with: the button says listening is off, and a
  // tap goes to the typing box.
  const micRefused = (handsFree && !silent && (hf.pause === 'denied' || hf.pause === 'device')) || deviceGone;
  // Cut-in on the question, or a tap on the mic: the mic button turns hands-free off and on, except
  // where listening has fallen back to tap-to-talk (a refusal, or the cap) or the box is private.
  const handsFreeBusy = handsFree && !silent && questionOpen && !typedOnly && !deviceGone && hf.pause !== 'cap' && hf.pause !== 'denied';
  // A small, calm note only while the first question is waiting for the model to get ready.
  const gettingReady = onDevice && !silent && deviceModel === 'loading' && questionOpen && !typedOnly && !deviceGone;
  const listenNote = deviceGone
    ? handsFreeLine('device', language)
    : !handsFree || silent
      ? gettingReady ? gettingReadyLine(language) : null
      : hf.pause
        ? handsFreeLine(hf.pause, language)
        : typedOnly && questionOpen
          ? typeThisOneLine(language)
          : handsFreeBusy && !hf.on
            ? handsFreeLine('silence', language)
            : gettingReady ? gettingReadyLine(language) : null;
  // The model could not be had: said once, aloud on the device, as a pause by itself is (hands-free says its
  // own when it finds out by trying).
  const saidGone = useRef(false);
  useEffect(() => {
    // After she has finished her own line, never over it.
    if (!modelMissing || saidGone.current || silent || isSpeaking) return;
    saidGone.current = true;
    if (voiceOn) speakAsAssisa(handsFreeLine('device', language), undefined, language, false, undefined, onDeviceRef.current);
  }, [modelMissing, silent, voiceOn, language, isSpeaking]);

  const handleToggleMic = useCallback(() => {
    if (micRefused) {
      setFocusNonce((n) => n + 1);
      return;
    }
    if (handsFreeBusy) {
      hf.toggle();
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }

    const step = form.steps[state.stepIndex];
    const field = answeringField ?? (step ? getFieldById(form, step.primaryFieldId) : null);
    // Listening is in the cloud: a private box is typed, never said. The line names the box itself.
    if (field && isTypedOnlyBox(field, step)) {
      setVoiceError(typeItCaption(field, language));
      return;
    }

    stopSpeaking();
    setIsSpeaking(false);
    setVoiceError(null);
    setIsListening(true);
    const expect = expectOf(field, step);

    recognitionRef.current = startVoiceCapture({
      expect,
      listen,
      onSpeechStart: () => {
        noteActivity();
        setHeardSpeech(true);
      },
      // On the tablet and it cannot: the customer types, from now on. Never the cloud.
      onNoListening: () => {
        setTapListeningOff(true);
        setVoiceError(handsFreeLine('device', language));
      },
      onTranscript: (transcript) => {
        // A recording was sent: the answer was given by voice, even if it is refused or not understood.
        howRef.current.voice = true;
        window.getSelection()?.removeAllRanges();
        void handleSubmitText(transcript, 'voice');
      },
      onEnd: () => {
        setIsListening(false);
        recognitionRef.current = null;
      },
      onUnavailable: (reason) => setVoiceError(reason),
    });
  }, [answeringField, expectOf, form, handleSubmitText, handsFreeBusy, hf, isListening, language, listen, micRefused, noteActivity, state]);

  const handleReadToMe = useCallback(() => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    // Asking to be read to is asking for her voice: it comes back on.
    if (!voiceOn) {
      setLocalVoiceOn(true);
      onVoiceOnChange?.(true);
      // On a question the voice effect speaks it once the voice is on: asking here too would be a
      // second request, the first one cancelled.
      const questionPhase = state.phase === 'asking' || state.phase === 'correcting';
      if (!silent && handedFormSettled && questionPhase && !uploadError && speech.text.trim()) return;
    }

    const speechText =
      state.phase === 'readback' || state.phase === 'confirmed'
        ? buildPrivacySafeReadbackText(form, state.values, language)
        : getQuestionSpeechText(state, form, language);

    setVoiceError(null);
    setIsSpeaking(true);
    // A read-back contains customer answers, so keep that strictly on the device. Questions use
    // the shared OpenAI voice service, and failures are shown rather than switching voices silently.
    const containsCustomerAnswers = state.phase === 'readback' || state.phase === 'confirmed' || !speech.cloud;
    speakAsAssisa(
      speechText,
      () => setIsSpeaking(false),
      language,
      !containsCustomerAnswers,
      (reason) => {
        console.info('Assisa voice unavailable:', reason);
        setVoiceUnavailable(true);
      },
      // The read-back holds the customer's answers: in Bank Privacy Mode only a voice on this device says it.
      onDeviceRef.current
    );
  }, [isSpeaking, state, form, language, speech.cloud, speech.text, voiceOn, onVoiceOnChange, silent, handedFormSettled, uploadError]);

  // Turn Assisa's voice off or on. Off, what she was saying stops at once; she goes on listening.
  const handleToggleVoice = useCallback(() => {
    const next = !voiceOn;
    if (!next) {
      stopSpeaking();
      setIsSpeaking(false);
      setVoiceUnavailable(false);
    }
    setLocalVoiceOn(next);
    onVoiceOnChange?.(next);
  }, [voiceOn, onVoiceOnChange]);

  // A form chosen in the kiosk arrives by name in the address (it is served by the kiosk, on this
  // same origin: see apps/staff-app/vite-plugin-form-first.ts). Until it is here, the drawn bank form
  // is what is on screen; if it never arrives, the bank form is still a whole, fillable form.
  useEffect(() => {
    const id = requestedFormId;
    if (!id || id === 'bank' || id === BANK_FORM_DEFINITION.id || initialHandedForm?.id === id) {
      if (initialHandedForm?.id === id) clearStoredHandoff(id);
      setHandedFormSettled(true);
      return;
    }
    setHandoffError(null);
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/demo/forms/${encodeURIComponent(id)}/form-first`);
        if (!res.ok) throw new Error(String(res.status));
        const handed = fromHandedForm(await res.json());
        if (cancelled) return;
        if (handed) {
          setHandoffError(null);
          setForm(handed);
          setState(createInitialChoreographyState(handed));
          setInputValue('');
          resetListening();
        } else {
          setHandoffError('The form service returned incomplete details. Please return to the welcome screen and try again.');
        }
      } catch {
        // Do not quietly present the default A4 form as though it were the visitor's upload.
        if (!cancelled) setHandoffError('I could not open the form you chose. Please return to the welcome screen and try again.');
      } finally {
        if (!cancelled) setHandedFormSettled(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestedFormId, initialHandedForm, resetListening]);

  // A finished form with no demo left to give cannot start another, whichever control asks: it is "Done".
  const leaveWhenSpent = useCallback(() => {
    if (stateRef.current.phase !== 'confirmed' || canFillAnother) return false;
    if (!onExit) window.location.assign('/try');
    else onExit();
    return true;
  }, [canFillAnother, onExit]);

  const handleUploadPdf = useCallback(async (file: File) => {
    if (leaveWhenSpent()) return;
    try {
      setUploadError(null);
      // Keep the PDF.js bundle off the first form load; import it only when a visitor uploads a PDF.
      const { loadUploadedPdfForm } = await import('../lib/pdfFormLoader');
      const uploadedForm = await loadUploadedPdfForm(file);
      // A new form after a finished one is counted at its first answer, and the ending clears.
      const afterFinished = stateRef.current.phase === 'confirmed';
      setForm(uploadedForm);
      setRevealed(false);
      setState(createInitialChoreographyState(uploadedForm));
      setInputValue('');
      resetListening();
      newOnDeviceForm();
      if (afterFinished) {
        startedSent.current = false;
        onNewForm?.();
      }
    } catch {
      setUploadError('Could not read that PDF file. Please try another PDF.');
    }
  }, [setRevealed, onNewForm, leaveWhenSpent, resetListening, newOnDeviceForm]);

  const handleResetForm = useCallback(() => {
    if (leaveWhenSpent()) return;
    stopSpeaking();
    setIsSpeaking(false);
    setUploadError(null);
    const resetTo = initialHandedForm ?? BANK_FORM_DEFINITION;
    setRevealed(false);
    setForm(resetTo);
    setReviewPage(0);
    setReviewWhole(false);
    setState(createInitialChoreographyState(resetTo));
    setInputValue('');
    howRef.current = { voice: false, text: false };
    answersRef.current = 0;
    resetListening();
    newOnDeviceForm();
    // "New Form" after a finished form is a new form, counted at its first answer. Starting over in the
    // middle of one is the same form: it was counted already.
    if (stateRef.current.phase === 'confirmed') {
      startedSent.current = false;
      onNewForm?.();
    }
  }, [initialHandedForm, setRevealed, onNewForm, leaveWhenSpent, resetListening, newOnDeviceForm]);

  const stageEl = (
    <FormStage
      key="stage"
      form={form}
      layout={layout}
      camera={camera}
      values={state.values}
      animatedFieldIds={state.animatedFieldIds}
      activeFieldId={state.activeFieldId}
      activeSection={activeSection}
      correctedFieldIds={state.correctedFieldIds}
      choosingCorrection={state.phase === 'choosing_correction'}
      canTapAny={canTapAnyBox(state.phase)}
      revealedFieldIds={revealedFieldIds}
      reducedMotion={reducedMotion}
      onlyPage={readablePage ? shownReviewPage : null}
      topInset={showPager ? REVIEW_TOP_CLEAR : 76}
      bottomInset={STAGE_BOTTOM_CLEAR}
      isManualScroll={isManualScroll}
      onManualScroll={handleManualScroll}
      onFieldTap={handleFieldTap}
    />
  );

  const pagerEl = showPager ? (
      <ReviewPager
        key="pager"
        language={language}
        page={shownReviewPage}
        pageCount={form.pageCount}
        whole={reviewWhole}
        onPrevious={() => setReviewPage(Math.max(0, shownReviewPage - 1))}
        onNext={() => setReviewPage(Math.min(form.pageCount - 1, shownReviewPage + 1))}
        onToggleWhole={() => setReviewWhole((on) => !on)}
      />
  ) : null;

  const controlsEl = (
    <FloatingControls
      key="controls"
      canFillAnother={canFillAnother}
      phase={state.phase}
      progressPercent={progressPercent}
      caption={caption}
      suggestion={suggestion}
      suggestionLabel={privateNow && suggestion && /^[\d\s]{8,}$/.test(suggestion) ? maskedDigits(suggestion) : undefined}
      inputMasked={inputMasked}
      maskedName={boxName(inputBox ?? undefined, 'en')}
      focusNonce={focusNonce}
      voiceOn={voiceOn}
      onToggleVoice={handleToggleVoice}
      voiceNotice={
        silent
          ? null
          : !voiceOn || voiceUnavailable
            ? language === 'pcm'
              ? 'Voice no dey now. Read am for the form.'
              : 'Voice is off right now. Read along on the form.'
            : null
      }
      privacyMode={privacyMode}
      onDevice={onDevice}
      onGiveToStaff={privateNow ? () => {
        stopSpeaking();
        setIsSpeaking(false);
        setInputValue('');
        setState((prev) => giveToStaff(prev, form));
      } : undefined}
      reveal={hasGovIdValue && state.phase !== 'confirmed' ? { shown: revealNow, seconds: REVEAL_S, onToggle: () => setRevealed((on) => !on) } : undefined}
      language={language}
      theme={theme}
      isListening={isListening || hf.listening}
      listenOn={micRefused ? false : handsFreeBusy ? hf.on && hf.pause === null : undefined}
      micRefused={micRefused}
      listenNote={listenNote}
      isSpeaking={isSpeaking}
      isUnderstanding={isUnderstanding}
      voiceError={voiceError}
      isUploadedPdf={form.kind === 'uploaded-pdf'}
      inputValue={typed}
      onInputChange={setInputValue}
      onSubmitInput={handleSubmitText}
      onTapSuggestion={handleSubmitText}
      onToggleMic={handleToggleMic}
      onReadToMe={handleReadToMe}
      onConfirmYes={() => setState((prev) => confirmReadback(prev, new Date().toISOString(), form))}
      onTapChange={() => setState((prev) => enterChoosingCorrection(prev))}
      onCancelChoosing={() =>
        setState((prev) => ({
          ...prev,
          phase: 'readback',
          lastErrorKey: null,
        }))
      }
      onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'pcm' : 'en'))}
      onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      onUploadPdf={handleUploadPdf}
      onResetForm={handleResetForm}
      onExit={() => {
        recognitionRef.current?.stop();
        shutListening();
        stopSpeaking();
        setIsListening(false);
        setIsSpeaking(false);
        if (!onExit) return false;
        onExit();
        return true;
      }}
    />
  );

  const handoffEl =
    requestedFormId && requestedFormId !== 'bank' && (!handedFormSettled || handoffError) ? (
        <section
          key="handoff"
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 px-6 text-center"
          style={{ backgroundColor: 'var(--desk)', color: 'var(--ui-text)' }}
          role={handoffError ? 'alert' : 'status'}
          aria-live="polite"
        >
          <p className="m-0 max-w-md text-lg font-medium">
            {handoffError ?? 'Opening the form you selected…'}
          </p>
          {handoffError && (
            <a href="/try" className="rounded-full bg-[#e4f222] px-5 py-3 font-semibold text-[#08090a]">
              Back to welcome
            </a>
          )}
        </section>
    ) : null;

  const cursorEl = (
    <AssisaCursor
      key="cursor"
      position={cursorPosition}
      visible={cursorVisible}
      reducedMotion={reducedMotion}
      clickNonce={clickNonce}
      isWriting={Boolean(state.writingFieldId)}
      centerInSmallBox={activeField?.type === 'tick'}
      immediate={isManualScroll}
      tag={cursorTag}
    />
  );

  return (
    <main
      ref={rootRef}
      id="assisa-form-first"
      data-theme={theme}
      className={`relative h-screen w-screen overflow-hidden ${embedded ? 'form-first-embedded' : ''} ${reducedMotion ? 'reduced-motion' : ''}`}
      style={{ backgroundColor: 'var(--desk)' }}
      aria-label="Assisa guided bank form"
    >
      {/* In the read-back, the page controls and Yes/Change come first in the tab order, then the boxes. */}
      {reviewing
        ? [pagerEl, controlsEl, stageEl, handoffEl, cursorEl]
        : [stageEl, handoffEl, cursorEl, pagerEl, controlsEl]}
    </main>
  );
}
