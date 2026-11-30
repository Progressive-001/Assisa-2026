import { Link } from 'react-router-dom';
import { ArrowUp, ChevronRight, FileUp, Languages, Moon, Sun } from 'lucide-react';
import { introLines, partOfDay } from '../data/intro';
import { Language, ThemeMode } from '../types/form';

interface IntroScreensProps {
  language: Language;
  theme: ThemeMode;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}

/** The Assisa badge: the same pill the form's caption carries. */
function AssisaPill() {
  return (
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
  );
}

function ScreenShell({ children }: { children: React.ReactNode }) {
  return (
    <main
      className="relative flex min-h-screen w-full flex-col items-center justify-center px-4 py-10 sm:px-6"
      style={{ backgroundColor: 'var(--desk)' }}
    >
      <div className="flex w-full max-w-[560px] flex-col items-center">{children}</div>
    </main>
  );
}

function TopBar({ language, theme, onToggleLanguage, onToggleTheme }: IntroScreensProps) {
  return (
    <div className="fixed right-4 top-4 z-20 flex items-center gap-1 sm:right-6 sm:top-6">
      <button
        type="button"
        onClick={onToggleLanguage}
        aria-label={`Switch language to ${language === 'en' ? 'Nigerian Pidgin' : 'English'}`}
        className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold"
        style={{
          backgroundColor: 'var(--pill)',
          borderColor: 'var(--pill-line)',
          color: 'var(--ui-text)',
          boxShadow: 'var(--pill-shadow)',
        }}
      >
        <Languages className="h-4 w-4" style={{ color: 'var(--ui-accent)' }} />
        <span>{language === 'en' ? 'English' : 'Pidgin'}</span>
      </button>
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border"
        style={{
          backgroundColor: 'var(--pill)',
          borderColor: 'var(--pill-line)',
          color: 'var(--ui-dim)',
          boxShadow: 'var(--pill-shadow)',
        }}
      >
        {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </button>
    </div>
  );
}

/**
 * The welcome, before any form: Assisa says good morning, says who she is, and offers Start.
 * The demo's promise (made-up details, nothing kept) and a way to the staff copy are on it.
 */
export function WelcomeScreen({
  language,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onStart,
}: IntroScreensProps & { onStart: () => void }) {
  const t = introLines(language);

  return (
    <ScreenShell>
      <TopBar
        language={language}
        theme={theme}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
      />

      <div className="flex flex-col items-center text-center">
        <div className="mb-6 flex h-[64px] w-[64px] items-center justify-center rounded-[16px]" style={{ backgroundColor: '#08090a' }}>
          <svg width="34" height="38" viewBox="0 0 20 22" fill="none" aria-hidden="true">
            <path
              d="M2.2 1.8L17.4 11.4L10.3 13.0L7.0 19.8L2.2 1.8Z"
              fill="#e4f222"
              stroke="#08090a"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="mb-3 flex items-center gap-2.5">
          <AssisaPill />
          <span className="text-[13.5px] font-medium" style={{ color: 'var(--ui-dim)' }}>
            {t.good(partOfDay())}
          </span>
        </div>

        <h1
          className="m-0 max-w-[440px] text-balance text-[30px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[38px]"
          style={{ color: 'var(--ui-text)' }}
        >
          {t.iAm}
        </h1>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span
            className="rounded-full px-3 py-1 text-[12.5px] font-semibold"
            style={{ backgroundColor: 'var(--ui-accent-tint)', color: 'var(--ui-accent)' }}
          >
            {t.promiseTalk}
          </span>
          <span
            className="rounded-full px-3 py-1 text-[12.5px] font-semibold"
            style={{ backgroundColor: 'var(--tag-bg)', color: 'var(--ui-dim)' }}
          >
            {t.promiseCleared}
          </span>
        </div>

        <Link
          to="/try/form"
          onClick={onStart}
          className="mt-8 flex h-[58px] min-w-[220px] cursor-pointer items-center justify-center gap-2 rounded-full px-8 text-[16px] font-semibold transition-transform active:scale-[0.98]"
          style={{ backgroundColor: '#e4f222', color: '#08090a', boxShadow: 'var(--pill-shadow)' }}
        >
          <span>{t.start}</span>
          <ChevronRight className="h-5 w-5" strokeWidth={2.4} />
        </Link>

        <p className="mt-6 max-w-[420px] text-[12.5px] leading-[1.5]" style={{ color: 'var(--ui-dim)' }}>
          {t.demoNotice}{' '}
          <Link to="/staff" className="font-semibold underline underline-offset-2" style={{ color: 'var(--ui-accent)' }}>
            Staff copy
          </Link>
        </p>
      </div>
    </ScreenShell>
  );
}

/**
 * "What did you come for?" — the kinds of form. The bank's account-opening form, an uploaded PDF,
 * and (once one has been read) that form again.
 */
export function FormChoiceScreen({
  language,
  theme,
  onToggleLanguage,
  onToggleTheme,
  uploadedName,
  onChooseBank,
  onChooseUploaded,
  onUpload,
  uploadError,
  isReading,
}: IntroScreensProps & {
  uploadedName: string | null;
  onChooseBank: () => void;
  onChooseUploaded: () => void;
  onUpload: (file: File) => void;
  uploadError: string | null;
  isReading: boolean;
}) {
  const t = introLines(language);

  const tileClass =
    'flex min-h-[72px] w-full cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition-colors hover:bg-black/[0.03] disabled:opacity-60';
  const tileStyle = {
    backgroundColor: 'var(--pill)',
    borderColor: 'var(--pill-line)',
    boxShadow: 'var(--pill-shadow)',
    color: 'var(--ui-text)',
  } as const;

  return (
    <ScreenShell>
      <TopBar
        language={language}
        theme={theme}
        onToggleLanguage={onToggleLanguage}
        onToggleTheme={onToggleTheme}
      />

      <div className="w-full">
        <div className="mb-1 flex items-center gap-2.5">
          <AssisaPill />
        </div>
        <h1 className="m-0 mt-3 text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[32px]" style={{ color: 'var(--ui-text)' }}>
          {t.formTitle}
        </h1>
        <p className="mt-2 text-[14.5px] leading-[1.45]" style={{ color: 'var(--ui-dim)' }}>
          {t.formSub}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onChooseBank}
            data-choice="bank"
            className={tileClass}
            style={tileStyle}
          >
            <span
              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] text-[15px] font-bold"
              style={{ backgroundColor: '#1F2937', color: '#ffffff' }}
            >
              M
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[15.5px] font-semibold">Personal Account Opening Form</b>
              <small className="block truncate text-[12.5px]" style={{ color: 'var(--ui-dim)' }}>
                Meridian Trust Bank PLC · FORM MTB-AO-01
              </small>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-dim)' }} />
          </button>

          {uploadedName && (
            <button
              type="button"
              onClick={onChooseUploaded}
              data-choice="uploaded"
              className={tileClass}
              style={tileStyle}
            >
              <span
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px]"
                style={{ backgroundColor: 'var(--ui-accent-tint)', color: 'var(--ui-accent)' }}
              >
                <ArrowUp className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[15.5px] font-semibold">{uploadedName}</b>
                <small className="block truncate text-[12.5px]" style={{ color: 'var(--ui-dim)' }}>
                  Your own form · UPLOADED PDF
                </small>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-dim)' }} />
            </button>
          )}

          <label className={tileClass} style={tileStyle} aria-disabled={isReading}>
            <span
              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px]"
              style={{ backgroundColor: 'var(--tag-bg)', color: 'var(--ui-accent)' }}
            >
              <FileUp className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[15.5px] font-semibold">{t.upload}</b>
              <small className="block truncate text-[12.5px]" style={{ color: 'var(--ui-dim)' }}>
                {isReading ? 'Reading your form…' : t.uploadSub}
              </small>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0" style={{ color: 'var(--ui-dim)' }} />
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label={t.upload}
              disabled={isReading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUpload(file);
                e.target.value = '';
              }}
            />
          </label>

          {uploadError && (
            <p className="m-0 text-[13px] font-medium" style={{ color: '#eb5757' }} role="alert">
              {uploadError}
            </p>
          )}
        </div>

        <p className="mt-6 text-[12.5px] leading-[1.5]" style={{ color: 'var(--ui-dim)' }}>
          {t.demoNotice}
        </p>
      </div>
    </ScreenShell>
  );
}
