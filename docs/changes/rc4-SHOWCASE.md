# rc.4 — SHOWCASE (Showcase is the developer reference)

Showcase only (`showcase/**`, `playground/src/demo/**`, `e2e/showcase-*.mjs`); no change to the published package.

- New group **Build an app** (after Foundations): `#ref-coverage` (the 89 parity items → component, import path, section,
  docs), `#ref-form` (a complete FrappeForm), `#ref-record` (FrappeForm + FrappeFormSidebar + FrappeTimeline), `#ref-list`
  (FrappeViews / FrappeListView) on the simulated reference DocType *Service Request*
  (`playground/src/demo/reference-site.ts`). Every section carries a "Simulated backend" badge (L3).
- `showcase/scripts/coverage.mjs`: validates `showcase/src/pages/reference/coverage.json` against the source and writes the
  coverage matrix.
- `e2e/showcase-smoke.mjs`: outcome checks for the new sections (depends_on, Save → Submit → Submitted, workflow hides
  Submit, sidebar + timeline + a new comment, list rows / realtime / Actions / sheet / read-only role); `ONLY`, `CHROME`,
  `VERBOSE` options.
