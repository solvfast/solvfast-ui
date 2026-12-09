# Sidebar adapters: prop decisions (0.12.0 final, SIDEBAR stream)

`FormSidebar` (`src/record/FormSidebar.tsx`) and `FrappeFormSidebar` (`src/frappe/record/FrappeFormSidebar.tsx`) keep
their import paths, props and types. Both are now thin adapters that draw the canonical `RecordRail`, the same rail
FrappeRecordPage shows:

- `FrappeFormSidebar` uses `useFrappeRecordSections` and `RecordRail`.
- `FormSidebar` uses `RecordRail` and the shared rail parts in `src/record/railParts.tsx`.

No Desk sidebar layout or CSS remains behind either adapter. That means no `data-form-sidebar` column, no stats row, no
`data-sidebar-slot` wrappers and no separate section markup. The leaves' own `data-sidebar-section` headers inside the
cards are unchanged, because the record page rail draws the same leaves.

Desk ids map to rail cards through `FORM_SIDEBAR_RAIL_IDS` (internal to `src/record/FormSidebar.tsx`, not a public export):

| Desk id | Rail card |
|---|---|
| userActions | actions |
| assign | assignment |
| attachments | attachments |
| tags | tags |
| share | shared |
| followers | followers |
| stats | likes, plus the Comments card's count |
| seenBy | seen |
| meta | the rail footer |
| comments | notes (Comments) |

## FormSidebar (Frappe-free)

| Prop | Decision |
|---|---|
| `assign`, `attachments`, `tags`, `share`, `followers`, `seenBy`, `likes`, `comments` | **Kept.** Each node becomes the body of its rail card (icon and title from `RECORD_RAIL_CARDS`). A part with no content is not drawn, as before. |
| `commentCount` | **Kept.** Shown in the Comments card title ("Comments (3)") and as the card's count button. That button is the record rail's `RecordRailCommentCount`, the same one the record page uses. |
| `commentCountSlot` | **Kept.** Replaces the count button in the Comments card header. If there is a count but no `comments` part, the Comments card is still drawn so the count stays visible. |
| `onCommentsClick` | **Kept.** Runs when the count is clicked. The default scrolls to the comment box and focuses it (`focusRailComments`, shared with the record rail). |
| `userActions` | **Kept.** Shown as the rail's Actions card, using the one `RecordUserActions` markup. |
| `created`, `modified`, `now` | **Kept.** Shown in the rail footer (`RecordRailStampsFooter` with `RecordStamps`), worded as Desk words them. |
| `sections` | **Kept; the layout part is deprecated in effect.** Desk ids are mapped to rail cards and kept in the host's order. `meta` turns the footer on or off, and `stats` turns the comment count on or off. With no `sections`, the cards follow the record rail's order (`RECORD_RAIL_CARD_ORDER`) instead of Desk's sidebar order. |
| `hidden` | **Kept.** Renders nothing for an unsaved document. |
| `loading` | **Kept.** Shows the rail's busy skeleton (`RecordRailSkeleton`, the same one FrappeRecordPage shows while it reads the record). |
| `error`, `onRetry` | **Kept.** Shows the rail's one-line error with Retry (`RecordRailLoadError`, the same line FrappeRecordPage's rail uses). |
| `className` | **Kept.** Applied to the rail's `aside` (default `space-y-4`). |
| `storageKey` (new, additive) | Where Customize saves the hidden cards and their order (the full localStorage name, as RecordPage `rail.storageKey`). |
| `customize` (new, additive) | Shows "Customize sections" above the cards. Default `true`; a standalone sidebar has no ⋯ menu to put it in. |
| `surface` (new, additive) | `"glass"` (default) adds `sf-record-page` to the aside, so the cards get the record page's glass. `"plain"` leaves the class off. |

Accessible name: the rail's "Visible sections" (`rpVisibleSections`), as on the record page. It was "Document sidebar"
(`sbSidebar`).

## FrappeFormSidebar

| Prop | Decision |
|---|---|
| `doctype`, `name`, `doc`, `bundle`, `docinfo` | **Kept.** Unchanged. With `doc` given, the shared docinfo query is used; otherwise getdoc and the meta are read. There is one getdoc and no extra get_docinfo (test P36B.sidebar.1). |
| `readOnly` | **Kept.** Passed to the rail's sections, so nothing can be changed and the assignment's Done / Remove are hidden too (record.5 E10). |
| `requireKnownRoles` | **Kept.** While roles are unknown, the sidebar fails closed through `useRecordPermissions` (the record permission frame). `false` keeps the old behaviour. |
| `share`, `likes`, `comments` | **Kept.** A node replaces that card's body and the card stays (new hook option `slotBodies`). `null` leaves the card out (`exclude`). |
| `commentCount` | **Kept.** Replaces the Comments card's count button (new hook option `commentCount`); `null` shows no count. The default is the rail's count button, not `FrappeComments variant="count"`. The count comes from the docinfo the sidebar holds. |
| `sections` | **Kept.** Mapped to rail ids as in the table at the top and passed as `include` / `order` to `useFrappeRecordSections`. `meta` turns the footer on or off, and `stats` turns the count on or off. The default is the record rail's order. |
| `userActions`, `onCommentsClick`, `now` | **Kept.** Passed to the rail's sections (the Actions card, the count click, the footer clock). |
| `onOpenFileList`, `fileRecordHref` | **Kept.** Passed to the Attachments card through `attachmentsProps`. |
| `assignProps` | **Kept.** Passed to the Assignment card. |
| `className` | **Kept.** Applied to the rail's `aside`. |
| `storageKey` (new, additive) | Default `sf-record-rail:<doctype>`, the same key as FrappeRecordPage, so the sidebar and the record page share the viewer's Customize choice. |
| `customize`, `surface` (new, additive) | As for FormSidebar. |

Cards drawn: Assignment, Comments, Attachments, Tags, Shared With, Followed By (with `track_changes`), Seen By (with
`track_seen` / `track_views`), Likes and Actions. These are the same cards, with the same markup, as FrappeRecordPage's
rail (test R5.side.adapter). Lifecycle, SLA, Playbook, Tasks and the Frappe Workflow card are left out, as before, so
the sidebar makes no request beyond getdoc. Those cards would add Sayr's `record_page` and the ToDo list read.

The footer's names come from the docinfo the sidebar holds (`user_info` full names), as before.

## Deprecated (accepted, ignored)

- `RecordRail` `look`, RecordPage `rail.look`, FrappeRecordPage `railLook`, and the `RecordRailLook` type: the rail has
  one look, the canonical card the frozen Appliance app renders.
- SayrRecordPage and SayrNewRecordPage `railStyle`: `"sayr"` no longer draws the 0.11 card chrome. On SayrRecordPage it
  keeps its other 0.11 defaults: plain surface, no page padding, plain sections, the standalone Customize button, and
  `sf-sayr-record-glass` with `surface="glass"`.
- `FrappeRecordSectionBodies` variant `"sidebar"`: kept in the type, and gives the same body as `"rail"`.
- The `sf-sayr-record-glass` class: kept, as an alias of the record page's glass (every `.sf-record-page` rule has a
  `.sf-sayr-record-glass` twin in glass.css) AND with its 0.10 Sayr pane rules (styles/src/sf-sayr-record-page.css) kept
  unchanged for consumer compatibility (lead decision: sear_product StudioRecordPage sets the class on its own root).
