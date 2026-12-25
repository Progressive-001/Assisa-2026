import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import '../index.css';
import { AssisaCursor } from '../components/AssisaCursor';
import { FloatingControls } from '../components/FloatingControls';
import { FormStage } from '../components/FormStage';
import { PageStrip } from '../components/PageStrip';
import { PhoneControls } from '../components/PhoneControls';
import { ReviewPager } from '../components/ReviewPager';
import { BANK_FORM_DEFINITION, resolveFieldGeometry } from '../data/bankForm';
import { REVIEW_TOP_CLEAR, STAGE_BOTTOM_CLEAR, clamp } from '../lib/camera';
import { FIT_TABLET_MAX, fitSpecFor, pageSize } from '../lib/fitCamera';
import { frameFor, mapFor } from '../lib/phoneZoom';
import {
  ACT_SETTLE_MS,
  actMoveMs,
  beginFieldCorrection,
  buildReadbackText,
  canTapAnyBox,
  completeCurrentAct,
  confirmReadback,
  createInitialChoreographyState,
  enterChoosingCorrection,
  getAssisaCaption,
  getCurrentSuggestion,
  getFieldById,
  getFieldWriteDurationMs,
  inputBoxOf,
  giveToStaff,
  isFieldFilled,
  isSkipIntent,
  markCurrentActWriting,
  openBoxOfStep,
  progressOf,
  slotOf,
  speechPlan,
} from '../lib/choreography';
import { REVEAL_S, boxName, isGovIdBox, isTypedOnlyBox, maskedDigits, typeItCaption } from '../lib/privateBox';
import { clearStoredHandoff, fromHandedForm, fromStoredHandoff } from '../lib/handedForm';
import { screenAnswer } from '../lib/secrets';
import { numberBoxes, numbersOn, type SpokenNumber } from '../lib/numbersVoice';
import { isSounding, onSoundChange, playSound, speakAsAssisa, speakReadback, stopSpeaking } from '../lib/speech';
import { answerProgress, handsFreeLine, typeThisOneLine, useHandsFree } from '../lib/useHandsFree';
import { fellBackToCloud } from '../lib/autoListening';
import { useAutoListening } from '../lib/useAutoListening';
import { gettingReadyLine, startOnDeviceForm, typeInPidginLine, watchOnDevice, type ListenMode, type ModelState } from '../lib/onDeviceListening';
import { applyResolved, confirmedForm, drainQueued, notUnderstoodAfter, resolveAnswer, wasNotUnderstood } from '../lib/understanding';
import { askUnderstandingService, startVoiceCapture, understandFormAnswer, type SpeechRecognitionHandle } from '../lib/voiceEngine';
import type { AnswerHow, ChoreographyState, FormDefinition, FormField, FormStep, Language, ThemeMode } from '../types/form';
import { formLine } from '../../../staff-app/src/features/voice/formLines';
import type { TryPageProps } from './tryPage/props';
import { useCamera } from './tryPage/useCamera';
import { usePhoneView } from './tryPage/usePhoneView';
import { usePrefersReducedMotion, useViewportSize } from './tryPage/useViewport';

export type { TryPageProps };

export function TryPage({ formId: selectedFormId, initialForm: handedFormData, initialLanguage = 'en', embedded = false, silent = false, fitWholeForm = false, localOnly = false, guard, understand, onConfirmed, onFormStarted, onNewForm, canFillAnother = true, confirmedLine, onExit, voiceOn: voiceOnProp, onVoiceOnChange, privacyMode = false, listen = 'cloud', handsFree = false, numbersVoice, onActivity, topBar }: TryPageProps = {}) {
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
  const topBarNode = typeof topBar === 'function' ? topBar({ language, onLanguageChange: setLanguage }) : topBar;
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
  // She is saying a number back: nothing is recorded meanwhile, so her own digits never reach a listening service.
  const [sayingNumber, setSayingNumber] = useState(false);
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
  // The public demo ("on-device if capable", lib/autoListening.ts): the cloud until this device has proved it can
  // listen for itself, then the device, and the cloud again if the device fails or is too slow. Understanding is
  // unchanged (the hosted service may still be asked), and none of Bank Privacy Mode's rules apply: `onDevice` above
  // is the bank's alone.
  const autoListen = listen === 'auto';
  const auto = useAutoListening(autoListen && !silent && !localOnly, language);
  const listenNow: ListenMode = listen === 'auto' ? auto.where : listen;
  const deviceVoice = autoListen && listenNow === 'on-device';
  // Where a recording goes is decided when it ENDS, from what the menu says at that moment, so a decision that
  // lands while one is open decides where it goes and the words and the route always agree. (The bank's kiosk
  // is not 'auto': it passes its mode as it always did.)
  const listenNowRef = useRef<ListenMode>(listenNow);
  useLayoutEffect(() => {
    listenNowRef.current = listenNow;
  }, [listenNow]);
  const listenAtEnd = useCallback((): ListenMode => listenNowRef.current, []);
  const [tapListeningOff, setTapListeningOff] = useState(false);
  // The voice service did not answer: one calm line is shown, and the reason goes to the console only.
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  // Her voice is really heard now: the screen never says she is speaking when there is no sound.
  const [sounding, setSounding] = useState(false);
  useEffect(() => onSoundChange(() => setSounding(isSounding())), []);
  const [localVoiceOn, setLocalVoiceOn] = useState(true);
  const voiceOn = voiceOnProp ?? localVoiceOn;
  const [clickNonce, setClickNonce] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // The kind line shown when an answer was a secret and was left out. Nothing was written or sent.
  const [refusal, setRefusal] = useState<string | null>(null);
  // Counts the boxes the customer tapped on the form: the typing box takes focus for each.
  const [focusNonce, setFocusNonce] = useState(0);
  // "Is this correct?": the page being read (from 0), and whether both pages are shown small instead.
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewWhole, setReviewWhole] = useState(false);
  // The form whose introduction is over (said, read, or skipped by the customer). Null: not yet.
  const [introDoneFor, setIntroDoneFor] = useState<string | null>(null);
  // The first question was not said aloud because the customer had already tapped the mic: it is on the screen.
  const [quietLine, setQuietLine] = useState<string | null>(null);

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
  // The /try layout (`topBar`) shows one fitted page at a time, with its own strip of pages in place of the read-back's pager.
  const designFit = topBar !== undefined && topBar !== null && !embedded && !fitWholeForm;
  const reviewing = isReadbackView && !embedded && !fitWholeForm && !designFit;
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

  // How tall the bar and her line are together (measured by the controls): the page starts a fixed way under them.
  const [headHeight, setHeadHeight] = useState<number | null>(null);
  const tabletFit = viewport.width <= FIT_TABLET_MAX;
  const headBottom = headHeight ?? (tabletFit ? 141 : 153);
  // The page on screen: the one she is writing on, or one the customer looked at from the strip (until she moves on).
  const activePage = getFieldById(form, state.activeFieldId)?.page ?? null;
  const [peek, setPeek] = useState<{ page: number; at: string | null } | null>(null);
  // A page looked at during the read-back has no box to be tied to, so it would stay for every later
  // read-back: it is forgotten when the step changes.
  const [peekPhase, setPeekPhase] = useState(state.phase);
  if (peekPhase !== state.phase) {
    setPeekPhase(state.phase);
    if (peek) setPeek(null);
  }
  const peekPage = peek && peek.at === state.activeFieldId ? peek.page : null;
  const fitPage = designFit ? clamp(peekPage ?? activePage ?? shownReviewPage, 0, Math.max(0, form.pageCount - 1)) : 0;
  const fit = useMemo(
    () => (designFit ? fitSpecFor({ viewportWidth: viewport.width, viewportHeight: viewport.height, headBottom, page: fitPage, pageSize: pageSize(form, fitPage) }) : null),
    [designFit, viewport.width, viewport.height, headBottom, fitPage, form]
  );

  // A phone (760 wide or less) shows the whole page, small; the customer pinches to zoom and drags to move (lib/phoneZoom.ts).
  const boxNow = getFieldById(form, state.activeFieldId);
  const boxOnPage = boxNow && boxNow.page === fitPage && !isReadbackView ? resolveFieldGeometry(boxNow).rect : null;
  const phone = usePhoneView({ space: fit?.phone ?? null, pageKey: fitPage, activeBox: boxOnPage, activeKey: state.activeFieldId, reducedMotion });
  const phoneFrame = fit?.phone && phone.view ? frameFor(fit.phone, phone.view) : null;

  const { layout, activeField, camera, handleManualScroll, cursorPosition, cursorTag, cursorScale, isManualScroll } = useCamera({ form, state, viewport, readablePage, shownReviewPage, isReadbackView, reducedMotion, fitWholeForm, showPager, embedded, fit, phoneView: phone.view });
  // Zoomed in, her pointer is only shown while the box it is on is inside the page's frame and above the answer bar.
  const pointerInFrame =
    !fit?.phone ||
    !cursorPosition ||
    !phoneFrame ||
    (cursorPosition.x >= phoneFrame.x && cursorPosition.x <= phoneFrame.x + phoneFrame.w && cursorPosition.y >= phoneFrame.y && cursorPosition.y <= fit.phone.barTop - 24);

  // While one page slides away and the next slides in (0.8 s), her pointer waits for the page it is on.
  const [seenFitPage, setSeenFitPage] = useState(fitPage);
  const [sliding, setSliding] = useState(false);
  if (seenFitPage !== fitPage) {
    setSeenFitPage(fitPage);
    setSliding(designFit && !reducedMotion);
  }
  useEffect(() => {
    if (!sliding) return;
    const timer = window.setTimeout(() => setSliding(false), 800);
    return () => window.clearTimeout(timer);
  }, [sliding, fitPage]);

  const cursorVisible =
    !reducedMotion &&
    !sliding &&
    !isReadbackView &&
    !camera.scrollable &&
    pointerInFrame &&
    Boolean(cursorPosition) &&
    (state.phase === 'asking' || state.phase === 'performing' || state.phase === 'correcting');

  const activeSection = activeField?.section ?? null;

  // Once confirmed, the line is the kiosk's own. With a kiosk that hears about the confirmation but
  // gave no line, it only says what is true: the form is confirmed.
  const closing = confirmedLine ?? (onConfirmed ? (language === 'pcm' ? 'Your form don confirm.' : 'Your form is confirmed.') : undefined);
  // Before the first question Assisa says what the form is, what it is for and how long it takes (once per form).
  // Not in the landing film (embedded, silent), and not for a form that has no introduction. The customer's first
  // answer, or a tap on a box, ends it.
  const introText = !embedded && !silent ? form.intro?.[language]?.trim() ?? '' : '';
  const introActive =
    introText !== '' &&
    handedFormSettled &&
    !handoffError &&
    !uploadError &&
    introDoneFor !== form.id &&
    state.phase === 'asking' &&
    state.stepIndex === 0 &&
    !state.resumeOffer;
  const caption = uploadError ?? refusal ?? (introActive ? introText : getAssisaCaption(state, form, language, closing));
  // What she says aloud, always in her own voice. In Bank Privacy Mode that voice may say approved fixed lines
  // only: none of the customer's answers, and a fixed line in place of the form's own introduction.
  const fixedLinesOnly = privacyMode || onDevice;
  const speech = useMemo(() => speechPlan(state, form, language, fixedLinesOnly), [state, form, language, fixedLinesOnly]);
  // Her introduction is chosen once: learning a moment later that this is not Bank Privacy Mode must not stop her
  // and start it again in other words.
  const introKey = `${form.id}|${language}`;
  const [introLine, setIntroLine] = useState({ key: '', text: '' });
  const spokenIntro = introLine.key === introKey ? introLine.text : fixedLinesOnly ? formLine('intro', language) : introText;
  if (introActive && introLine.key !== introKey) setIntroLine({ key: introKey, text: spokenIntro });
  const spokenQuestion = introActive ? spokenIntro : speech.text;
  // Two guesses in a row may be asked about in the same words: what is on the screen tells them apart.
  const lineShown = introActive ? introText : speech.shown;
  // Long enough to read it, even when her voice could not be played.
  const introReadMs = Math.max(4000, introText.length * 45);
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

  // The latest state, and the answers in flight. An answer that arrives while another is being
  // understood is not dropped: it waits its turn, in the order given, and is tied to the question that
  // was on the screen when it came.
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Her recordings for numbers are fetched when a form that has such a box opens, before any number is given.
  const saysNumbers = !silent && Boolean(numbersVoice) && numberBoxes(form).length > 0;
  useEffect(() => {
    if (saysNumbers && voiceOn) numbersVoice?.prepare(language);
  }, [saysNumbers, voiceOn, numbersVoice, language]);
  // The numbers already on the form, so that each is said back once, when it is written or changed.
  // A recording the customer opened with a tap is still running: no number is said into it.
  const tapRecording = useRef(isListening);
  useLayoutEffect(() => {
    tapRecording.current = isListening;
  }, [isListening]);
  const numbersSeen = useRef<{ form: FormDefinition; numbers: Map<string, SpokenNumber> } | null>(null);

  // Speak each open form question (and correction prompt) once, as the kiosk does. Do not read the
  // temporary built-in form while a selected form is still being handed over from the kiosk.
  useEffect(() => {
    const isQuestionPhase = state.phase === 'asking' || state.phase === 'correcting';
    // A number just written is said back first, then the next question.
    let numberSound: Float32Array | null = null;
    if (numbersVoice && (isQuestionPhase || state.phase === 'readback')) {
      const now = numbersOn(form, stateRef.current.values);
      const seen = numbersSeen.current?.form === form ? numbersSeen.current.numbers : new Map<string, SpokenNumber>();
      const fresh = [...now].filter(([id, n]) => seen.get(id)?.value !== n.value).map(([, n]) => n);
      numbersSeen.current = { form, numbers: now };
      if (fresh.length && !silent && voiceOn && handedFormSettled && !uploadError && !tapRecording.current) numberSound = numbersVoice.sound(fresh, language);
    }
    const sayNumber = (next: () => void) => {
      if (!numberSound) return next();
      setSayingNumber(true);
      setIsSpeaking(true);
      playSound(numberSound, () => {
        setSayingNumber(false);
        next();
      });
    };
    // The last box was a number: it is said back over the read-back, which asks nothing aloud.
    if (numberSound && !isQuestionPhase) {
      sayNumber(() => setIsSpeaking(false));
      return () => {
        stopSpeaking();
        setSayingNumber(false);
        setIsSpeaking(false);
      };
    }
    // Turned off: nothing is said and no voice service is asked.
    if (silent || !voiceOn || !handedFormSettled || !isQuestionPhase || uploadError || !spokenQuestion.trim()) return;
    // The customer reached for the mic during the introduction: the first question is on the screen, not said.
    // Only that line: anything she says after it (a simpler re-ask, a check, a correction) is said as always.
    if (!introActive && quietLine !== null) {
      if (quietLine === `${form.id}|${lineShown}`) return;
      setQuietLine(null);
    }

    let live = true;
    let failed = false;
    const sayingIntro = introActive;
    // The introduction stays on screen at least long enough to read, even when her voice could not be played
    // (practice mode, a blocked speaker, a failed voice): speech "ending" at once must never skip it.
    const startedAt = Date.now();
    setVoiceError(null);
    setIsSpeaking(true);
    const ask = () => speakAsAssisa(
      spokenQuestion,
      () => {
        if (!live) return;
        // The introduction is over: the first question comes next (its own effect keeps her speaking, with no gap
        // in which listening could open), once it has been on screen long enough to read.
        if (sayingIntro) {
          const left = introReadMs - (Date.now() - startedAt);
          if (left > 0) window.setTimeout(() => { if (live) setIntroDoneFor(form.id); }, left);
          else setIntroDoneFor(form.id);
        } else setIsSpeaking(false);
        if (!failed) setVoiceUnavailable(false);
      },
      language,
      (reason) => {
        // The technical reason is for the console; the visitor sees one calm line.
        console.info('Assisa voice unavailable:', reason);
        failed = true;
        if (live) setVoiceUnavailable(true);
      }
    );
    sayNumber(ask);

    return () => {
      live = false;
      stopSpeaking();
      setSayingNumber(false);
      setIsSpeaking(false);
    };
  }, [silent, voiceOn, handedFormSettled, state.phase, state.stepIndex, state.correctionFieldId, form, spokenQuestion, lineShown, uploadError, language, introActive, introReadMs, quietLine, numbersVoice]);

  // The introduction is only read (her voice is off, or it could not be said): it stays long enough to read, then the
  // first question comes. Never a dead end.
  // A voice that never ends (a request that hangs) cannot hold it either: it gives way after a generous wait.
  useEffect(() => {
    if (!introActive) return;
    const timer = window.setTimeout(() => setIntroDoneFor(form.id), isSpeaking ? introReadMs + 20_000 : introReadMs);
    return () => window.clearTimeout(timer);
  }, [introActive, isSpeaking, introReadMs, form.id]);

  const progressPercent = useMemo(() => {
    if (state.phase === 'confirmed' || state.phase === 'readback' || state.phase === 'choosing_correction') {
      return 100;
    }
    // Only the steps still to be asked count, and a table counts as its first row.
    const { done, total } = progressOf(form, state.values, state.stepIndex);
    return (Math.min(done, Math.max(1, total)) / Math.max(1, total)) * 100;
  }, [state.phase, state.stepIndex, state.values, form]);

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
      // An answer during the introduction is the answer to the first question: the introduction is over.
      if (introActive) setIntroDoneFor(form.id);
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
    [answerAt, form.id, guard, introActive, language, noteActivity, state]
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
      // A box tapped during the introduction skips it: Assisa goes to that box.
      if (introActive) setIntroDoneFor(form.id);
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
    [form, introActive, noteActivity]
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
    listen: autoListen ? listenAtEnd : listenNow,
    onDeviceFailed: autoListen ? fellBackToCloud : undefined,
    // One recorder at a time: never while a tap-to-talk recording is open (it would be a second one).
    eligible: questionOpen && !introActive && handedFormSettled && !handoffError && !uploadError && !isUnderstanding && !typedOnly && !isListening && !(isSpeaking && sayingNumber),
    questionKey: `${form.id}|${slotOf(state, form)}`,
    // An answer was accepted when the form moved on or a box was written or changed; until then,
    // listens that were not answers are counted.
    progressKey,
    // Between questions (Assisa writing an answer) the one microphone is kept. The read-back, choosing a
    // box to correct, and the ending have no question: no microphone is held.
    open: !introActive && (questionOpen || state.phase === 'performing'),
    typedOnly,
    speaking: isSpeaking && !sayingNumber,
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
    // Said once, in her voice, and only if it is on and she is not already talking (the line is on the screen too).
    onPause: (why) => {
      if (silent || !voiceOn || isSpeaking) return;
      speakAsAssisa(handsFreeLine(why, language), undefined, language);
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
        ? // The mic is simply off after a quiet moment: she said so aloud, and the bar says "Tap the mic, or type here…".
          hf.pause === 'silence'
          ? null
          : handsFreeLine(hf.pause, language)
        : typedOnly && questionOpen
          ? typeThisOneLine(language)
          : handsFreeBusy && !hf.on
            ? null
            : gettingReady ? gettingReadyLine(language) : null;
  // The model could not be had: said once, aloud, as a pause by itself is (hands-free says its
  // own when it finds out by trying).
  const saidGone = useRef(false);
  useEffect(() => {
    // After she has finished her own line, never over it.
    if (!modelMissing || saidGone.current || silent || isSpeaking) return;
    saidGone.current = true;
    if (voiceOn) speakAsAssisa(handsFreeLine('device', language), undefined, language);
  }, [modelMissing, silent, voiceOn, language, isSpeaking]);

  const handleToggleMic = useCallback(() => {
    // Reaching for the mic during the introduction ends it: the first question is open, and she does not talk over them.
    const skippingIntro = introActive;
    if (skippingIntro) {
      setIntroDoneFor(form.id);
      stopSpeaking();
      setIsSpeaking(false);
    }
    if (micRefused) {
      setFocusNonce((n) => n + 1);
      return;
    }
    if (handsFreeBusy) {
      // Listening opens by itself after the first question, so the tap only ends the introduction.
      // She may be saying "Tap the mic": never into the microphone they have just opened.
      if (!isSpeaking) stopSpeaking();
      if (!skippingIntro) hf.toggle();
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
    if (skippingIntro) setQuietLine(`${form.id}|${speech.shown}`);
    setVoiceError(null);
    setIsListening(true);
    const expect = expectOf(field, step);

    recognitionRef.current = startVoiceCapture({
      expect,
      listen: autoListen ? listenAtEnd : listenNow,
      onDeviceFailed: autoListen ? fellBackToCloud : undefined,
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
  }, [answeringField, expectOf, form, handleSubmitText, handsFreeBusy, hf, introActive, isListening, language, listenNow, listenAtEnd, autoListen, micRefused, noteActivity, state, speech.shown, isSpeaking]);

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

    setVoiceError(null);
    setSayingNumber(false);
    setIsSpeaking(true);
    const unavailable = (reason: string) => {
      console.info('Assisa voice unavailable:', reason);
      setVoiceUnavailable(true);
    };
    if (state.phase === 'readback' || state.phase === 'confirmed') {
      // The customer's own numbers are said from her recordings, on the device; her voice says the rest.
      const numbers = numbersOn(form, state.values);
      const sound = numbers.size ? numbersVoice?.sound([...numbers.values()], language) ?? null : null;
      const text = fixedLinesOnly
        ? formLine('checkScreen', language)
        : buildReadbackText(form, state.values, language, new Set(sound ? numbers.keys() : []));
      speakReadback(text, sound, () => setIsSpeaking(false), language, unavailable);
      return;
    }
    const readingIntro = introActive;
    speakAsAssisa(
      spokenQuestion,
      () => {
        setIsSpeaking(false);
        // Heard in full on request: the first question comes next, with no second wait.
        if (readingIntro) setIntroDoneFor(form.id);
      },
      language,
      unavailable
    );
  }, [isSpeaking, state, form, language, introActive, spokenQuestion, speech.text, voiceOn, onVoiceOnChange, silent, handedFormSettled, uploadError, fixedLinesOnly, numbersVoice]);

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
    // A new customer on this form hears its introduction again.
    setIntroDoneFor(null);
    setQuietLine(null);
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
      onlyPage={designFit ? fitPage : readablePage ? shownReviewPage : null}
      topInset={showPager ? REVIEW_TOP_CLEAR : 76}
      bottomInset={STAGE_BOTTOM_CLEAR}
      isManualScroll={isManualScroll}
      onManualScroll={fit?.phone ? undefined : handleManualScroll}
      onFieldTap={handleFieldTap}
      fit={designFit}
      frame={phoneFrame}
      lightFrom={headBottom + (tabletFit && fit && !fit.phone && form.pageCount > 1 ? 86 : 0)}
      moveSeconds={fit?.phone ? phone.ease : undefined}
      gestures={fit?.phone ? phone.gestures : undefined}
    />
  );

  // The pages of the form beside the page (a laptop) or above it (a tablet). Only when there is more than one page.
  const stripEl =
    designFit && fit && !fit.phone && form.pageCount > 1 ? (
      <PageStrip
        key="strip"
        pageCount={form.pageCount}
        shown={fitPage}
        active={isReadbackView ? form.pageCount : activePage ?? 0}
        onShow={(page) => setPeek({ page, at: state.activeFieldId })}
        tablet={tabletFit}
        top={tabletFit ? headBottom : fit.restTop}
        left={(viewport.width - fit.width) / 2 - 28 - 64}
      />
    ) : null;

  // A phone: the pages and the zoom buttons above the page, the small note under it, the map in the corner once it is zoomed.
  // The small note shares its place under the page with the "Try:" chip and the "Voice is off" note: it waits for them.
  const phoneVoiceNote = !silent && (!voiceOn || voiceUnavailable);
  const phoneEl =
    designFit && fit?.phone && phone.view && phoneFrame ? (
      <PhoneControls
        key="phone"
        language={language}
        pageCount={form.pageCount}
        shown={fitPage}
        onShowPage={(page) => setPeek({ page, at: state.activeFieldId })}
        whole={phone.whole}
        onZoomIn={phone.zoomIn}
        onZoomOut={phone.zoomOut}
        onWhole={phone.showWhole}
        top={headBottom}
        left={fit.phone.left}
        width={fit.phone.right - fit.phone.left}
        noteTop={phoneFrame.y + phoneFrame.h + 10}
        showNote={!suggestion && !phoneVoiceNote}
        map={phone.whole ? null : mapFor(fit.phone, phone.view)}
      />
    ) : null;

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
      topBar={topBarNode}
      onHeadHeight={designFit ? setHeadHeight : undefined}
      phone={Boolean(fit?.phone)}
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
              ? topBar ? 'Voice no dey. Read the question for top.' : 'Voice no dey. Read the question for the form.'
              : topBar ? 'Voice is off. Read the question at the top.' : 'Voice is off. Read the question on the form.'
            : null
      }
      privacyMode={privacyMode}
      onDevice={onDevice}
      deviceVoice={deviceVoice}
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
      isSounding={sounding}
      voiceOff={!voiceOn || voiceUnavailable}
      isIntro={introActive}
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
      immediate={isManualScroll || (Boolean(fit?.phone) && phone.ease < 0.5)}
      tag={cursorTag}
      scale={cursorScale}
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
        : [stageEl, stripEl, phoneEl, handoffEl, cursorEl, pagerEl, controlsEl]}
    </main>
  );
}
