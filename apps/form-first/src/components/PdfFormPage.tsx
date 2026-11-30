import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfFormPageProps {
  pdfBytes: Uint8Array;
  pageIndex: number;
  width: number;
  height: number;
}

/**
 * Renders a real page of an uploaded PDF using pdfjs-dist onto a crisp canvas.
 */
export function PdfFormPage({ pdfBytes, pageIndex, width, height }: PdfFormPageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    async function renderPage() {
      try {
        setRenderError(null);
        loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const page = await pdfDoc.getPage(pageIndex + 1);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetScale = (width / baseViewport.width) * dpr;
        const viewport = page.getViewport({ scale: targetScale });

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Unable to render PDF page');
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      loadingTask?.destroy().catch(() => {});
    };
  }, [pdfBytes, pageIndex, width]);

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
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label={`Uploaded PDF page ${pageIndex + 1}`}
      />
      {renderError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-[#1F2937]">
          {renderError}
        </div>
      )}
    </div>
  );
}
