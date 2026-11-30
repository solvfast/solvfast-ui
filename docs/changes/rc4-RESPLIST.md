# 0.11.0-rc.4 — RESPLIST (responsive list, navigation, URL list state, loading)

## Default changes (every consumer: Sear/Sayr Studio, ServeFast, Sada, CRM)
- **Phone lists are stacked cards** (owner decision R3: no sideways scrolling). `ListView` (and so `FrappeListView`,
  `FrappeViews`' List view) defaults to `layout="auto"`: below 768 px (`useIsPhone`) one card per row — the title column,
  a status badge beside it (`__indicator`, else a `status` column, else the DocType's `status` / workflow-state field),
  then up to `cardFields` (default 4) visible columns as label / value lines, the row actions last; 44 px checkbox
  target. Same rows, columns the user / permissions allow, selection, bulk Actions, row click, pagination, server
  queries, loading / empty / error, likes. Desktop / tablet table unchanged. Opt out: `layout="table"`.
  `ColumnDef.mobile` gains `"status"` and `"secondary"`. Tag / comment / like count columns are not on the card.
- **Phone toolbar** (`phoneControls`, default true): search + ONE Filters button (active-filter count) + the primary
  action / Actions menu; the button opens a bottom sheet (`SheetContent side="bottom"`) with quick filters, the filter
  editor (add / edit / remove), saved filters, sort (always on phones: cards have no sortable header), group-by,
  columns and `toolbarActions`, plus Clear filters / Close. Same list state, same server query — no second filter
  engine. `toolbarLeading` (new) stays visible at every width (FrappeViews puts its view switcher there).
  `FilterBuilder`, `SavedFilters`, `SortMenu`, `GroupByMenu` take `inline`.
- **Global saved filters are removed by authorized administrators only** (owner decision): `SavedFilters` hides Remove
  on a global filter unless `canSaveGlobal` (FrappeListView: System Manager / Administrator) or `canDelete`;
  `createFrappeSavedFilters({ canDeleteGlobal })` refuses before any request (default false; FrappeListView passes the
  session's System Manager check). `ListView canDeleteSavedFilter` overrides.
- `e2e/list-mobile.mjs` assertion changed deliberately: from "the table scrolls inside its card" to "cards, no table, no
  sideways scroller, phone toolbar" at 360 / 390 px, EN / AR.

- **Phone Kanban** (`KanbanBoard`, so `FrappeKanbanView`): below 768 px one full-width column at a time with a column
  switcher (names + counts, wrapping) and a horizontal swipe; cards move with their "Move to…" menu (44 px), drag and
  drop is off on touch; `canMove` / `onMove` — the host's lifecycle rules — unchanged. Desktop unchanged.
- **Phone Calendar** (`CalendarMonth`, so `FrappeCalendarView`): an agenda of the month's days that have events instead of
  the 672 px grid. Desktop unchanged.
- **Link titles (DS-C1)** are looked up beside the rows (`get_list(<target>, [name, <title_field>])` for the values on
  screen) instead of `<link>.<title_field> as …` in the row request; the rows no longer wait for the target's meta, and a
  refused lookup leaves names (covers DSGAPS R-L4).
- **DocType meta cache** (`metaCache`, default on): the `getdoctype` bundle is kept in `localStorage` per user / language
  (30 DocTypes max, entries ≤ 750 kB) and revalidated with `cached_timestamp` (Desk's "use_cache"); a repeat visit asks
  for the rows at once. `clearMetaCache()` forgets it (e.g. on logout); `metaCache={false}` = network only.

## New (additive)
- `src/navigation` (M1): `NavigationAdapter`, `createBrowserNavigationAdapter`, `createRouterNavigationAdapter`,
  `NavigationProvider`, `useNavigation`, `useNavigationLocation`, `useBackAction`, `useUrlListState`, codecs.
- `FrappeListView urlState` / `useFrappeList({ urlState })`: filters + `_q` + `_sort` + `_page` + `_size` in the URL;
  refresh restores; Back / Forward restart the list from the URL; refinements replace; through the adapter.
  `urlFilters` now writes through the adapter too (the raw `history.replaceState` writer is gone).
  `FrappeViews urlState`: `_view` in the URL, switching views pushes.
- `useListState` `initialSearch` / `initialSort` / `initialPage` / `initialPageSize`.

- DSGAPS requests: `bulk.prepare` (async per-name verdicts, awaited before the confirmation / form, fails closed);
  `create.canCreate`; `FrappeProvider canSeeTraceback={{ roles }}` ("system-manager" = `tracebackRoleCheck()`),
  `doctypeLabels` / `doctypeNames` (→ `FrappeDoctypeNames`); `guestNow` exported; plural forms at the list call sites
  (`listItemsSelected`, `listAllMatchingSelected`, `kanbanCardCount`, `listPrintTooMany` — `<key>_<category>` when the
  catalogue has it).

## Fixes
- Loading: the rows were never requested when List View Settings answered after the meta (`settingsReady` missing from
  the request memo) — the list stayed on its skeleton until "Reload" (R3 loading-delay root cause 0).
- Loading: the 3 s retry / 6 s "taking longer" timers count per phase (meta, then rows) — a row request is no longer
  cancelled and sent again right after it left on a slow network.
- Users' full names are shared by every list of the session (no repeat lookup).

## COMPAT requests (additive)
- `FrappeViews views?: ListViewType[]` — the views an app offers (List always kept); absent = every supported view.
- Move guard per card and target column: `KanbanBoard canMoveTo(row, to) => boolean | string`, `FrappeKanbanView
  canMove(card, toColumn)` — combined with the built-in rule (write right, docstatus / allow_on_submit); a refused target
  is disabled in Move-to with its reason, a refused drop / Alt+arrow move is announced and not sent. Server stays authoritative.
- `FrappeDataImport` stepper fits phones: below 768 px only the current step's label is visible (the others stay for
  screen readers), shorter connectors — no sideways scrolling (312/312 px at 360, 342/342 at 390, EN/AR).
- Phone Filters sheet: choosing a menu action in it (Import, Export, List Settings…) closes the sheet first.
