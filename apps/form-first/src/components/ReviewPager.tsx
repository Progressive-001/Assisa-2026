import { ChevronLeft, ChevronRight, Columns2 } from 'lucide-react';

interface ReviewPagerProps {
  /** The page being read, from 0. */
  page: number;
  pageCount: number;
  /** Both pages are shown small, as the form looks whole. */
  whole: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onToggleWhole: () => void;
}

const buttonBase =
  'flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border disabled:cursor-default disabled:opacity-40';

/**
 * The page controls for "Is this correct?": previous and next page (icon buttons with tooltips), the
 * place ("Page 1 of 2"), and a toggle between one page at a readable size and the whole form small.
 */
export function ReviewPager({ page, pageCount, whole, onPrevious, onNext, onToggleWhole }: ReviewPagerProps) {
  if (pageCount < 2) return null;
  return (
    <nav
      aria-label="Pages of the form"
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
              title="Previous page"
              aria-label="Previous page"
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
              Page {page + 1} of {pageCount}
            </p>
            <button
              type="button"
              data-testid="review-next"
              onClick={onNext}
              disabled={page >= pageCount - 1}
              title="Next page"
              aria-label="Next page"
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
          title={whole ? 'Back to one page at a time' : 'See both pages small'}
          aria-label="Whole form"
          className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium"
          style={{
            color: 'var(--ui-text)',
            backgroundColor: whole ? 'var(--ui-accent-tint-strong)' : 'var(--pill)',
            borderColor: whole ? 'var(--ui-accent-line)' : 'var(--pill-line)',
            appearance: 'none',
          }}
        >
          <Columns2 className="h-4 w-4" />
          <span>Whole form</span>
        </button>
      </div>
    </nav>
  );
}
