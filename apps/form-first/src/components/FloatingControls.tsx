import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Languages,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeOff,
  VolumeX,
  X,
} from 'lucide-react';
import { hearingLevel } from '../../../staff-app/src/features/voice/level';
import { GOV_ID_DIGITS, removeDigits, spliceDigits } from '../lib/privateBox';
import { speakingLevel } from '../lib/speech';
import { VoiceBars } from './VoiceBars';
import { ChevronGlyph, MicGlyph, SendGlyph, SlidersGlyph, SpeakerGlyph } from './designIcons';
import { DESIGN_FONT, SettingsSheet } from './SettingsSheet';
import type { ChoreographyPhase, Language, ThemeMode } from '../types/form';

/** A BVN or NIN is eleven digits. */
const MASKED_LENGTH = GOV_ID_DIGITS;

/** One row of the settings sheet. */
const SHEET_ROW = 'flex min-h-[54px] w-full items-center gap-3.5 rounded-xl border-0 bg-transparent px-3 py-1 text-left text-[16px] font-medium text-[color:var(--ui-text)] no-underline';

interface FloatingControlsProps {
  /** The /try demo's layout (see TryPage's `topBar`): the host's bar, her line under it, and the design's bar and sheet. */
  topBar?: ReactNode;
  /** The /try layout: told how tall the host's bar and her line are together (the page starts under them). */
  onHeadHeight?: (height: number) => void;
  /** A phone (760 wide or less, the /try layout): her line under the bank's bar is the board's PhoneFill, with no "Back to the start"
   *  (Exit is in the bar), and the answer bar and the settings sheet take the PhoneMenu board's margins. */
  phone?: boolean;
  phase: ChoreographyPhase;
  progressPercent: number;
  caption: string;
  suggestion: string | null;
  /** What the suggestion button shows, when it must not show the answer itself (a masked BVN). */
  suggestionLabel?: string;
  /** The box being answered is a BVN or NIN: what is typed is masked as it is typed. */
  inputMasked?: boolean;
  /** What the masked box is called aloud ("BVN" or "NIN"). */
  maskedName?: string;
  /** Give the private box (BVN or NIN) to staff instead of entering it. */
  onGiveToStaff?: () => void;
  /** Show a BVN or NIN in full for a short time, or hide it again. */
  reveal?: { shown: boolean; seconds: number; onToggle: () => void };
  /** Changes when the customer taps a box on the form to answer it: the typing box takes focus. */
  focusNonce?: number;
  /** Assisa's voice is on (the default). Off, she is silent and the screen is captions only. */
  voiceOn?: boolean;
  onToggleVoice?: () => void;
  /** One calm line when there is no voice (it is off, or the service did not answer). */
  voiceNotice?: string | null;
  /** The app really is in Bank Privacy Mode (nothing leaves the bank). Otherwise the menu says plainly
   *  where the voice goes. */
  privacyMode?: boolean;
  /** Listening really happens on this tablet (Bank Privacy Mode's on-device listening). Only then does the
   *  menu say the voice stays here. */
  onDevice?: boolean;
  /** The public demo is listening on this device right now (not Bank Privacy Mode): the menu says the voice stays
   *  here. When it goes back to the cloud this turns off, and the menu says where the voice goes. */
  deviceVoice?: boolean;
  language: Language;
  theme: ThemeMode;
  isListening: boolean;
  /** Hands-free listening governs the mic button: whether it is on. Absent, the button records one answer
   *  per tap, as before (the landing film, the read-back, a private box, or after listening fell back). */
  listenOn?: boolean;
  /** The microphone was refused: the switch reads "Listening off: tap to try typing". */
  micRefused?: boolean;
  /** A calm line under the turn: why listening paused, or that this box is typed. */
  listenNote?: string | null;
  isSpeaking: boolean;
  /** Her voice is coming out of the speaker now. */
  isSounding: boolean;
  /** Her voice is turned off, or could not be had for the last line. */
  voiceOff: boolean;
  /** The form's introduction is on the screen, before the first question. */
  isIntro: boolean;
  isUnderstanding: boolean;
  voiceError: string | null;
  isUploadedPdf: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSubmitInput: (val: string) => void;
  onTapSuggestion: (val: string) => void;
  onToggleMic: () => void;
  onReadToMe: () => void;
  onConfirmYes: () => void;
  onTapChange: () => void;
  onCancelChoosing: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onUploadPdf: (file: File) => void;
  onResetForm: () => void;
  /** After a finished form, another can be started. When false the button says Done and leaves. */
  canFillAnother?: boolean;
  onExit?: () => boolean;
}

/**
 * Floating controls — NO opaque background panel, only soft desk-colour fades.
 *
 * Top:
 * - 3px Signal Teal progress hairline along the very top edge
 * - ONE caption line (aria-live="polite"): small "Assisa pilot" Acid Lime pill tag + current prompt. No history.
 *
 * Bottom stack (in exact order):
 * 1. Listening line: 5-bar voice glyph + "Your turn: just talk" OR "Assisa is writing"
 * 2. Suggested answer as ONE tappable line in Caveat 27px with a chevron (not a bordered card)
 * 3. Input pill (58px tall, fully rounded): Acid Lime mic (46px primary action), visible text box, details "i" icon, send.
 *
 * Read-back state:
 * - Caption "Is this correct?" + two 58px pill buttons: Yes (filled Acid Lime) and Change (outlined).
 */
export function FloatingControls({
  topBar,
  onHeadHeight,
  phone = false,
  phase,
  progressPercent,
  caption,
  suggestion,
  suggestionLabel,
  inputMasked = false,
  maskedName = 'BVN',
  onGiveToStaff,
  reveal,
  focusNonce = 0,
  voiceOn = true,
  onToggleVoice,
  voiceNotice,
  privacyMode = false,
  onDevice = false,
  deviceVoice = false,
  language,
  theme,
  isListening,
  listenOn,
  micRefused,
  listenNote,
  isSpeaking,
  isSounding,
  voiceOff,
  isIntro,
  isUnderstanding,
  voiceError,
  isUploadedPdf,
  inputValue,
  onInputChange,
  onSubmitInput,
  onTapSuggestion,
  onToggleMic,
  onReadToMe,
  onConfirmYes,
  onTapChange,
  onCancelChoosing,
  onToggleLanguage,
  onToggleTheme,
  onUploadPdf,
  onResetForm,
  canFillAnother = true,
  onExit,
}: FloatingControlsProps) {
  const designed = topBar !== undefined && topBar !== null;
  // The bar and her line together: where the page may start. Told again whenever her line grows or the screen changes.
  const headRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const head = headRef.current;
    if (!designed || !head || !onHeadHeight) return;
    const tell = () => onHeadHeight(Math.round(head.getBoundingClientRect().height));
    tell();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(tell);
    watch.observe(head);
    return () => watch.disconnect();
  }, [designed, onHeadHeight]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Escape closes the sheet wherever the focus is (the form is dimmed behind it).
  useEffect(() => {
    if (!detailsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [detailsOpen]);
  const [leaving, setLeaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  // The typing box keeps focus from one answer to the next, so a typist never has to click it again.
  // It is given up only when the customer deliberately goes to something else (a button, the menu).
  const wantsInput = useRef(false);

  const isWriting = phase === 'performing';
  const isReadback = phase === 'readback';
  const isChoosing = phase === 'choosing_correction';
  const isConfirmed = phase === 'confirmed';

  const isActiveStack = phase === 'asking' || phase === 'performing' || phase === 'correcting';

  // After an answer is sent, while Assisa writes, and when the next question opens: if nothing else
  // has focus (it fell to the page when a button went inactive), it goes back to the typing box.
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !wantsInput.current) return;
    const active = document.activeElement;
    if (!active || active === document.body) input.focus({ preventScroll: true });
  }, [phase, isWriting, isUnderstanding, caption]);

  // A box tapped on the form is the next thing the customer answers: type there at once.
  useEffect(() => {
    if (!focusNonce || !isActiveStack) return;
    wantsInput.current = true;
    inputRef.current?.focus({ preventScroll: true });
  }, [focusNonce, isActiveStack]);

  // The box stays open to typing while Assisa writes, so nothing typed is lost; only sending waits.
  // Enter while she writes is remembered, and what is in the box goes the moment she has finished.
  const sendWhenFree = useRef(false);
  const busy = isWriting || isUnderstanding;
  useEffect(() => {
    if (!sendWhenFree.current) return;
    if (!isActiveStack) {
      sendWhenFree.current = false;
      return;
    }
    if (busy) return;
    sendWhenFree.current = false;
    if (inputValue.trim()) onSubmitInput(inputValue);
  }, [busy, isActiveStack, inputValue, onSubmitInput]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;
    // Sending is the customer using the typing box: it keeps focus for the next answer.
    wantsInput.current = true;
    inputRef.current?.focus({ preventScroll: true });
    if (busy) {
      sendWhenFree.current = true;
      return;
    }
    onSubmitInput(inputValue);
  };

  // A BVN or NIN: the real digits live in React state only. The box itself holds bullets, one for
  // each digit, so nothing reads the digits out or lets them be selected and copied; typing, pasting
  // and deleting are worked out on the digits by the box's own selection (the bullets and the digits
  // line up one for one), then the caret is put back where it was.
  const digitsRef = useRef(inputValue);
  useLayoutEffect(() => {
    digitsRef.current = inputValue;
  }, [inputValue]);
  const caretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    const caret = caretRef.current;
    if (caret === null || !input) return;
    caretRef.current = null;
    if (document.activeElement === input) input.setSelectionRange(caret, caret);
  });
  const applyDigits = useCallback(
    (next: { digits: string; caret: number }) => {
      const digits = next.digits.slice(0, MASKED_LENGTH);
      if (digits !== digitsRef.current) caretRef.current = Math.min(next.caret, digits.length);
      digitsRef.current = digits;
      onInputChange(digits);
    },
    [onInputChange]
  );
  const selectionOf = (input: HTMLInputElement): [number, number] => {
    const end = digitsRef.current.length;
    return [input.selectionStart ?? end, input.selectionEnd ?? end];
  };
  // An Android keyboard composes the digits it is typing: every step arrives as a longer text of the
  // same word ("2", "22", "224"), and none can be stopped. Nothing is counted until the composition
  // ends; the final digits are then put in once, where the selection was when it began. At every step
  // the digits are taken out of the box at once (kept in a ref, never in the page) and bullets put back.
  const composeRef = useRef<{ from: string; start: number; end: number; latest: string } | null>(null);
  const [composingText, setComposingText] = useState<string | null>(null);
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !inputMasked) return;
    const onBefore = (event: Event) => {
      const e = event as InputEvent;
      const type = e.inputType ?? '';
      if (composeRef.current || e.isComposing || /Composition/.test(type)) return;
      if (type.startsWith('insert')) {
        e.preventDefault();
        const said = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
        if (!/\d/.test(said)) return;
        const [start, end] = selectionOf(input);
        applyDigits(spliceDigits(digitsRef.current, start, end, said, MASKED_LENGTH));
      } else if (type.startsWith('delete')) {
        e.preventDefault();
        const [start, end] = selectionOf(input);
        applyDigits(removeDigits(digitsRef.current, start, end, type));
      }
    };
    input.addEventListener('beforeinput', onBefore);
    return () => {
      input.removeEventListener('beforeinput', onBefore);
      composeRef.current = null;
      setComposingText(null);
    };
  }, [inputMasked, applyDigits]);
  // One step of a composition: remember the digits, show only bullets, now and in the page.
  const scrubStep = (input: HTMLInputElement, text: string) => {
    if (!composeRef.current) return;
    composeRef.current.latest = text.replace(/•/g, '').replace(/\D/g, '');
    const bullets = '•'.repeat(input.value.length);
    input.value = bullets;
    setComposingText(bullets);
  };
  const shownValue = inputMasked ? (composingText ?? '•'.repeat(inputValue.length)) : inputValue;

  // With no voice, "Assisa is speaking" would be untrue: the introduction is there to be read.
  const sheSpeaks = isSounding || (isSpeaking && !voiceOff);
  const listeningLabel = sheSpeaks
    ? language === 'pcm'
      ? 'Assisa dey speak'
      : 'Assisa is speaking'
    : isIntro
      ? language === 'pcm' ? 'Abeg read this one first' : 'Please read this first'
    : isWriting
      ? language === 'pcm'
        ? 'Assisa dey write'
        : 'Assisa is writing'
      : isUnderstanding
        ? language === 'pcm'
          ? 'I dey understand…'
          : 'Understanding…'
        : listenNote
          ? listenNote
          : isListening
            ? listenOn
              ? language === 'pcm'
                ? 'I dey listen'
                : 'I’m listening'
              : language === 'pcm'
                ? 'I dey listen… talk now'
                : 'Listening… speak now'
            : language === 'pcm'
              ? 'Tap the mic, or type am here…'
              : 'Tap the mic, or type here…';
  // What the bar says it is doing (it is the only place on the screen that says so).
  const statusState = sheSpeaks
    ? 'speaking'
    : isIntro
      ? 'intro'
      : isWriting
        ? 'writing'
        : isUnderstanding
          ? 'understanding'
          : listenNote
            ? 'note'
            : isListening
              ? 'listening'
              : 'idle';
  // Idle, or a plain note: said quietly, as a placeholder is. What is happening is said in full colour.
  const quietState = statusState === 'idle' || statusState === 'note';
  // Hands-free: the mic button is the on/off switch, and says so.
  const handsFreeMic = listenOn !== undefined;
  const micLabel = micRefused ? 'Listening off: tap to try typing' : listenOn ? 'Listening on' : 'Listening off';
  // The design's bar: with no voice it asks for a typed answer; with the mic on and nothing heard yet, it says "Or type here…".
  const barText =
    designed && statusState === 'idle'
      ? voiceOff
        ? 'Type your answer…'
        : handsFreeMic && listenOn
          ? language === 'pcm' ? 'Or type am here…' : 'Or type here…'
          : listeningLabel
      : listeningLabel;
  // Its mic: lime when listening is on (a glow while she hears you), an outline when it is off, dim while she writes.
  const micBusy = isWriting || isUnderstanding;
  const micLit = handsFreeMic ? Boolean(listenOn) : true;
  const barBorder = isWriting ? '#e4f222' : statusState === 'listening' ? 'rgba(228, 242, 34, 0.6)' : '#383b3f';
  const micDesign: CSSProperties = micBusy
    ? { border: '1px solid #383b3f', background: 'transparent', color: '#62666d' }
    : micLit
      ? { border: 0, background: '#e4f222', color: '#08090a', boxShadow: statusState === 'listening' ? '0 0 0 5px rgba(228, 242, 34, 0.22)' : undefined }
      : { border: '1px solid #62666d', background: 'transparent', color: '#ffffff' };

  // Turns Assisa's own voice off or on, and nothing else: she goes on listening, and the form is
  // read from the captions. A tooltip says what it does.
  const voiceLabel = voiceOn
    ? language === 'pcm' ? 'Turn Assisa voice off' : 'Turn Assisa’s voice off'
    : language === 'pcm' ? 'Turn Assisa voice on' : 'Turn Assisa’s voice on';
  const voiceButton = onToggleVoice ? (
    <button
      type="button"
      data-testid="voice-toggle"
      onClick={onToggleVoice}
      title={voiceLabel}
      aria-label={voiceLabel}
      aria-pressed={!voiceOn}
      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border"
      style={{ color: voiceOn ? 'var(--ui-accent)' : 'var(--ui-dim)', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)', appearance: 'none' }}
    >
      {voiceOn ? <AudioLines className="h-[18px] w-[18px]" /> : <VolumeOff className="h-[18px] w-[18px]" />}
    </button>
  ) : null;

  const revealButton = reveal ? (
    <button
      type="button"
      data-testid="reveal-private"
      onClick={reveal.onToggle}
      title={
        reveal.shown
          ? language === 'pcm' ? 'Hide am again' : 'Hide it again'
          : language === 'pcm' ? `Show am for ${reveal.seconds} seconds` : `Show it for ${reveal.seconds} seconds`
      }
      aria-label={
        reveal.shown
          ? language === 'pcm' ? 'Hide di number again' : 'Hide the number again'
          : language === 'pcm' ? `Show di number for ${reveal.seconds} seconds` : `Show the number for ${reveal.seconds} seconds`
      }
      aria-pressed={reveal.shown}
      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border"
      style={{ color: 'var(--ui-text)', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)', appearance: 'none' }}
    >
      {reveal.shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
    </button>
  ) : null;

  // The one privacy line: "Bank Privacy Mode" only when the app really is in it; otherwise, plainly, where the words go.
  const privacyText = onDevice
    ? language === 'pcm'
      ? 'Bank Privacy Mode: your voice dey stay for this tablet'
      : 'Bank Privacy Mode: your voice stays on this tablet'
    : privacyMode
      ? 'Bank Privacy Mode'
      : deviceVoice
        ? language === 'pcm'
          ? 'Your voice dey stay for this device. If this device no fit understand am, dem go send am out make dem understand am instead. Na only the words of your answer dem fit send; dem no keep the talk.'
          : "Your voice stays on this device. If this device can't understand it, it's sent out to be understood instead. Only the words of your answer may be sent; the conversation is never kept."
        : language === 'pcm'
          ? 'Dem dey send your words out only make dem understand am. Dem keep the form answers, dem no keep the talk.'
          : 'Your words are sent out only to be understood. We keep the form’s answers, never the conversation.';

  return (
    <>
      {designed && (
        // The host's bar, then her line under it: the lime "Assisa pilot", what she says, and the way back to the start.
        <header ref={headRef} className="pointer-events-auto fixed left-0 right-0 top-0 z-30" style={{ background: '#08090a', color: '#ffffff', fontFamily: DESIGN_FONT }}>
          {topBar}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: phone ? '8px 14px' : '10px 14px', padding: phone ? '14px 20px 12px' : '14px 32px', textAlign: 'center' }}>
            <div
              aria-live="polite"
              data-testid="assisa-caption"
              style={phone ? { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 0, width: '100%' } : { display: 'flex', alignItems: 'center', gap: 14, minWidth: 0, maxWidth: 'calc(100% - 180px)' }}
            >
              <span
                style={{ flex: 'none', fontSize: 12, lineHeight: '15px', padding: '3px 9px', borderRadius: 999, background: '#08090a', color: '#e4f222', border: '1px solid rgba(228, 242, 34, 0.5)' }}
              >
                Assisa pilot
              </span>
              {/* A short line is one line, as the board. A long one (her introduction) wraps to two, centred, so it can be read. */}
              <p
                title={caption}
                style={{ margin: 0, minWidth: 0, fontSize: phone ? 16 : 17, lineHeight: 1.25, fontWeight: 600, color: '#ffffff', textAlign: 'center', textWrap: 'balance', maxWidth: 900, display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' }}
              >
                {caption}
              </p>
            </div>
            {!phone && (
            <a
              href="/try"
              data-testid="back-to-start"
              onClick={(event) => {
                setLeaving(true);
                if (onExit?.()) event.preventDefault();
              }}
              style={{ minHeight: 44, boxSizing: 'border-box', padding: '0 14px', borderRadius: 10, border: '1px solid #62666d', color: '#ffffff', textDecoration: 'none', fontSize: 14, fontWeight: 500, display: 'flex', alignItems: 'center' }}
            >
              Back to the start
            </a>
            )}
          </div>
        </header>
      )}
      {!designed && (
      <>
      {/* 3px Assisa progress hairline along top edge */}
      <div
        role="progressbar"
        aria-label="Form completion progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progressPercent)}
        className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[3px]"
        style={{ backgroundColor: 'var(--progress-track)' }}
      >
        <div
          className="h-full transition-all duration-500 ease-out"
          style={{
            width: `${Math.max(4, Math.min(100, progressPercent))}%`,
            backgroundColor: 'var(--progress-fill)',
          }}
        />
      </div>

      {/* TOP FLOATING CAPTION (no background panel, soft screen-colour fade behind) */}
      <header className="floating-fade-top pointer-events-none fixed left-0 right-0 top-[3px] z-30 px-4 pb-8 pt-3.5 sm:px-6">
        <div className="mx-auto flex max-w-[780px] items-center justify-center">
          <div
            aria-live="polite"
            data-testid="assisa-caption"
            className="pointer-events-auto flex max-w-full items-center gap-2.5 text-left"
          >
            <span
              className="font-assisa-pill shrink-0 px-2 py-[2.5px] text-[12px] leading-[15px]"
              style={{
                backgroundColor: '#08090a',
                color: '#e4f222',
                border: '1px solid rgba(228, 242, 34, 0.35)',
                borderRadius: '3px 9px 9px 9px',
              }}
            >
              Assisa pilot
            </span>
            <p
              className="m-0 truncate text-[13.5px] font-medium leading-[1.3] sm:text-[15.5px]"
              style={{ color: 'var(--ui-text)' }}
              title={caption}
            >
              {caption}
            </p>
          </div>
        </div>
      </header>
      </>
      )}

      {/* Hidden PDF upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label="Upload PDF form"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onUploadPdf(f);
            setDetailsOpen(false);
          }
          e.target.value = '';
        }}
      />

      {/* The form is dimmed behind the settings sheet (a tap on it closes the sheet; Escape and the X do too). */}
      {detailsOpen && (
        <div
          aria-hidden="true"
          data-testid="settings-scrim"
          onClick={() => setDetailsOpen(false)}
          className="settings-scrim fixed inset-0 z-[45]"
          style={{ backgroundColor: 'rgba(8, 9, 10, 0.62)' }}
        />
      )}

      {/* BOTTOM FLOATING STACK (no background panel, soft screen-colour fade behind) */}
      <footer
        className={
          designed
            ? `pointer-events-none fixed bottom-0 left-0 right-0 ${detailsOpen ? 'z-[46]' : 'z-30'} ${phone ? 'px-4 pb-4' : 'px-6 pb-[22px]'}`
            : `floating-fade-bottom pointer-events-none fixed bottom-0 left-0 right-0 ${detailsOpen ? 'z-[46]' : 'z-30'} px-4 pb-5 pt-16 sm:px-6 sm:pb-6`
        }
      >
        <div className={designed ? `relative mx-auto flex max-w-[460px] flex-col items-center ${phone ? 'gap-[10px]' : 'gap-3'}` : 'relative mx-auto flex max-w-[540px] flex-col items-center gap-2'}>
          {/* The settings sheet: rises from the answer bar, as wide as the bar, with the form dimmed behind it
              (the scrim, above). One row for each thing she can change; the privacy line is the last. */}
          {detailsOpen && designed && (
            <SettingsSheet
              language={language}
              theme={theme}
              voiceOn={voiceOn}
              onToggleVoice={onToggleVoice ?? onReadToMe}
              onToggleLanguage={onToggleLanguage}
              onToggleTheme={onToggleTheme}
              onUpload={() => fileInputRef.current?.click()}
              onUseBankForm={() => {
                onResetForm();
                setDetailsOpen(false);
              }}
              onClose={() => setDetailsOpen(false)}
              privacyNote={privacyText}
              wide={phone}
            />
          )}
          {detailsOpen && !designed && (
            <div
              role="dialog"
              aria-label="Form settings"
              data-testid="settings-sheet"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setDetailsOpen(false);
              }}
              className="settings-sheet pointer-events-auto mb-1 flex w-full flex-col rounded-[22px] border p-2.5"
              style={{
                backgroundColor: 'var(--pill)',
                borderColor: 'var(--pill-line)',
                boxShadow: 'var(--pill-shadow)',
                color: 'var(--ui-text)',
              }}
            >
              <div className="flex items-center justify-between pb-1.5 pl-3 pr-1 pt-1">
                <span className="text-[13px] font-semibold tracking-[0.12em]" style={{ color: 'var(--ui-dim)' }}>
                  SETTINGS
                </span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  aria-label="Close settings"
                  className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full"
                  style={{ color: 'var(--ui-text)', backgroundColor: 'var(--pill-line)', border: 0, appearance: 'none' }}
                >
                  <X className="h-[18px] w-[18px]" strokeWidth={2.2} />
                </button>
              </div>

              <div className={SHEET_ROW}>
                {isSpeaking ? <VolumeX className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} /> : <Volume2 className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />}
                <span className="min-w-0 flex-1">{isSpeaking ? 'Stop reading' : 'Read it to me'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSpeaking}
                  onClick={() => {
                    onReadToMe();
                    setDetailsOpen(false);
                  }}
                  aria-label={isSpeaking ? 'Stop reading form aloud' : 'Read it to me'}
                  className="relative h-8 w-[52px] shrink-0 cursor-pointer rounded-full"
                  style={{ backgroundColor: isSpeaking ? 'var(--ui-accent)' : 'var(--pill-line)', border: 0, appearance: 'none' }}
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-1 block h-6 w-6 rounded-full transition-all"
                    style={{ right: isSpeaking ? 4 : 24, backgroundColor: isSpeaking ? 'var(--ui-send-fg)' : 'var(--ui-dim)' }}
                  />
                </button>
              </div>

              {/* Her voice has its own row, named: the round button was a bare glyph beside the other switch. */}
              {onToggleVoice && (
                <div className={SHEET_ROW}>
                  {voiceOn ? <AudioLines className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} /> : <VolumeOff className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />}
                  <span className="min-w-0 flex-1">{language === 'pcm' ? 'Assisa voice' : 'Assisa’s voice'}</span>
                  {voiceButton}
                </div>
              )}

              <button
                type="button"
                onClick={onToggleLanguage}
                aria-label={`Switch language to ${language === 'en' ? 'Nigerian Pidgin' : 'English'}`}
                className={`${SHEET_ROW} cursor-pointer hover:bg-[var(--pill-line)]`}
              >
                <Languages className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                <span className="min-w-0 flex-1">Language</span>
                <span className="shrink-0 text-[15px]" style={{ color: 'var(--ui-dim)' }}>
                  {language === 'en' ? 'English' : 'Pidgin'}
                </span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0" style={{ color: 'var(--ui-dim)' }} />
              </button>

              <div className={SHEET_ROW}>
                <Sun className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                <span className="min-w-0 flex-1">Appearance</span>
                <span role="group" aria-label="Appearance" className="flex shrink-0 rounded-full border p-[3px]" style={{ borderColor: 'var(--pill-line)' }}>
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={theme === mode}
                      onClick={() => {
                        if (theme !== mode) onToggleTheme();
                      }}
                      className="min-h-[38px] cursor-pointer rounded-full px-3.5 text-[14px] font-semibold"
                      style={{
                        border: 0,
                        appearance: 'none',
                        backgroundColor: theme === mode ? 'var(--ui-text)' : 'transparent',
                        color: theme === mode ? 'var(--pill)' : 'var(--ui-dim)',
                      }}
                    >
                      {mode === 'dark' ? 'Dark' : 'Light'}
                    </button>
                  ))}
                </span>
              </div>

              <div aria-hidden="true" className="mx-3 my-1.5 h-px" style={{ backgroundColor: 'var(--pill-line)' }} />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Upload your own form"
                className={`${SHEET_ROW} cursor-pointer hover:bg-[var(--pill-line)]`}
              >
                <FileUp className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                <span className="min-w-0 flex-1">Upload your own form</span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0" style={{ color: 'var(--ui-dim)' }} />
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetForm();
                  setDetailsOpen(false);
                }}
                aria-label={isUploadedPdf ? 'Return to bank form' : 'Start over'}
                className={`${SHEET_ROW} cursor-pointer hover:bg-[var(--pill-line)]`}
              >
                {isUploadedPdf ? (
                  <FileText className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                ) : (
                  <RotateCcw className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                )}
                <span className="min-w-0 flex-1">{isUploadedPdf ? 'Use the bank’s form' : 'Reset form'}</span>
                {isUploadedPdf && <ChevronRight className="h-[18px] w-[18px] shrink-0" style={{ color: 'var(--ui-dim)' }} />}
              </button>

              {/* The way out of the form screen: there is no other one here, so it stays in the sheet. */}
              <a
                href="/try"
                aria-label={leaving ? 'Returning to kiosk welcome' : 'Exit to kiosk welcome'}
                onClick={(event) => {
                  setLeaving(true);
                  if (onExit?.()) event.preventDefault();
                }}
                className={`${SHEET_ROW} hover:bg-[var(--pill-line)]`}
              >
                <LogOut className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-accent)' }} />
                <span className="min-w-0 flex-1" aria-live="polite">
                  {leaving ? 'Returning…' : 'Exit'}
                </span>
              </a>

              <div aria-hidden="true" className="mx-3 my-1.5 h-px" style={{ backgroundColor: 'var(--pill-line)' }} />

              {/* "Bank Privacy Mode" only when the app really is in it. Otherwise, plainly, where the words go. */}
              <p
                data-testid="privacy-note"
                className={`m-0 flex gap-3 px-3 pb-2.5 pt-2 text-[13px] ${privacyMode && !onDevice ? 'font-semibold uppercase tracking-[0.06em]' : 'leading-[1.5]'}`}
                style={{ color: 'var(--ui-dim)' }}
              >
                <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#27a644]" />
                {privacyText}
              </p>
            </div>
          )}

          {/* READ-BACK STATE: Two 58px pill buttons — Yes (filled blue) & Change (outlined) */}
          {isReadback && (
            <div className="pointer-events-auto flex w-full flex-col items-center gap-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onReadToMe}
                  aria-label={isSpeaking ? 'Stop reading form aloud' : 'Read it to me'}
                  className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
                  style={{ color: 'var(--ui-accent)', backgroundColor: 'var(--pill)', border: '1px solid var(--ui-accent)', appearance: 'none' }}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{isSpeaking ? 'Stop reading' : 'Read it to me'}</span>
                </button>
                {!detailsOpen && voiceButton}
                {revealButton}
                <button
                  type="button"
                  onClick={onToggleMic}
                  aria-label={isListening ? 'Stop listening' : 'Say Yes or Change'}
                  className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
                  style={{ color: isListening ? '#eb5757' : 'var(--ui-text)', backgroundColor: 'var(--pill)', border: '1px solid var(--ui-text)', appearance: 'none' }}
                >
                  <Mic className="h-4 w-4" />
                  <span>{isListening ? 'Listening…' : 'Say "Yes"'}</span>
                </button>
              </div>

              <div className="flex w-full max-w-[420px] items-center gap-3">
                <button
                  type="button"
                  onClick={onConfirmYes}
                  data-testid="readback-yes-btn"
                  aria-label="Yes, this form is correct"
                  className="flex h-[58px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-[16px] font-semibold transition-transform active:scale-[0.98]"
                  style={{
                    backgroundColor: '#e4f222',
                    color: '#08090a',
                    boxShadow: 'var(--pill-shadow)',
                  }}
                >
                  <Check className="h-5 w-5" strokeWidth={2.5} />
                  <span>{language === 'pcm' ? 'Yes, e correct' : 'Yes'}</span>
                </button>

                <button
                  type="button"
                  onClick={onTapChange}
                  data-testid="readback-change-btn"
                  aria-label="Change a field on this form"
                  className="flex h-[58px] flex-1 cursor-pointer items-center justify-center rounded-full border-[1.5px] text-[16px] font-semibold transition-transform active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--pill)',
                    border: '1.5px solid var(--pill-line)',
                    color: 'var(--ui-text)',
                    boxShadow: 'var(--pill-shadow)',
                  }}
                >
                  <span>{language === 'pcm' ? 'Change' : 'Change'}</span>
                </button>
              </div>
            </div>
          )}

          {/* CHOOSING FIELD TO CORRECT STATE */}
          {isChoosing && (
            <div className="pointer-events-auto flex items-center gap-3">
              <button
                type="button"
                onClick={onCancelChoosing}
                aria-label="Back to read-back confirmation"
                className="flex h-[52px] cursor-pointer items-center justify-center rounded-full border px-6 text-[15px] font-semibold"
                style={{
                  backgroundColor: 'var(--pill)',
                  border: '1px solid var(--pill-line)',
                  color: 'var(--ui-text)',
                  boxShadow: 'var(--pill-shadow)',
                }}
              >
                Back to review
              </button>
            </div>
          )}

          {/* CONFIRMED STATE */}
          {isConfirmed && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={canFillAnother ? onResetForm : () => { if (!onExit?.()) window.location.assign('/try'); }}
                aria-label={canFillAnother ? 'Fill another form' : 'Done'}
                className="flex h-[54px] cursor-pointer items-center justify-center gap-2 rounded-full border px-6 text-[15px] font-semibold"
                style={{
                  backgroundColor: 'var(--pill)',
                  border: '1px solid var(--pill-line)',
                  color: 'var(--ui-text)',
                  boxShadow: 'var(--pill-shadow)',
                }}
              >
                {canFillAnother ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                <span>{canFillAnother ? 'New Form' : 'Done'}</span>
              </button>
            </div>
          )}

          {/* ACTIVE FORM-FILLING STACK: 1. Listening line, 2. Caveat 27px suggestion, 3. 58px Input pill */}
          {(phase === 'asking' || phase === 'performing' || phase === 'correcting') && (
            <>
              {/* No voice: said once, as one small calm note above the bar, never an alarm */}
              {voiceNotice && !(designed && detailsOpen) && (
                <p
                  data-testid="voice-notice"
                  className="pointer-events-auto m-0 flex min-h-[36px] max-w-[min(90vw,460px)] items-center gap-2 rounded-full border px-3.5 py-1.5 text-[14px] leading-[1.3]"
                  style={designed ? { color: '#d0d6e0', backgroundColor: '#161718', borderColor: '#383b3f', fontFamily: DESIGN_FONT } : { color: 'var(--ui-body, var(--ui-dim))', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)' }}
                >
                  {designed ? <SpeakerGlyph color="#a3a8b0" off size={18} /> : <VolumeOff aria-hidden="true" className="h-[18px] w-[18px] shrink-0" style={{ color: 'var(--ui-dim)' }} />}
                  <span>{voiceNotice}</span>
                </p>
              )}

              {/* A private number (BVN or NIN): see it for a moment, or give it to staff instead */}
              {(reveal || onGiveToStaff) && !isWriting && (
                <div data-testid="private-actions" className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
                  {revealButton}
                  {onGiveToStaff && (
                    <button
                      type="button"
                      data-testid="give-to-staff"
                      onClick={onGiveToStaff}
                      className="flex min-h-[44px] cursor-pointer items-center rounded-full border px-4 text-[13.5px] font-medium"
                      style={{ color: 'var(--ui-text)', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)', appearance: 'none' }}
                    >
                      {language === 'pcm' ? 'I go give staff instead' : 'I’ll give it to staff instead'}
                    </button>
                  )}
                </div>
              )}

              {/* 2. Suggested answer as ONE tappable line in Caveat 27px with a chevron (Assisa accent ink, NO blue) */}
              {suggestion && !isWriting && !isUnderstanding && !(designed && detailsOpen) && (
                <button
                  type="button"
                  data-testid="suggested-answer"
                  // A tap never moves focus off the typing box (so Enter after it is the typed answer, not
                  // this button); a button reached with Tab is still pressed by Enter.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    wantsInput.current = true;
                    inputRef.current?.focus({ preventScroll: true });
                    onTapSuggestion(suggestion);
                  }}
                  aria-label={`Use suggested answer: ${suggestionLabel ?? suggestion}`}
                  className="pointer-events-auto inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-opacity hover:opacity-80 active:opacity-65"
                  style={designed ? { color: '#ffffff', backgroundColor: '#08090a', borderColor: '#62666d', appearance: 'none', fontFamily: DESIGN_FONT } : { color: 'var(--ui-text)', backgroundColor: 'transparent', borderColor: 'var(--ui-dim)', appearance: 'none' }}
                >
                  <span className="shrink-0" style={{ color: designed ? '#a3a8b0' : 'var(--ui-dim)' }}>
                    {language === 'pcm' ? 'Try am:' : 'Try:'}
                  </span>
                  <span className="truncate">{suggestionLabel ?? suggestion}</span>
                  {designed ? <ChevronGlyph size={16} color="#e4f222" stroke={2.2} /> : <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--ui-accent)' }} strokeWidth={2.2} />}
                </button>
              )}

              {/* 3. Input pill (58px tall, fully rounded): Acid Lime mic (46px primary action), text box, details "i", send */}
              <form
                onSubmit={handleSubmit}
                data-state={statusState}
                className={designed ? 'pointer-events-auto relative flex w-full items-center overflow-hidden' : 'form-input-pill pointer-events-auto relative flex h-[58px] w-full items-center gap-1.5 overflow-hidden rounded-full border pl-[6px] pr-[6px]'}
                style={
                  designed
                    ? { gap: phone ? 6 : 10, boxSizing: 'border-box', maxWidth: 460, padding: '6px 8px', borderRadius: 999, background: '#08090a', border: `1px solid ${barBorder}`, boxShadow: '0 12px 40px rgba(8, 9, 10, 0.45)', fontFamily: DESIGN_FONT, color: '#ffffff' }
                    : { backgroundColor: 'var(--pill)' }
                }
              >
                {isWriting && <span aria-hidden="true" className={designed ? 'design-bar-run' : 'bar-run'} />}
                {/* Mic button (46px — ONE Acid Lime primary action per view, dark ink on top) */}
                <button
                  type="button"
                  onClick={onToggleMic}
                  disabled={isWriting || isUnderstanding}
                  aria-label={handsFreeMic ? micLabel : isListening ? 'Stop voice input' : 'Talk to Assisa'}
                  title={handsFreeMic ? micLabel : undefined}
                  aria-pressed={handsFreeMic ? listenOn : isListening}
                  data-testid="mic-button"
                  className={designed ? 'flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-default' : 'flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95'}
                  style={
                    designed ? micDesign : handsFreeMic
                      ? listenOn
                        ? { backgroundColor: '#e4f222', color: '#08090a', opacity: 1 }
                        : { backgroundColor: 'var(--pill)', color: 'var(--ui-text)', border: '1px solid var(--ui-text)', opacity: 1 }
                      : {
                          backgroundColor: isListening ? '#eb5757' : '#e4f222',
                          color: isListening ? '#ffffff' : '#08090a',
                          opacity: 1,
                        }
                  }
                >
                  {designed ? <MicGlyph off={!micLit && !micBusy} /> : handsFreeMic ? listenOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" /> : isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                {/* The typing box, and over it (while it is empty) what is happening: the status lives in the
                    bar itself, so nothing else on the screen has to say it. */}
                <div className="relative flex min-w-0 flex-1 items-center">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode={inputMasked ? 'numeric' : undefined}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize={inputMasked ? 'off' : undefined}
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  data-masked={inputMasked ? 'true' : undefined}
                  value={shownValue}
                  onChange={(e) => {
                    if (!inputMasked) {
                      onInputChange(e.target.value);
                      return;
                    }
                    // A composition is settled when it ends: until then the box shows what the keyboard put.
                    if (composeRef.current) {
                      scrubStep(e.target, e.target.value);
                      return;
                    }
                    // Where beforeinput is not available (an autofill, an old browser): keep the digits
                    // typed after the bullets that were already there; no digit is ever read from the box.
                    const kept = (e.target.value.match(/•/g) ?? []).length;
                    const typed = e.target.value.replace(/•/g, '').replace(/\D/g, '');
                    const next = (digitsRef.current.slice(0, kept) + typed).slice(0, MASKED_LENGTH);
                    digitsRef.current = next;
                    onInputChange(next);
                  }}
                  onCompositionStart={(e) => {
                    if (!inputMasked) return;
                    const [start, end] = selectionOf(e.currentTarget);
                    composeRef.current = { from: digitsRef.current, start, end, latest: '' };
                    scrubStep(e.currentTarget, '');
                  }}
                  onCompositionUpdate={(e) => {
                    if (inputMasked) scrubStep(e.currentTarget, e.data ?? e.currentTarget.value);
                  }}
                  onCompositionEnd={(e) => {
                    const base = composeRef.current;
                    composeRef.current = null;
                    setComposingText(null);
                    if (!inputMasked || !base) return;
                    // Only the final text of the composition counts: never each step on the way.
                    const finalText = e.data ?? base.latest;
                    applyDigits(spliceDigits(base.from, base.start, base.end, finalText, MASKED_LENGTH));
                    // Whatever the keyboard left in the box is bullets again at once.
                    e.currentTarget.value = '•'.repeat(digitsRef.current.length);
                  }}
                  onPaste={(e) => {
                    if (!inputMasked) return;
                    e.preventDefault();
                    const [start, end] = selectionOf(e.currentTarget);
                    applyDigits(spliceDigits(digitsRef.current, start, end, e.clipboardData.getData('text'), MASKED_LENGTH));
                  }}
                  onCopy={(e) => {
                    if (!inputMasked) return;
                    e.preventDefault();
                    e.clipboardData.setData('text/plain', '');
                  }}
                  onCut={(e) => {
                    if (!inputMasked) return;
                    e.preventDefault();
                    e.clipboardData.setData('text/plain', '');
                  }}
                  onDragStart={(e) => {
                    if (inputMasked) e.preventDefault();
                  }}
                  onFocus={() => {
                    wantsInput.current = true;
                  }}
                  onBlur={(e) => {
                    // Focus moved to another control on purpose: leave it there. (It falls to nothing
                    // when a button goes inactive: that is not a choice.)
                    if (e.relatedTarget) wantsInput.current = false;
                  }}
                  // Never read-only or disabled while Assisa writes: what is typed ahead is kept, and
                  // sent when she has finished.
                  aria-busy={busy}
                  aria-label={inputMasked ? `${maskedName}, ${MASKED_LENGTH} digits` : 'Type your answer'}
                  className={`h-[44px] w-full min-w-0 flex-1 bg-transparent outline-none ${designed ? 'px-0.5 text-[16px]' : 'px-2 text-[15px]'}${inputMasked ? ' masked-input' : ''}`}
                  style={designed ? { color: '#ffffff', opacity: 1, WebkitTextFillColor: '#ffffff' } : { color: 'var(--ui-text)', opacity: 1, WebkitTextFillColor: 'var(--ui-text)' }}
                />
                <div
                  data-testid="listening-line"
                  data-state={statusState}
                  className={`pointer-events-none absolute inset-y-0 left-0 right-0 flex items-center ${designed ? `px-0.5 text-[16px] ${statusState === 'listening' || statusState === 'speaking' ? 'gap-3' : 'gap-2.5'}` : 'gap-2.5 px-2 text-[15px]'}${inputValue === '' ? '' : ' invisible'}`}
                  style={{
                    color: designed
                      ? voiceError ? '#eb5757' : isWriting ? '#e4f222' : quietState ? '#a3a8b0' : '#ffffff'
                      : voiceError ? '#b42318' : isWriting ? 'var(--ui-accent)' : quietState ? 'var(--ui-dim)' : 'var(--ui-text)',
                    fontWeight: quietState ? 400 : 600,
                  }}
                >
                  {isWriting ? (
                    // The typing cursor, lime: she is writing into a box.
                    <svg aria-hidden="true" width="14" height="24" viewBox="0 0 16 28" fill="none" className="shrink-0">
                      <path d="M2 2H6.5C7.4 2 8 2.5 8 3.2C8 2.5 8.6 2 9.5 2H14V5H9.5V23H14V26H9.5C8.6 26 8 25.5 8 24.8C8 25.5 7.4 26 6.5 26H2V23H6.5V5H2Z" fill="currentColor" />
                    </svg>
                  ) : statusState === 'listening' || statusState === 'speaking' ? (
                    // Whoever's turn it is to talk: Assisa's own sound, or the customer's at the open microphone.
                    <VoiceBars loudness={sheSpeaks ? speakingLevel : hearingLevel} color={designed ? '#e4f222' : 'var(--ui-accent-line)'} design={designed} />
                  ) : null}
                  <span className={designed ? 'line-clamp-2 min-w-0 text-[16px] leading-[1.2]' : 'line-clamp-2 min-w-0 text-[14px] leading-[1.2] sm:text-[15px]'}>{voiceError ?? barText}</span>
                </div>
                </div>

                {inputMasked && (
                  <span data-testid="masked-count" role="status" aria-live="polite" className="sr-only">
                    {inputValue.length === 0 ? '' : `${inputValue.length} of ${MASKED_LENGTH} digits entered`}
                  </span>
                )}

                {/* Settings (sliders) button: opens the sheet that rises from this bar */}
                <button
                  type="button"
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  aria-label="Settings"
                  aria-expanded={detailsOpen}
                  className={designed ? 'flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full' : 'flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-black/[0.05]'}
                  style={designed ? { color: detailsOpen ? '#08090a' : '#d0d6e0', backgroundColor: detailsOpen ? '#e4f222' : 'transparent', border: 0, appearance: 'none' } : { color: detailsOpen ? '#08090a' : 'var(--ui-text)', backgroundColor: detailsOpen ? '#e4f222' : 'transparent', border: 0, appearance: 'none' }}
                >
                  {designed ? <SlidersGlyph /> : <SlidersHorizontal className="h-[19px] w-[19px]" />}
                </button>

                {/* Send button (44px+ hit target — Void + Acid Lime on light, Paper + Void on dark, NO blue) */}
                <button
                  type="submit"
                  disabled={!inputValue.trim()}
                  aria-label="Send answer"
                  className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity disabled:cursor-not-allowed"
                  style={
                    designed
                      ? { backgroundColor: '#23252a', color: isWriting ? '#62666d' : '#d0d6e0', opacity: 1, border: 0, appearance: 'none' }
                      : {
                          backgroundColor: inputValue.trim() ? 'var(--ui-send-bg)' : 'transparent',
                          color: inputValue.trim() ? 'var(--ui-send-fg)' : 'var(--ui-text)',
                          opacity: 1,
                          border: 0,
                          appearance: 'none',
                        }
                  }
                >
                  {designed ? <SendGlyph /> : <ArrowUp className="h-5 w-5" strokeWidth={2.4} />}
                </button>
              </form>
            </>
          )}
        </div>
      </footer>
    </>
  );
}
