# Testing

- Unit (jsdom): `tests/responsive-*.test.tsx`, `tests/r4-*.test.tsx` — breakpoints store and hooks, phone headers, child
  table cards, dialog markup contract, drag-to-dismiss, visualViewport bridge.
- Matrix (Playwright, built Showcase): `node e2e/responsive-matrix.mjs --base <showcase url> [--baseline <rc.3 showcase url>]`
  — 7 widths (360, 375, 390, 414, 430, 768, 1280) × EN/AR × light/dark: no document overflow, nothing beyond or cut at the
  viewport, headers one line, touch targets ≥ 44 px (coarse pointer), overlays inside the viewport and phone dialogs as
  bottom sheets; with `--baseline`, Scenario E compares desktop geometry with rc.3.
- Audit (inventory tool): `node e2e/responsive-audit.mjs`.
- Real devices: the virtual keyboard, safe areas and drag gestures need a real iOS / Android check (not provable in
  headless Chromium).
