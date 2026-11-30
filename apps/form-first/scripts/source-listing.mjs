#!/usr/bin/env node
/**
 * Regenerates public/assisa-source-code.txt — the plain-text listing the app itself offers as
 * "Download source code" in the details menu.
 *
 * The reference deployment serves its own source at that path, so this file is part of the app, not
 * documentation: `npm run build` refreshes it before Vite copies `public/` into the bundle. Same
 * layout as the reference: a header, then a banner per file followed by the file's text.
 *
 * Run by hand with `npm run source:listing`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'public', 'assisa-source-code.txt');

// The app's own source, in the order the reference lists it.
const files = [
  'package.json',
  'vercel.json',
  'index.html',
  'public/favicon.svg',
  'src/index.css',
  'src/main.tsx',
  'src/App.tsx',
  'src/types/form.ts',
  'src/data/bankForm.ts',
  'src/data/scenarios.ts',
  'src/data/intro.ts',
  'src/lib/choreography.ts',
  'src/lib/demoSession.tsx',
  'src/lib/demoSessionContext.ts',
  'src/lib/demoSessionTypes.ts',
  'src/lib/useDemoSession.ts',
  'src/lib/camera.ts',
  'src/lib/pdfFormLoader.ts',
  'src/lib/speech.ts',
  'src/lib/submissionStore.ts',
  'src/components/AssisaCursor.tsx',
  'src/components/IntroScreens.tsx',
  'src/components/ScenarioScreen.tsx',
  'src/components/BankFormPage.tsx',
  'src/components/PdfFormPage.tsx',
  'src/components/FormStage.tsx',
  'src/components/FloatingControls.tsx',
  'src/pages/IntroPages.tsx',
  'src/pages/TryPage.tsx',
  'src/pages/StaffPage.tsx',
  'src/lib/__tests__/choreography.test.ts',
  'src/lib/__tests__/idParser.test.ts',
  'src/lib/__tests__/scenarios.test.ts',
  'scripts/verify_playwright.py',
];

const BAR = '='.repeat(80);

// The listing must not contain itself (public/assisa-source-code.txt is deliberately absent above),
// and it must stay out of the app's own text, so one file listing its neighbours is the whole set.
const parts = [
  BAR,
  'ASSISA — FORM-FIRST BANKING APPLICATION (COMPLETE SOURCE CODE)',
  BAR,
  '',
];

for (const file of files) {
  let text;
  try {
    text = readFileSync(join(root, file), 'utf8');
  } catch {
    // A renamed or removed file should fail loudly rather than silently shrink the listing.
    throw new Error(
      `source listing: cannot read ${relative(root, join(root, file)).split(sep).join('/')}`
    );
  }
  parts.push(BAR, `FILE: ${file}`, BAR, text.endsWith('\n') ? text : `${text}\n`);
}

writeFileSync(outFile, parts.join('\n'), 'utf8');
console.log(`source listing: ${files.length} files -> public/assisa-source-code.txt`);
