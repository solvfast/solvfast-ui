# Sayr record page guide (`@solvfast/ui/sayr`)

For app developers whose records are governed by Sayr (the `sear_product` backend): lifecycles, SLA, assignment
profiles, playbooks and decision trees.

**The engines live in the Sayr backend, not in the DS.** Lifecycle transitions, SLA clocks and at-risk verdicts,
assignment and playbook checklists are decided and stored by Sayr. The DS reads Sayr's answers and displays them. It
runs a transition or ticks a step only by calling the Sayr method; the server accepts or refuses. Do not reimplement
these rules in your app or in the DS.

`@solvfast/ui/sayr` is the only entry that calls Sayr's own methods. Core and `@solvfast/ui/frappe` never import it
(`src/sayr/index.ts`). For a plain Frappe app (Submit / Cancel / Frappe Workflow) use
[record-page.md](record-page.md) instead.

## Purpose

`SayrRecordPage` is the Sayr binding of the canonical record page (0.12.0): **the same `RecordPage` frame as
`FrappeRecordPage` + the Sayr sections**. One toolbar (Back, then the form's own Save / actions / ⋯), the header card,
the form's sections as cards, the canonical `RecordRail` cards, the rail in a Details sheet on phones. Showcase: Build an
Application › Record Page (`#ref-record`, binding Sayr; alias `#record-page-sayr`), and `#ref-sayr`, `#ref-sayr-create`.

- `SayrRecordPage` (`src/sayr/SayrRecordPage.tsx`): a Sayr record as a page. Header card (title, `#name`, state,
  creator, `typeLabel` chip), the record's `FrappeForm`, and a rail: **Lifecycle** (always first), then Assignment,
  SLA, Playbook, Tasks, Pinned Notes, Attachments. The viewer can hide cards per DocType ("Customize sections").
  - `railStyle="crm"` (default): the canonical rail cards and Customize (`RecordRail`). `railStyle="sayr"`: the 0.11
    Sayr cards, kept for one minor release. Both keep the same card ids (`data-rail-card`, `data-rail-toggle`), order
    and saved hidden cards.
  - `surface="glass"` is the default (needs `@solvfast/ui/glass.css`). With `railStyle="sayr"` the default stays
    `"plain"`, and the sections stay plain.
  - Rail write / share controls need rights known to allow them (`permitted`); unknown rights offer no change.
- `SayrNewRecordPage` (`src/sayr/SayrNewRecordPage.tsx`): a new family record laid out the same way
  (`FrappeNewFamilyRecord layout="record"`, hosted on `RecordPage`). After a type is chosen, the rail previews what the
  type's deployments bring (lifecycle and start state, SLA targets, assignment profiles). The rail uses the canonical
  cards by default (`railStyle="crm"`; `"sayr"` = the 0.11 cards). On phones the rail is in a Details sheet. Its page
  surface stays `"plain"` by default (`surface="glass"` to opt in).
- `SayrTypeFinder` (`src/sayr/SayrTypeFinder.tsx`): "Not sure? Find the right type". Walks a Sayr decision tree.
- `LifecycleGraphDialog` (`src/sayr/LifecycleGraphDialog.tsx`): "View full lifecycle" as a diagram, with the record's
  current state and path.
- Rail extras (`src/sayr/railExtras.tsx`): opt-in Frappe sidebar parts as rail cards (`railExtras` prop).

## Import

```ts
import {
  SayrRecordPage, SayrNewRecordPage, SayrTypeFinder, LifecycleGraphDialog,
  RECORD_PAGE_METHOD, TRANSITION_METHOD, TYPE_PREVIEW_METHOD, WALK_TREE_METHOD,
  type RecordPageData, type SayrRecordPageProps, type SayrRailExtras,
} from "@solvfast/ui/sayr";
```

The page needs a `FrappeProvider` above it (it calls through `useFrappeApi`). See [frappe-provider.md](frappe-provider.md).

## Minimal example

```tsx
import { toast } from "@solvfast/ui/toast";

<SayrRecordPage
  doctype={record.doctype}
  name={record.name}
  typeLabel={record.type}
  onBack={() => navigate("/tickets")}
  backLabel="Tickets"
  menu={{ onDeleted: () => navigate("/tickets", { replace: true }) }}   // FrappeForm's menu options
  notify={(message) => toast.success(message)}                           // "Saved" after a rail change
  slaCountdown={{ atRiskRatio: 0.8 }}
  railExtras={{ followers: true, seenBy: true, website: true }}
/>
```

New record:

```tsx
<SayrNewRecordPage
  family={{ parent: "SRF Ticket", registry: "SRF Ticket Type" }}
  onCreated={(doc) => navigate(`/tickets/${encodeURIComponent(String(doc.name))}`)}
  onCancel={() => navigate("/tickets")}
  decisionTree="Ticket Routing"                                          // optional: shows "Find the right type"
/>
```

`family` is a `FamilyDescriptor` (`src/frappe/family/family.ts`); see
[family-and-type-config.md](family-and-type-config.md).

## Props that matter

`SayrRecordPageProps` extends `FrappeFormProps` (minus `doctype`, `name`, `header`, `toolbarStart`, `tabBar`). Every
other form prop goes to the form (e.g. `phoneAside="stack"` to keep the rail under the form on phones).

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `doctype`, `name` | `string` | required | The record. |
| `onBack`, `backLabel` | `() => void`, `string` | none | Back button at the toolbar start. |
| `typeLabel` | `string` | none | Type chip in the header. |
| `notify` | `(message) => void` | none | Called with "Saved" (translated) after a rail change: transition, assignment, playbook step. Use a toast. |
| `slaCountdown` | `boolean \| SlaCountdownOptions` | off | Countdown per open target; At risk by `atRiskSeconds` or `atRiskRatio` (0–1). |
| `railExtras` | `SayrRailExtras` | all off | `tags`, `share`, `followers`, `seenBy`, `likes`, `website`, `headerImage`. |
| `extraCards` | `RecordRailExtraCard[]` | none | Your own cards, after Playbook. An `id` of a built-in card replaces it. |
| `railStorageKey` | `string` | `sf-record-rail:<doctype>` | Where hidden cards are kept (localStorage). |
| `pageTabs`, `pageTab`, `onPageTabChange` | | none | Page tabs: About, History, then yours. |
| `viewFirst`, `editScope` | `boolean`, `"section" \| "record"` | off, `"section"` | Read-first section cards with Edit. |
| `oneForm` | `boolean` | false | All fields in one form, no tabs. |
| `stateInHeader` | `boolean` | true when a Sayr lifecycle exists | State by the title instead of the toolbar. |
| `railStyle` | `"crm" \| "sayr"` | `"crm"` | 0.12.0: the canonical rail cards, or the 0.11 Sayr rail (kept for one minor release). |
| `sectionStyle` | `"plain" \| "card"` | `"card"` (`"plain"` with `railStyle="sayr"`) | The form's sections as cards. |
| `headerLine`, `headerActions` | node or `(doc) => node`, node | none | Key line and buttons in the header card. |
| `surface` | `"glass" \| "plain"` | `"glass"` (0.12.0; `"plain"` with `railStyle="sayr"`) | `glass` needs `@solvfast/ui/glass.css`. |
| `lifecycleHref` | `(lifecycle) => string` | none | **Deprecated** since 0.10.0; still accepted in 0.12.0 (this release removes nothing). Without it the diagram opens in place. |

`SayrNewRecordPage`: `family`, `onCreated`, `onCancel?`, `defaultType?`, `decisionTree?`, `extraCards?`,
`railStyle?` (`"crm"` default, `"sayr"`), `surface?` (`"plain"` default), `formProps?(type)`, `labels?` (from
`FrappeNewFamilyRecordProps`). `SayrTypeFinder`: `tree`, `registry`, `types`,
`onChoose`. `LifecycleGraphDialog`: `open`, `onOpenChange`, `title`, `lifecycle`, `status?`, `path?`.

## The `record_page` data contract

`RecordPageData` (`src/sayr/recordPage.ts`) is what `sear_product.apis.tickets.tickets.record_page` must return:

- `header`: `owner`, `owner_name`, `creation`, `modified_by`, `modified_by_name`, `modified`.
- `lifecycle_deployed` and `lifecycle`: `lifecycle`, `title`, `status`, `phase`, `status_label_en/ar`, `playbook`,
  `states[]` (`state_key`, `name_en/ar`, `phase`, `color`, `is_current`), `actions[]` (`transition_key`, `action_en/ar`,
  `to_state`, `to_phase`), optional `initial_state`, `transitions[]`.
- `sla`: `{ deployed: false }` or `{ deployed: true, policy, policy_name, level, calendar_name, priority, targets:
  { first_response, resolution } (seconds) | null, clock }`. `clock` is `null` or `{ status: "Running" | "Paused" |
  "Fulfilled", first_response, resolution }`, each target `{ due, met_on, breached, at_risk?, used_percent? }`.
- `assignment.todo_description` and `tasks[]` (the record's ToDos).

**rc.4 (R-DS-4):** each SLA target may carry `at_risk` (the server's verdict) and `used_percent` (0–100, computed by
the server with business hours and pauses). Both are optional; older servers omit them. The type comment says the page
falls back to its wall-clock ratio when they are absent. In this branch's `SlaBody` (`src/sayr/SayrRecordPage.tsx`) the
At risk badge is still computed from `slaCountdown` only (request R-Y4); `SlaCountdown` (below) already prefers the
server's `at_risk`. The target type is exported as `SlaTargetClock` (rc.4).

Other shapes: `ChecklistData` (playbook), `TypePreviewData` (new record preview), `TreeStep` (decision tree),
`LifecycleGraphData` (diagram). All in `src/sayr/recordPage.ts`.

## Display-only parts for other pages (rc.4)
For My Work lists, dashboards or any page that already has the server's data (`src/sayr/presentational.tsx`,
`@solvfast/ui/sayr`):
- `SlaStateBadge({ status, breached, atRisk })` — Breached › At risk › Running / Paused / Fulfilled.
- `SlaCountdown({ target, running, systemTimeZone, atRiskRatio?, atRiskSeconds?, totalSeconds? })` — time left / overdue
  on one open target, ticking; **the server's `target.at_risk` wins**; the ratio / seconds are only a fallback for servers
  that do not send it.
- `PlaybookChecklist({ checklist, onTick, busy, error })` — the `open_checklist` shape (`ChecklistData`); a tick is handed
  back to the host, which calls Sayr's `tick_step` and passes the new data in. Ticking only when `can_tick`.
These decide nothing: SLA rules, thresholds and playbooks stay in Sayr's engines. SayrRecordPage's own rail still uses
its built-in SLA / playbook bodies (switching them to these parts is request R-Y8).

## Required DocType metadata

- The DocType must be one Sayr governs (deployments of a lifecycle / SLA / assignment profile / playbook). Without a
  lifecycle the Lifecycle card says "No lifecycle on this type" and a Frappe Workflow or `status` field shows in the
  toolbar instead.
- Rail extras hide themselves when the DocType lacks the feature: `followers` needs `track_changes` (not Single, not
  Communication / ToDo / File / Comment / Email types); `seenBy` needs `track_seen` or `track_views`; `headerImage`
  needs `image_field`; `website` needs a published website generator (`websiteRoute`); `tags` not on a Single.
- Family pages need a registry DocType with a `type_doctype` Link (default field name). See
  [family.md](../components/family.md).

## Permissions

- Transitions: Sayr's `execute_transition` decides. A refusal is shown under the rail. A next action is disabled while
  the form has unsaved changes.
- Playbook: the checklist's `can_tick` comes from the server.
- Assignment, comments, attachments, tags, share, likes: Frappe's own rights, mirrored as in
  [record-page.md](record-page.md). Tags and header image need `write`.
- Followers: the server follows only when the user has "document follow" notifications on; the card says so when a
  Follow did not take.

## Callbacks / events

- `notify(message)` after each rail change. `onBack()`.
- Form callbacks pass through (e.g. `menu={{ onDeleted }}`, `onSaved`).
- After a transition the page re-reads the document and `record_page`. A change of `modified` (save, workflow action)
  also re-reads `record_page`.
- `SayrNewRecordPage`: `onCreated(doc, type)`, `onCancel()`. `SayrTypeFinder`: `onChoose(type)`.

## Backend endpoints / whitelisted methods

Exact strings from `src/sayr/`:

| Method | Used by |
|---|---|
| `sear_product.apis.tickets.tickets.record_page` (`RECORD_PAGE_METHOD`) | `SayrRecordPage`: header, lifecycle, SLA, tasks |
| `sear_product.apis.tickets.tickets.execute_transition` (`TRANSITION_METHOD`) | Lifecycle next action (`{ doctype, name, transition_key }`) |
| `sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.open_checklist` | Playbook card |
| `sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.tick_step` | Ticking a step (`{ checklist, step, done }`) |
| `sear_product.apis.tickets.tickets.type_preview` (`TYPE_PREVIEW_METHOD`) | `SayrNewRecordPage` rail preview |
| `sear_product.apis.routing.routing.decision_tree_walk` (`WALK_TREE_METHOD`) | `SayrTypeFinder` (`{ tree, answers }`) |
| `sear_product.apis.field_library.deployments`, `sear_product.apis.field_library.field_sets` | `SayrFieldDesigner` adapter (type forms) |
| `frappe.desk.form.document_follow.get_follow_users`, `frappe.desk.form.document_follow.update_follow` | `railExtras.followers` |
| `frappe.client.set_value` | `railExtras.headerImage` |

Assignment, comments, attachments, timeline, tags, share and likes use the stock Frappe methods listed in
[record-page.md](record-page.md). The form uses the methods in [form.md](form.md).

## Arabic / RTL and mobile

- Sayr data carries both languages (`name_en` / `name_ar`, `action_en` / `action_ar`, `status_label_en/ar`). The page
  shows Arabic when the UI is RTL and the Arabic text is filled, else English.
- UI strings are the `rp…` block (`src/theme/messages-ws/recordPage.ts`), en and ar.
- SLA due times are read in the site's system time zone (`FrappeProvider formatContext.timeZone.system`), else browser
  local time.
- Layout: from `lg` up the form takes 3 of 4 columns and the rail the 4th. Phones (below 768px): the rail is in a
  Details bottom sheet (toolbar row Back · Details · ⋯), on `SayrRecordPage` and on `SayrNewRecordPage`. Tablets
  (768–1023): the rail stacks under the form.

## Tests / evidence level

- jsdom tests with fake Sayr answers: `tests/sayr-record-page.test.tsx`, `tests/sayr-lifecycle.test.tsx`,
  `tests/sayr-parity.test.tsx`, `tests/sayr-rail-ids.test.ts`, `tests/sayr-brand.test.tsx`.
- Simulated evidence (level 3) only. Nothing in rc.4 is verified against a real Sayr site. See
  [LIMITATIONS.md](../LIMITATIONS.md).

## Links to deep docs

- [docs/components/family.md](../components/family.md) §12 `SayrRecordPage`, §13 `SayrNewRecordPage`, §16 type finder.
- [docs/components/record.md](../components/record.md) §9 lifecycle rail and diagram, §10 `RecordRail`.
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section): `SlaTargetClock.at_risk` / `used_percent`, `lifecycleHref`
  removal moved to 0.12.0.
- [record-page.md](record-page.md), [family-and-type-config.md](family-and-type-config.md), [new-app.md](new-app.md).
