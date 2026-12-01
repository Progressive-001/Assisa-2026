import type { PageDrawing } from '../types/form';

interface DrawnFormPageProps {
  drawing: PageDrawing | undefined;
  pageIndex: number;
  width: number;
  height: number;
}

/**
 * One page of a form that was read somewhere else: the picture of the page the reading kept.
 *
 * The app's own upload (a PDF) is drawn by PdfFormPage, page by page, with pdf.js. A form handed
 * over from the kiosk arrives already read, as its pages: an SVG the reading served, or an image of
 * the visitor's page. Both fill the page's box exactly, and the answers are written over them.
 *
 * No page drawing at all is not an error: the paper is left blank, with the answers in their boxes,
 * so a form is never a dead end.
 */
export function DrawnFormPage({ drawing, pageIndex, width, height }: DrawnFormPageProps) {
  return (
    <div
      className="relative overflow-hidden"
      style={{
        width,
        height,
        backgroundColor: 'var(--paper)',
        boxShadow: 'var(--paper-shadow)',
        borderRadius: '2px',
      }}
    >
      {drawing?.kind === 'svg' && (
        <div
          className="h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          aria-label={`Form page ${pageIndex + 1}`}
          // The reading's own drawing of the page: an SVG document, served as one.
          dangerouslySetInnerHTML={{ __html: drawing.svg }}
        />
      )}
      {drawing?.kind === 'image' && (
        <img
          src={drawing.url}
          alt={`Form page ${pageIndex + 1}`}
          className="block h-full w-full object-fill"
          draggable={false}
        />
      )}
    </div>
  );
}
