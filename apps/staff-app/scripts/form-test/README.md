# Form test: how well does the reader find the boxes?

Free tools to measure the paid form reader on real blank forms. **Only `read --spend` costs money.** Everything else is free and works on files already on this laptop.

Run from `apps/staff-app`. The forms, and everything these steps make, live in `docs/private/test-forms/` (git-ignored: never commit it). Set `FORM_TEST_DIR` to use another folder (it holds a `real-2026-12-03/` folder of forms).

| Step | Command | Costs money? |
|---|---|---|
| 1. prepare | `npm run forms:prepare -- [01 02 ...]` | No |
| 2. keys | `npm run forms:keys -- [01 02 ...]` | No |
| 3. read | `node --env-file=<your env file> scripts/form-test/read.mjs 11 13 --spend --max 2` | **Yes, only with `--spend`** |
| 3. read (practice) | `npm run forms:read -- 11 --mock --max 1` | No |
| 4. score | `npm run forms:score -- [01 02 ...] [--source raw|placed|replaced]` | No |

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
- `--budget` is the most all runs together may spend (default $1.50). The running total is in `readings/ledger.json`. Before each reading it keeps $0.25 in reserve: the larger of the most one reading can cost ($0.15) and the flat charge for a reading with no known price ($0.25, never free). So the total cannot pass the budget, however a reading ends.
- The worst case ($0.25) is booked in the ledger and written to disk **before** each paid call, then settled to the real cost (or the flat charge) after it. A crash or Ctrl+C in between leaves the worst case booked.
- A ledger that cannot be read, or has no sensible total (not a number of 0 or more), stops the run. It is never started again from 0: fix it by hand.
- The run stops at the first reading that fails. Nothing more is sent after it.
- A failed reading saves only its status and a short error, with anything that looks like an API key or a `Bearer` token removed. The request and its headers are never saved.
- It prints counts and cost only.
- Vite loads no env file here (`envDir: false`), and the tools refuse a `FORM_TEST_DIR` inside a git repository that does not ignore it.

`--mock` makes a made-up reading for free (the sample form), to test the rest. Its numbers mean nothing against a real key.

## 4. score

Compares each form's newest **successful** saved reading (a practice one only with `--mock`; a failed one is passed over) with its key. `--file <reading.json>` scores that one file instead, for exactly one named form. Free: it never calls the reader.

**Which key boxes count.** Three kinds are kept apart, so the main numbers are fair:

- **Boxes Assisa fills** (the main columns): everything except the two groups below.
- **Never-fill boxes**: key boxes of kind `signature`, `photo` or `office`, and any box whose label is a secret by the app's own rule (`SECRET` in `normalise.ts`: a BVN, NIN, PIN, password, card number and so on; Assisa never fills those). Leaving them out is right, so they are never a miss. The score asks the other question: does the reading wrongly ask for one, or put an answer in it (a reading box that touches it and is not itself marked as left alone)? Column `never-fill asked`, out of how many the key has. Zero is the goal.
- **Table cells**: key boxes in a repeated row grid. Found by label (the same label with only a number changing, at least three times: "Child 1: school fees", "Child 2: school fees", "Child 3: school fees"; "Address line 1" and "2" are not a table; a number at the very start is the form's own question number and does not count), or marked `"table": true` on the key box by hand. Reported in their own column (`table found / placed`), out of how many the key has.

**The columns**

- **found**: key boxes that the reading has a box for (same page, at least touching it), out of the boxes Assisa fills
- **placed**: found, overlapping the key box (IoU) at least 0.5, **and with a label that matches** (below)
- **wrong box**: overlapping at least 0.5 but the label does not match: the right place with a different label, or another key box's box
- **kind**: of the found boxes, the share the reader called the right kind (a row of letter cells may be called text, a number or a date)
- **order**: of the found boxes, the share in the right order (top to bottom), counted as the longest run in key order
- **extras**: reading boxes that match no key box (a form with no key has no extras)
- **caps**: how many boxes the reading had before Assisa's two limits (`MAX_FIELDS` and `MAX_ASKED` in `normalise.ts`: at most 40 boxes kept, at most 30 questions for the customer), and how many each cut. Counted from the form Assisa made; the full name question Assisa adds to a form whose reading has no name box is not counted, but a name box the form really has is.

**The label rule** (`labelMatch` in `score.ts`): a plain comparison of words, not a reading of meaning. Lower case, letters and digits only, small joining words dropped ("of", "the", "your"...), a plural "s" folded, and a list number at the very start ("1. ") ignored. Two labels match when at least half of the shorter one's words are in the other ("Date of birth" and "3. Date of Birth:" match; "Surname" and "First name" do not). If both labels have numbers they must be the same ("Child 1" and "Child 2" do not match). An empty label on either side matches (nothing to contradict). A tick box ("Question: Option") is judged by its option's words (and its question's numbers follow the same rule); a short option such as Yes or No needs the question to agree too. It is always used together with the overlap of 0.5, so it only has to stop a box in the right place with a plainly different label from counting as right. When two boxes touch the same key box, the one with the right label takes it.

**`--source`**

- `raw` (default): the boxes the reader drew
- `placed`: the boxes after Assisa moved each onto the page's own lines and squares, as saved when the reading was made
- `replaced`: re-place. Runs the saved `raw` reading through the app's **current** normalise and placement code (`normalise`, `layoutFrom`, `anchor`), in memory, with the freshly prepared layouts in `prepared/<form>/`, and scores that. Change the placement code, run `npm run forms:prepare` if the layout code changed, then `npm run forms:score -- --source replaced`: the effect is scored with no new paid reading. It keeps the real code's rules (a Word file or an oversize page gets no places; a box not found on its page gets none). `placed` shows what was saved; `replaced` shows what the code does now.

Numbers from a draft key (`"checked": false`) are only as good as the key.

## Tests

`npm test --workspace=@assisa/staff-app -- tests/forms/formScoreboard.test.ts` covers the overlap maths, the matching, the label rule, the never-fill rule, table cells, the caps (against the real `normalise`), re-placing a tiny made-up reading, the scores (including an empty key), the spending guard and the ledger, what a failed reading may keep, the env and git-ignore checks, and that the Node copies of `prepare.ts` (page sizes, limits, word finding) still match it. None of them calls a service.
