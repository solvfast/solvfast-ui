# rc.4 — RESPLAYOUT (responsive layout, TASK-2026-03241)

See docs/responsive/ (breakpoints, defaults, configuration, integration, testing).

## Added
- Breakpoints: `BREAKPOINTS`, `MEDIA_QUERIES`, `PHONE_QUERY`, `matchesMedia`, `subscribeMedia`, `breakpointForWidth`,
  `currentBreakpoint`; hooks `useMediaQuery`, `useBreakpoint`, `useIsPhone`, `useIsCoarsePointer` (one shared
  `matchMedia` listener per query; server answer: desktop).
- Phone overlays: `DialogContent` / `AlertDialogContent` `phone?: "sheet" | "fullscreen" | "dialog"`; `SheetContent`
  `phoneSide`; `trackVisualViewport()`; type `PhonePresentation`.
- Headers: `HeaderAction`, `HeaderBack`, `useHeaderBack` (Back through `useBackAction`), `BackButton`, `HeaderOverflowMenu`,
  `HeaderPrimaryButton`, `HeaderSecondaryButtons`; `PageHeader` `back` / `primaryAction` / `secondaryActions`;
  `AppShell` `back` / `primaryAction` / `overflowActions`; `Navbar` `back` / `titleText` / `primaryAction` / `overflowActions`.
- Record page: `RecordPage` `phoneAside` / `asideLabel`; `RecordAsideButton`, `RecordAsideSheet`; `RecordToolbar` (the record
  page's toolbar on its own, for apps with their own record layout — on phones one line whose actions scroll inside it).
- `FrappeFormImage` `compact`; `BELOW_DESKTOP_QUERY`; `FormServices.linkAdvancedSearch`; `FrappeFormMenuOptions.onError` (R-Y8);
  `FormSidebar` `followers` / `seenBy` (R-Y9).
- R-Y1 `FrappeForm` / `FrappeFormView` `onSaveError(error, action)` (true = the host showed it).
- R-Y2 Arabic plural forms (`key_one/two/few/many/other`) for 13 count strings, gender-neutral «إنشاء {0}» for New / Create,
  `r35NewValueOf`; `useLocale().tn(key, n)`.
- R-Y3 `FormServices.fieldControls` + `FrappeFieldControlProps` (field-control registry by fieldtype).
- R-Y5 `DateDisplayProvider` / `useDateDisplay` / `DateDisplay` (core) and `FrappeDateDisplay` (Frappe layer: System
  Settings formats for DateField / TimeField / DateTimeField).
- R-DS-4 / R-Y4 `SayrRecordPage` SLA "At risk" prefers the server's `at_risk` / `used_percent`.

## Default changes (every consumer: Sayr, ServeFast, Sada, CRM) — below 768 px unless noted
- Dialogs and AlertDialogs are bottom sheets (opt-out `phone="dialog"`).
- `PageHeader`, `AppShell` top bar, `RecordPage` toolbar, `FrappeFormView` toolbar: one line (Back · title · primary · ⋯).
- `RecordPage` / `SayrRecordPage` / `RecordToolbar`: the Back button is **icon-only** (its label stays the accessible name
  and the tooltip), and the record rail (lifecycle, SLA, playbook, tasks, attachments …) moves behind a **Details icon
  button** that opens it in a bottom sheet (`RecordPage phoneAside="stack"` keeps rc.3's stacking). Seen by COMPAT on Sada.
- Child tables are cards with the row editor.
- Coarse pointer (any width): buttons, tabs, options, menu items, inputs ≥ 44 px; checkbox / radio / switch get a 44 px hit
  area; calendar cells 44 px.
- Any width: Popover / DropdownMenu / Select `collisionPadding` 8 and max width = screen − 16 px; `SheetContent side="bottom"`
  bottom-sheet look; left/right sheets slide from their own edge in RTL; `ChartContainer` `min-w-0`; AppShell `<main>` no
  longer `overflow-x: hidden`; MobileNav labels 11 px; Arabic "New …" strings now «إنشاء …».
- Link fields: "Advanced Search" (FrappeLinkSearchDialog) in the dropdown where the session may read the target; never in
  local forms; `FormServices.linkAdvancedSearch = false` turns it off. FormSidebar: `followers` / `seenBy` slots (R-Y9).
- Breakpoint hooks: an all-false matchMedia stub (test boilerplate) reads as desktop.
- AppShell `<main>` no longer hides sideways overflow: an app layout that is too wide now shows as sideways scrolling instead
  of being cut (e.g. a hand-made record toolbar with a long Back label + Save + a status chip — use `RecordToolbar`).
- Desktop (mouse, ≥ 1024): unchanged — see Scenario E in R3-RESPLAYOUT.md.

## Notes
- Safe-area padding needs `viewport-fit=cover` in the app's viewport meta.
