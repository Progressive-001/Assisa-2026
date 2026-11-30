import { PAGE_HEIGHT, PAGE_WIDTH, PRINT, type PaperPage, type Printed } from '../../features/forms/paper'

// One sheet of the form, drawn.
//
// This is the agon-agent reference's BankFormPage, ported: the masthead with the bank's mark, its RC
// number and the form's own code; numbered section bars with the number in a clay block when that
// section is the one being asked about; small-print letter-spaced labels over ruled boxes; a row of
// letter cells for an account number and a date; tick squares beside their printed options; the KYC
// reminder and the NDPA notice; a hatched "for official use" note; a footer with the page's number;
// and paper grain by feTurbulence at 6%.
//
// It is deliberately dumb: it takes a page's measured layout and draws exactly that, nothing more. All
// the arithmetic lives in features/forms/paper.ts, which the camera reads too, so the printing and the
// boxes cannot drift apart.
//
// Sizes are the page's own units. The sheet is drawn at 595×842 and scaled by the stage, so every
// number here is a real point on a real A4 page.

type Props = { page: PaperPage; pages: number; bank: string; code: string; title: string; subtitle: string }

/** The shade behind the number in a section bar. */
const NUMBER_CELL = 26

export default function PaperPage({ page, pages, bank, code, title, subtitle }: Props) {
  const grain = `grain-${page.index}`
  const hatch = `hatch-${page.index}`

  const at = (r: { x: number; y: number; w: number; h: number }) => ({ left: r.x, top: r.y, width: r.w, height: r.h })

  /** A line of small print. */
  const small = (p: Printed, style: React.CSSProperties = {}) => (
    <div key={`${p.kind}-${p.rect.x}-${p.rect.y}-${p.text}`} style={{ position: 'absolute', ...at(p.rect), ...style }}>
      {p.text}
    </div>
  )

  const resting = page.printed.filter((p) => p.kind === 'resting')
  const tickLabels = page.printed.filter((p) => p.kind === 'tickLabel')
  const slashes = page.printed.filter((p) => p.kind === 'slash')
  const rule = page.printed.find((p) => p.kind === 'rule')
  const masthead = page.printed.find((p) => p.kind === 'masthead')
  const continued = page.printed.find((p) => p.kind === 'continued')
  const notice = page.printed.find((p) => p.kind === 'notice')
  const footer = page.printed.find((p) => p.kind === 'footer')

  return (
    <div className="pp-sheet" style={{ width: PAGE_WIDTH, height: PAGE_HEIGHT }} aria-hidden="true">
      {/* Paper grain: one filter, no image, no download. */}
      <svg className="pp-grain" aria-hidden="true">
        <filter id={grain}>
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${grain})`} />
      </svg>

      {rule && <div className="pp-edge" style={at(rule.rect)} />}

      {masthead && page.index === 0 && (
        <header className="pp-mast" style={at(masthead.rect)}>
          <div className="pp-mast-bank">
            <span className="pp-mark">{bank.trim().charAt(0).toUpperCase()}</span>
            <span>
              <b>{bank.toUpperCase()}</b>
              <small>RC 482910 · Licensed &amp; Regulated by the Central Bank of Nigeria</small>
            </span>
          </div>
          <div className="pp-mast-form">
            <span className="pp-code">FORM {code}</span>
            <b>{title.toUpperCase()}</b>
            <small>{subtitle} · Complete in blue or black ink</small>
          </div>
        </header>
      )}

      {continued && (
        <div className="pp-continued" style={at(continued.rect)}>
          <span>{bank.toUpperCase()} — {title.toUpperCase()} (CONT’D)</span>
          <span className="pp-cont-code">FORM {code} · PAGE {page.index + 1}</span>
        </div>
      )}

      {/* Section bars: the numbered rule the bank prints across the sheet. */}
      {page.sections.map((s) => (
        <div key={`bar-${s.number}`} className={`pp-bar${s.active ? ' is-active' : ''}`} style={at(s.rect)}>
          <span className="pp-bar-num">{String(s.number).padStart(2, '0')}</span>
          <span className="pp-bar-title">{s.title}</span>
        </div>
      ))}

      {/* Every printed label, in the form's own words. */}
      {resting.map((p) => (
        <div
          key={`resting-${p.rect.x}-${p.rect.y}-${p.text}`}
          className="pp-label"
          style={at(p.rect)}
        >
          {p.text}
        </div>
      ))}

      {/* The ruled boxes, drawn from the places an answer can go. */}
      {page.places.map((p, i) => {
        if (p.as === 'tick') return null
        if (p.as === 'cells') {
          const count = p.cells ?? 10
          return (
            <div key={`cells-${p.key}-${i}`} className="pp-cells" style={at(p.rect)}>
              {Array.from({ length: count }).map((_, n) => (
                <span key={n} className="pp-cell" />
              ))}
            </div>
          )
        }
        return <div key={`box-${p.key}-${i}`} className={`pp-box${p.as === 'tall' ? ' is-tall' : ''}`} style={at(p.rect)} />
      })}

      {/* Tick squares and their options. */}
      {page.places
        .filter((p) => p.as === 'tick')
        .map((p, i) => (
          <span key={`tick-${p.key}-${i}`} className="pp-tickbox" style={at(p.rect)} />
        ))}
      {tickLabels.map((p) => small(p, { fontSize: 10, color: PRINT.press, display: 'flex', alignItems: 'center' }))}
      {slashes.map((p) => small(p, { fontSize: 11, fontWeight: 600, color: PRINT.line, display: 'flex', alignItems: 'center', justifyContent: 'center' }))}

      {notice && (
        <div className="pp-notice" style={at(notice.rect)}>
          {notice.text === 'kyc' ? (
            <>
              <b>KYC notice</b> — Please ensure your name and date of birth match your Bank Verification Number and
              government-issued identification. A utility bill may be requested for a Tier 3 account.
            </>
          ) : (
            <>
              <b>Data protection &amp; declaration (NDPA 2023)</b> — {bank} processes this information to open and
              operate the account and to meet its anti-money-laundering duties. Assisa Bank Privacy Mode keeps the
              conversation out of storage and never speaks a BVN aloud. By signing, the customer confirms the details
              above are true and complete.
            </>
          )}
        </div>
      )}

      {footer && (
        <div className="pp-foot" style={at(footer.rect)}>
          <span>{bank.toUpperCase()} · {title.toUpperCase()} · SYNTHETIC FORM FOR THE ASSISA DEMO</span>
          <span>PAGE {page.index + 1} OF {pages} · FORM {code}</span>
        </div>
      )}

      {/* The bank's own block, hatched, on the last sheet. It is what makes the drawing read as a real
          form rather than a form-shaped picture: the space the bank keeps for itself. */}
      {page.index === pages - 1 && notice && (
        <div className="pp-bankuse" style={{ left: 28, top: notice.rect.y - 108, width: PAGE_WIDTH - 56, height: 98 }}>
          <svg aria-hidden="true" className="pp-hatch">
            <defs>
              <pattern id={hatch} width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="10" stroke={PRINT.faint} strokeWidth="1.2" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${hatch})`} />
          </svg>
          <div className="pp-bankuse-head">
            <span>For bank use only — do not write in this section</span>
            <span>Official use</span>
          </div>
          <div className="pp-bankuse-body">
            <span>Account number allocated</span>
            <span>Branch code</span>
            <span>Officer’s name &amp; signature</span>
          </div>
        </div>
      )}

      {/* The number cell of a bar is drawn by .pp-bar; this keeps the fraction constant. */}
      <style>{`.pp-bar-num{width:${NUMBER_CELL}px}`}</style>
    </div>
  )
}
