# Known limitations — @solvfast/ui 0.7.0-dev.4 (unreleased)

What this version does **not** do, has **not** been verified, or does differently on purpose. The row-by-row status of the
Form View and List View requirements is in `docs/audit/p35/COVERAGE.md` (repository only).

## Validation status

**No authenticated real-site validation has been done.** No write of any kind has been verified on a real Frappe site,
and no restricted user has been tested on one. "COMPLETE" in the coverage matrix means "a test exercises it", never
"verified on a site".

**Real-site validation: prepared, not run** (P36). A guarded validation against a Frappe 15 staging site is ready in the
repository — the requirement matrix `docs/audit/p36/VALIDATION-MATRIX.md`, the runner `e2e/frappe-site/run-matrix.mjs`,
staging seed / teardown scripts — but nothing has run: it **requires an owner-approved, isolated staging site** (own
database, credentials, Redis and workers; never a production site — the scripts refuse production names and loopback).
Until it runs, every real-site result is BLOCKED. P36 batch 2 (0.7.0-dev.3) added 16 catalogue tests for its server paths
(11 + 5 for the Attach Image control; 91 in all); none has run. The P36c owner-decision batch (0.7.0-dev.4) added 3
more (V-IMAGE-2, F-SB-ASSIGN-2, V-REPORT-3; **94 in all**); none has run. P36c evidence is jsdom + the simulator only.

| Area | Evidence |
|---|---|
| Core 0.1–0.3 (theme, primitives, shell, List View) | Unit tests, pixel parity with Sear's real components, clean installs (Tailwind and no-Tailwind) |
| Core additions 0.4–0.7 (fields, record components, Export / Import dialogs, views, sidebar, record menu, e-mail composer, file dropzone, …) | Unit tests in jsdom and a Showcase smoke render (jsdom). No pixel parity, no manual screen-reader pass; 0.7.0-dev additions have not been checked in a real browser |
| Frappe layer — read paths | Replayed from **recorded real Frappe 15.110 responses** and anonymous HTTP (`tests/real/sada-real.test.tsx`): meta, list rows, counts, link search / validation, document load, the 403 / 417 envelopes |
| Frappe layer — everything else | **Simulator only** (`@solvfast/ui/frappe/testing`) or stub transports — see the next section |
| Frappe layer — an authenticated real site | **Not done.** Prepared, not run (P36): matrix, guarded staging seed / teardown and runner in `docs/audit/p36/` and `e2e/frappe-site/` (repository only); needs an owner-approved isolated staging site |

## Simulator-only areas

The simulator answers from memory. It models Frappe's request and response shapes and an opt-in permission engine
(roles, DocPerm, `if_owner`, User Permissions, sharing, permlevel), but not Frappe's naming, server validation, hooks,
SQL or every permission rule. These behaviours have **only** simulator (or stub) evidence:

- **Every write:** form Save / Submit / Update / Cancel / Cancel All / Amend, Quick Entry save, delete, rename, workflow
  apply and bulk approval, assignment, comments, tags, likes, list bulk actions (Edit, Submit, Cancel, Delete, Assign,
  Clear Assignment, Assignment Rule, Add Tags), Print, e-mail sending, reminders, List View Settings, saved filters
  (`List Filter`), `user_settings`, Data Import, Report view inline edit (`frappe.client.set_value`), Kanban moves
  (`update_order_for_single_card`), `upload_file`.
- **Every batch-2 server path (0.7.0-dev.3):** bulk Submit / Cancel from the Report view
  (`submit_cancel_or_update_docs`); the Form Sidebar — `assign_to.add` / `close` / `remove`, `upload_file` incl. the JSON
  `library_file_name` / `file_url` forms (never run: the source says `upload_file` reads them from a JSON body),
  `frappe.desk.form.utils.remove_attach`, `tag.add_tag` / `remove_tag` / `get_tags`,
  `frappe.core.api.file.get_files_by_search_text`; sharing (`frappe.share.get_users` / `add` / `set_permission`); likes
  from the sidebar (`toggle_like`); comments (`add_comment`, `update_comment`, `update_comment_publicity`,
  `frappe.client.delete` on Comment, Mention notifications); Global Search (`frappe.utils.global_search.search` — the
  simulator has no MyISAM ranking, stopwords, minimum word length or 15-minute index lag, and with no Global Search
  Settings single in the store every DocType with a global-search field is searchable); the Attach / Attach Image control
  (`FrappeAttachField`) — `upload_file` with `fieldname` and a `new-…` docname, `optimize`, the Library / Link forms,
  `frappe.core.api.file.get_max_file_size`, `remove_attach` on Clear and the save that follows (see "Attach / Attach Image"
  below).
- **Every P36c server path (0.7.0-dev.4):** the Image view's bulk writes (the List view's methods, from checked cards);
  Assign To User Group — the group search (`search_link` on User Group) and the members read (`frappe.desk.reportview.get_list`
  on User Group Member with `parent_doctype: "User Group"`, `limit: 20`), answered by the sidebar wrapper's
  `childTableList` (has_child_permission: a valid parent, then read on it). Not simulated: User Permissions on the member
  rows, the table field's permlevel. Since 0.7.0-dev.4 `createFixtureTransport` ships Frappe's **User Group** and **User
  Group Member** metas by default (`BUILTIN_FIXTURE_META`), so a consumer test that counted the built-in metas or relied on
  "DocType User Group not found" sees them.
- **Simulator wrappers still needed for batch 2:** the built-in docinfo answers `attachments: []` / `tags: ""` and
  `files.upload` refuses everything but Data Import unless the transport is wrapped in `withSimulatedSidebar` (exported
  from `@solvfast/ui/frappe/testing`); the built-in bulk handler does not refuse Cancel for submitted back links — the
  opt-in `bulkUpdateHandler` does (it also goes through the form path and its permission checks).
- **Server reads and aggregates no recorded response covers:** sidebar counts (`get_group_by_count`,
  `get_sidebar_stats`), connection counts (`get_open_count`), Kanban boards (`get_kanban_boards`, the board document),
  `calendar.get_events`, print preview HTML (`get_html_and_style` — the simulator returns a labelled placeholder), Email
  Templates (`get_email_template`), `reportview.get` with child-table columns or an Attach Image column, getdoc's
  `_link_titles` and the MandatoryError body (both shaped in the tests from Frappe's source), `download_template` and
  `export_query` (unapproved read / writes an Access Log).
- **Not simulated at all:** `frappe.utils.print_format.download_pdf` (form PDF — only the URL shape is tested).
- **Realtime:** the tests use a fake port / host-fed hub. `createSocketRealtime` follows Frappe 15.117's room protocol
  (`realtime/handlers/frappe_handlers.js`); a live socket.io session on a site has not been run by the package's tests.
  0.11.0-rc.1 adds named events (`on` / `subscribeEvent`, `subscribeTask`), `createManualRealtime`, `FrappeProvider
  realtime` (lists, views, forms, the provider's progress dialog), `FrappeProgressDialog` and `useFrappeNotifications`;
  no nginx path has been exercised.
- **Permissions with restricted users, User Permissions and sharing:** simulator and recorded role lists only.

## Not implemented

**List views.** Gantt, Dashboard, Map, Tree and Inbox are not implemented and never offered by the view switcher
(`availableViews` reports them unavailable):

| View | Why not |
|---|---|
| Gantt | Desk's configuration is app JavaScript (`frappe.views.calendar[doctype]` field map with progress and dependencies), not meta; it needs a Gantt renderer and `update_event` writes |
| Dashboard | needs Dashboard Chart / Number Card documents and chart sources outside the DocType meta; the Core `chart/` and `cards/` exist but there is no Frappe adapter |
| Map | needs a map library and a tile server, plus `get_coords_method` (app JavaScript) or location fields; low relevance |
| Tree | tree settings are app JavaScript (`frappe.treeview_settings`) with `get_children` / `add_node`; only the nested-set filter operators exist |
| Inbox | applies to Communication only and depends on Email Accounts; low relevance |

The implemented views are partial: **Report** has no Report Builder `save_report`, no SQL aggregate group-by, no
charts, no multi-column sort and no column widths, and inline editors exist only for `INLINE_EDIT_TYPES` (Desk edits any
fieldtype); **Calendar** is a month view only (no week /
day view, no event drag / resize, no Calendar View documents, no time-zone conversion; in `reportview` mode rows without
an end date are left out); **Kanban** cannot create a board, add / archive / reorder columns or edit Kanban Settings;
**Image** has no gallery / zoom. In `FrappeViews` the List view's filters and sort carry into the other views
(`onQueryStateChange`).

**Form View.** Grid CSV download / upload; e-mail preview (and schedule, signature, reply-all); Markdown / HTML Editor
previews and a code editor; real controls for Signature, Geolocation, Barcode and Icon (shown read-only and reported);
Datetime time-zone conversion while editing (seconds are dropped); the currency symbol from `df.options`; Fold
("Show more"); placeholders on non-Data controls; naming-series preview; the rename *title* path
(`update_document_title`); a Submit step after a Quick Entry save; Client Scripts (use `formEvents`, decision D-24).

**List View.** Desk's 90-day recency filter on large tables; unseen rows in bold; "Edit DocType"; the sidebar's "Edit"
modal for group-by fields (they are read from `user_settings`, not editable); In / Not In on Date fields; "Load more" for
ungrouped lists (they page).

## Frappe layer — behaviour notes

- **Auth:** same-origin session cookie + CSRF only. Other schemes need a custom `transport`.
- **Permissions (rule 9):** without `session.roles` nothing is granted beyond the server's `docinfo.permissions` for a
  saved document; a new document, and a form without permission information, are read-only; create buttons, menu entries
  and Link "Create a new X" stay hidden. The Administrator user is treated as Frappe 15.110 does (every role).
- **One `or_filters` list:** with "Match any" filters, search narrows to the title field (the list says so). OR queries
  cannot be saved (`List Filter`, `user_settings`) or written to the URL.
- **Grouping** is client-side over loaded rows (chunks of 200, "Load more"); counts are exact once all rows are loaded.
  Server counts are in the opt-in group-by sidebar (`sidebar`).
- **Labels:** DocField labels and Select values are shown as defined on the server; pass `fieldLabels` / curated columns
  for translations.
- **Datetime filters** compare in the server's time zone, as Frappe does.
- **Realtime** is a full reload on `list_update` (Desk refreshes changed names only).
- **Selection layout:** `selectionMode` defaults to `"header"` (Desk's layout: "{n} items selected" in the header, the
  primary action replaced by the Actions menu; since 0.7.0-dev.2). `"bar"` is an opt-in that is not Desk's layout; in bar
  mode `bulkActions` get row objects for the current page only. Not reproduced: Desk's Shift+↑/↓ row checking and
  drag-select; a partial select-all shows as indeterminate (Desk: unchecked); in server mode a new query clears the
  selection; realtime updates are paused while rows are selected (actions that keep the selection reload explicitly).
- **Select all matching** (header mode) runs only query-based actions (Export by filter); name-based actions are disabled
  with a reason.
- **Print:** list background PDFs need the host's `subscribeTask` to see completion; the draft / cancelled rules need the
  site's Print Settings from the host.
- **Report view inline edit** follows Frappe 15.110's report view by default (`editable="desk"`, since 0.7.0-dev.2):
  `read_only_depends_on` is evaluated on the loaded row on a DocType without a Table field and ignored with one; the
  write right is Desk's `can_write` (level-0 write **or create**) and the field's permlevel is not checked — so the editor
  can appear where the server then refuses (create-only user: 403) or silently resets the value (permlevel without
  write). `editable="strict"` adds those checks on the client. Expressions that use more than `doc` are outside the
  package's interpreter.
- **Quick Entry** saves through `savedocs` (Desk: `frappe.client.save`).
- **Kanban** with a filtered list: the server's `update_order_for_single_card` pops `old_index` blindly
  (kanban_board.py:147-151), as on Desk.
- **Import:** not reproduced — Google Sheets, "Report Error", changing the import type after creation.
- **Form ⋯ menu (default on, `menu={false}` opts out):** Rename and Delete call the server but do not re-route — the host
  routes with `onRenamed` / `onDeleted`. Duplicate and New open an unsaved document in the same form; it lives in
  FrappeForm state (a remount or a change of the `name` prop drops it, as for Amend) and the form keeps its `name` prop —
  route with `menu.onOpened`. Reload is not offered for a new document or a local copy.
- **Connections tab** (default on when the DocType has a dashboard, `connections={false}` opts out): a form without Tab
  Breaks therefore shows a "Details" + "Connections" tab bar.
- **List create** (`create={{ … }}` without `render` / `onCreate`): Quick Entry for eligible DocTypes; a DocType that is not
  eligible goes to `create.onOpenFullForm`, and without it the Quick Entry dialog shows the whole form (Desk would route).
- **User defaults:** `FrappeProvider` applies `boot.userDefaults` to new documents (`userDefaults={false}` opts out);
  `remember_last_selected_value` is not reproduced.
- **Report view bulk actions** (`FrappeReportView bulk`, since 0.7.0-dev.3) are opt-in, as in `FrappeListView`; Desk
  always shows the checkboxes. A document shown on several Report rows (one per child-table row) is sent once — Desk sends
  one name per checked row and the server reports the repeat as failed — kept as an intended deviation (owner decision,
  0.7.0-dev.4) and pinned by tests for every name-taking action (`tests/views-p36c.test.tsx` P36C.views.20–31). No
  `task_id` progress bar.
- **Image view bulk actions** (`FrappeImageView bulk`, since 0.7.0-dev.4) are opt-in, as in the List / Report views (Desk
  always shows the card checkboxes). Differences from Desk's Image view: a selection strip above the cards (select-all on
  the page, "{n} items selected", Clear) that Desk's Image view does not have (its header is commented out); the card
  checkbox stays on phones (Desk hides it, `hidden-xs`); the rows request `docstatus`, so Print works on submittable
  DocTypes (Desk's image rows carry none, so its Print refuses every card for non-Administrators); no shift-click range
  select; "Add {DocType}" is the host's `primaryAction` (no built-in create / Quick Entry). Like heart, gallery and
  `get_attached_images` are still not reproduced.
- **Form Sidebar** (`FrappeFormSidebar`, since 0.7.0-dev.3; the Desk-style form's sidebar, not the record page rail):
  the host places it (`FrappeFormView` does not mount it); stacked under the form on phones unless the form opts in to
  `phoneAside="sheet"` (0.12.0); no sidebar image, Follow / Followed by, Reviews (energy points), auto-repeat, page views or
  sidebar extension (0.11.0-rc.1: Follow / Followed by, Seen by + view count, header image change and See on Website exist
  as opt-in `SayrRecordPage railExtras`; 0.12.0: Followed by / Seen by / Likes also as opt-in `FrappeRecordPage`
  sections; not in `FrappeFormSidebar`; simulator only); uploads show waiting / uploading / uploaded / failed but no percentage
  (`fetch` has no upload progress); no Google Drive; the Library tab is a text search
  (`get_files_by_search_text`), not Desk's folder tree. Attach "+" and tag editing are offered to every reader, as Desk;
  the server refuses without write. `disable_document_sharing` is not read from the site: pass `sharingDisabled`.
  Since the Attach Image merge the sidebar's uploader shares `AttachDialog`'s thumbnails, public-file warning, Crop and
  Camera, and offers Desk's per-image Optimize (FileUploader's `allow_toggle_optimize` default; forwarded as `optimize`).
- **Global Search** (`GlobalSearchBar` + `useFrappeGlobalSearch`, since 0.7.0-dev.3): not reproduced — calculator,
  random password, `#tag` search, Help table, executables (Background Jobs), Marketplace rows; `desk_settings.search_bar`
  gating is the app's choice to render the bar. The awesome bar's rows come from the boot lists the app passes
  (`deskSearchBootFrom(frappe.boot)`); a boot without `can_read` / `can_create` lists (e.g. a custom page boot) yields
  pages and recents only. Recents are in memory per tab, as Desk's `route_history`.
- **Assign To User Group** (since 0.7.0-dev.4; `FrappeAssignTo layout="sidebar"` `userGroups`, list / report Actions →
  Assign To `bulk.userGroups`, both default on): picking a group **replaces** the users to assign with its members and
  unticks Assign to me, as Desk (assign_to.js:142-160) — not a merge with users already picked. Desk reads the members with
  `frappe.db.get_list`'s default limit, so only a group's **first 20 members** are assigned (reproduced). Differences: a
  repeated member row is listed and sent once (Desk sends it twice; the server answers "Already in … ToDo list"); a status /
  "has no members" line under the field; a refused read shows the server message under the field and keeps the list (Desk:
  modal msgprint); a known full name replaces the user id in the pill. The opt-in bar's `AssignPicker` popover has no group
  field. `FrappeBulkActions`' user search still lacks Desk's `{user_type: "System User", enabled: 1}` filter (pre-existing).
- **LinkInput picker mode** (opt-in, since 0.7.0-dev.3; reviewed in 0.7.0-dev.4 against Desk): a plain Space on a filled,
  closed box with nothing typed opens the full list (Desk's Select is a native `<select>`); once the list is open, while
  typing, on an empty box or with a modifier, Space types. Every keyboard open (Enter / ArrowDown / Space) selects the shown
  text so typing replaces it. Arrows wrap at the ends (= Desk's Awesomplete). No Ctrl+N/J/P/K (cmdk's `vimBindings`, not a
  Desk key). Height is the DS field height, 36 px (as Input / Select / DateField). Intended differences from Desk's Link:
  opens the full list on a filled box (click / Enter / ArrowDown / Space), selects the shown text, marks the current value
  (`aria-selected`), keeps the value when emptied (opt-in), Escape restores the shown value, Home / End move in the open
  list. The default mode (`FrappeLinkField`) is unchanged; `FrappeLinkField` does not expose the picker props. The default
  mode's candidate changes (item 7 of the owner's P36c message) are pending: the message was cut off.
- **Terminology — Lifecycle (since 0.7.0-dev.3):** the design system calls Frappe's Workflow feature **Lifecycle**
  (ar **دورة الحياة**) in its own chrome — today only two message values: `listBulkWorkflow` ("Lifecycle", the opt-in
  `selectionMode="bar"` menu button) and `listBulkWorkflowNone` ("No lifecycle action applies to all the selected
  documents"). Everything technical keeps Frappe's name: the message keys, components / hooks / props
  (`FrappeWorkflowActions`, `useWorkflow`, `bulk.hasWorkflow`, …), test ids (`sf-bulk-workflow`), Frappe methods
  (`apply_workflow`, `get_transitions`, `bulk_workflow_approval`), fields (`workflow_state`), DocTypes (Workflow, Workflow
  State), the comment type "Workflow", and **server-sent text** (e.g. the "Workflow Status" message after bulk approval,
  DocField labels such as "Workflow State") — shown as Frappe sends it, so both words can appear on one screen. Apps that
  override the two keys (the CRM does) see no change. Guard: `tests/lifecycle-p36b.test.ts`.
- **Simulator coverage gaps:** Communication Links are not simulated; `get_kanban_boards` skips the permission engine when
  the Kanban Board meta is not loaded; Kanban's `private` permission query is a local rule.
- **`@solvfast/ui/frappe/testing`** (the simulator) ships as its own entry; `@solvfast/ui/frappe` never imports it.

### Attach / Attach Image (`FrappeAttachField`, since 0.7.0-dev.3)

Desk's control (attach.js, attach_image.js, FileUploader.vue): "Attach" opens the uploader (My Device / Library / Link /
Camera; per file a thumbnail, Private + Desk's public-file warning, Optimize — on above 200 KB, never for SVG — and Crop for
JPEG / PNG); uploads carry `doctype`, `docname`, `fieldname`, `folder` "Home"; the site's `max_file_size` is read on every
opening and a file of that size or more is skipped (`size < max`); "Clear" asks, then removes the File (`remove_attach`)
and saves; "Reload File" re-sends the last local file; Attach Image shows a 150 px preview on hover and focus; the form
header's image has Desk's Change → Upload / Remove menu.

- **Behaviour change for consumers: `FrappeFormView` saves the form after an upload or a Clear** ("Update" on a submitted
  document), as Desk's `frm.save()`. It provides `FrappeAttachHost`; pass `attachHost={false}` to keep the old
  value-only behaviour. `FrappeQuickEntry` opts out (Desk's quick-entry controls have no `frm`). Outside a host (a bare
  `FrappeField`) an upload only sets the value and Clear only clears it.
- **New documents:** an upload is attached to the unsaved document's `new-…` name (before: unattached); Frappe relinks the
  File to the real name when `savedocs` inserts the document within 60 minutes (save.py:20-22, file/utils.py:377-419).
  The package's `new-${slug}-…` names match Frappe's `new-<doctype lower, spaces → '-'>` check for DocType names without
  repeated or non-space whitespace.
- **Not reproduced:** Google Drive and app-registered upload handlers; upload percentages (`fetch`); `df.options` merged
  into the uploader options; the cropper has no rotate / zoom (Desk disables zoom too); Camera tries `getUserMedia` first
  on every device (Desk uses the `capture` file input on phones; the package falls back to it when the stream is refused)
  and `force_web_capture_mode_for_uploads` is not read; the image menu is in the form header (no sidebar image block) and
  its Remove saves with the form's default action.
- **Simulator-only (no real-site evidence):** every request above. The simulator answers `get_max_file_size`
  (System Settings → conf → 25 MiB), records `optimize` but does **not** run `optimize_image` (bytes are not stored), and
  its `savedocs` relinks `new-…` Files like `relink_mismatched_files`.
- **Needs a real site:** the bytes `optimize_image` produces (≤ 1024 × 768 and ≤ 80 % of each side, min 200 px, quality 85,
  kept only if smaller; utils/image.py:45-72); the site's `max_file_size` from System Settings and the server's refusal of
  a larger upload (413 before the handler, app.py:197-200); the relink after a real `savedocs` insert; `remove_attach` with
  the real File delete right and `protect_attached_files`; Library / Link uploads under the real File permission hook;
  Camera on real phones and browsers (permission prompt, facing mode) and crop output per browser. Prepared tests:
  F-ATTIMG-1 … F-ATTIMG-5 (`docs/audit/p36/VALIDATION-MATRIX.md` §5.1; F-ATTIMG-1 is manual).

### Frappe 15.110 server rules to know (read from Frappe 15.110 source, not yet observed on a site)

These are Frappe's behaviour, not the package's. They were read from the 15.110 source in P36 and are asserted by the
prepared validation run (`docs/audit/p36/VALIDATION-MATRIX.md` §7, test ids in brackets) — **none has been observed on a
site yet**.

- **`mandatory_depends_on` is client-only.** The server enforces only `reqd`; a conditionally mandatory field is enforced
  by the form (the package does, on the simulator). Any other client that writes skips it. [F-REQ-2, F-REQ-3]
- **Permlevel writes are reset silently.** A user without write on a field's permlevel who changes it gets HTTP 200 and the
  stored value is kept (`validate_higher_perm_levels`), not a 403. Lists drop unreadable permlevel fields silently.
  [F-PERMLEVEL-2, L-PERM-2]
- **Amend is checked against `create`.** Amending is an insert: the server checks `create` and that the source is
  cancelled, not the `amend` right ("amend needs amend + create" is a client gate). [F-AMEND-2]
- **Saved filters are open to every Desk user.** `List Filter` grants read / write / create / delete to every Desk User
  with no owner rule: anyone can create a global filter or delete another user's filter; the package's "Is Global" gate
  is client-side. [L-SAVED-2]
- **`toggle_like` has no permission check.** [L-LIKE-1]
- **`export_query` writes an Access Log** before it refuses a user without `export`. [L-EXPORT-1]
- **`user_settings.save` merges shallowly:** a Desk save of `List` without the package's `sf_ui` key drops it (LV.A6b).
  [L-USERSET-1]
- **A name sent twice to a bulk method** (what Desk's Report view sends for a document on two rows): update saves it twice,
  `add_multiple` answers "Already in the following Users ToDo list", `add_tags` is a no-op the second time, `delete_items`
  retries the repeat once and ends in a realtime "Failed to delete 1 documents" message. The package sends each name once.
  [V-REPORT-3, V-REPORT-2]
- **User Group members are a child-table read.** `reportview.get_list` on User Group Member needs `parent_doctype` naming
  a DocType with a User Group Member table (else 403; without it the child itself is taken as the parent, also 403), then read on User Group — which every Desk User has by
  default (`user_group.json`); `limit` becomes the page length (Desk sends 20). Creating a group needs System Manager.
  [F-SB-ASSIGN-2]
- Also: bulk submit / cancel / update answer HTTP 200 with a per-document failed list, bulk delete reports failures by
  realtime msgprint [L-BULK-2, L-BULK-3]; User Permissions filter list rows silently while `getdoc` of a hidden record is
  403 [L-PERM-1]; whether User Permissions apply to the sidebar's `assigned_to` counts (`frappe.qb.get_query`) is recorded,
  not known [L-GROUP-1].
- **Global search filters by DocType only** (0.7.0-dev.3 feature). `frappe.utils.global_search.search` returns rows of
  every DocType in Global Search Settings that the user can read (`get_can_read`, which also counts DocTypes in which a
  single document is shared), with **no per-row check**: the name and the matching field snippets of every indexed
  document of such a DocType are returned, even ones User Permissions or `if_owner` hide (opening one is still refused).
  The index syncs every 15 minutes. [S-GSEARCH-1, S-GSEARCH-2]
- **Assignment needs read, not write.** `assign_to.add`, `remove` and `close` check only read on the document (`close`
  also requires the session user to be the assignee, else 417); Desk's sidebar offers remove only to the assignee or a
  writer, but the server lets any reader remove an assignment. Assigning a user who cannot read the document shares it
  with them — only if the **assigner** holds the `share` right (the automatic share runs `frappe.share.add` as the
  assigner); otherwise the request fails with 403 and nothing is assigned. With sharing disabled → "Missing Permission".
  [F-SB-ASSIGN-1]
- **Tags need write, checked after the write.** `add_tag` / `remove_tag` set `_user_tags` and then `update_tags` checks
  write; the refusal rolls the request back. `modified` is never touched. [F-SB-TAGS-1, L-TAG-2]
- **Sharing grants only what the sharer holds.** `share` itself is never restricted, but granting read / write / submit
  needs that right; un-ticking read deletes the share (the answer has no `message`); DocShare cascades share / write /
  submit ⇒ read and submit ⇒ write. [S-SHARE-1]
- **Comments:** edit = author or Administrator (403); publish = author or System Manager (417, a plain `frappe.throw`);
  delete = the Comment DocPerm (System Manager / Website Manager), not authorship. Mention notifications are enqueued
  (they need a worker). [F-SB-COMMENT-1]
- **Attachments:** removal needs the file's owner or write on the attached document; with `protect_attached_files` a
  submitted document's files cannot be removed and a cancelled one's need delete. [F-SB-ATTACH-1, F-SB-ATTACH-2]
- **Bulk Submit / Cancel:** an unknown name fails the whole request (404) after earlier documents were committed; a name
  sent twice is reported failed the second time. [L-BULK-5, V-REPORT-2]
- **Attach fields:** `upload_file` stores `cint(is_private)` — a client that omits it gets a **public** file (the private
  default is the client's: `!make_attachments_public`) [F-ATTIMG-5]; an upload to a `new-…` name needs write on a new
  document of the DocType and is relinked on insert only for Attach / Attach Image Files whose `file_url` is the field's
  value (others stay on the `new-…` name) [F-ATTIMG-3]; `max_file_size` = System Settings MB × 1 MiB, else site config,
  else 25 MiB, and a larger body is refused with 413 before the handler [F-ATTIMG-4]; any non-empty `optimize` is
  truthy and only image/* file parts are optimized [F-ATTIMG-1].

## Known bugs

- `DataGrid` has a fixed minimum width (`32rem`): on a 390 px phone it scrolls horizontally, and so do Frappe Table fields
  (`FrappeChildTable`). Accepted by the owner for now (P36 batch 2: no card layout for DataGrid or Table fields; a card
  layout built during P36 was reverted before release).

## Environment

- React 18.3 only; React 19 untested. Tailwind 3.4 (path A) or no Tailwind (path B); Tailwind 4 untested.
- Frappe 15 only (built and tested against the 15.110 source); other versions untested.
- Browsers: all visual and interaction checks ran in Chromium (Playwright). Firefox and Safari are untested; the glass
  styles include `-webkit-backdrop-filter` and fall back to more opaque, blur-free surfaces without `backdrop-filter`
  or under `prefers-reduced-transparency`.
- Accessibility: names, roles, keyboard rows, `aria-sort`, focus rings, reduced motion and reduced transparency are
  tested automatically; no manual screen-reader pass has been done.

## Intended differences from Sear

Documented with screenshots in docs/VALIDATION.md and docs/FEATURES.md.
- List: row actions are a fixed last column (8 of 44 parity shots); the toolbar wraps on phones (4 of 44).
- Shell: notification panel glass in dark mode, Arabic app-switcher labels, current-app highlight, "More" sheet on the
  start edge in Arabic (14 of 44 shell parity shots).
- Buttons: 180 ms hover / 120 ms press on every variant (Sear's glass buttons use 0.4 s / 0.16 s).
- List: grouped rows share one table and column layout.

## Run 1 (0.8.0-dev.6) — what stays open or unverified

- **Real site: pending for every server-dependent row** (I5 blocked on the owner's site / users / data permission):
  Datetime user ↔ system TZ (C-25), translations from a real boot (B-61, D-54), `update_document_title` (C-67),
  realtime `doc_subscribe` → the newer-on-server banner (C-79), `get_communications` paging with automated messages (D-43),
  `export_query` with `selected_items` (E-19), session expiry on a real 401 (A-61), awesome-bar boot lists (A-06).
- C-29: Desk content outside the "desk" allowlist (scripts, iframes, forms, other attributes) is still dropped on display
  and on the first edit; no mentions / image upload / table editing in the editor.
- C-24 Date `options` JSON is ignored; C-25 Datetime has no typed entry.
- A-23: the collapsed rail has no flyout for a group's children; no loading skeleton.
- A-61: the global session-expiry handler is opt-in (`onSessionExpired`), not a default redirect (Desk 15 redirects to
  `/login`; pass `"redirect"`, or the app's own handler for pages guests may open).
- Feedback (0.11.0-dev.11): the message dialog shows refusals of the package's own actions (save, submit, cancel,
  delete, workflow); a failed LOAD keeps its inline box with Retry, and an app's own calls show what the app shows.
  The Server Error dialog has "Copy error to clipboard", not Desk's "Report" e-mail. The progress dialog needs a
  realtime port with `subscribeEvent`; it has not been run against a live site by the package's tests.
- E-14: the Report view keeps its own totals card (shipped views frozen); totals are not sent with exports.
- E-19: no CSV preview; `FrappeReportView` has no `export_query` entry.
- D-64: tint-pill text is mixed 45 % with the foreground (0.8.0-dev.7): ≥ 5.31:1 computed over white, Glass and a darker
  panel, light and dark, and measured in a browser on the CRM lab build (`p0-lab/runs/run1-d64-*`). A pill placed on a
  surface darker than the safety backdrop (236 / 236 / 240) in light mode, or a custom CSS colour, is not guaranteed.
- I2 (Frappe RecordPage adapter): **done in 0.12.0** as `FrappeRecordPage` (design B, "wrap"); design A (a headless
  form controller, card-per-region editing) is deferred by the owner. See "Record experience (0.12.0)" below.

## Rendering

- **Navbar on phones (since 0.7.0-dev.4, a default change for every `Navbar` / `AppShell` consumer):** below `md` the
  header uses 12 px inline padding (was 16 px) and 2 px between its icon buttons (was 4 px); the page title gets 18 px more
  (CRM: 106 → 124 px at 390 px, 76 → 94 px at 360 px). Buttons stay 32 × 32, the search trigger keeps its name and
  Ctrl/⌘+G; desktop (≥ `md`) is unchanged. There is no opt-out prop. Measured in Chromium on a local CRM build only (no
  physical device).

- Path B (no Tailwind): a sheet whose edge falls on a half pixel (e.g. the 75 %-wide sheet at 390 px) can anti-alias
  slightly differently from path A; glass can re-rasterize slightly differently after a stylesheet is added at runtime
  (≤27/255 seen). Computed styles are identical.
- Badge `brand` uses `bg-primary/12`, which Tailwind 3 doesn't generate (as in Sear today) — kept for parity.

## List View

- Client mode keeps every row in memory and renders the visible page; there is no virtualization (large data sets:
  use server mode).
- Server mode: the selection keeps keys across pages, but `bulkActions` receive row objects only for rows on the
  current page (keys for all).
- Grouped: collapsing a group can re-balance column widths (all groups still share the header's columns).
- `layout="auto"` switches to cards only where a phone media query matches; `layout="cards"` forces them.
- Select all matching ends when a row is unchecked or the query changes.

## Merged components (0.3.0)

- **Not shipped:** drawer (vaul), carousel (embla-carousel), input-otp, resizable (react-resizable-panels: v2 in Sear and
  the Design System, v4 in PMO and the starter). Apps keep their local shadcn copies; with the preset (path A) their
  token utilities follow the package theme, without the glass surfaces (docs/CONSUMING.md §7).
- The navigation menu's panel (Radix `Viewport`) is not portaled — Radix renders it inline, positioned against the menu
  root. It carries the popper glass but can be clipped by an ancestor with `overflow: hidden`.
- The dropdown menu's sub-menu chevron still points right in Arabic (unchanged from 0.2.0); the new context menu and
  menubar sub-menus mirror theirs.
- Charts: recharts draws left-to-right; in Arabic reverse the category axis yourself (`<XAxis reversed={isRTL} />`).
  recharts 2's own type declarations import lodash types — with `skipLibCheck: false` the app also needs
  `@types/lodash`. recharts 2 is in maintenance upstream (v3 exists; the Design System's chart targets v2).
- SearchCombobox: no cache between comboboxes or openings (each opening searches again); `queryKey` only resets.
- RichTextEditor uses `contenteditable` + `document.execCommand` (deprecated but still supported by browsers), as in
  PMO. `sanitizeHtml` keeps only absolute `http(s):` / `mailto:` links (relative links lose their `href`) and drops
  every attribute — no images, tables, colours or alignment.
- PageHeader's title goes to the AppShell top bar only for text titles; a node title stays in the page (then the page
  has two `<h1>`s: the top bar's and the header's).

## Toasts

- Only sonner's API (`toast()`); shadcn's `useToast()` / `use-toast` is not provided.
- In dark mode a toast is black: sonner's own dark styles outrank the card classes — the same as in the Design System
  and Sear (parity identical).
- sonner 1.7 and 2.x both work (clean installs of each); their default offsets differ by 8 px.

## Packaging and release

- Proprietary (LICENSE): for Solvfast and those it authorises. Published only to GitHub Packages, as a private package;
  `npm publish` is blocked until HEAD is tagged and the tree is clean (`scripts/prepublish-check.mjs`).
- Dependencies are pinned to the exact versions tested; consumers on other versions of the same libraries (e.g.
  `lucide-react`, Radix) get a second copy.
- Installing from GitHub Packages needs the consumer's own GitHub token with `read:packages` (docs/CONSUMING.md).

## Date filters (Frappe's operators, 0.3.0)

- Fiscal Year needs the site's "Fiscal Year" DocType (ERPNext) and read access to it. Without it the option isn't offered.
- Frappe also offers In / Not In on Date fields. The package doesn't: their date-list input isn't built.
- Client-mode Timespans use Sunday as the first day of the week (Frappe's default). A site that changed
  System Settings → First Day of the Week gets that day on the server (FrappeListView) but Sunday in client mode.
- Labels outside dates keep the package's wording ("Contains", "Not equals", "Is set" shown as Is → Set / Not Set);
  only the date operators use Frappe's labels.

## 0.11.0-rc.3 notes
- Field types still missing with `fieldTypeParity`: a syntax-highlighting code editor (Code stays a monospace textarea),
  a Geolocation map (read-only feature list), Link Advanced Search, Barcode formats other than CODE128, Phone flags (Desk
  loads them from an outside site), Desk's paste progress dialog for large pastes.
- Views: Gantt, Dashboard, Map, Tree and Inbox are not implemented (`availableViews` says so).
- `bulk.rowGuard` sees only loaded rows (`row` is `undefined` otherwise); bulk Edit's fields are chosen with `editFieldFilter`.
- Tracebacks need `FrappeProvider canSeeTraceback` as well as `developerMode`.

## Record experience (0.12.0)

**Closed: RP F-1** (a Frappe record's rail had no phone sheet; Frappe and Sayr records used a second frame of their own).
Closed by:
- `FrappeRecordPage`: a Frappe document on the one `RecordPage` frame, the rail in a Details sheet on phones;
- `SayrRecordPage` on the same frame (`railStyle="crm"` by default);
- `FrappeFormView phoneAside="sheet"`: the opt-in phone sheet for the Desk-style form used alone;
- `FrappeNewFamilyRecord layout="record"` (and so `SayrNewRecordPage`) hosted on `RecordPage`: the new-record rail is
  in a Details sheet on phones.

Evidence: jsdom tests with the simulated backend (`tests/frappe-record-page.test.tsx`,
`tests/sayr-record-page.test.tsx`, …). Not verified on a real site.

### Known remaining gaps

- **Boundary design A deferred** (owner decision): no headless Frappe form controller, so no card-per-region editing with
  one page-level Save on Frappe data. `FrappeRecordPage` wraps the form (design B); each section is a card, and the
  form keeps its own Save. `docs/specs/FRAPPE-RECORDPAGE-BOUNDARY.md`.
- **Tablets (768–1023) keep stacking** (by decision): one column, the rail under the main column, no Details sheet. The
  sheet is phone-only (below 768px).
- <!-- GAP-TOOLBAR --> **Toolbar row on a 390px Frappe workflow record — fixed in 0.12.0-record.1.** After an edit the ⋯ menu sat about 10–13px off-screen. Now, on phones inside the record frame, the blocked workflow Actions leave the row while the edits are unsaved (they cannot run then; the header says Not saved), so Back · Details · Save · ⋯ fit 360 and 390px in English and Arabic. Desktop and the standalone `FrappeForm` are unchanged.
- **A getdoc answer without `docinfo.permissions`** (a real Frappe always sends them) is normalised to "no rights known
  to be granted" — on a saved record the form then shows no fields — rather than "unknown". Unknown rights (the session
  has no roles) therefore show on new records only; the Showcase's Rights: Unknown control says so.
  0.12.0-record.2: in that case the record page's comment boxes follow the same answer — the History tab's box is
  shown disabled with "You don't have permission to comment on this record" (`deniedControls="hide"`: not drawn), and
  the rail's Comments / Sayr Notes cards draw no box. This is fail-closed and deliberate; a real Frappe always sends
  `docinfo.permissions`.
- **Comment boxes follow `read` (0.12.0-record.2).** Frappe's `add_comment` checks `read` on the document
  (`desk/form/utils.py`, `check_permission()`), so a read-only user may comment and the record page offers the box.
  Rights unknown (rule 9, e.g. no roles on a workflow record) → no box; known and refused → disabled with the reason.
  The standalone `FrappeTimeline` / `FrappeComments` keep their own props (`canComment` default true, `readOnly`):
  hosts that use them outside the record page pass the rights themselves.
- **Touch hit areas inside clipping rows (0.12.0-record.2).** The record page's phone toolbar row and DataGrid's
  row-action column now leave room for the 44 × 44 hit areas (proved by an `elementFromPoint` lattice). Other
  sideways-scrolling rows (the record header's phone actions row, tab bars) are not padded: an icon-only control placed
  at their very edge can have its hit area clipped there. The form builder's (`#type-config`) column-count buttons and
  reorder handles still overlap neighbouring targets on touch (45 controls in the sweep, unchanged since 0.11).
- <!-- GAP-GRIP --> **Rail card grip — fixed in 0.12.0-record.1.** `RecordRailCard` drew its hover drag grip even when the rail has no reordering. It now draws the grip only when a `dragHandle` is given; without one, an empty slot of the same width keeps the header aligned. Rails with reordering pass `dragHandle` and keep the grip. Drag reordering itself is not built into `RecordRail`.
