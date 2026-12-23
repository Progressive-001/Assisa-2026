// The settings sheet of the /try design: rises from the answer bar, as wide as the bar. Every size and colour is the
// design's own (the board "While filling: the settings sheet"); the sheet is dark whichever way the form is shown.
import type { CSSProperties, ReactNode } from 'react';
import type { Language, ThemeMode } from '../types/form';
import { ChevronGlyph, CloseGlyph, DocumentGlyph, LanguageGlyph, SpeakerGlyph, SunGlyph, UploadGlyph, ShieldGlyph } from './designIcons';

export const DESIGN_FONT = 'var(--font-sans, "Inter Variable", Inter, system-ui, sans-serif)';

const LIME = '#e4f222';
const ROW: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 14,
  minHeight: 54,
  boxSizing: 'border-box',
  padding: '4px 12px',
  borderRadius: 12,
  color: '#ffffff',
  width: '100%',
  border: 0,
  background: 'transparent',
  textAlign: 'left',
  textDecoration: 'none',
  fontFamily: 'inherit',
  appearance: 'none',
};
const LABEL: CSSProperties = { flex: 1, minWidth: 0, fontSize: 16, fontWeight: 500, color: '#ffffff' };
const DIVIDER = <div aria-hidden="true" style={{ height: 1, background: '#23252a', margin: '6px 12px' }} />;

function Row({ children, onClick, label }: { children: ReactNode; onClick?: () => void; label?: string }) {
  if (!onClick) return <div style={ROW}>{children}</div>;
  return (
    <button type="button" onClick={onClick} aria-label={label} style={{ ...ROW, cursor: 'pointer' }}>
      {children}
    </button>
  );
}

export interface SettingsSheetProps {
  language: Language;
  theme: ThemeMode;
  /** "Read it to me": her voice is on. The one control for muting her. */
  voiceOn: boolean;
  onToggleVoice: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onUpload: () => void;
  onUseBankForm: () => void;
  onClose: () => void;
  /** The one privacy line. */
  privacyNote: string;
  /** A phone: the sheet is 4px wider each side than the answer bar (the PhoneMenu board: 12px from the screen's edges). */
  wide?: boolean;
}

export function SettingsSheet({ language, theme, voiceOn, onToggleVoice, onToggleLanguage, onToggleTheme, onUpload, onUseBankForm, onClose, privacyNote, wide = false }: SettingsSheetProps) {
  return (
    <div
      role="dialog"
      aria-label="Form settings"
      data-testid="settings-sheet"
      className="settings-sheet pointer-events-auto"
      style={{
        width: wide ? 'calc(100% + 8px)' : '100%',
        maxWidth: wide ? 468 : 460,
        boxSizing: 'border-box',
        padding: 10,
        borderRadius: 22,
        background: '#0f1011',
        border: '1px solid #383b3f',
        boxShadow: '0 24px 80px rgba(8, 9, 10, 0.6)',
        display: 'flex',
        flexDirection: 'column',
        color: '#ffffff',
        fontFamily: DESIGN_FONT,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 4px 6px 12px' }}>
        <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: '0.12em', color: '#a3a8b0' }}>SETTINGS</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          style={{ width: 44, height: 44, borderRadius: 999, background: '#23252a', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, cursor: 'pointer', appearance: 'none' }}
        >
          <CloseGlyph />
        </button>
      </div>

      <div style={ROW}>
        <SpeakerGlyph color={LIME} />
        <span style={LABEL}>Read it to me</span>
        <button
          type="button"
          role="switch"
          aria-checked={voiceOn}
          aria-label="Read it to me"
          data-testid="voice-toggle"
          onClick={onToggleVoice}
          style={{ flex: 'none', position: 'relative', width: 52, height: 32, borderRadius: 999, border: 0, background: voiceOn ? LIME : '#23252a', cursor: 'pointer', appearance: 'none' }}
        >
          <span
            aria-hidden="true"
            style={{ position: 'absolute', top: 4, width: 24, height: 24, borderRadius: 999, background: voiceOn ? '#08090a' : '#8a8f98', ...(voiceOn ? { right: 4 } : { left: 4 }) }}
          />
        </button>
      </div>

      <Row onClick={onToggleLanguage} label={`Switch language to ${language === 'en' ? 'Nigerian Pidgin' : 'English'}`}>
        <LanguageGlyph color={LIME} />
        <span style={LABEL}>Language</span>
        <span style={{ flex: 'none', fontSize: 15, color: '#d0d6e0' }}>{language === 'en' ? 'English' : 'Pidgin'}</span>
        <ChevronGlyph color="#a3a8b0" />
      </Row>

      <div style={ROW}>
        <SunGlyph color={LIME} />
        <span style={LABEL}>Appearance</span>
        <span role="group" aria-label="Appearance" style={{ flex: 'none', display: 'flex', padding: 3, borderRadius: 999, background: '#08090a', border: '1px solid #23252a' }}>
          {(['dark', 'light'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={theme === mode}
              onClick={() => {
                if (theme !== mode) onToggleTheme();
              }}
              style={{
                minHeight: 38,
                padding: '0 14px',
                borderRadius: 999,
                border: 0,
                background: theme === mode ? '#ffffff' : 'transparent',
                color: theme === mode ? '#08090a' : '#d0d6e0',
                fontSize: 14,
                fontWeight: theme === mode ? 600 : 500,
                cursor: 'pointer',
                appearance: 'none',
                fontFamily: 'inherit',
              }}
            >
              {mode === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </span>
      </div>

      {DIVIDER}

      <Row onClick={onUpload} label="Upload your own form">
        <UploadGlyph color={LIME} />
        <span style={LABEL}>Upload your own form</span>
        <ChevronGlyph color="#a3a8b0" />
      </Row>

      <Row onClick={onUseBankForm} label="Use the bank’s form">
        <DocumentGlyph color={LIME} />
        <span style={LABEL}>Use the bank’s form</span>
        <ChevronGlyph color="#a3a8b0" />
      </Row>

      {DIVIDER}

      <p data-testid="privacy-note" style={{ margin: 0, padding: '8px 12px 10px', display: 'flex', gap: 12, fontSize: 13, lineHeight: 1.5, color: '#a3a8b0' }}>
        <ShieldGlyph color="#a3a8b0" />
        {privacyNote}
      </p>
    </div>
  );
}
