# Form test: how well does the reader find the boxes?

Free tools to measure the paid form reader on real blank forms. **Only `read --spend` costs money.** Everything else is free and works on files already on this laptop.

Run from `apps/staff-app`. The forms, and everything these steps make, live in `docs/private/test-forms/` (git-ignored: never commit it). Set `FORM_TEST_DIR` to use another folder (it holds a `real-2026-12-03/` folder of forms).

| Step | Command | Costs money? |
|---|---|---|
| 1. prepare | `npm run forms:prepare -- [01 02 ...]` | No |
| 2. keys | `npm run forms:keys -- [01 02 ...]` | No |
| 3. read | `node --env-file=<your env file> scripts/form-test/read.mjs 11 13 --spend --max 2` | **Yes, only with `--spend`** |
| 3. read (practice) | `npm run forms:read -- 11 --mock --max 1` | No |
| 4. score | `npm run forms:score -- [01 02 ...]` | No |

Forms are named by their number (`01` to `13`). Leave the numbers out to run every form (not for `read`).

## 1. prepare

Makes exactly what the browser sends for each form: the page images (JPEG, at most 2000 tall) and, for each page, its layout (lines, boxes, letter cells and tick squares found in its pixels, and where each printed word is). It reuses the app's own `findSpots`, `leaderSpots` and `findBlocks` (`src/features/forms/layout.ts`). Drawing a PDF and finding its words are Node versions of `prepare.ts`, which needs a browser; they use pdf.js and its optional `@napi-rs/canvas`, both already installed. Scans with no text layer are read with Tesseract (`tesseract.js`, already a dependency); the first time it fetches its English data (about 4 MB) into `test-forms/.tesseract/`. `--no-ocr` skips that.

It checks the limits (6 pages, 3.1 MB of files, 4.3 MB sent, 700 KB a page) and runs the server's own `uploadsFrom` check. A PDF with more than 6 pages gets its first 6 only (the browser would refuse it); `--all-pages` prepares them all. Out: `prepared/<form>/manifest.json`, `page-N.jpg`, `page-N.layout.json`.

## 2. keys

Drafts the answer key for each form: every box and tick box, with its page, rectangle, kind (`text`, `date`, `number`, `cells`, `tick`, `signature`, `photo`, `office`) and label. **Rectangles are fractions of the page (0 to 1)**: `x` and `y` of the top left corner from the page's top left, `w` and `h` the width and height. The same unit as the reader's own boxes.

- Fillable PDF fields give exact boxes (forms 11 and 13).
- A typed PDF gets a rough draft from the lines, rectangles and typed dots in the file, labelled by the printed words beside them. Expect missed boxes, extra boxes and wrong kinds.
- A scan, or a Word file (it has no page), gets an empty key: "to draw by hand".

Every key says `"checked": false`. Go through the pictures in `overlays/<form>/page-N.png` (the key's boxes drawn on the page), fix `keys/<form>.json` by hand, then set `"checked": true`. A key you edit is not overwritten by anything but running `keys` again for that form.

## 3. read (the paid step)

Calls the reader once for each chosen form, as the staff app does, and saves what it said in `readings/<form>/<time>.json`: the raw reading, the form Assisa makes from it, the tokens used and the cost. It never opens an env file or prints the key: pass the file to Node with `--env-file`, and it reads `OPENAI_API_KEY` from the environment.

Guards:

- `--spend` is required for a real reading. Without it, or with `--mock`, nothing is sent.
- `--max N` is required: the most readings one run may make. Choosing more forms than `--max` is refused.
- `--budget` is the most all runs together may spend (default $1.50). The running total is in `readings/ledger.json`. Before each reading it keeps $0.15 in reserve (the most one reading can cost), so the total cannot pass the budget. A reading with no known price counts as $0.25, never as free.
- It prints counts and cost only.

`--mock` makes a made-up reading for free (the sample form), to test the rest. Its numbers mean nothing against a real key.

## 4. score

Compares each form's newest saved reading (a practice one only with `--mock`) with its key. Free: it never calls the reader.

- **found**: key boxes that the reading has a box for (on the same page, at least touching it), out of all key boxes
- **placed**: key boxes found with an overlap (IoU) of at least 0.5
- **kind**: of the found boxes, the share the reader called the right kind (a row of letter cells may be called text, a number or a date)
- **order**: of the found boxes, the share in the right order (top to bottom), counted as the longest run in key order
- **extras**: reading boxes that match no key box (a form with no key has no extras)

`--source raw` (default) scores the boxes the reader drew. `--source placed` scores them after Assisa moves each onto the page's own lines and squares, as a customer would see them. Numbers from a draft key (`"checked": false`) are only as good as the key.

## Tests

`npm test --workspace=@assisa/staff-app -- tests/forms/formScoreboard.test.ts` covers the overlap maths, the matching, the scores (including an empty key) and the spending guard. None of them calls a service.
