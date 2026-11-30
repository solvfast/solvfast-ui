# Phone defaults (below 768 px) — rc.4

Tablet (768–1023) and desktop (≥ 1024) keep the rc.3 layout unless noted. "Coarse pointer" = the primary pointer is a
finger (phones, most tablets), whatever the width.

| Component | Phone default | Opt-out / control |
|---|---|---|
| `DialogContent`, `AlertDialogContent` | Bottom sheet: full width, bottom-anchored, drag handle, rounded top, safe-area padding, scrolls inside, above the virtual keyboard; Dialog drags down to close (never a `dismissible={false}` dialog, never an AlertDialog) | `phone="dialog"` (centred, rc.3) · `phone="fullscreen"` |
| `SheetContent side="bottom"` | Bottom sheet look at every width (handle on phones) | — |
| `SheetContent side="left" | "right"` | RTL slides from its own edge | `phoneSide="bottom"` to become a bottom sheet on phones |
| `PageHeader` | One line: Back · title (truncated, full title as tooltip / accessible name) · primary · ⋯ | pass `primaryAction` / `secondaryActions`; a plain `actions` node stays on the line (scrolls sideways if too wide) |
| `AppShell` / `Navbar` | Back replaces the logo when there is a back target; search is an icon that expands into a field; language and theme move into ⋯ | `back={false}`; `primaryAction`, `overflowActions` |
| `RecordPage` | Back icon-only (label = accessible name + tooltip); the rail (`aside`) behind a Details icon button, in a bottom sheet | `phoneAside="stack"` (rc.3 stacking) |
| `RecordToolbar` (own record layouts) | One line: Back icon-only, the actions scroll inside their row (the page never widens) | — |
| `SayrRecordPage` | Back as an icon; the rail (lifecycle, SLA, playbook, tasks, attachments …) in a Details bottom sheet | — |
| `RecordHeaderCard variant="page"` | Title on up to two lines; quick actions one sideways-scrolling row | — |
| `FrappeForm` / `FrappeFormView` toolbar | One line: image (tap = Change), title, primary, ⋯ (custom buttons, groups, Cancel); state pill under the title; `toolbarExtra` on its own scrolling strip | — |
| Child tables (`FrappeChildTable`) | Rows as cards (first four columns as label / value); tap → row editor (bottom sheet) with Insert / Duplicate / Delete; Add row | tablet / desktop keep the grid |
| All buttons, tabs, options, menu items, inputs | ≥ 44 × 44 on a coarse pointer; checkbox / radio / switch keep their look with a 44 px hit area; calendar cells 44 px | — |
| Popover, DropdownMenu, Select | 8 px from the screen edge (`collisionPadding`), never wider than the screen | `collisionPadding` prop |
| `ChartContainer` | Shrinks with its card (`min-w-0`) | — |
| `AppShell` `<main>` | No longer clips sideways overflow (a too-wide page shows, instead of being cut) | — |
| `MobileNav` | Labels 11 px (were 10 px) | — |
