// The pages of the form, as the /try design draws them (Upload4, Upload5, TabletFill): a small thumbnail for each page with
// "Page 1" and "Now", "Next" or "Done" under (beside it, on a tablet). The page on screen is ringed in lime; a finished page
// has a tick. Tapping a page shows it. Only for a form with more than one page.
import type { CSSProperties } from 'react';
import { DESIGN_FONT } from './SettingsSheet';

const LIME = '#e4f222';
const LINES = [70, 100, 100, 55, 100, 80];

export interface PageStripProps {
  pageCount: number;
  /** The page on screen (0-based). */
  shown: number;
  /** The page she is writing on. Pages before it are done, pages after it are next. Past the last: all are done. */
  active: number;
  /** A page was tapped. */
  onShow: (page: number) => void;
  /** Lying above the page (a tablet) instead of in a column beside it. */
  tablet: boolean;
  /** Where the strip sits: its top edge, and (beside the page) its left edge, or (above it) the height it takes. */
  top: number;
  left?: number;
}

function Thumb({ tablet, current, done, dim }: { tablet: boolean; current: boolean; done: boolean; dim: boolean }) {
  const box: CSSProperties = tablet
    ? { width: 44, height: 56, padding: '8px 7px', gap: 4 }
    : { width: 56, height: 72, padding: '9px 8px', gap: 5 };
  return (
    <span
      aria-hidden="true"
      data-testid="page-thumb"
      style={{
        position: 'relative',
        boxSizing: 'border-box',
        borderRadius: 4,
        background: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        ...box,
        ...(current ? { outline: `2px solid ${LIME}`, outlineOffset: 3 } : {}),
      }}
    >
      <span style={{ display: 'flex', flexDirection: 'column', gap: box.gap, opacity: dim ? 0.7 : 1 }}>
        {LINES.map((w, i) => (
          <span key={i} style={{ height: 4, background: '#c9c9c2', width: `${w}%` }} />
        ))}
      </span>
      {done && (
        <span
          data-testid="page-done"
          style={{ position: 'absolute', right: -7, top: -7, width: 20, height: 20, borderRadius: 999, background: LIME, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#08090a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5 9-10" />
          </svg>
        </span>
      )}
    </span>
  );
}

export function PageStrip({ pageCount, shown, active, onShow, tablet, top, left }: PageStripProps) {
  if (pageCount < 2) return null;
  const items = Array.from({ length: pageCount }, (_, i) => {
    const current = i === shown;
    const done = i < active;
    const word = i === active ? 'Now' : done ? 'Done' : 'Next';
    const label = (
      <>
        <span style={{ fontSize: 13, lineHeight: '16px', fontWeight: 600, color: '#ffffff' }}>{`Page ${i + 1}`}</span>
        <span style={{ fontSize: 12, lineHeight: '15px', color: '#a3a8b0' }}>{word}</span>
      </>
    );
    const body = tablet ? (
      <>
        <Thumb tablet current={current} done={done} dim={!current} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>{label}</span>
      </>
    ) : (
      <>
        <Thumb tablet={false} current={current} done={done} dim={!current} />
        {label}
      </>
    );
    const item: CSSProperties = tablet
      ? { display: 'flex', alignItems: 'center', gap: 12, padding: 5, border: 0, background: 'transparent', color: '#ffffff', textAlign: 'left', font: 'inherit' }
      : { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, minWidth: 64, paddingTop: 5, border: 0, background: 'transparent', color: '#ffffff', textDecoration: 'none', font: 'inherit' };
    return current ? (
      <div key={i} aria-current="step" data-page-tab={i + 1} style={item}>
        {body}
      </div>
    ) : (
      <button key={i} type="button" data-page-tab={i + 1} aria-label={`Show page ${i + 1}`} onClick={() => onShow(i)} style={{ ...item, cursor: 'pointer', appearance: 'none' }}>
        {body}
      </button>
    );
  });

  return (
    <nav
      aria-label="Pages of your form"
      data-testid="page-strip"
      data-strip={tablet ? 'tablet' : 'side'}
      className={tablet ? 'fixed left-0 right-0 z-[29]' : 'fixed z-[20]'}
      style={
        tablet
          ? { top, height: 86, boxSizing: 'border-box', paddingBottom: 20, display: 'flex', justifyContent: 'center', gap: 28, background: 'radial-gradient(ellipse 50% 70px at 50% 100%, rgba(228, 242, 34, 0.1), transparent), #08090a', fontFamily: DESIGN_FONT }
          : { top, left, display: 'flex', flexDirection: 'column', gap: 18, fontFamily: DESIGN_FONT }
      }
    >
      {items}
    </nav>
  );
}
