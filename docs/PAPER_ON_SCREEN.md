# The form on the screen, built from the agon-agent design

**Status:** agreed scope, 2026-11-15. Supersedes PR #172 (closed unmerged).

## What was decided

The customer's instruction: *"discard whatever you done for the form filling and use this"* — the
`agon-agent_1-13e20b99` reference — and *"return the screenshot image to the way it was before"*.
Their answers to the three questions:

| Question | Answer |
| --- | --- |
| Which does "use this" mean? | **Port the zip's design into our staff app** |
| Which image to restore? | **The whole kiosk screen** (PR #172 is reverted) |
| What happens to PR #172? | **Close it and start fresh** |

So `main` keeps no trace of #172: the branch was reset to `bc3cfaf` (its base) and force-pushed.
Everything below is new work on top of that base.

## What is being ported, and what is not

The reference is a Vite + Tailwind app. Ours is React 19 with hand-written CSS and an engine of its
own. A straight copy would bring a second state machine, a second form model and a Tailwind build
into a codebase that has none of those. What ports is the **design and the arithmetic**; what stays
is **our engine**.

### Ported

1. **The paper layout** (`features/forms/paper.ts`). A4 at 595×842 units, drawn from the form we
   already have: numbered section bars, small-print labels, boxes, character cells, tick boxes, the
   NDPA notice, the hatched *for bank use* block, footers, paper grain. One layout function feeds
   both the drawing and the camera, so a box can never sit somewhere the camera does not know about.
2. **The camera** (`features/kiosk/camera.ts`). Pages placed in a world, a scale and translate per
   question: the box being asked about at ~38% of the screen on a desk and ~32% on a phone, the sheet
   never drawn larger than legible nor smaller than a whole page.
3. **The cursor** (`ui/organisms/AssisaCursor.tsx`). The clay pointer with its "Assisa" pill, gliding
   in 950ms with separate X and Y easing, a click ring on tick boxes, and nothing at all under
   `prefers-reduced-motion`.
4. **The floating controls** (`ui/organisms/PaperControls.tsx`). No panel: a clay progress hairline,
   one caption with her clay tag, then at the foot the 5-bar voice mark with one word, the suggested
   answer as one line in her own hand, and one 58px pill. "Read it to me" and Bank Privacy Mode live
   behind the pill's details button, exactly as the reference has them.
5. **The choreography timings** (already in our engine; the reference's are 950ms cursor, 950ms
   write, 170+350ms tick, 70ms per cell, 1500ms signature).

### Not ported (deliberately)

- **Its state machine.** Our request engine holds the values, the audit trail, corrections, the
  privacy rules, and the staff console. A second choreography state would fork the product.
- **Tailwind, framer-motion, lucide, react-router.** Not in this app.
- **Its own form data** (`data/bankForm.ts`, Meridian Trust). We have real forms and a real reading
  service; the design goes on top of ours.
- **Its staff page.** Our console already exists and is richer.

## Acceptance, from the reference

- The form is the screen; the words are a caption and a strip, never a chat panel.
- Her hand writes the answers in blue; the bank's printing stays in its own type.
- One voice input, one suggestion line, one pill. No second surface, no band.
- A private answer (BVN) is never spoken and never written plainly on a public screen.
- Everything finger-sized; nothing below 13px on the kiosk.
- Light only at the kiosk (it is a lit banking hall), as `index.html` already documents.
- Reduced motion: no pan, no zoom, no cursor, no draw — the form simply fills.

## Stages, each screened before the next

1. **The paper and the camera.** The form drawn from our own data, filling the screen, the camera
   following the question. Static cursor; no choreography yet.
2. **The pen.** The cursor glides, the ink draws, ticks stroke, cells stagger, signature sketches.
3. **The strip.** The floating controls: progress, caption, voice line, suggestion, pill, read-back.
4. **The gate and the wiring.** Behind the switch, tests, reduced motion, phone, and the demo.

The switch stays **off** by default until stage 3 has been looked at, so nothing ships half-built.
