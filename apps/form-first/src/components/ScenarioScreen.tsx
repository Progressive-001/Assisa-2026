import { ChevronLeft, ChevronRight, PenLine } from 'lucide-react';
import { introLines } from '../data/intro';
import { Scenario } from '../data/scenarios';
import { Language } from '../types/form';

interface ScenarioScreenProps {
  scenarios: Scenario[];
  language: Language;
  formName: string;
  onPick: (scenario: Scenario) => void;
  onBack: () => void;
}

/**
 * "Which made-up customer would you like to play?" — one tile per situation, and "Use my own words"
 * last and full width (the same order the branch kiosk puts its situations in).
 *
 * Only after this does the form appear: the situation decides the suggested answers, not the form.
 */
export function ScenarioScreen({ scenarios, language, formName, onPick, onBack }: ScenarioScreenProps) {
  const t = introLines(language);
  const pidgin = language === 'pcm';

  return (
    <main
      className="relative flex min-h-screen w-full flex-col items-center justify-center px-4 py-10 sm:px-6"
      style={{ backgroundColor: 'var(--desk)', color: 'var(--ui-text)' }}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label={t.scenarioBack}
        className="fixed left-4 top-4 z-20 flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold sm:left-6 sm:top-6"
        style={{
          backgroundColor: 'var(--pill)',
          borderColor: 'var(--pill-line)',
          color: 'var(--ui-text)',
          boxShadow: 'var(--pill-shadow)',
        }}
      >
        <ChevronLeft className="h-4 w-4" />
        <span>{t.scenarioBack}</span>
      </button>

      <div className="w-full max-w-[720px]">
        <div className="mb-3 flex items-center gap-2.5">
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
          <span className="truncate text-[12.5px] font-medium" style={{ color: 'var(--ui-dim)' }}>
            {formName}
          </span>
        </div>

        <h1 className="m-0 mt-2 text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[32px]">
          {t.scenarioTitle}
        </h1>
        <p className="mt-2 text-[14.5px] leading-[1.45]" style={{ color: 'var(--ui-dim)' }}>
          {t.scenarioSub}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-label={t.scenarioTitle}>
          {scenarios.map((scenario) => {
            const own = Boolean(scenario.own);
            return (
              <button
                key={scenario.id}
                type="button"
                data-scenario={scenario.id}
                onClick={() => onPick(scenario)}
                className={`group flex min-h-[104px] cursor-pointer flex-col items-start gap-1 rounded-2xl border px-4 py-3.5 text-left transition-colors hover:bg-black/[0.03] ${
                  own ? 'sm:col-span-2' : ''
                }`}
                style={{
                  backgroundColor: 'var(--pill)',
                  borderColor: 'var(--pill-line)',
                  boxShadow: 'var(--pill-shadow)',
                  color: 'var(--ui-text)',
                }}
              >
                <span className="flex w-full items-start justify-between gap-2">
                  <span
                    className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px]"
                    style={{
                      backgroundColor: own ? 'var(--tag-bg)' : 'var(--ui-accent-tint)',
                      color: 'var(--ui-accent)',
                    }}
                  >
                    {own ? <PenLine className="h-[18px] w-[18px]" /> : <span className="text-[14px] font-bold">₦</span>}
                  </span>
                  <ChevronRight
                    className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5"
                    style={{ color: 'var(--ui-dim)' }}
                  />
                </span>
                <b className="mt-1 block text-[15.5px] font-semibold leading-[1.25]">
                  {pidgin ? scenario.titlePidgin : scenario.title}
                </b>
                <small className="block text-[12.5px] leading-[1.4]" style={{ color: 'var(--ui-dim)' }}>
                  {pidgin ? scenario.subPidgin : scenario.sub}
                </small>
              </button>
            );
          })}
        </div>

        <p className="mt-6 text-[12.5px] leading-[1.5]" style={{ color: 'var(--ui-dim)' }}>
          {t.demoNotice}
        </p>
      </div>
    </main>
  );
}
