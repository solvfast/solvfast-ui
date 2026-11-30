# Record page guide

For app developers who show one Frappe document as a page. Two layers:

- **Core** (`@solvfast/ui`, no Frappe): `RecordPage`, `RecordHeaderCard`, `RecordRail`. Layout only. You bring data,
  permissions, routing and the save model.
- **Frappe** (`@solvfast/ui/frappe`): menu, sidebar, timeline, comments, assignment, attachments, tags, share, likes,
  connections, e-mail, print, reminders and workflow actions. Each calls stock Frappe methods.

For a Sayr record with a lifecycle, SLA and playbook rail, use `SayrRecordPage` instead
([sayr-record-page.md](sayr-record-page.md)). For the form itself see [form.md](form.md).

## Purpose

- `RecordPage` (`src/record/RecordPage.tsx`): toolbar (Back on the start side, `actions` on the end side), then a
  3 + 1 grid: main column (`header`, then `children`) and the right rail (`aside`).
- `RecordHeaderCard` (`src/record/RecordHeaderCard.tsx`): title, `#name`, status, facts, chips. Use `variant="page"`
  inside `RecordPage`.
- `RecordRail` (`src/record/RecordRail.tsx`): the CRM-style right rail with "Customize sections", a pinned first card
  and a footer. It is not the Desk form sidebar; that is `FrappeFormSidebar`.
- Frappe pieces (`src/frappe/record/`): Desk behaviour over the package client. The server stays the authority.

## Import

```ts
import { RecordPage, RecordHeaderCard, RecordRail } from "@solvfast/ui";
import {
  useMetaBundle, useDoc, FrappeRecordMenu, FrappeFormSidebar, FrappeTimeline, FrappeWorkflowActions,
  FrappeComments, FrappeAssignTo, FrappeAttachments, FrappeDocTags, FrappeSidebarShare, FrappeSidebarLikes,
  FrappeConnections, FrappeEmailComposer, FrappeFormPrint, FrappeReminder, useFrappeSettings,
} from "@solvfast/ui/frappe";
```

## Minimal example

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

If you use `FrappeForm`, you get the menu (`menu` prop, default on) and a rail slot (`aside`) for free. See
[form.md](form.md).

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
| `FrappeTimeline.doc` / `user` | `FrappeDoc` / `string` | required | `canComment`, `allowPublish`, `searchMentions` optional. |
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
- `track_changes` / `track_seen` / `track_views` / `image_field`: used by the Sayr rail extras, not by these pieces.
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
- Each hides itself when the DocType lacks the feature or the doc is new. `FrappeFormSidebar` has no slot for them yet
  (request R-Y9); place them in your own rail / sidebar column. The bodies (`FrappeFollowersBody`, `FrappeSeenByBody`)
  render without the section chrome.
- `websiteRoute(doc, meta)`: the "See on Website" path of a published website generator (`FrappeFormView`'s header
  already shows the link).

## Arabic / RTL and mobile

- Strings come from the `ThemeProvider` language (en / ar). `RecordPage`'s back arrow flips in RTL.
- Server text (DocType names, Select values) is translated only through the `FrappeProvider` `translations`.
- `RecordPage` is one column below `lg`; from `lg` up it is 3 + 1 (`grid-cols-1 lg:grid-cols-4`). The rail follows the
  main column on phones. `FrappeFormView aside` follows the same rule.

## Tests / evidence level

- Unit tests in jsdom with the simulated backend (`@solvfast/ui/frappe/testing`), e.g. `tests/record-page.test.tsx`,
  `tests/record-rail.test.tsx`, `tests/record-frappe.test.tsx`, `tests/form-sidebar-p36b.test.tsx`,
  `tests/social-p36b.test.tsx`, and `tests/r4-dsgaps.test.tsx` (rc.4 `onError` and "New {0}").
- This is simulated evidence (level 3). Nothing here has been verified on a real Frappe site. See
  [LIMITATIONS.md](../LIMITATIONS.md) "Validation status".

## Links to deep docs

- [docs/components/record.md](../components/record.md): every record piece, section by section (§3 wrappers, §5 menu /
  print / connections / e-mail / reminders, §6 form sidebar, §7 history, §9 lifecycle, §10 RecordRail, §11 RecordPage).
- [docs/components/family.md](../components/family.md): record pages for a family of types.
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section): rc.4 additions (`onError`, translated "New {0}").
- [errors-and-feedback.md](errors-and-feedback.md), [form.md](form.md), [sayr-record-page.md](sayr-record-page.md).
