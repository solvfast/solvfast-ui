# Guide: Frappe forms (`FrappeForm`, `FrappeFormView`, `FrappeField`, `FrappeQuickEntry`)

Status: 0.11.0-rc.4 (in progress). Evidence is unit tests and the in-package simulated backend. Nothing here has been
checked on a real site.

## Purpose
Show and edit one Frappe document the way Desk does: layout from the DocType, field rules, permissions, Save / Submit /
Cancel / Amend, workflow actions, and server errors. No Desk Client Scripts run; app logic goes in `events` (formEvents).

For a **record page** use `FrappeRecordPage` ([record-page.md](./record-page.md)) or `SayrRecordPage`
([sayr-record-page.md](./sayr-record-page.md)). Both host `FrappeForm` as their form engine. `FrappeForm` alone (with
`FrappeFormSidebar` in `aside`) is the specialised Desk-style form (Desk parity; Showcase `#desk-form`). On phones its
`aside` stacks unless you pass `phoneAside="sheet"`.

| Component | Use it when | Source |
|---|---|---|
| `FrappeForm` | Normal case: load meta + doc by name and save through the provider's client. | `src/frappe/form/FrappeForm.tsx` |
| `FrappeFormView` | You already have the bundle and the doc and own the saving. No fetching. | `src/frappe/form/FrappeFormView.tsx` |
| `FrappeField` | One field control outside a full form (needs a provider, or `FrappeLocalForm`). | `src/frappe/form/FrappeField.tsx` |
| `FrappeQuickEntry` | Desk's Quick Entry dialog for a new record. | `src/frappe/form/FrappeQuickEntry.tsx` |
| `quickEntryFields(meta)` | Decide a "New" button (dialog or full page) without mounting a list. New export in rc.4. | `src/frappe/form/model/quickEntry.ts` |

## Import
```ts
import {
  FrappeForm, FrappeFormView, FrappeField, FrappeQuickEntry, FrappeFormServices,
  quickEntryFields, useMetaBundle, useUnsavedChangesBlocker,
} from "@solvfast/ui/frappe";
```
All names come from `src/frappe/form/index.ts`, `src/frappe/hooks/index.ts` and `src/frappe/index.ts`. Mount them under
`FrappeProvider` (see [frappe-provider.md](./frappe-provider.md)).

## Minimal example
```tsx
// Saved record. Omit `name` (or pass "new-…") for a new document with Desk's defaults.
<FrappeForm
  doctype="Customer"
  name={routeName}
  events={{
    validate(frm) {
      if (!frm.doc.customer_name) frm.validated = false; // abort the save, as Desk's frappe.validated = false
    },
  }}
  onSaved={(doc, action) => navigate(`/customers/${encodeURIComponent(doc.name)}`)}
  onRenamed={(newName) => navigate(`/customers/${encodeURIComponent(newName)}`)}
  menu={{ onDeleted: () => navigate("/customers") }}
  gridParity
  fieldTypeParity
/>
```

Quick Entry from a header button:
```tsx
const bundle = useMetaBundle("Customer").data;
const quick = bundle ? quickEntryFields(bundle.meta).eligible : false;

<FrappeQuickEntry
  doctype="Customer"
  open={open}
  onOpenChange={setOpen}
  onCreated={(doc) => navigate(`/customers/${doc.name}`)}
  onOpenFullForm={() => navigate("/customers/new")}
/>
```
When `quick` is false, route to the full form instead. Without `onOpenFullForm` a not-eligible DocType shows the whole
form in the dialog (`src/frappe/form/FrappeQuickEntry.tsx`).

## Props that matter

`FrappeFormProps` extends `FrappeFormViewProps` minus `bundle`, `doc`, `docinfo`, `permissions`, `onSave`,
`onCancelDoc`, `menu` (`src/frappe/form/FrappeForm.tsx`).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `doctype` | `string` | required | The DocType. |
| `name` | `string` | none | Saved document name. Omitted or `new-…` opens a new document. |
| `newDocDefaults` | `DefaultsContext` | provider's `userDefaults` | Route options, user defaults, typed name for a new document. |
| `events` / `childEvents` | `FormEvents` | none | formEvents: `validate`, `before_save`, `before_submit`, `before_cancel`, `before_workflow_action`, `after_save`, `refresh`, field changes. Returning `false` or setting `frm.validated = false` stops an abortable event (`src/frappe/form/events.ts`). |
| `onSaved` | `(doc, action) => void` | none | After Save / Submit / Update / Cancel. |
| `onDirtyChange` | `(dirty) => void` | none | For your router's leave guard. See also `useUnsavedChangesBlocker`. |
| `menu` | `boolean \| FrappeFormMenuOptions \| ReactNode \| fn` | on | The "⋯" menu (`FrappeRecordMenu`). `false` removes it. Options include `onDeleted`, `onDuplicate`, `onNew`, `menuTargets`, `shortcuts`, `onOpened`. |
| `connections` | `boolean \| FrappeFormConnectionsOptions` | on when the DocType has a dashboard | Connections tab. `hideWhenEmpty` (rc.3) hides it with no linked records. |
| `realtime` | `RealtimePort` | provider's | `doc_update`: a clean form refreshes; a dirty one shows "modified after you opened it" with Reload. |
| `onOpenFullForm` | `(doc) => void` | none | Quick Entry's "Edit Full Form". |
| `onRenamed` | `(newName) => void` | none | Rename from the title dialog (and the menu when the menu has no `onRenamed`). |
| `viewOnly` | `boolean` | false | Every field read-only, no Save. Workflow actions, Submit / Cancel and the menu stay. |
| `sectionEdit` / `editScope` | `boolean` / `"section" \| "record"` | off | Read until opened for editing (record pages). |
| `stateInHeader` | `boolean` | false | The host shows the state; no indicator in the toolbar. |
| `fieldFilter` / `renderField` | functions | none | Hide fields; replace a field's control. |
| `extraTabs` | `{ key, label, render }[]` | none | Extra tabs after Connections. |
| `hotkeys` | `boolean` | true | Ctrl/Cmd+S runs the visible primary action; Ctrl/Cmd+Z / Shift+Z / Y undo and redo. |
| `gridBulkEdit` | `boolean` | off | Desk's grid CSV Download / Upload on Table fields with `allow_bulk_edit` (rc.1). |
| `fieldTypeParity` | `boolean` | off | Copy on code-like fields, JSON check, Markdown/HTML preview, Password show/hide; rc.3 adds Currency symbol, Phone country picker, Barcode generator, Select `sort_options`, Date min/max. |
| `gridParity` | `boolean` | off | Paste rows from a spreadsheet and drag rows by the handle (rc.3). |

The same three opt-ins can be set for a whole subtree with `FrappeFormServices`
(`src/frappe/form/services.tsx`):
```tsx
<FrappeFormServices value={{ gridParity: true, fieldTypeParity: true, gridBulkEdit: true }}>{children}</FrappeFormServices>
```
`FrappeFormServices` also overrides `searchLink`, `validateLink`, `formatValue`, `translate`, `pageLength`,
`canCreate`, `onCreateNew`, `linkHref`, `onOpenLink`, `getLinkTitle`, `evaluator`. An override of `canCreate` or
`linkHref` replaces the built-in permission check: your function decides alone.

`FrappeFormView` additionally needs `bundle`, `doc`, `onSave(doc, action)` and `permissions`. Without `permissions`
it denies everything and shows "Read only" (`src/frappe/form/FrappeFormView.tsx`). `FrappeForm` passes
`usePermissions` for you.

## Required DocType metadata
Read from `frappe.desk.form.load.getdoctype` (meta + child DocTypes + `__workflow_docs`):
- Layout: field order, Tab Break / Section Break / Column Break, `collapsible`, `collapsible_depends_on`.
- Field rules: `reqd`, `read_only`, `hidden`, `permlevel`, `allow_on_submit`, `set_only_once`, `fetch_from`,
  `default`, `options`, `depends_on`, `mandatory_depends_on`, `read_only_depends_on`
  (`src/frappe/form/model/depends.ts`). `mandatory_depends_on` replaces a static `reqd`. The server does not enforce
  any `*_depends_on`; it enforces static `reqd` only.
- Expressions: `eval:` code runs in an interpreter, not `new Function`. Unsupported expressions are listed at load and
  never evaluated (docs/components/forms.md §8).
- Header and actions: `title_field`, `autoname`, `allow_rename`, `image_field`, `is_submittable`, `quick_entry`
  (Quick Entry also needs `reqd` / `allow_in_quick_entry` fields and no mandatory Table).
- Connections: the DocType's dashboard (`connectionsFromMeta`).
- Field types: see docs/components/frappe-field-types.md. Some types are partial or read-only.

## Permissions (client mirrors, server enforces)
- Rights per permlevel come from `usePermissions` (`src/frappe/hooks/usePermissions.ts`): the DocType's DocPerm rows ×
  `session.roles`, plus `docinfo.permissions` for a saved doc. Field status follows Desk's ladder
  (`fieldDisplayStatus`, `src/frappe/services/permissions.ts`): no read at the field's permlevel hides it; read without
  write shows it read-only; submitted docs are read-only except `allow_on_submit`.
- No roles in the session means missing information, and missing information denies: read-only form, no Save.
- Toolbar buttons follow Desk's action matrix (`src/frappe/form/model/actions.ts`): Submit needs `submit` and
  `is_submittable`; Cancel needs `cancel`; Amend needs `amend` and `create`.
- The server still decides every save, submit, cancel and workflow action. A refusal comes back as a `FrappeError`
  and is shown by `FrappeErrorState` (see [errors-and-feedback.md](./errors-and-feedback.md)).

## Submit, Cancel, Amend and workflow
Owner decision: plain Frappe apps use Frappe's Submit / Cancel / Amend and Frappe Workflow. Sayr apps use Sayr
Lifecycles (see [sayr-record-page.md](./sayr-record-page.md)); do not build a lifecycle with Frappe Workflow there.
- Submit asks "Permanently Submit {name}?", runs `before_submit`, then saves with action `Submit`.
- Cancel runs a pre-flight: submitted linked documents are listed, with "Cancel All" only when the user may cancel
  them (`canCancelDoctype`). Then `frappe.desk.form.save.cancel`; with a workflow, the state field and value are sent.
- Amend opens a local copy (`amendDoc`) and is disabled when the document was already amended.
- With an active workflow and a clean saved doc, `FrappeWorkflowActions` replaces Save / Submit / Cancel. It runs
  the mandatory check and `before_workflow_action` first, then `apply_workflow`, then `after_workflow_action`.
- A 417 (`TimestampMismatchError`) keeps the user's edits and offers Reload.

## Callbacks / events
`onSaved`, `onDirtyChange`, `onRenamed`, `onOpenFullForm`, `onAmend` / `onAmended`, `controllerRef` (the `frm`
object), and formEvents through `events` / `childEvents`. `FrappeQuickEntry`: `onCreated`, `onOpenChange`,
`onOpenFullForm`. Full list: docs/components/forms.md §9.

## Backend endpoints / whitelisted methods
Exact strings from `src/frappe/client.ts`, `src/frappe/form/**` and `src/frappe/hooks/**`:

| Method | When |
|---|---|
| `frappe.desk.form.load.getdoctype` | Meta bundle. |
| `frappe.desk.form.load.getdoc`, `frappe.desk.form.load.get_docinfo` | Load a document and its docinfo. |
| `frappe.desk.form.save.savedocs` | Save, Submit, Update (action argument). Quick Entry saves this way too. |
| `frappe.desk.form.save.cancel` | Cancel. |
| `frappe.desk.form.linked_with.get_submitted_linked_docs`, `frappe.desk.form.linked_with.cancel_all_linked_docs` | Cancel pre-flight and "Cancel All". |
| `frappe.client.is_document_amended` | Disable Amend when already amended. |
| `frappe.model.workflow.get_transitions`, `frappe.model.workflow.apply_workflow` | Workflow actions. |
| `frappe.model.rename_doc.update_document_title` | Title / rename dialog in the form header. |
| `frappe.client.validate_link`, `frappe.desk.search.search_link`, `frappe.desk.search.get_link_title` | Link fields. |
| `frappe.core.api.file.get_max_file_size` | Attach fields. |
| `frappe.geo.country_info.get_country_timezone_info` | Phone country picker (`fieldTypeParity`). |

The "⋯" menu and Connections tab call more methods; see [record-page.md](./record-page.md).

## Link Advanced Search and optional controls (rc.4)
- `FrappeLinkSearchDialog` (`src/frappe/search/FrappeLinkSearchDialog.tsx`): Desk's link selector — search text, the
  target's standard filters (`in_standard_filter` Data / Link / Select fields), More (+20 rows), pick → `onSelect(value)`.
  It calls `frappe.desk.search.search_link` through the client, so pass the field's `get_query` result and reference
  DocType as `searchOptions` to get the same results as the dropdown. Each opening starts from `initialText` with no
  filters. Labels are inline en/ar (`labels` overrides). The Link field's dropdown does not offer it yet (request R-Y7):
  open it from your own button.
  ```tsx
  <FrappeLinkSearchDialog doctype="Customer" open={open} onOpenChange={setOpen} initialText={typed}
    searchOptions={{ filters: { disabled: 0 }, referenceDoctype: "Sales Order" }} onSelect={(v) => set("customer", v)} />
  ```
- Code highlighting and a Geolocation map are separate optional entries (`@solvfast/ui/fields/code`,
  `@solvfast/ui/fields/map`) — see [optional-fields.md](./optional-fields.md). FrappeField keeps its built-in controls
  until the field-control registry (request R-Y3) lands.

## Arabic / RTL and mobile
- Labels are translated with the bundle's `__messages`, then the provider's `translations`
  (`FormServices.translate`). Direction comes from `ThemeProvider` (`useLocale().isRTL`).
- Columns collapse to one column below the `sm` breakpoint (`grid-cols-1 sm:grid-cols-…` in
  `src/frappe/form/FrappeFormView.tsx` and the child-table row editor in `src/frappe/form/FrappeChildTable.tsx`).

## Tests / evidence level
Simulated backend (`createFixtureTransport` from `@solvfast/ui/frappe/testing`) with real Frappe 15.110 metadata:
`tests/frappe-form.test.tsx`, `tests/frappe-form-integration.test.tsx`, `tests/frappe-form-p35.test.tsx`,
`tests/frappe-form-model.test.tsx`, `tests/frappe-quick-entry.test.tsx`, `tests/gap10-form.test.tsx`,
`tests/r4-dsgaps.test.tsx`. This is level-3 evidence, not proof on a real site. Open items needing a real site are in
docs/components/forms.md §12.

Note: docs/components/forms.md §12 still lists "No Connections dashboard" and "No ... rename dialog, Duplicate menu";
the current `FrappeForm` source has the Connections tab, the record menu and a title rename dialog. Trust the source.

## Links
- docs/components/forms.md (full behaviour, formEvents, evaluator, limits)
- docs/components/frappe-field-types.md (field type coverage, stored formats)
- docs/FRAPPE.md, docs/LIMITATIONS.md
- [record-page.md](./record-page.md), [errors-and-feedback.md](./errors-and-feedback.md), [family-and-type-config.md](./family-and-type-config.md)
