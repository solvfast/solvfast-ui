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
- Milestone 2: `#ref-feedback`, `#ref-global`, `#ref-sayr`, `#ref-sayr-create` (fake Sayr engine in
  `playground/src/demo/sayr-site.ts`, labelled "Sayr engine simulated"); the reference site now uses `createManualRealtime`
  and a simulated Notification Log; the **viewport switcher** (`#/viewport/<section>?w=…`, header button); `responsive-*.tsx`
  pages wired by glob; smoke: outcome checks for the new sections, the viewport switcher, and a phone pass (390) of the
  `ref-*` / `responsive-*` sections in dark-en, light-en and dark-ar besides light-ar.
- Fixes found by the smoke on rc.3: duplicate `#type-config` id; app-shell nav items are links.
- Milestone 3: `#ref-sayr-parts` (SlaStateBadge, SlaCountdown, PlaybookChecklist, a My Work recipe), Followed By / Seen By /
  See on Website (generic ./frappe) on `#ref-record`, FrappeLinkSearchDialog on `#ref-form`, `#ref-optional-fields`
  (CodeEditor; GeolocationMap on a local `data:` grid tile — no external map host, CSP-safe), `#ref-list` URL state over a
  memory NavigationAdapter (address bar + Back) and the phone cards / Filters sheet; smoke checks for all of them and a
  390 px phone assertion (cards, no table, Filters sheet) in all four theme × language combinations.
