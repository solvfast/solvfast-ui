# Record page guide

For app developers who show one record as a page. **The canonical path (owner-approved, 0.12.0):**

| Data | Use | Entry |
|---|---|---|
| Generic data (no Frappe) | `RecordPage` + `RecordRail` (`useRecordRailHidden`, `composeRecordSections`), `RecordHeaderCard variant="page"`, `RecordTabs`, `RecordEditSession` | `@solvfast/ui` |
| A Frappe document | `FrappeRecordPage` (also `useFrappeRecordHeader`, `useFrappeRecordSections`, `FRAPPE_RECORD_SECTIONS`) | `@solvfast/ui/frappe` |
| A Sayr lifecycle record | `SayrRecordPage` / `SayrNewRecordPage` ([sayr-record-page.md](sayr-record-page.md)) | `@solvfast/ui/sayr` |

All three render the same `RecordPage` frame: one toolbar (Back, Save, ⋯), the header card, `RecordTabs`, the
canonical `RecordRail` cards (glass), the rail in a Details sheet on phones. `FrappeRecordPage` and `SayrRecordPage`
fail closed (unknown rights → no change control); with generic data your app supplies the rights and must do the same.

`FrappeForm` / `FrappeFormView` + `FrappeFormSidebar` (or Core `FormSidebar`) is the **specialised Desk-style form**
(Desk parity), not the record page. `FrappeForm` is also the form engine inside `FrappeRecordPage` and
`SayrRecordPage`. See [form.md](form.md).

Showcase: Build an Application › Record Page (`#ref-record`; `#record-page-generic`, `#record-page-frappe`,
`#record-page-sayr` open it with that binding). The Desk-style form: `#desk-form`.

The Frappe pieces (`@solvfast/ui/frappe`: menu, sidebar, timeline, comments, assignment, attachments, tags, share,
likes, connections, e-mail, print, reminders, workflow actions) each call stock Frappe methods. `FrappeRecordPage`
wires them for you; you can also compose them yourself (below).

## Purpose

- `RecordPage` (`src/record/RecordPage.tsx`): toolbar (Back on the start side, `actions` on the end side), then a
  3 + 1 grid: main column (`header`, then `children`) and the right rail (`aside`).
- `RecordHeaderCard` (`src/record/RecordHeaderCard.tsx`): title, `#name`, status, facts, chips. Use `variant="page"`
  inside `RecordPage`.
- `RecordRail` (`src/record/RecordRail.tsx`): the canonical right rail with "Customize sections", a pinned first card
  and a footer. It is not the Desk form sidebar; that is `FrappeFormSidebar` / `FormSidebar`.
- `FrappeRecordPage` (`src/frappe/record/FrappeRecordPage.tsx`): a Frappe document on `RecordPage`. The header comes
  from meta and doc (`useFrappeRecordHeader`), the body is `FrappeForm` with every section as a card, the form's
  toolbar controls are drawn into the frame's toolbar, and the rail is `RecordRail` over `useFrappeRecordSections`.
- Frappe pieces (`src/frappe/record/`): Desk behaviour over the package client. The server stays the authority.

## Import

```ts
import { RecordPage, RecordHeaderCard, RecordRail, RecordTabs, RecordEditSession, useRecordRailHidden, composeRecordSections } from "@solvfast/ui";
import { FrappeRecordPage, useFrappeRecordHeader, useFrappeRecordSections, FRAPPE_RECORD_SECTIONS } from "@solvfast/ui/frappe";
import {
  useMetaBundle, useDoc, FrappeRecordMenu, FrappeFormSidebar, FrappeTimeline, FrappeWorkflowActions,
  FrappeComments, FrappeAssignTo, FrappeAttachments, FrappeDocTags, FrappeSidebarShare, FrappeSidebarLikes,
  FrappeConnections, FrappeEmailComposer, FrappeFormPrint, FrappeReminder, useFrappeSettings,
} from "@solvfast/ui/frappe";
```

## Minimal example

A Frappe document (the recommended way):

```tsx
<FrappeRecordPage
  doctype="Ticket"
  name={name}                                  // omit (or "new-…") for a new document
  onBack={() => navigate("/tickets")}
  backLabel="Tickets"
  menu={{ onDeleted: () => navigate("/tickets", { replace: true }) }}   // FrappeForm's menu options
  notify={(message) => toast.success(message)}                           // "Saved" after a rail change
/>
```

Hand composition with the Frappe pieces (only when you need a layout `FrappeRecordPage` does not give). This puts the
Desk-style `FrappeFormSidebar` in the rail slot; `FrappeRecordPage` uses the canonical `RecordRail` instead:

```tsx
function TicketPage({ name, onBack }: { name: string; onBack: () => void }) {
  const bundle = useMetaBundle("Ticket").data;
  const loaded = useDoc("Ticket", name).data;            // { doc, docinfo }
  const user = useFrappeSettings().session?.user ?? "";
  if (!bundle || !loaded) return null;                   // or FormSkeleton / FrappeErrorState
  const { doc, docinfo } = loaded;
  return (
    <RecordPage
      back={{ label: "Tickets", onClick: onBack }}
      actions={<>
        <FrappeWorkflowActions doc={doc} user={user} docinfo={docinfo} variant="actions" />
        <FrappeRecordMenu bundle={bundle} doc={doc} docinfo={docinfo} onDeleted={onBack} shortcuts />
      </>}
      header={<RecordHeaderCard variant="page" title={String(doc.subject ?? doc.name)} name={doc.name} />}
      aside={<FrappeFormSidebar doctype="Ticket" name={name} doc={doc} bundle={bundle} docinfo={docinfo} />}
    >
      <FrappeTimeline doc={doc} user={user} docinfo={docinfo} bundle={bundle} />
    </RecordPage>
  );
}
```

`FrappeForm` alone (the Desk-style form) has the menu (`menu` prop, default on) and a rail slot (`aside`; on phones
opt in to a Details sheet with `phoneAside="sheet"`). See [form.md](form.md).

### FrappeRecordPage props (0.12.0)

`FrappeRecordPageProps` extends `FrappeFormProps` (minus `doctype`, `name`, `header`, `toolbarStart`, `tabBar`,
`toolbarContainer`, `phoneAside`, `asideLabel`, `pageTabBar`, `pageTabPanel`, `sectionEdit`, `className`) and
`FrappeRecordHeaderOptions`. Other form props go to the form.

| Prop | Default | Meaning |
|---|---|---|
| `doctype`, `name` | required, none | `name` omitted or `new-…`: a new document (no rail until it is saved, as Desk). |
| `onBack`, `backLabel` | none | Back at the toolbar start (an icon on phones). |
| `typeLabel`, `headerLine`, `headerFacts`, `headerChips`, `headerActions`, `headerIcon`, `headerIconColor` | none | The header card (`useFrappeRecordHeader`). |
| `renderHeader` | none | Your own header card (`props` = what the default would draw). |
| `sections` | `DEFAULT_FRAPPE_RECORD_SECTIONS` | `FrappeRecordSectionsOptions`: `sections` (built-in ids from `FRAPPE_RECORD_SECTIONS`), `include` / `exclude` / `order` / `replace` / `extra`, `readOnly`, leaf props, `labels`. |
| `extraSections` | none | Your own rail sections (shorthand for `sections.extra`). |
| `customize`, `railStorageKey` | `true`, `sf-record-rail:<doctype>` | "Customize sections"; where hidden sections are kept. |
| `pageTabs`, `pageTab`, `onPageTabChange` | About · History | Page tabs (`RecordTabs`); `false` = none. |
| `viewFirst` | `true` (0.12.0-record.2; was `false`) | Read first, as the CRM record: each section card shows its values and opens with its own Edit (`editScope="record"`: one Edit by the name). A new record is always editable. `viewFirst={false}`: every field editable (the Desk-like body). |
| `oneForm` | `false` | All fields in one form (no form tab bar). |
| `sectionStyle` | `"card"` | `FrappeFormView sectionStyle`. |
| `surface` | `"glass"` | Needs `@solvfast/ui/glass.css`. |
| `phoneAside`, `asideLabel` | `"sheet"`, "Details" | The rail on phones. |
| `notify` | none | Called with "Saved" after a rail change. |

Built-in sections (`FRAPPE_RECORD_SECTIONS`): `lifecycle` (a Frappe Workflow's read-only rail card; only with a
workflow), `assignment`, `notes`, `attachments`, `tags`, `shared`, and the opt-in `followers`, `seen`, `likes`. The
default set is `DEFAULT_FRAPPE_RECORD_SECTIONS` (the first six). Each section is the existing leaf component with its
own permission check.

## Props that matter

| Component / prop | Type | Default | Meaning |
|---|---|---|---|
| `RecordPage.back` | `{ label, onClick, icon? }` | none | Back button. Arrow flips in RTL. |
| `RecordPage.actions` / `header` / `aside` | `ReactNode` | none | Toolbar end, first main block, right rail. |
| `RecordPage.surface` | `"glass" \| "plain"` | `"glass"` | `glass` needs `@solvfast/ui/glass.css`. |
| `RecordRail.sections` | `RecordRailSectionDef[]` | required | `{ id, label, render, pinned? }`. |
| `RecordRail.storageKey` | `string` | none | Where hidden sections are kept (browser). |
| `FrappeRecordMenu.bundle` / `doc` | `MetaBundle` / `FrappeDoc` | required | From `useMetaBundle` / `useDoc`. |
| `FrappeRecordMenu.permissions` | `{ can(ptype) }` | `usePermissions(bundle, doc, docinfo)` | Client mirror of rights. |
| `FrappeRecordMenu.onNew` / `onDuplicate` / `onDeleted` / `onRenamed` / `onReload` | callbacks | none | An entry shows only when its callback exists (New, Duplicate, Reload, Links). |
| `FrappeRecordMenu.exclude` / `extra` | ids / `RecordMenuItem[]` | none | Drop entries / add your own. |
| `FrappeRecordMenu.menuTargets` | `{ customize?: MenuTarget }` | none | rc.3 strict mode: Customize only with a destination you give. |
| `FrappeRecordMenu.shortcuts` | `boolean` | `false` | Ctrl/Cmd+P Print, Ctrl/Cmd+E Email, Shift+D Duplicate, Shift+Ctrl/Cmd+D Delete. `FrappeForm` turns it on unless `hotkeys={false}`. |
| `FrappeRecordMenu.onError` | `(error, { id }) => boolean \| void` | none | **rc.4.** Return `true` to claim a failure (you showed it); nothing is printed under the menu. |
| `FrappeFormSidebar.sections` | `FormSidebarSectionId[]` | Desk order | Hide or reorder sections (`FORM_SIDEBAR_SECTIONS`). |
| `FrappeFormSidebar.share` / `likes` / `comments` | `ReactNode` | none | Slots, e.g. `<FrappeSidebarShare>`, `<FrappeSidebarLikes>`, `<FrappeComments>`. |
| `FrappeTimeline.doc` / `user` | `FrappeDoc` / `string` | required | `canComment`, `commentDisabledReason` (0.12.0-record.2), `allowPublish`, `searchMentions` optional. On `FrappeRecordPage` / `SayrRecordPage` the History box follows the rights (`read`; unknown → none). |
| `FrappeAssignTo.layout` | `"group" \| "sidebar"` | `"group"` | `sidebar` = Desk's "Assigned To" section with the Add to ToDo dialog. |
| `FrappeWorkflowActions.variant` | `"compact" \| "actions" \| "rail"` | `"compact"` | Badge + Actions menu, Actions menu alone, or the Lifecycle rail card (read-only unless `applyFromRail`). |
| `FrappeConnections.meta` / `doc` | `DocTypeMeta` / `FrappeDoc` | required | `canRead`, `canCreate`, `onOpenList`, `onNew` optional. |
| `FrappeEmailComposer` / `FrappeFormPrint` / `FrappeReminder` | `open`, `onOpenChange`, `doc` | required | Dialogs. The menu opens them for you unless you pass `onEmail` / `onPrint` / `onRemind`. |

Full prop lists: the `...Props` interfaces in each file under `src/frappe/record/`.

### FrappeRecordMenu details (rc.3 / rc.4)

- **onError (rc.4).** Called when an entry fails while running from the menu: Delete refused, Copy to Clipboard failed,
  or a host callback that throws. Also called for the Shift+Ctrl/Cmd+D delete shortcut. Not called for Rename; the
  Rename dialog shows its own refusal. Pair it with the refusal dialogs from
  [errors-and-feedback.md](errors-and-feedback.md):

  ```tsx
  const refusal = createRefusalDialogs();   // mount <refusal.RefusalBridge /> once under FrappeProvider
  <FrappeRecordMenu bundle={bundle} doc={doc} onError={(e) => refusal.refusalDialog(e)} />
  ```

  `refusalDialog(e)` returns `true` only for a blocking refusal, so other errors still print under the menu.
  `FrappeForm`'s menu options (`FrappeFormMenuOptions`) do not forward `onError`. To use it with `FrappeForm`, pass
  `menu={(ctx) => <FrappeRecordMenu ... />}` (see `src/frappe/form/FrappeForm.tsx`).
- **"New {0}" (rc.4).** The label names the DocType through the provider's `translations` (`FrappeProvider`). Without
  a translation the label is unchanged. Arabic template: "{0} جديد" (`src/theme/messages-ws/record.ts`).
- **menuTargets (rc.3).** Without it, Customize links to Desk (`customizeHref`). With it, Customize appears only for a
  System Manager / Administrator AND when `menuTargets.customize` gives a destination (`string`, `{ href?, onSelect?,
  allowed? }`, or a function of the DocType). This keeps business users away from Desk links they cannot open.

## Required DocType metadata

From `formMenuItems` in `src/frappe/record/formMenu.ts` and the component headers:

- `issingle`: no Print, Links, Delete, Customize or New on a Single.
- `allow_rename`: Rename shown only when set (and `write`).
- `allow_copy`: when set, Duplicate is hidden.
- `in_create`: when set, New is hidden.
- Print also depends on print settings (`printAllowedForStatus`).
- `__dashboard` (from `getdoctype`): the groups of `FrappeConnections`.
- `track_changes` / `track_seen` / `track_views`: the opt-in `followers` / `seen` sections of `FrappeRecordPage` and
  the Sayr rail extras. `image_field` / `title_field`: the `FrappeRecordPage` header.
- `max_attachments`: `FrappeAttachments` hides "+" once reached.
- Workflow: an active Frappe Workflow on the DocType for `FrappeWorkflowActions` (read via `getWorkflow`).

A new, unsaved document has no sidebar (`FrappeFormSidebar` renders nothing) and no Print / Email / Rename / Delete.

## Permissions

The client mirrors; the server decides.

- Menu: `permissions.can(ptype)` defaults to `usePermissions(bundle, doc, docinfo)`, built from `docinfo.permissions`
  and the session roles. Without roles in the session, rights are denied (`src/frappe/FrappeProvider.tsx`).
- Delete: hidden when submitted (`docstatus === 1`). Customize: System Manager / Administrator only.
- Attachments: "+" needs `write`. Remove follows `canDeleteAttachment`. The server's refusal is shown either way.
- Assignment: any user who can read may assign (Frappe's rule). Remove needs to be the assignee or have `write`.
- Connections: the server checks read on this document but counts linked DocTypes without their permissions. Pass
  `canRead` to hide DocTypes the user cannot read.
- Share: needs the `share` right; the server checks it.

## Callbacks / events

- `FrappeRecordMenu`: `onDuplicate(copy)` (nothing is saved until you save the copy), `onRenamed(newName)`,
  `onDeleted()`, `onReload()`, `onNew()`, `onShowConnections()`, `onCustomize(href)`, `onCopied(text)`,
  `onReminderCreated(r)`, `onError(e, { id })`.
- `FrappeWorkflowActions`: `beforeApply(action)`, `onApplied(doc, action)`, `afterApply(action, doc)`, `confirm`.
- `FrappeAssignTo`: `onChanged()`. `FrappeSidebarLikes`: `onError(e)`. `FrappeEmailComposer`: `onSent(result)`.
- `FrappeConnections`: `onOpenList(doctype, filters)`, `onNew(doctype, defaults)`.
- Sidebar writes update the shared docinfo query, so the sidebar and the timeline refresh together.

## Backend endpoints / whitelisted methods

Exact strings from `src/frappe/client.ts` and the `*_METHOD` constants in `src/frappe/record/`:

| Feature | Methods |
|---|---|
| Load | `frappe.desk.form.load.getdoctype`, `frappe.desk.form.load.getdoc`, `frappe.desk.form.load.get_docinfo` |
| Rename / Delete | `frappe.rename_doc`, `frappe.client.delete` |
| Workflow | `frappe.model.workflow.get_transitions`, `frappe.model.workflow.apply_workflow` |
| Assignment | `frappe.desk.form.assign_to.add`, `frappe.desk.form.assign_to.remove`, `frappe.desk.form.assign_to.close` |
| Comments | `frappe.desk.form.utils.add_comment`, `frappe.desk.form.utils.update_comment`, `frappe.desk.form.utils.update_comment_publicity`, `frappe.client.delete` (delete), `frappe.desk.search.get_names_for_mentions` |
| Timeline | `frappe.desk.form.load.get_communications` |
| Attachments | `upload_file`, `frappe.desk.form.utils.remove_attach`, `frappe.core.api.file.get_files_by_search_text` |
| Tags | `frappe.desk.doctype.tag.tag.add_tag`, `frappe.desk.doctype.tag.tag.remove_tag`, `frappe.desk.doctype.tag.tag.get_tags` |
| Share | `frappe.share.get_users`, `frappe.share.add`, `frappe.share.set_permission` |
| Likes | `frappe.desk.like.toggle_like` |
| Connections | `frappe.desk.notifications.get_open_count` |
| E-mail | `frappe.core.doctype.communication.email.make`, `frappe.email.doctype.email_template.email_template.get_email_template`, `frappe.email.get_contact_list` |
| Print | `frappe.www.printview.get_html_and_style`, `frappe.utils.print_format.download_pdf` |
| Reminder | `frappe.automation.doctype.reminder.reminder.create_new_reminder` |

`FrappeDocTags` (`addMethod` / `removeMethod`) and `FrappeSidebarShare` (`methods`) accept your own whitelisted
wrappers with the same arguments.

## Followed by, Seen by, See on Website (rc.4)
Frappe's own social parts for any form, not only Sayr pages (`src/frappe/record/followSeen.tsx`, exported from
`@solvfast/ui/frappe`):
```tsx
<FrappeSidebarFollowers doctype={doctype} name={doc.name} meta={bundle.meta} doc={doc} docinfo={docinfo} />
<FrappeSidebarSeenBy doc={doc} meta={bundle.meta} docinfo={docinfo} />
```
- Followed by: `frappe.desk.form.document_follow.get_follow_users` / `update_follow`; only with `track_changes`
  (and never for Communication, ToDo, File, Comment, …); the Administrator gets no Follow button; a Follow the server
  did not take (the user's document-follow notifications are off) says so.
- Seen by: the document's `_seen` (`track_seen`) and the view count (docinfo `views`, `track_views`).
- Each hides itself when the DocType lacks the feature or the doc is new. On `FrappeRecordPage` turn them on with
  `sections={{ sections: [...DEFAULT_FRAPPE_RECORD_SECTIONS, "followers", "seen"] }}`. `FrappeFormSidebar` has no slot
  for them yet (request R-Y9). The bodies (`FrappeFollowersBody`, `FrappeSeenByBody`)
  render without the section chrome.
- `websiteRoute(doc, meta)`: the "See on Website" path of a published website generator (`FrappeFormView`'s header
  already shows the link).

## Arabic / RTL and mobile

- Strings come from the `ThemeProvider` language (en / ar). `RecordPage`'s back arrow flips in RTL.
- Server text (DocType names, Select values) is translated only through the `FrappeProvider` `translations`.
- `RecordPage` is one column below `lg`; from `lg` up it is 3 + 1 (`grid-cols-1 lg:grid-cols-4`).
- Phones (below 768px): the rail is in a **Details** bottom sheet by default in every binding (`RecordPage`,
  `FrappeRecordPage`, `SayrRecordPage`, `SayrNewRecordPage`, `FrappeNewFamilyRecord layout="record"`). The toolbar row
  is Back · Details · ⋯. `phoneAside="stack"` puts the rail under the main column instead.
- Tablets (768–1023): one column, the rail stacked under the main column (no sheet, by decision).
- `FrappeFormView aside` (the Desk-style form alone) stacks on phones unless you opt in with `phoneAside="sheet"`.

## Tests / evidence level

- Unit tests in jsdom with the simulated backend (`@solvfast/ui/frappe/testing`), e.g. `tests/record-page.test.tsx`,
  `tests/record-rail.test.tsx`, `tests/record-frappe.test.tsx`, `tests/frappe-record-page.test.tsx` (0.12.0), `tests/form-sidebar-p36b.test.tsx`,
  `tests/social-p36b.test.tsx`, and `tests/r4-dsgaps.test.tsx` (rc.4 `onError` and "New {0}").
- This is simulated evidence (level 3). Nothing here has been verified on a real Frappe site. See
  [LIMITATIONS.md](../LIMITATIONS.md) "Validation status".

## Links to deep docs

- [docs/components/record.md](../components/record.md): every record piece, section by section (§3 wrappers, §5 menu /
  print / connections / e-mail / reminders, §6 form sidebar, §7 history, §9 lifecycle, §10 RecordRail, §11 RecordPage).
- [docs/components/family.md](../components/family.md): record pages for a family of types.
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section): rc.4 additions (`onError`, translated "New {0}").
- [errors-and-feedback.md](errors-and-feedback.md), [form.md](form.md), [sayr-record-page.md](sayr-record-page.md).
