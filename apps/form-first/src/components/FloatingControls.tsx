import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  AudioLines,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  FileUp,
  Info,
  Languages,
  Mic,
  MicOff,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeOff,
  VolumeX,
} from 'lucide-react';
import { hearingLevel } from '../../../staff-app/src/features/voice/level';
import { GOV_ID_DIGITS, removeDigits, spliceDigits } from '../lib/privateBox';
import { speakingLevel } from '../lib/speech';
import { VoiceBars } from './VoiceBars';
import type { ChoreographyPhase, Language, ThemeMode } from '../types/form';

/** A BVN or NIN is eleven digits. */
const MASKED_LENGTH = GOV_ID_DIGITS;

interface FloatingControlsProps {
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
  const [detailsOpen, setDetailsOpen] = useState(false);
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
            : 'Your turn: just talk';
  // Hands-free: the mic button is the on/off switch, and says so.
  const handsFreeMic = listenOn !== undefined;
  const micLabel = micRefused ? 'Listening off: tap to try typing' : listenOn ? 'Listening on' : 'Listening off';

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

  return (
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

      {/* BOTTOM FLOATING STACK (no background panel, soft screen-colour fade behind) */}
      <footer className="floating-fade-bottom pointer-events-none fixed bottom-0 left-0 right-0 z-30 px-4 pb-5 pt-16 sm:px-6 sm:pb-6">
        <div className="relative mx-auto flex max-w-[540px] flex-col items-center gap-2">
          {/* Details ("i") popover menu — reveals "Read it to me", English/Pidgin, Theme, PDF upload, and exit */}
          {detailsOpen && (
            <div
              role="dialog"
              aria-label={privacyMode || onDevice ? 'Form options and Bank Privacy details' : 'Form options and where your voice goes'}
              className="pointer-events-auto mb-1 w-full max-w-[360px] rounded-2xl border p-3.5"
              style={{
                backgroundColor: 'var(--pill)',
                borderColor: 'var(--pill-line)',
                boxShadow: 'var(--pill-shadow)',
                color: 'var(--ui-text)',
              }}
            >
              <div className="mb-2.5 flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--pill-line)' }}>
                {/* "Bank Privacy Mode" only when the app really is in it. Otherwise, plainly, where the voice goes. */}
                <span
                  data-testid="privacy-note"
                  className={`flex items-center gap-1.5 text-[12px] font-semibold ${privacyMode && !onDevice ? 'uppercase tracking-[0.06em]' : 'leading-[1.3]'}`}
                  style={{ color: 'var(--ui-dim)' }}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#27a644]" />
                  {onDevice
                    ? language === 'pcm'
                      ? 'Bank Privacy Mode: your voice dey stay for this tablet'
                      : 'Bank Privacy Mode: your voice stays on this tablet'
                    : privacyMode
                    ? 'Bank Privacy Mode'
                    : deviceVoice
                    ? language === 'pcm'
                      ? 'Your voice dey stay for this device. If this device no fit understand am, dem go send am go OpenAI instead. Na only the words of your answer dem fit send make e understand am; dem no keep the talk.'
                      : "Your voice stays on this device. If this device can't understand it, it's sent to OpenAI instead. Only the words of your answer may be sent to be understood; the conversation is never kept."
                    : language === 'pcm'
                      ? 'Dem send your voice go OpenAI make e understand am. Dem keep only the form answers, dem no keep the talk.'
                      : 'Your voice is sent to OpenAI to be understood. Only the form’s answers are kept, never the conversation.'}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  aria-label="Close details menu"
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-xs font-medium"
                  style={{ color: 'var(--ui-dim)' }}
                >
                  Done
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onReadToMe();
                    setDetailsOpen(false);
                  }}
                  aria-label={isSpeaking ? 'Stop reading form aloud' : 'Read it to me'}
                  className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    {isSpeaking ? (
                      <VolumeX className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    ) : (
                      <Volume2 className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    )}
                    <span>{isSpeaking ? 'Stop reading' : 'Read it to me'}</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--ui-dim)' }}>
                    Private numbers: last 4 only
                  </span>
                </button>
                {voiceButton}
                </div>

                <button
                  type="button"
                  onClick={onToggleLanguage}
                  aria-label={`Switch language to ${language === 'en' ? 'Nigerian Pidgin' : 'English'}`}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    <Languages className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    <span>Language</span>
                  </span>
                  <span className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold" style={{ color: 'var(--ui-accent)' }}>
                    {language === 'en' ? 'English' : 'Pidgin'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    {theme === 'light' ? (
                      <Moon className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    ) : (
                      <Sun className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    )}
                    <span>Appearance</span>
                  </span>
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--ui-dim)' }}>
                    {theme === 'light' ? 'Light' : 'Dark'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload a PDF form"
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    <FileUp className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    <span>Upload PDF form</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--ui-dim)' }}>
                    pdf.js
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onResetForm();
                    setDetailsOpen(false);
                  }}
                  aria-label={isUploadedPdf ? 'Return to bank form' : 'Start over'}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    <RotateCcw className="h-4 w-4" style={{ color: 'var(--ui-dim)' }} />
                    <span>{isUploadedPdf ? 'Use Bank Form' : 'Reset form'}</span>
                  </span>
                </button>

                <a
                  href="/try"
                  aria-label={leaving ? 'Returning to kiosk welcome' : 'Exit to kiosk welcome'}
                  onClick={(event) => {
                    setLeaving(true);
                    if (onExit?.()) event.preventDefault();
                  }}
                  className="mt-1 flex min-h-[44px] w-full items-center justify-between rounded-xl border-t px-3 pt-1 text-[13px] font-medium transition-colors hover:bg-black/[0.04]"
                  style={{ borderColor: 'var(--pill-line)', color: 'var(--ui-dim)' }}
                >
                  <span aria-live="polite">{leaving ? 'Returning…' : 'Exit'}</span>
                  <ChevronRight className="h-4 w-4" />
                </a>
              </div>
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
              {/* 1. Listening line */}
              <div
                data-testid="listening-line"
                className="pointer-events-auto flex items-center gap-2 text-[13.5px] font-semibold tracking-[0.01em]"
                style={{ color: voiceError ? '#b42318' : isWriting ? 'var(--ui-accent)' : 'var(--ui-text)' }}
              >
                {handsFreeMic && listenOn && isListening && !sheSpeaks && !isWriting && !isUnderstanding ? (
                  <Mic data-testid="listening-mic" aria-hidden="true" className="h-[18px] w-[18px]" />
                ) : null}
                {/* Whoever's turn it is to talk: Assisa's own sound, or the customer's at the open microphone. */}
                <VoiceBars
                  loudness={sheSpeaks ? speakingLevel : isListening && !isWriting && !isUnderstanding ? hearingLevel : undefined}
                  color={isWriting || sheSpeaks ? 'var(--ui-accent-line)' : 'var(--ui-text)'}
                />
                <span className="max-w-[min(80vw,520px)] text-balance">{voiceError ?? listeningLabel}</span>
              </div>

              {/* No voice: one calm line, never an alarm */}
              {voiceNotice && (
                <p
                  data-testid="voice-notice"
                  className="pointer-events-auto m-0 max-w-[min(80vw,520px)] text-center text-[12.5px] leading-[1.3]"
                  style={{ color: 'var(--ui-dim)' }}
                >
                  {voiceNotice}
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
              {suggestion && !isWriting && !isUnderstanding && (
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
                  className="font-hand pointer-events-auto inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-1 rounded-full px-3 text-[27px] leading-[1.15] transition-opacity hover:opacity-80 active:opacity-65"
                  style={{ color: 'var(--ui-accent)', backgroundColor: 'transparent', border: 0, appearance: 'none' }}
                >
                  <span className="truncate">{suggestionLabel ?? suggestion}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 translate-y-[1px]" strokeWidth={2.2} />
                </button>
              )}

              {/* 3. Input pill (58px tall, fully rounded): Acid Lime mic (46px primary action), text box, details "i", send */}
              <form
                onSubmit={handleSubmit}
                className="form-input-pill pointer-events-auto flex h-[58px] w-full items-center gap-1.5 rounded-full border pl-[6px] pr-[6px]"
                style={{ backgroundColor: 'var(--pill)' }}
              >
                {/* Mic button (46px — ONE Acid Lime primary action per view, dark ink on top) */}
                <button
                  type="button"
                  onClick={onToggleMic}
                  disabled={isWriting || isUnderstanding}
                  aria-label={handsFreeMic ? micLabel : isListening ? 'Stop voice input' : 'Talk to Assisa'}
                  title={handsFreeMic ? micLabel : undefined}
                  aria-pressed={handsFreeMic ? listenOn : isListening}
                  data-testid="mic-button"
                  className="flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95"
                  style={
                    handsFreeMic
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
                  {handsFreeMic ? listenOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" /> : isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                {/* Visible compact text input */}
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
                  placeholder={
                    isWriting
                      ? language === 'pcm'
                        ? 'Assisa dey write…'
                        : 'Assisa is writing…'
                      : language === 'pcm'
                        ? 'Or type am here…'
                        : 'Or type here…'
                  }
                  className={`h-[44px] min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none${inputMasked ? ' masked-input' : ''}`}
                  style={{ color: 'var(--ui-text)', opacity: 1, WebkitTextFillColor: 'var(--ui-text)' }}
                />

                {inputMasked && (
                  <span data-testid="masked-count" role="status" aria-live="polite" className="sr-only">
                    {inputValue.length === 0 ? '' : `${inputValue.length} of ${MASKED_LENGTH} digits entered`}
                  </span>
                )}

                {/* Details "i" icon button (reveals "Read it to me" and options) */}
                <button
                  type="button"
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  aria-label="Form details and Read it to me"
                  aria-expanded={detailsOpen}
                  className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-black/[0.05]"
                  style={{ color: 'var(--ui-text)', backgroundColor: 'transparent', border: 0, appearance: 'none' }}
                >
                  <Info className="h-[19px] w-[19px]" />
                </button>

                {/* Send button (44px+ hit target — Void + Acid Lime on light, Paper + Void on dark, NO blue) */}
                <button
                  type="submit"
                  disabled={!inputValue.trim()}
                  aria-label="Send answer"
                  className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: inputValue.trim() ? 'var(--ui-send-bg)' : 'transparent',
                    color: inputValue.trim() ? 'var(--ui-send-fg)' : 'var(--ui-text)',
                    opacity: 1,
                    border: 0,
                    appearance: 'none',
                  }}
                >
                  <ArrowUp className="h-5 w-5" strokeWidth={2.4} />
                </button>
              </form>
            </>
          )}
        </div>
      </footer>
    </>
  );
}
