# rc.4 — RESPLAYOUT (responsive layout, TASK-2026-03241)

## Added
- `BREAKPOINTS`, `MEDIA_QUERIES`, `PHONE_QUERY`, `matchesMedia`, `subscribeMedia`, `breakpointForWidth`, `currentBreakpoint`
  (framework-free, `src/lib/breakpoints.ts`) and the hooks `useMediaQuery`, `useBreakpoint`, `useIsPhone`, `useIsCoarsePointer`
  (`useSyncExternalStore` + one shared `matchMedia` listener per query; server answer: desktop).
- `DialogContent` / `AlertDialogContent` prop `phone?: "sheet" | "fullscreen" | "dialog"`.
- `SheetContent` prop `phoneSide`; `trackVisualViewport()`; type `PhonePresentation`.
- `SayrRecordPage` SLA: `at_risk` / `used_percent` on a clock target (when the server sends them) decide "At risk" (R-DS-4).

## Default changes (every consumer: Sayr, ServeFast, Sada, CRM)
- **Below 768 px every Dialog and AlertDialog is a bottom sheet** (full width, bottom-anchored, drag handle, safe-area
  padding, scrolls inside, stays above the virtual keyboard; Dialogs can be dragged down to close unless
  `dismissible={false}`). Opt out per dialog with `phone="dialog"`. Desktop and tablet (≥ 768 px): unchanged, pixel-identical
  in the Showcase at 1280.
- `SheetContent side="bottom"` gets the bottom-sheet look at every width; `side="left" | "right"` slide in from their own
  edge in RTL (they were anchored correctly but animated from the LTR edge).

## Notes
- Safe-area padding needs `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
