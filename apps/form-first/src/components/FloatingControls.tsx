import { FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUp,
  Check,
  ChevronRight,
  FileDown,
  FileUp,
  Info,
  Languages,
  LayoutList,
  Mic,
  MicOff,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChoreographyPhase, Language, ThemeMode } from '../types/form';

interface FloatingControlsProps {
  phase: ChoreographyPhase;
  progressPercent: number;
  caption: string;
  suggestion: string | null;
  language: Language;
  theme: ThemeMode;
  isListening: boolean;
  isSpeaking: boolean;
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
  /** Back to "what did you come for", and then a different made-up situation. */
  onChangeForm: () => void;
}

function VoiceBars({ active, color }: { active: boolean; color: string }) {
  const heights = [8, 14, 18, 12, 7];
  const delays = ['0ms', '140ms', '280ms', '190ms', '90ms'];
  return (
    <span aria-hidden="true" className="inline-flex h-[18px] items-center gap-[2.5px]">
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[2.5px] rounded-full ${active ? 'voice-bar' : ''}`}
          style={{
            height: h,
            backgroundColor: color,
            animationDelay: delays[i],
            opacity: active ? 1 : 0.7,
          }}
        />
      ))}
    </span>
  );
}

/**
 * Floating controls — NO opaque background panel, only soft desk-colour fades.
 *
 * Top:
 * - 3px Signal Teal progress hairline along the very top edge
 * - ONE caption line (aria-live="polite"): small "Assisa" Acid Lime pill tag + current prompt. No history.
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
  language,
  theme,
  isListening,
  isSpeaking,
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
  onChangeForm,
}: FloatingControlsProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isWriting = phase === 'performing';
  const isReadback = phase === 'readback';
  const isChoosing = phase === 'choosing_correction';
  const isConfirmed = phase === 'confirmed';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isWriting) return;
    onSubmitInput(inputValue);
  };

  const listeningLabel = isWriting
    ? language === 'pcm'
      ? 'Assisa dey write'
      : 'Assisa is writing'
    : isListening
      ? language === 'pcm'
        ? 'I dey listen… talk now'
        : 'Listening… speak now'
      : language === 'pcm'
        ? 'Your turn: just talk'
        : 'Your turn: just talk';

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
              Assisa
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
          {/* Details ("i") popover menu — reveals "Read it to me", English/Pidgin, Theme, PDF upload, Staff view */}
          {detailsOpen && (
            <div
              role="dialog"
              aria-label="Form options and Bank Privacy details"
              className="pointer-events-auto mb-1 w-full max-w-[360px] rounded-2xl border p-3.5"
              style={{
                backgroundColor: 'var(--pill)',
                borderColor: 'var(--pill-line)',
                boxShadow: 'var(--pill-shadow)',
                color: 'var(--ui-text)',
              }}
            >
              <div className="mb-2.5 flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--pill-line)' }}>
                <span className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.06em]" style={{ color: 'var(--ui-dim)' }}>
                  <ShieldCheck className="h-4 w-4 text-[#27a644]" />
                  Bank Privacy Mode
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
                <button
                  type="button"
                  onClick={() => {
                    onReadToMe();
                    setDetailsOpen(false);
                  }}
                  aria-label={isSpeaking ? 'Stop reading form aloud' : 'Read it to me'}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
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
                    Skips BVN
                  </span>
                </button>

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

                <button
                  type="button"
                  onClick={() => {
                    onChangeForm();
                    setDetailsOpen(false);
                  }}
                  aria-label="Choose a different form or situation"
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-3 text-left text-[14px] font-medium transition-colors hover:bg-black/[0.04]"
                >
                  <span className="flex items-center gap-2.5">
                    <LayoutList className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    <span>Choose a different form</span>
                  </span>
                  <ChevronRight className="h-4 w-4" style={{ color: 'var(--ui-dim)' }} />
                </button>

                <a
                  href="/assisa-source-code.txt"
                  download="assisa-source-code.txt"
                  aria-label="Download full source code as text file"
                  className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 text-left text-[13.5px] font-medium transition-colors hover:bg-black/[0.04]"
                  style={{ color: 'var(--ui-text)' }}
                >
                  <span className="flex items-center gap-2.5">
                    <FileDown className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
                    <span>Download source code</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--ui-dim)' }}>
                    .txt
                  </span>
                </a>

                <Link
                  to="/staff"
                  className="mt-1 flex min-h-[44px] w-full items-center justify-between rounded-xl border-t px-3 pt-1 text-[13px] font-medium transition-colors hover:bg-black/[0.04]"
                  style={{ borderColor: 'var(--pill-line)', color: 'var(--ui-dim)' }}
                >
                  <span>Staff Console (zero chat stored)</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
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
                  style={{ color: 'var(--ui-accent)' }}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{isSpeaking ? 'Stop reading' : 'Read it to me'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMic}
                  aria-label={isListening ? 'Stop listening' : 'Say Yes or Change'}
                  className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-medium"
                  style={{ color: isListening ? '#eb5757' : 'var(--ui-dim)' }}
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
                    borderColor: 'var(--pill-line)',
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
                  borderColor: 'var(--pill-line)',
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
              <Link
                to="/staff"
                className="flex h-[54px] items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold"
                style={{
                  backgroundColor: '#e4f222',
                  color: '#08090a',
                  boxShadow: 'var(--pill-shadow)',
                }}
              >
                <ShieldCheck className="h-5 w-5" />
                <span>View Staff Copy</span>
              </Link>
              <button
                type="button"
                onClick={onResetForm}
                aria-label="Fill another form"
                className="flex h-[54px] cursor-pointer items-center justify-center gap-2 rounded-full border px-6 text-[15px] font-semibold"
                style={{
                  backgroundColor: 'var(--pill)',
                  borderColor: 'var(--pill-line)',
                  color: 'var(--ui-text)',
                  boxShadow: 'var(--pill-shadow)',
                }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>New Form</span>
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
                style={{ color: isWriting ? 'var(--ui-accent)' : 'var(--ui-text)' }}
              >
                <VoiceBars
                  active={isWriting || isListening}
                  color={isWriting ? 'var(--ui-accent-line)' : 'var(--ui-text)'}
                />
                <span>{listeningLabel}</span>
              </div>

              {/* 2. Suggested answer as ONE tappable line in Caveat 27px with a chevron (Assisa accent ink, NO blue) */}
              {suggestion && !isWriting && (
                <button
                  type="button"
                  data-testid="suggested-answer"
                  onClick={() => onTapSuggestion(suggestion)}
                  aria-label={`Use suggested answer: ${suggestion}`}
                  className="font-hand pointer-events-auto inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-1 rounded-full px-3 text-[27px] leading-[1.15] transition-opacity hover:opacity-80 active:opacity-65"
                  style={{ color: 'var(--ui-accent)' }}
                >
                  <span className="truncate">{suggestion}</span>
                  <ChevronRight className="h-5 w-5 shrink-0 translate-y-[1px]" strokeWidth={2.2} />
                </button>
              )}

              {/* 3. Input pill (58px tall, fully rounded): Acid Lime mic (46px primary action), text box, details "i", send */}
              <form
                onSubmit={handleSubmit}
                className="pointer-events-auto flex h-[58px] w-full items-center gap-1.5 rounded-full border pl-[6px] pr-[6px]"
                style={{
                  backgroundColor: 'var(--pill)',
                  borderColor: 'var(--pill-line)',
                  boxShadow: 'var(--pill-shadow)',
                }}
              >
                {/* Mic button (46px — ONE Acid Lime primary action per view, dark ink on top) */}
                <button
                  type="button"
                  onClick={onToggleMic}
                  disabled={isWriting}
                  aria-label={isListening ? 'Stop voice input' : 'Talk to Assisa'}
                  aria-pressed={isListening}
                  className="flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-50"
                  style={{
                    backgroundColor: isListening ? '#eb5757' : '#e4f222',
                    color: isListening ? '#ffffff' : '#08090a',
                  }}
                >
                  {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                {/* Visible compact text input */}
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => onInputChange(e.target.value)}
                  disabled={isWriting}
                  aria-label="Type your answer"
                  placeholder={
                    isWriting
                      ? language === 'pcm'
                        ? 'Assisa dey write…'
                        : 'Assisa is writing…'
                      : language === 'pcm'
                        ? 'Or type am here…'
                        : 'Or type here…'
                  }
                  className="h-[44px] min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:opacity-65"
                  style={{ color: 'var(--ui-text)' }}
                />

                {/* Details "i" icon button (reveals "Read it to me" and options) */}
                <button
                  type="button"
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  aria-label="Form details and Read it to me"
                  aria-expanded={detailsOpen}
                  className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-black/[0.05]"
                  style={{ color: 'var(--ui-dim)' }}
                >
                  <Info className="h-[19px] w-[19px]" />
                </button>

                {/* Send button (44px+ hit target — Void + Acid Lime on light, Paper + Void on dark, NO blue) */}
                <button
                  type="submit"
                  disabled={isWriting || !inputValue.trim()}
                  aria-label="Send answer"
                  className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity disabled:cursor-not-allowed disabled:opacity-35"
                  style={{
                    backgroundColor: inputValue.trim() ? 'var(--ui-send-bg)' : 'transparent',
                    color: inputValue.trim() ? 'var(--ui-send-fg)' : 'var(--ui-dim)',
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
