# List View — `FrappeListView` (and core `ListView`)

## Purpose
Show the records of one DocType as a Desk-style list: search, filters, saved filters, sort, paging, selection with
Desk's bulk Actions, Import / Export, an optional group-by sidebar and a "Add {DocType}" button that opens Quick Entry.
Columns, filter fields, quick filters, title and default sort come from the DocType metadata
(`src/frappe/FrappeListView.tsx`, `src/frappe/useFrappeList.tsx`, `src/frappe/meta.ts`).

The core `ListView` (`src/list/ListView.tsx`) is the same UI with no Frappe: you pass `rows`, `columns` and callbacks.
Use it for non-Frappe data or data you already loaded.

## Import
```ts
import { FrappeProvider, FrappeListView, FrappeViews, quickEntryFields, readFrappeBoot } from "@solvfast/ui/frappe";
import { toast } from "@solvfast/ui/toast";
import { ListView, type ColumnDef } from "@solvfast/ui";                             // core, no Frappe
```

## Minimal example
```tsx
<FrappeProvider boot={readFrappeBoot()}>
  <FrappeListView
    doctype="ToDo"
    onRowClick={(row) => navigate(`/todo/${String(row.name)}`)}
    create={{ onOpenFullForm: (doc) => navigate("/todo/new", { state: doc }) }}
    bulk={{ chunk: true, onError: (e, kind) => toast.error(`${kind} failed`) }}
    serverStorage={{ savedFilters: { fallback: "local" } }}
    sidebar
  />
</FrappeProvider>
```
`FrappeListView` works without a provider (it creates one), but then it has no session, so every rights check denies.
Mount it under `FrappeProvider` with a session (see [frappe-provider.md](./frappe-provider.md)).

Core list: `<ListView rows={rows} columns={columns} rowKey={(r) => r.id} viewKey="deals" />`
(`mode="client"` is the default; `mode="server"` + `total` + `onStateChange` for server paging). See
[list.md §8](../components/list.md).

## Props that matter
`FrappeListViewProps` = core `ListViewProps` (minus the managed data props) + `FrappeListOptions`
(`src/frappe/FrappeListView.tsx`, `src/frappe/useFrappeList.tsx`).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `doctype` | `string` | required | The DocType to list. |
| `columns` | `ColumnDef<T>[]` | from meta | Curated columns first; other fields follow (hidden unless `in_list_view`). |
| `baseFilters` | `FrappeFilter[]` | none | Always ANDed into every request (e.g. a scope). |
| `onRowClick` | `(row) => void` | none | Open a record in your app. |
| `formHref` | `false \| (name, row) => string` | `/app/<slug>/<name>` | Link on the Subject cell (Ctrl/middle click opens a tab). Set your app route. |
| `create` | `false \| FrappeListCreate` | none | "Add {DocType}" button, shown only with the `create` right. See Quick entry. |
| `onCreate` | `() => void` | none | "Create your first {DocType}" in the empty list (same `create` gate). |
| `bulk` | `FrappeBulkOptions` | none | Desk's Actions on selected rows. Turns `selectable` on. |
| `serverStorage` | `boolean \| {…}` | off (localStorage) | Saved filters in `List Filter` rows, list settings in `user_settings`. |
| `sidebar` | `boolean \| { open?, fields?, tags? }` | off | Desk's group-by sidebar (counts from the server). |
| `menu` | `boolean \| { import?, export?, reportExport?, userPermissions?, rolePermissions?, customize?, listSettings? }` | Desk's entries | Turn list-menu entries off. `reportExport` is off by default. |
| `menuTargets` | `Partial<Record<"import" \| "userPermissions" \| "rolePermissions" \| "customize", MenuTarget>>` | none | Strict mode: an entry shows only with a host destination. Avoids Desk-only links. |
| `onNavigate` | `(url, entry) => void` | `location.assign` | Where menu entries navigate. |
| `onImport` | `() => void` | Data Import list URL | Replace the Import navigation. |
| `realtime` | `RealtimePort` | provider's | Reload on `list_update` (debounced 2 s, 15 s for large tables; not while rows are selected). |
| `like` | `boolean` | on with a session user | Row heart + "Liked by me". |
| `columnLimit` | `boolean` | `true` here | Cap generated columns by window width as Desk does. Curated `columns` are never capped. |
| `urlFilters` | `boolean \| { read, write, routeOptions? }` | off | Filters in the page URL, Desk style. |
| `linkTitleDoctypes` | `readonly string[]` | provider's | Link columns show the linked record's title. |
| `rowMeta` | `boolean \| {…}` | offered, hidden | Indicator, assignees, comments, likes, tags columns. |
| `exportShowFieldnames` | `boolean` | `true` | `false` hides technical field names in the Export dialog. |
| `layout` | `"table" \| "cards" \| "auto"` | `"table"` | Core prop. `"auto"` = one card per row below 768 px. |
| `onQueryStateChange` | `(state) => void` | none | The applied filters/sort/page after each change. |

## Required DocType metadata
Read with `frappe.desk.form.load.getdoctype` (`loadDocTypeBundle` in `src/frappe/useFrappeList.tsx`):
- `in_list_view` — default visible columns; `in_standard_filter` — quick filters (`src/frappe/meta.ts`).
- `title_field` — Subject column; `search_fields` — default search fields (title + search fields + ID).
- `sort_field` / `sort_order` — default sort.
- `allow_import` — needed for the Import entry (`canImport`, `src/frappe/services/permissions.ts`).
- `quick_entry` + `reqd` / `allow_in_quick_entry` fields — Quick Entry eligibility (see below).
- `is_submittable`, the active Workflow (`__workflow_docs`) and `status` — the indicator and Submit/Cancel/workflow actions.
- `image_field` — Image view; Date/Datetime fields — Calendar view; Select fields or a Kanban Board — Kanban view
  (`src/frappe/views/availableViews.ts`).
- List View Settings (read with `get_list_settings` unless `listSettings={false}`): `total_fields`, `allow_edit`,
  `disable_auto_refresh`, `disable_comment_count`, `disable_sidebar_stats`.

## Permissions
The client mirrors; the server decides. Rights come from `session.roles` + DocType permissions (`usePermissions`).
Unknown rights deny (no session → no create button, no bulk actions).

| Feature | Client gate (mirror) | Server enforcement |
|---|---|---|
| Rows | none | `reportview.get` returns only readable rows; unreadable permlevel fields are stripped. |
| Add / empty-state create | level-0 `create` | `savedocs` / `insert`. |
| Bulk Delete / Submit / Cancel / Edit / Assign | `bulk.permissions` (default: the user's level-0 rights) | Each bulk method checks per document. |
| Export | always offered (Desk); opt-in `bulk.exportNeedsRight: true` requires `export` | Exporter refuses without the right; the dialog shows the refusal. |
| Import | `allow_import` + System Manager or `import` right | Data Import checks again. |
| User/Role Permissions, Customize, List Settings | System Manager (incl. Administrator) | Desk pages / methods check again. |
| "Is Global" saved filter | System Manager | `List Filter` insert. |

`bulk.rowGuard(kind, row, name)` lets the host leave documents out before an action (return a reason or `true`).
It only narrows; skipped documents are named in the outcome line and never sent. `bulk.rights` adds an extra right per
action (e.g. `{ assignment_rule: "write" }`). `bulk.docstatusAware` sends Submit only for drafts and Cancel only for
submitted rows. Source: `src/frappe/list/FrappeBulkActions.tsx`, `src/frappe/list/bulk.ts`.

## Callbacks / events
- `bulk.onDone(kind, outcome, names, action?)` after each action (also failures); `bulk.onError(error, kind)` on a throw.
- `onLikeError(error, row)` — a like toggle failed (Desk is silent).
- `serverStorage.savedFilters.onFallback(reason, error?)` — a filter was kept in this browser (`"unreadable" | "refused" | "no-user"`).
- `create.onCreated` is internal: after Quick Entry saves, the list reloads (`invalidateFrappeList`).
- Core events pass through: `onRowClick`, `onSelectionChange`, `rowActions`, `bulkActions`, `onActionsOpenChange`.

## Quick entry
`create` with neither `render` nor `onCreate` opens `FrappeQuickEntry` when `quickEntryFields(meta).eligible` is true;
otherwise it calls `create.onOpenFullForm(newDoc)`. `create.quickEntry: false` always goes to the full form.
`quickEntryFields` (exported in rc.4, `src/frappe/form/model/quickEntry.ts`) returns `{ eligible, fields, reason? }`
with `reason` `"not-quick-entry" | "mandatory-table" | "no-fields"` — use it to decide a header button without
mounting the list. New documents start with the list's `=` filters on editable fields.

## Views
`FrappeViews` (`src/frappe/views/FrappeViews.tsx`) switches List, Report, Image, Kanban and Calendar for one DocType,
using `availableViews(meta)`. Dashboard, Gantt, Inbox, Tree and Map are not implemented. Per-view props go in `list`,
`report`, `image`, `kanban`, `calendarView`; `bulk` is shared. Calendar needs a field map (`calendar` prop) or guesses
one from Date fields. See [views.md](../components/views.md).

## Backend endpoints / whitelisted methods expected
Exact strings from `src/frappe/useFrappeList.tsx`, `src/frappe/list/*`, `src/frappe/views/*`:
- Meta and rows: `frappe.desk.form.load.getdoctype`, `frappe.desk.reportview.get`, `frappe.desk.reportview.get_count`,
  `frappe.desk.listview.get_list_settings`. (The generic `client.getList` uses `frappe.client.get_list`; the list does not.)
- Storage: `frappe.client.get_list` / `frappe.client.insert` / `frappe.client.delete` on `List Filter`;
  `frappe.model.utils.user_settings.save`.
- Sidebar: `frappe.desk.listview.get_group_by_count`, `frappe.desk.reportview.get_sidebar_stats`.
- Like: `frappe.desk.like.toggle_like`.
- Bulk: `frappe.desk.reportview.delete_items`, `frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs`,
  `frappe.desk.form.assign_to.add_multiple`, `frappe.desk.form.assign_to.remove_multiple`,
  `frappe.automation.doctype.assignment_rule.assignment_rule.bulk_apply`, `frappe.desk.doctype.tag.tag.add_tags`
  (override with `bulk.tagsMethod`), `frappe.model.workflow.get_common_transition_actions`,
  `frappe.model.workflow.bulk_workflow_approval`, `frappe.utils.print_format.download_multi_pdf`,
  `frappe.utils.print_format.download_multi_pdf_async`.
- Export / Import: `frappe.core.doctype.data_import.data_import.download_template`, `frappe.desk.reportview.export_query`
  (report export), and `DATA_IMPORT_METHODS` (`frappe.core.doctype.data_import.data_import.*`, `upload_file`,
  `frappe.desk.form.save.savedocs`).
- List Settings dialog: `frappe.desk.doctype.list_view_settings.list_view_settings.save_listview_settings`.
- Views: `frappe.desk.doctype.kanban_board.kanban_board.get_kanban_boards`,
  `frappe.desk.doctype.kanban_board.kanban_board.update_order_for_single_card`, `frappe.client.get` (Kanban Board),
  `frappe.desk.calendar.get_events`, `frappe.client.set_value` (Report inline edit, Kanban move without a board).
- Realtime event: `list_update`.

## Arabic/RTL + mobile notes
- Strings come from the message catalogue in English and Arabic; the DocType name is shown translated through the
  provider's translations. Field labels come from the server untranslated: pass `fieldLabels` (`{ en, ar }`) if needed.
- Bulk labels accept `{ en, ar }` (`bulk.labels`).
- Mobile: owner decision (round 3): phones get **stacked cards, not sideways scrolling**. rc.4 makes that the default
  (RESPLIST's change, listed under rc.4 default changes); on rc.3 and earlier the default `layout` is `"table"`
  (`src/list/parts/ListTable.tsx`), so pass `layout="auto"` (cards below 768 px) or `"cards"` to be explicit on any
  version. `ColumnDef.mobile` picks the card title (`"primary"`) or hides a column (`false`).

## Tests / evidence level
Simulated only: `tests/frappe-list*.test.tsx`, `tests/bulk-p36b.test.tsx`, `tests/gap09-bulk.test.tsx`,
`tests/frappe-views-*.test.tsx` run against `createFixtureTransport` (`@solvfast/ui/frappe/testing`). That is level-3
evidence (simulated backend). Nothing here is verified against a real Frappe site.

## Links to deep docs
- [docs/components/list.md](../components/list.md) — requests, List View Settings, saved filters, indicator, bulk, import/export, realtime, core `ListView`.
- [docs/components/views.md](../components/views.md) — Report, Image, Kanban, Calendar.
- [docs/CONSUMING.md §4](../CONSUMING.md) — core List View setup.
- [docs/LIMITATIONS.md](../LIMITATIONS.md) — List View and Frappe-layer limits.
