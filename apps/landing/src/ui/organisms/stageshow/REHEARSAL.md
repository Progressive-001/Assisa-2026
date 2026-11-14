# Assisa complaint scene rehearsal

The scene in `../HeroScene.tsx` uses the Stageshow 1.1.1 kit and scripting
model. Its desktop composition is 1120 × 640; below 600px it switches to a
358 × 760 compact composition. The script follows a synthetic Nigerian Pidgin
POS complaint through form completion, customer review, staff handling, and a
result. Nothing is submitted to a bank.

The complaint amount, date, and customer details are fictional. Field labels
and selectable values follow the staff transaction-complaint workflow.

## Rehearsal results

- `npm run format:css -- --check` passed after the latest CSS change.
- A Playwright check confirmed that pausing freezes an active CSS focus
  transition, and resuming advances the scene to customer review.
- Previous desktop (1440px) and compact (390px) `film.mjs --gate --states`
  runs were inconclusive because of headless-browser sampling gaps and reported
  layout/style findings. A clean gate pass has not been established.
- `npm run build --workspace=@assisa/landing` passed with a chunk-size warning.
- `npm run lint --workspace=@assisa/landing` exited successfully with warnings
  in vendored Stageshow source.

Film output paths can be set with `--out` and `--report`; do not commit generated
contact sheets or reports.
