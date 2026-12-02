import { ChevronLeft, ChevronRight, Columns2 } from 'lucide-react';
import type { Language } from '../types/form';

interface ReviewPagerProps {
  /** The page being read, from 0. */
  page: number;
  pageCount: number;
  /** Both pages are shown small, as the form looks whole. */
  whole: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToggleWhole: () => void;
  /** The words on the controls, in the customer's language (English by default). */
  language?: Language;
}

/** What the page controls say, in each language. */
export const PAGER_WORDS = {
  en: {
    nav: 'Pages of the form',
    previous: 'Previous page',
    next: 'Next page',
    place: (page: number, count: number) => `Page ${page} of ${count}`,
    whole: 'Whole form',
    wholeTip: 'See both pages small',
    oneTip: 'Back to one page at a time',
  },
  pcm: {
    nav: 'Di pages of di form',
    previous: 'Page wey dey back',
    next: 'Next page',
    place: (page: number, count: number) => `Page ${page} for ${count}`,
    whole: 'Di whole form',
    wholeTip: 'See di pages small small',
    oneTip: 'Go back to one page at a time',
  },
} as const;

const buttonBase =
  'flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border disabled:cursor-default disabled:opacity-40';

/**
 * The page controls for "Is this correct?": previous and next page (icon buttons with tooltips), the
 * place ("Page 1 of 2"), and a toggle between one page at a readable size and the whole form small.
 */
export function ReviewPager({ page, pageCount, whole, onPrevious, onNext, onToggleWhole, language = 'en' }: ReviewPagerProps) {
  if (pageCount < 2) return null;
  const words = PAGER_WORDS[language] ?? PAGER_WORDS.en;
  return (
    <nav
      aria-label={words.nav}
      data-testid="review-pager"
      className="pointer-events-none fixed left-0 right-0 top-[48px] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto flex items-center gap-1.5">
        {!whole && (
          <>
            <button
              type="button"
              data-testid="review-previous"
              onClick={onPrevious}
              disabled={page <= 0}
              title={words.previous}
              aria-label={words.previous}
              className={buttonBase}
              style={{ color: 'var(--ui-text)', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)', appearance: 'none' }}
            >
              <ChevronLeft className="h-[18px] w-[18px]" />
            </button>
            <p
              data-testid="review-place"
              aria-live="polite"
              className="m-0 min-w-[84px] text-center text-[13.5px] font-medium"
              style={{ color: 'var(--ui-text)' }}
            >
              {words.place(page + 1, pageCount)}
            </p>
            <button
              type="button"
              data-testid="review-next"
              onClick={onNext}
              disabled={page >= pageCount - 1}
              title={words.next}
              aria-label={words.next}
              className={buttonBase}
              style={{ color: 'var(--ui-text)', backgroundColor: 'var(--pill)', borderColor: 'var(--pill-line)', appearance: 'none' }}
            >
              <ChevronRight className="h-[18px] w-[18px]" />
            </button>
          </>
        )}
        <button
          type="button"
          data-testid="review-whole"
          onClick={onToggleWhole}
          aria-pressed={whole}
          title={whole ? words.oneTip : words.wholeTip}
          aria-label={words.whole}
          className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium"
          style={{
            color: 'var(--ui-text)',
            backgroundColor: whole ? 'var(--ui-accent-tint-strong)' : 'var(--pill)',
            borderColor: whole ? 'var(--ui-accent-line)' : 'var(--pill-line)',
            appearance: 'none',
          }}
        >
          <Columns2 className="h-4 w-4" />
          <span>{words.whole}</span>
        </button>
      </div>
    </nav>
  );
}
