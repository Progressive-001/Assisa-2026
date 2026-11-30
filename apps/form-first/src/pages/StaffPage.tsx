import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Pencil, Trash2 } from 'lucide-react';
import { clearStaffSubmissions, loadStaffSubmissions } from '../lib/submissionStore';
import { StaffSubmissionRecord } from '../types/form';

/**
 * Staff Console (/staff) — Assisa Design System v0.1 (Hybrid Linear Dark Console)
 *
 * Palette:
 * - Void #08090a canvas, Carbon #0f1011 cards/nav, Obsidian #161718 nested panels
 * - Graphite #23252a hairline borders, Smoke #383b3f ghost-button hover borders
 * - Paper #ffffff headings, Bone #e5e5e6 refs/IDs, Mist #d0d6e0 body, Fog #8a8f98 labels, Ash #62666d metadata
 * - Acid Lime #e4f222 primary CTA, Pulse Green #27a644/#7ee2a0 verified, Amber #e8a13a/#ffd9a0 corrected, Signal Teal #02b8cc/#8ae6f0 privacy info
 *
 * Bank Privacy Mode:
 * - Conversation is NOT stored anywhere and NEVER displayed here.
 */
export function StaffPage() {
  const [records, setRecords] = useState<StaffSubmissionRecord[]>(() => loadStaffSubmissions());
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const handleClear = () => {
    clearStaffSubmissions();
    setRecords([]);
  };

  return (
    <div
      className="min-h-screen px-4 py-6 sm:px-8 sm:py-10"
      style={{ backgroundColor: '#08090a', color: '#d0d6e0' }}
    >
      <div className="mx-auto max-w-[920px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/try"
              className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#23252a] bg-[#0f1011] px-4 text-[14px] font-medium text-[#ffffff] transition-colors hover:border-[#383b3f]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Form</span>
            </Link>

            <div>
              <h1 className="m-0 text-[20px] font-bold tracking-[-0.01em] text-[#ffffff]">
                Staff Desk Console
              </h1>
              <p className="m-0 text-[13px] text-[#8a8f98]">
                Filled forms, corrected fields, and customer confirmation audit
              </p>
            </div>
          </div>

          {records.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#23252a] bg-[#0f1011] px-4 text-[13px] font-medium text-[#8a8f98] transition-colors hover:border-[#383b3f] hover:text-[#ffffff]"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear demo records</span>
            </button>
          )}
        </div>

        {/* Privacy verification banner — Signal Teal informational status */}
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#23252a] bg-[#161718] p-4">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#02b8cc]" />
          <div className="text-[13.5px] leading-[1.45] text-[#d0d6e0]">
            <strong className="font-semibold text-[#8ae6f0]">Bank Privacy Mode Active:</strong> No
            conversation transcript, voice recording, or prompt history is sent or stored. This
            console receives only confirmed form field values, corrected-field audit tags, and
            confirmation timestamps.
          </div>
        </div>

        {records.length === 0 ? (
          <div className="rounded-2xl border border-[#23252a] bg-[#0f1011] p-10 text-center">
            <p className="m-0 text-[15px] font-medium text-[#ffffff]">No confirmed forms yet.</p>
            <p className="mt-1.5 text-[13.5px] text-[#8a8f98]">
              Complete and confirm a customer form on{' '}
              <code className="text-[#e5e5e6]">/try</code> to inspect the staff payload here.
            </p>
            <Link
              to="/try"
              className="mt-5 inline-flex min-h-[46px] items-center rounded-full bg-[#e4f222] px-6 text-[14px] font-semibold text-[#08090a] transition-opacity hover:opacity-90"
            >
              Open Customer Form
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {records.map((rec) => {
              const entries = Object.entries(rec.values).filter(
                ([, val]) => val !== false && val !== ''
              );

              return (
                <section
                  key={rec.id}
                  className="overflow-hidden rounded-2xl border border-[#23252a] bg-[#0f1011]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#23252a] px-5 py-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[15px] font-bold text-[#ffffff]">
                          {rec.formTitle}
                        </span>
                        <span className="rounded border border-[#23252a] bg-[#161718] px-1.5 py-0.5 text-[11px] font-semibold text-[#e5e5e6]">
                          {rec.formCode}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-[#62666d]">
                        Ref: <span className="text-[#e5e5e6]">{rec.id}</span> · Language:{' '}
                        <span className="text-[#8a8f98]">
                          {rec.language === 'pcm' ? 'Pidgin' : 'English'}
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 rounded-full px-3 py-1 text-[12.5px] font-semibold"
                      style={{ backgroundColor: 'rgba(39, 166, 68, 0.16)', color: '#7ee2a0' }}
                    >
                      <CheckCircle2 className="h-4 w-4 text-[#27a644]" />
                      <span>
                        Customer Confirmed ·{' '}
                        {new Date(rec.confirmedAt).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Corrected fields summary — Amber status tint */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-[#23252a] px-5 py-3 text-[12.5px]">
                    <span className="flex items-center gap-1.5 font-semibold text-[#8a8f98]">
                      <Pencil className="h-3.5 w-3.5 text-[#e8a13a]" />
                      Customer-corrected fields:
                    </span>
                    {rec.correctedFieldIds.length === 0 ? (
                      <span className="text-[#62666d]">None (all confirmed on first pass)</span>
                    ) : (
                      rec.correctedFieldIds.map((fid) => (
                        <span
                          key={fid}
                          className="rounded-full px-2.5 py-0.5 text-[12px] font-semibold"
                          style={{ backgroundColor: 'rgba(232, 161, 58, 0.18)', color: '#ffd9a0' }}
                        >
                          {rec.fieldLabels[fid] ?? fid}
                        </span>
                      ))
                    )}
                  </div>

                  {/* Filled form fields table — Obsidian nested panels */}
                  <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-5 sm:grid-cols-2">
                    {entries.map(([fid, val]) => {
                      const isSensitive = rec.sensitiveFieldIds.includes(fid);
                      const isCorrected = rec.correctedFieldIds.includes(fid);
                      const revealKey = `${rec.id}:${fid}`;
                      const isRevealed = Boolean(revealedIds[revealKey]);
                      const displayVal =
                        val === true
                          ? 'Ticked'
                          : isSensitive && !isRevealed
                            ? '••••••••' + String(val).slice(-3)
                            : (fid === 'dob' || fid === 'sign_date') && String(val).length === 8
                              ? `${String(val).slice(0, 2)}/${String(val).slice(2, 4)}/${String(val).slice(4)}`
                              : fid === 'opening_deposit' && /^\d+$/.test(String(val))
                                ? `₦${Number(val).toLocaleString()}`
                                : String(val);

                      return (
                        <div
                          key={fid}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#23252a] bg-[#161718] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#8a8f98]">
                              <span className="truncate">{rec.fieldLabels[fid] ?? fid}</span>
                              {isCorrected && (
                                <span
                                  className="shrink-0 rounded px-1.5 py-[1px] text-[10px] font-semibold"
                                  style={{
                                    backgroundColor: 'rgba(232, 161, 58, 0.18)',
                                    color: '#ffd9a0',
                                  }}
                                >
                                  Corrected
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-[14.5px] font-semibold text-[#ffffff]">
                              {displayVal}
                            </div>
                          </div>

                          {isSensitive && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [revealKey]: !prev[revealKey],
                                }))
                              }
                              aria-label={isRevealed ? 'Mask BVN' : 'Reveal BVN for verification'}
                              className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[#8a8f98] transition-colors hover:border-[#383b3f] hover:text-[#ffffff]"
                            >
                              {isRevealed ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
