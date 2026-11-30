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

## New (additive)
- `src/navigation` (M1): `NavigationAdapter`, `createBrowserNavigationAdapter`, `createRouterNavigationAdapter`,
  `NavigationProvider`, `useNavigation`, `useNavigationLocation`, `useBackAction`, `useUrlListState`, codecs.
- `FrappeListView urlState` / `useFrappeList({ urlState })`: filters + `_q` + `_sort` + `_page` + `_size` in the URL;
  refresh restores; Back / Forward restart the list from the URL; refinements replace; through the adapter.
  `urlFilters` now writes through the adapter too (the raw `history.replaceState` writer is gone).
  `FrappeViews urlState`: `_view` in the URL, switching views pushes.
- `useListState` `initialSearch` / `initialSort` / `initialPage` / `initialPageSize`.

## Fixes
- Loading: the rows were never requested when List View Settings answered after the meta (`settingsReady` missing from
  the request memo) — the list stayed on its skeleton until "Reload" (R3 loading-delay root cause 0).
