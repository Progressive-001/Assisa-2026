# Assista Design System v0.1 — Hybrid Linear

**Direction (agreed 28 Oct 2026):** Linear-style midnight precision for the staff/admin
console, with a deliberately light, high-contrast mode for customer-facing intake screens.
Specify (violet) and Basedash (orange) were considered and are **not** used.

## Contents

| File | What it is |
|---|---|
| `index.html` | Living style guide — colours, type, staff components, customer components, Do/Don't. Open it or run the preview. |
| `tokens.css` | CSS custom properties (source of truth for web). |
| `tailwind.theme.css` | Tailwind v4 `@theme` version of the tokens. |
| `tokens.json` | Platform-neutral token export (for Figma / mobile later). |

These exports use different formats and currently have different coverage; they are not
generated from one another. `tokens.css` is the web source of truth. Keep the exports
separate unless a task explicitly requires full token parity.

## The two modes

- **Mode A — Staff/Admin (dark):** `#08090a` canvas, `#0f1011` cards, hairline `#23252a`
  borders instead of shadows, Inter 400–510 (never 700+), mono for references
  (`CMP-2026-001928`), and **one** acid-lime `#e4f222` primary action per view.
- **Mode B — Customer (light):** white canvas, `#101418` text, body ≥18px, question text 22px,
  touch targets ≥56px, visible borders and a blue (`#0b5fff`) focus ring. Status is always
  word + colour, never colour alone.

## Hard rules

1. Acid-lime is the only primary-action colour — never decorative, never secondary.
2. No violet `#624de3`, no orange `#c2410c` (other brands' accents).
3. Staff elevation = borders + surface steps, not drop shadows.
4. References/IDs always in mono.
5. A draft never shows an invented bank reference.

## Git / GitHub

This is the `design-system/` folder of the **Assista-2026** project repo
([Progressive-001/Assista-2026](https://github.com/Progressive-001/Assista-2026), private).
Push from the project root (one level up) — see the root `README.md`. Remote `origin`
and branch `main` are already set; no `git init` needed.

## Status

- **Done:** design tokens, this style guide, and the landing page built on these tokens.
- **Scaffolded:** staff app; its full prototype is a later build step and must use these tokens.
- **Parked separately:** offline / language / handoff alignment of the PRD deliverables.
