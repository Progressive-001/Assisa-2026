// What a phone adds to the /try form screen (the design boards PhoneFill and PhoneZoom): a row with the pages and the three zoom
// buttons above the page, the small note under the whole page, and the small map in the corner once the page is zoomed.
// Every size and colour is the board's own.
import type { CSSProperties, ReactNode } from 'react';
import type { Language } from '../types/form';
import { pinchNote } from '../lib/phoneNote';
import { HandGlyph } from './designIcons';
import { DESIGN_FONT } from './SettingsSheet';

const LIME = '#e4f222';

export interface PhoneControlsProps {
  language: Language;
  pageCount: number;
  /** The page on screen (0-based). */
  shown: number;
  onShowPage: (page: number) => void;
  /** The whole page is on screen (zoomed out all the way). */
  whole: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onWhole: () => void;
  /** The row's top edge, its left edge and its width: the page's own top, less the row and its gap. */
  top: number;
  left: number;
  width: number;
  /** The top edge of the note under the whole page. */
  noteTop: number;
  /** The note is shown while the whole page is on screen, unless something else is using its place above the answer bar. */
  showNote?: boolean;
  /** The map in the corner (shown while zoomed): its size, and the part of the page on screen as a box inside it. */
  map: { w: number; h: number; box: { x: number; y: number; w: number; h: number } } | null;
}

const ROUND: CSSProperties = {
  flex: 'none',
  width: 44,
  height: 44,
  borderRadius: 999,
  border: '1px solid #62666d',
  background: 'transparent',
  color: '#ffffff',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  appearance: 'none',
  padding: 0,
};

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export function PhoneControls({ language, pageCount, shown, onShowPage, whole, onZoomIn, onZoomOut, onWhole, top, left, width, noteTop, showNote = true, map }: PhoneControlsProps) {
  return (
    <>
      <div
        data-testid="phone-controls"
        className="fixed z-[29]"
        style={{ top, left, width, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontFamily: DESIGN_FONT }}
      >
        {pageCount > 1 ? (
          <nav aria-label="Pages of your form" data-testid="phone-pages" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {Array.from({ length: pageCount }, (_, i) =>
              i === shown ? (
                <span
                  key={i}
                  aria-current="step"
                  data-page-tab={i + 1}
                  style={{ minHeight: 36, padding: '0 14px', borderRadius: 999, background: '#ffffff', color: '#08090a', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center' }}
                >
                  {`Page ${i + 1}`}
                </span>
              ) : (
                <button
                  key={i}
                  type="button"
                  data-page-tab={i + 1}
                  aria-label={`Show page ${i + 1}`}
                  onClick={() => onShowPage(i)}
                  style={{ minHeight: 44, padding: '0 12px', borderRadius: 999, border: '1px solid #62666d', background: 'transparent', color: '#ffffff', fontSize: 13, fontWeight: 500, cursor: 'pointer', appearance: 'none', fontFamily: 'inherit' }}
                >
                  {`Page ${i + 1}`}
                </button>
              )
            )}
          </nav>
        ) : (
          <span />
        )}
        <div role="group" aria-label="Zoom" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" aria-label="Zoom out" title="Zoom out" onClick={onZoomOut} style={ROUND}>
            <Glyph>
              <path d="M6 12h12" />
            </Glyph>
          </button>
          <button type="button" aria-label="Zoom in" title="Zoom in" onClick={onZoomIn} style={ROUND}>
            <Glyph>
              <path d="M6 12h12" />
              <path d="M12 6v12" />
            </Glyph>
          </button>
          <button
            type="button"
            aria-label="Show the whole page"
            title="Show the whole page"
            aria-pressed={whole}
            onClick={onWhole}
            style={{ ...ROUND, border: whole ? 0 : ROUND.border, background: whole ? LIME : 'transparent', color: whole ? '#08090a' : '#ffffff' }}
          >
            <Glyph>
              <path d="M4 9V4h5" />
              <path d="M20 9V4h-5" />
              <path d="M4 15v5h5" />
              <path d="M20 15v5h-5" />
            </Glyph>
          </button>
        </div>
      </div>

      {whole && showNote && (
        <div className="pointer-events-none fixed left-0 right-0 z-[28]" style={{ top: noteTop, display: 'flex', justifyContent: 'center', fontFamily: DESIGN_FONT }}>
          <p
            data-testid="pinch-note"
            style={{ margin: 0, minHeight: 30, boxSizing: 'border-box', padding: '5px 14px', borderRadius: 999, background: '#161718', border: '1px solid #383b3f', color: '#d0d6e0', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <HandGlyph />
            {pinchNote(language)}
          </p>
        </div>
      )}

      {map && !whole && (
        <div
          aria-hidden="true"
          data-testid="phone-map"
          className="pointer-events-none fixed z-[28]"
          // 96px up from the foot, as the design. When a note or a suggested answer is above the bar
          // (showNote is false), the map sits above those too: it never lies under words.
          style={{ left: left + 10, bottom: showNote ? 96 : 190, transition: 'bottom 200ms ease', width: map.w, height: map.h, background: '#ffffff', border: '1px solid #08090a', boxShadow: '0 4px 14px rgba(8, 9, 10, 0.35)' }}
        >
          <span
            data-testid="phone-map-box"
            style={{ position: 'absolute', left: map.box.x, top: map.box.y, width: map.box.w, height: map.box.h, boxSizing: 'border-box', border: '2px solid #08090a', background: 'rgba(228, 242, 34, 0.75)' }}
          />
        </div>
      )}
    </>
  );
}
