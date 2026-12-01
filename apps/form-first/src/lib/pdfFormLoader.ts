import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { A4_HEIGHT, A4_WIDTH } from '../data/bankForm';
import type { FormDefinition, FormField, FormStep } from '../types/form';

// Configure self-hosted worker (zero external CDN requests)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfAnnotationLike {
  subtype?: string;
  fieldType?: string;
  fieldName?: string;
  alternativeText?: string;
  rect?: number[];
  checkBox?: boolean;
  radioButton?: boolean;
  multiLine?: boolean;
}

/**
 * Loads an uploaded PDF via pdf.js, inspects interactive AcroForm fields
 * (or derives clean fallback fields if it's a flat PDF), and constructs a
 * complete FormDefinition + choreography steps so Assisa can fill it live.
 */
export async function loadUploadedPdfForm(file: File): Promise<FormDefinition> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);

  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const pageCount = Math.min(pdfDoc.numPages, 4);

  const pageDimensions: Array<{ width: number; height: number }> = [];
  const fields: FormField[] = [];
  let fieldCounter = 0;

  for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
    const page = await pdfDoc.getPage(pageIdx + 1);
    const viewport = page.getViewport({ scale: 1 });
    const scaleToA4 = A4_WIDTH / viewport.width;
    const normW = A4_WIDTH;
    const normH = Math.round(viewport.height * scaleToA4);
    pageDimensions.push({ width: normW, height: normH });

    const annotations = (await page.getAnnotations()) as PdfAnnotationLike[];
    const widgetAnnots = annotations.filter(
      (a) => a.subtype === 'Widget' && Array.isArray(a.rect) && a.rect.length === 4
    );

    for (const annot of widgetAnnots) {
      const [x1, y1, x2, y2] = annot.rect!;
      const x = Math.round(Math.min(x1, x2) * scaleToA4);
      const w = Math.max(16, Math.round(Math.abs(x2 - x1) * scaleToA4));
      const h = Math.max(16, Math.round(Math.abs(y2 - y1) * scaleToA4));
      // PDF coordinates originate bottom-left; flip to top-left
      const y = Math.round((viewport.height - Math.max(y1, y2)) * scaleToA4);

      fieldCounter += 1;
      const rawName = (annot.alternativeText || annot.fieldName || `Field ${fieldCounter}`)
        .replace(/[_-]+/g, ' ')
        .trim();
      const isSensitive = /bvn|ssn|nin|pin|password/i.test(rawName);
      const isSignature = annot.fieldType === 'Sig' || /sign/i.test(rawName);
      const isTick = annot.fieldType === 'Btn' && (annot.checkBox || annot.radioButton || (w <= 28 && h <= 28));

      fields.push({
        id: `pdf_p${pageIdx + 1}_f${fieldCounter}`,
        type: isSignature
          ? 'signature'
          : isTick
            ? 'tick'
            : annot.multiLine || h > 44
              ? 'textarea'
              : 'text',
        tickMode: isTick ? (annot.radioButton ? 'single' : 'multi') : undefined,
        tickGroup: isTick && annot.radioButton ? `pdf_group_${annot.fieldName ?? fieldCounter}` : undefined,
        tickOptionLabel: isTick ? rawName : undefined,
        page: pageIdx,
        x,
        y,
        w,
        h,
        section: pageIdx + 1,
        label: rawName,
        labelPidgin: rawName,
        sensitive: isSensitive,
        placeholderSuggestion: isSignature ? 'Adaeze Okafor' : `Sample ${rawName}`,
      });
    }
  }

  // Fallback for flat/scanned PDFs with no AcroForm widget annotations (no dead ends!)
  if (fields.length === 0) {
    const firstH = pageDimensions[0]?.height ?? A4_HEIGHT;
    const fallbackDefs: Array<Omit<FormField, 'page' | 'section'>> = [
      {
        id: 'pdf_full_name',
        type: 'text',
        x: 56,
        y: Math.round(firstH * 0.24),
        w: 360,
        h: 32,
        label: 'Full Name',
        labelPidgin: 'Full Name',
        placeholderSuggestion: 'Mrs Adaeze Okafor',
      },
      {
        id: 'pdf_phone',
        type: 'text',
        x: 56,
        y: Math.round(firstH * 0.34),
        w: 240,
        h: 30,
        label: 'Phone Number',
        labelPidgin: 'Phone Number',
        placeholderSuggestion: '0803 412 8891',
      },
      {
        id: 'pdf_address',
        type: 'textarea',
        x: 56,
        y: Math.round(firstH * 0.44),
        w: 470,
        h: 64,
        label: 'Address',
        labelPidgin: 'House Address',
        placeholderSuggestion: '18 Bode Thomas St, Surulere, Lagos',
      },
      {
        id: 'pdf_signature',
        type: 'signature',
        x: 56,
        y: Math.round(firstH * 0.72),
        w: 260,
        h: 62,
        label: 'Signature',
        labelPidgin: 'Your Signature',
        placeholderSuggestion: 'Adaeze Okafor',
      },
    ];

    for (const def of fallbackDefs) {
      fields.push({ ...def, page: 0, section: 1 });
    }
  }

  const steps: FormStep[] = fields.slice(0, 12).map((field, idx) => ({
    id: `pdf_step_${idx + 1}`,
    section: field.section,
    promptEn: field.sensitive
      ? `Share your ${field.label}. I'll keep it private and never read it aloud.`
      : field.type === 'tick'
        ? `Should I tick "${field.label}"?`
        : `What should I write for ${field.label}?`,
    promptPidgin: field.sensitive
      ? `Give me your ${field.label}. I no go call am loud.`
      : field.type === 'tick'
        ? `Make I tick "${field.label}"?`
        : `Wetin make I write for ${field.label}?`,
    suggestionEn: field.type === 'tick' ? 'Yes, tick it' : (field.placeholderSuggestion ?? 'Adaeze Okafor'),
    suggestionPidgin: field.type === 'tick' ? 'Yes, tick am' : (field.placeholderSuggestion ?? 'Adaeze Okafor'),
    fieldIds: [field.id],
    primaryFieldId: field.id,
    sensitive: field.sensitive,
    parseAnswer: (raw) => {
      if (field.type === 'tick') {
        const yes = !/^(no|skip|uncheck|false)/i.test(raw.trim());
        return [[field.id, yes]];
      }
      return [[field.id, raw.trim()]];
    },
  }));

  await loadingTask.destroy();

  return {
    id: `uploaded-${Date.now()}`,
    title: file.name.replace(/\.pdf$/i, ''),
    subtitle: 'Uploaded PDF Form',
    formCode: 'UPLOADED PDF',
    kind: 'uploaded-pdf',
    pageWidth: A4_WIDTH,
    pageHeight: pageDimensions[0]?.height ?? A4_HEIGHT,
    pageCount,
    fields,
    steps,
    pdfData: {
      fileName: file.name,
      pageCount,
      pageDimensions,
      pdfBytes,
    },
  };
}
