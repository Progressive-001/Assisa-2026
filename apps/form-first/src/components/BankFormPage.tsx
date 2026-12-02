import { A4_HEIGHT, A4_WIDTH } from '../data/bankForm';
import type { FormField } from '../types/form';

interface BankFormPageProps {
  pageIndex: number;
  fields: FormField[];
  activeSection: number | null;
}

function SectionBar({
  number,
  title,
  y,
  active,
}: {
  number: number;
  title: string;
  y: number;
  active: boolean;
}) {
  return (
    <div
      className="absolute left-[28px] right-[28px] flex h-[22px] items-center overflow-hidden rounded-[2px]"
      style={{ top: y, backgroundColor: '#1F2937' }}
      data-section-bar={number}
      data-section-active={active ? 'true' : 'false'}
    >
      <span
        className="font-form-condensed flex h-full w-[26px] shrink-0 items-center justify-center text-[11px] font-bold tracking-[0.04em] transition-colors duration-300"
        style={{
          backgroundColor: active ? '#e4f222' : '#334155',
          color: active ? '#08090a' : '#FFFFFF',
        }}
      >
        {String(number).padStart(2, '0')}
      </span>
      <span className="font-form-condensed px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-white">
        {title}
      </span>
    </div>
  );
}

function FieldLabel({ x, y, text, sub }: { x: number; y: number; text: string; sub?: string }) {
  return (
    <div
      className="font-form-condensed pointer-events-none absolute flex items-baseline gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.04em]"
      style={{ left: x, top: y, color: '#1F2937' }}
    >
      <span>{text}</span>
      {sub && (
        <span className="font-normal normal-case tracking-normal text-[8.5px]" style={{ color: '#5B6472' }}>
          {sub}
        </span>
      )}
    </div>
  );
}

/**
 * Renders an authentic drawn A4 paper bank form (595 x 842 units)
 * with IBM Plex Sans & IBM Plex Sans Condensed, numbered section bars,
 * character cells, tick boxes, small-print labels, NDPA data-protection notice,
 * hatched "FOR BANK USE ONLY" block, and a faint SVG feTurbulence paper grain.
 */
export function BankFormPage({ pageIndex, fields, activeSection }: BankFormPageProps) {
  const pageFields = fields.filter((f) => f.page === pageIndex);
  const grainId = `paper-grain-${pageIndex}`;
  const hatchId = `bank-use-hatch-${pageIndex}`;

  return (
    <div
      className="font-form relative select-none overflow-hidden"
      style={{
        width: A4_WIDTH,
        height: A4_HEIGHT,
        backgroundColor: 'var(--paper)',
        color: '#1F2937',
        boxShadow: 'var(--paper-shadow)',
        borderRadius: '2px',
      }}
    >
      {/* Subtle paper grain only: inline SVG feTurbulence at ~0.06 opacity, multiply */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ opacity: 0.06, mixBlendMode: 'multiply' }}
      >
        <filter id={grainId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>

      {/* Outer fine print margin rule */}
      <div
        className="pointer-events-none absolute inset-[16px] border"
        style={{ borderColor: 'rgba(139, 149, 163, 0.36)' }}
      />

      {pageIndex === 0 ? (
        <>
          {/* Bank Masthead */}
          <div className="absolute left-[28px] right-[28px] top-[24px] flex items-start justify-between border-b-[1.5px] border-[#1F2937] pb-[10px]">
            <div>
              <div className="flex items-center gap-2">
                <div
                  className="flex h-[24px] w-[24px] items-center justify-center rounded-[2px] text-[12px] font-bold text-white"
                  style={{ backgroundColor: '#1F2937' }}
                >
                  M
                </div>
                <div>
                  <div className="text-[13.5px] font-bold tracking-[0.06em] text-[#1F2937]">
                    MERIDIAN TRUST BANK PLC
                  </div>
                  <div className="font-form-condensed text-[8.5px] tracking-[0.03em] text-[#5B6472]">
                    RC 482910 · Licensed &amp; Regulated by the Central Bank of Nigeria
                  </div>
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-form-condensed inline-block bg-[#1F2937] px-2 py-[2px] text-[9px] font-bold tracking-[0.08em] text-white">
                FORM MTB-AO-01
              </div>
              <div className="mt-1 text-[11px] font-bold tracking-[0.04em] text-[#1F2937]">
                PERSONAL ACCOUNT OPENING FORM
              </div>
              <div className="font-form-condensed text-[8px] text-[#5B6472]">
                Complete in blue/black ink or with Assisa guided entry
              </div>
            </div>
          </div>

          {/* Section 1: Account Type */}
          <SectionBar number={1} title="Account Type (Tick One)" y={94} active={activeSection === 1} />

          {/* Section 2: Personal Details */}
          <SectionBar number={2} title="Personal Details & Verification" y={166} active={activeSection === 2} />
          <FieldLabel x={34} y={191} text="Title" sub="(Tick one)" />
          <FieldLabel x={34} y={230} text="Surname / Family Name" />
          <FieldLabel x={304} y={230} text="First Name" />
          <FieldLabel x={34} y={284} text="Other / Middle Names" />
          <FieldLabel x={304} y={284} text="Date of Birth" sub="(DD / MM / YYYY)" />
          <FieldLabel
            x={34}
            y={342}
            text="Bank Verification Number (BVN)"
            sub="· 11 digits · Private (never spoken aloud)"
          />
          <FieldLabel x={34} y={399} text="Means of Identification" sub="(Tick one)" />
          <FieldLabel x={34} y={438} text="Identification Document Number" />

          {/* Section 3: Contact & Residential Address */}
          <SectionBar number={3} title="Contact & Residential Address" y={498} active={activeSection === 3} />
          <FieldLabel x={34} y={526} text="Mobile Phone Number" sub="(11 digits)" />
          <FieldLabel x={346} y={526} text="Email Address" />
          <FieldLabel x={34} y={584} text="Residential Street Address" sub="(No P.O. Box)" />
          <FieldLabel x={34} y={674} text="City / Local Government Area" />
          <FieldLabel x={304} y={674} text="State of Residence" />

          {/* Small print KYC reminder box at bottom of Page 1 */}
          <div
            className="font-form-condensed absolute left-[34px] right-[34px] top-[738px] rounded-[2px] border px-3 py-2 text-[8.5px] leading-[1.45]"
            style={{ borderColor: '#CBD5E1', color: '#5B6472', backgroundColor: 'rgba(255,255,255,0.55)' }}
          >
            <strong className="font-semibold uppercase tracking-[0.04em] text-[#1F2937]">
              KYC Notice:{' '}
            </strong>
            Please ensure your name and date of birth match your Bank Verification Number (BVN) and
            government-issued identification card. Utility bill verification may be requested for
            Tier 3 accounts.
          </div>

          {/* Page 1 Footer */}
          <div
            className="font-form-condensed absolute bottom-[22px] left-[28px] right-[28px] flex items-center justify-between border-t pt-1.5 text-[8.5px]"
            style={{ borderColor: '#CBD5E1', color: '#5B6472' }}
          >
            <span>MERIDIAN TRUST BANK PLC · PERSONAL ACCOUNT OPENING FORM</span>
            <span>PAGE 1 OF 2 · FORM MTB-AO-01</span>
          </div>
        </>
      ) : (
        <>
          {/* Page 2 Continuation Header */}
          <div className="absolute left-[28px] right-[28px] top-[23px] flex items-center justify-between gap-2 border-b border-[#1F2937] pb-[6px]">
            <span className="whitespace-nowrap text-[9.5px] font-bold tracking-[0.05em] text-[#1F2937]">
              MERIDIAN TRUST BANK PLC — PERSONAL ACCOUNT OPENING FORM (CONT&apos;D)
            </span>
            <span className="font-form-condensed shrink-0 whitespace-nowrap text-[8.5px] font-semibold tracking-[0.05em] text-[#5B6472]">
              FORM MTB-AO-01 · PAGE 2
            </span>
          </div>

          {/* Section 4: Employment & Income */}
          <SectionBar number={4} title="Employment, Income & Opening Deposit" y={54} active={activeSection === 4} />
          <FieldLabel x={34} y={88} text="Occupation / Employer Name" />
          <FieldLabel x={358} y={88} text="Opening Deposit Amount" sub="(Right-aligned, ₦)" />
          <FieldLabel x={34} y={149} text="Estimated Monthly Income Band" sub="(Tick one)" />

          {/* Section 5: Services */}
          <SectionBar number={5} title="Account Services & Electronic Channels (Tick All Required)" y={214} active={activeSection === 5} />

          {/* Section 6: Declaration & Customer Signature */}
          <SectionBar number={6} title="Data Protection Notice, Declaration & Signature" y={332} active={activeSection === 6} />

          {/* Data Protection Notice */}
          <div
            className="font-form-condensed absolute left-[34px] right-[34px] top-[364px] rounded-[2px] border px-3 py-2.5 text-[8.6px] leading-[1.45]"
            style={{ borderColor: '#8B95A3', backgroundColor: '#FFFFFF', color: '#374151' }}
          >
            <div className="mb-1 text-[9px] font-bold uppercase tracking-[0.06em] text-[#1F2937]">
              Data Protection &amp; Customer Declaration (NDPA 2023)
            </div>
            <p className="m-0">
              Meridian Trust Bank PLC processes your personal information strictly to open and
              operate your account, verify your identity against CBN / NIBSS registries, and meet
              statutory anti-money-laundering obligations. Your voice is sent to OpenAI to be
              understood. Only the form&apos;s answers are kept, never the conversation. By signing below, I
              confirm that all details entered on this form are true, accurate, and complete.
            </p>
          </div>

          <FieldLabel x={34} y={458} text="Customer Signature" />
          <FieldLabel x={336} y={480} text="Date Signed" sub="(DD / MM / YYYY)" />

          {/* Hatched "FOR BANK USE ONLY" block */}
          <div
            className="absolute left-[28px] right-[28px] top-[562px] h-[236px] overflow-hidden rounded-[2px] border-[1.5px]"
            style={{ borderColor: '#1F2937', backgroundColor: '#F6F5F0' }}
          >
            {/* Diagonal hatching SVG overlay */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
              style={{ opacity: 0.22 }}
            >
              <defs>
                <pattern
                  id={hatchId}
                  width="10"
                  height="10"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line x1="0" y1="0" x2="0" y2="10" stroke="#5B6472" strokeWidth="1.2" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${hatchId})`} />
            </svg>

            <div className="relative flex h-[22px] items-center justify-between bg-[#1F2937] px-3">
              <span className="font-form-condensed text-[10px] font-bold uppercase tracking-[0.1em] text-white">
                For Bank Use Only — Do Not Write In This Section
              </span>
              <span className="font-form-condensed text-[8.5px] tracking-[0.06em] text-[#CBD5E1]">
                OFFICIAL USE
              </span>
            </div>

            <div className="relative grid grid-cols-2 gap-3 p-3.5">
              <div>
                <div className="font-form-condensed mb-1 text-[8.5px] font-semibold uppercase tracking-[0.04em] text-[#5B6472]">
                  Account Number Allocated (NUBAN)
                </div>
                <div className="grid h-[26px] grid-cols-10 border border-[#8B95A3] bg-white/80">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div key={idx} className="border-r border-[#CBD5E1] last:border-r-0" />
                  ))}
                </div>
              </div>
              <div>
                <div className="font-form-condensed mb-1 text-[8.5px] font-semibold uppercase tracking-[0.04em] text-[#5B6472]">
                  Branch Code &amp; Sol ID
                </div>
                <div className="h-[26px] border border-[#8B95A3] bg-white/80" />
              </div>
              <div>
                <div className="font-form-condensed mb-1 text-[8.5px] font-semibold uppercase tracking-[0.04em] text-[#5B6472]">
                  Account Officer Name &amp; Signature
                </div>
                <div className="h-[46px] border border-[#8B95A3] bg-white/80" />
              </div>
              <div>
                <div className="font-form-condensed mb-1 text-[8.5px] font-semibold uppercase tracking-[0.04em] text-[#5B6472]">
                  Compliance Verification Stamp &amp; Date
                </div>
                <div className="flex h-[46px] items-center justify-center border border-dashed border-[#8B95A3] bg-white/60">
                  <span className="font-form-condensed text-[8px] uppercase tracking-[0.08em] text-[#8B95A3]">
                    Branch Stamp
                  </span>
                </div>
              </div>
              <div className="col-span-2 flex items-center justify-between pt-1 text-[8.5px] text-[#5B6472]">
                <span className="font-form-condensed">
                  [ ] BVN Verified &nbsp;&nbsp; [ ] ID Sighted &nbsp;&nbsp; [ ] Sanctions Screened
                </span>
                <span className="font-form-condensed">Authoriser ID: ___________________</span>
              </div>
            </div>
          </div>

          {/* Page 2 Footer */}
          <div
            className="font-form-condensed absolute bottom-[22px] left-[28px] right-[28px] flex items-center justify-between border-t pt-1.5 text-[8.5px]"
            style={{ borderColor: '#CBD5E1', color: '#5B6472' }}
          >
            <span>MERIDIAN TRUST BANK PLC · RETAIN CUSTOMER RECEIPT AFTER VERIFICATION</span>
            <span>PAGE 2 OF 2 · FORM MTB-AO-01</span>
          </div>
        </>
      )}

      {/* Printed field boxes & labels on this page */}
      {pageFields.map((field) => {
        if (field.type === 'tick') {
          return (
            <div
              key={field.id}
              className="pointer-events-none absolute flex items-center"
              style={{ left: field.x, top: field.y, height: field.h }}
            >
              <div
                className="shrink-0 rounded-[1.5px] border bg-white"
                style={{ width: field.w, height: field.h, borderColor: '#8B95A3' }}
              />
              <span
                className="font-form-condensed ml-2 whitespace-nowrap text-[10.5px] font-medium"
                style={{ color: '#1F2937' }}
              >
                {field.tickOptionLabel}
              </span>
            </div>
          );
        }

        if (field.type === 'cells') {
          const count = field.cellCount ?? 8;
          const isDate = field.cellFormat === 'date';
          return (
            <div
              key={field.id}
              className="pointer-events-none absolute flex items-center"
              style={{ left: field.x, top: field.y, width: field.w, height: field.h }}
            >
              {field.prefix && (
                <div
                  className="font-form-condensed flex h-full w-[22px] shrink-0 items-center justify-center border border-r-0 text-[11px] font-bold"
                  style={{
                    borderColor: '#8B95A3',
                    backgroundColor: '#F3F4F6',
                    color: '#1F2937',
                  }}
                >
                  {field.prefix}
                </div>
              )}
              <div className="flex h-full flex-1 items-stretch">
                {Array.from({ length: count }).map((_, idx) => {
                  const showSlashAfter = isDate && (idx === 1 || idx === 3);
                  return (
                    <div key={idx} className="flex flex-1 items-center">
                      <div
                        className="h-full flex-1 border bg-white"
                        style={{
                          borderColor: '#8B95A3',
                          marginLeft: idx > 0 && !(isDate && (idx === 2 || idx === 4)) ? -1 : 0,
                        }}
                      />
                      {showSlashAfter && (
                        <span className="px-[3px] text-[11px] font-semibold text-[#8B95A3]">/</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        }

        if (field.type === 'textarea') {
          return (
            <div
              key={field.id}
              className="pointer-events-none absolute border bg-white"
              style={{
                left: field.x,
                top: field.y,
                width: field.w,
                height: field.h,
                borderColor: '#8B95A3',
              }}
            >
              {/* Faint ruled line inside address box */}
              <div
                className="absolute left-2 right-2 top-[50%] border-b border-dashed"
                style={{ borderColor: 'rgba(139, 149, 163, 0.45)' }}
              />
            </div>
          );
        }

        if (field.type === 'signature') {
          return (
            <div
              key={field.id}
              className="pointer-events-none absolute border bg-white"
              style={{
                left: field.x,
                top: field.y,
                width: field.w,
                height: field.h,
                borderColor: '#8B95A3',
              }}
            >
              <div
                className="absolute bottom-[13px] left-3 right-3 border-b"
                style={{ borderColor: 'rgba(139, 149, 163, 0.55)' }}
              />
              <span
                className="font-form-condensed absolute bottom-[3px] left-3 text-[7.5px] uppercase tracking-[0.06em]"
                style={{ color: '#8B95A3' }}
              >
                Sign above line
              </span>
            </div>
          );
        }

        return (
          <div
            key={field.id}
            className="pointer-events-none absolute border bg-white"
            style={{
              left: field.x,
              top: field.y,
              width: field.w,
              height: field.h,
              borderColor: '#8B95A3',
            }}
          />
        );
      })}
    </div>
  );
}
