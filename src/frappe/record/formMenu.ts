/**
 * formMenuItems — which entries of Desk's form "⋯" menu apply, as a pure function (Frappe 15.110
 * `public/js/frappe/form/toolbar.js` `make_menu_items` :340-530 and `make_customize_buttons` :532-579). Desk order:
 *
 *  | id        | Desk rule (toolbar.js)                                                                                     |
 *  |-----------|------------------------------------------------------------------------------------------------------------|
 *  | print     | :345-355 not submittable, or submitted, or cancelled + Print Settings `allow_print_for_cancelled`, or draft  |
 *  |           | + `allow_print_for_draft`; and `frm.perm[0].print` (model.js:452-455) and not single. Package: also hidden  |
 *  |           | on a NEW document (the PDF / full page need a saved name — DIFFERS-INTENTIONALLY).                         |
 *  | email     | :379-391 `perm[0].email` and docstatus < 2; condition: not new. Shortcut Ctrl+E.                           |
 *  | links     | :404-412 not single. Package: also not new (nothing links to an unsaved name) and only when the host can   |
 *  |           | show the Connections (`has.links`).                                                                       |
 *  | duplicate | :413-422 boot `can_create` includes the DocType and NOT `meta.allow_copy` ("Hide Copy"). Shift+D.          |
 *  |           | Package: `can("create")`; needs the host's `onDuplicate` (`has.duplicate`).                                 |
 *  | copy      | :424-431 always ("Copy to Clipboard": `JSON.stringify(frm.doc)`).                                         |
 *  | rename    | :433-442 `can_rename()` :107-109 = `perm[0].write && meta.allow_rename && !doc.__islocal`.                 |
 *  | reload    | :444-451 always (reload_doc does nothing on a new doc, form.js:1309-1318). Package: not new; needs          |
 *  |           | `has.reload`; asks first when the form is dirty (Desk does not — DIFFERS-INTENTIONALLY, audit K10).        |
 *  | delete    | :453-473 docstatus != 1, not new, not single, `frappe.model.can_delete(doctype)` (boot, model.js:390-393). |
 *  |           | Package: `can("delete")`. Shift+Ctrl+D. Destructive, asks first (model.js:703-729 "Permanently delete").   |
 *  | remind    | :475-486 condition: not new. Shift+R.                                                                    |
 *  | undo/redo | :488-511 always (condition: not the form builder). Package: only with the host's undo state (`undo`);     |
 *  |           | disabled when nothing to undo / redo. Ctrl+Z / Ctrl+Y.                                                    |
 *  | customize | :532-563 `can_create("Custom Field") && can_create("Property Setter")` — both DocTypes grant create to     |
 *  |           | System Manager / Administrator only (custom_field.json, property_setter.json) — the DocType is not        |
 *  |           | "DocType", and `meta.issingle === 0`. Target: the DocType form for a custom DocType, else Customize Form.   |
 *  | new       | :514-529 `perm[0].create`, not single, not `meta.in_create`; condition: not new. Shortcut Ctrl+B.          |
 *
 * Not reproduced: "Jump to field" (Ctrl+J), "Edit DocType" (developer mode), "Repeat" (Auto Repeat), "Print" action
 * icon. Shortcuts: `FrappeRecordMenu shortcuts` binds Print (Ctrl+P), Email (Ctrl+E), Duplicate (Shift+D) and Delete
 * (Shift+Ctrl+D) — Run 1 C-81…C-84; FrappeForm turns it on. Otherwise they are hints (the host may bind them).
 * The rights are the client's mirror (`usePermissions`); the server re-checks every action.
 */
import { actsAsSystemManagerFor } from "../services/permissions";
import type { DocTypeMeta, FrappeDoc, PermType } from "../contract";
import type { PrintSettingsInput } from "../list/print";

export type FormMenuId = "print" | "email" | "links" | "duplicate" | "copy" | "rename" | "reload" | "delete" | "remind" | "undo" | "redo" | "customize" | "new";
export const FORM_MENU_ORDER: readonly FormMenuId[] = ["print", "email", "links", "duplicate", "copy", "rename", "reload", "delete", "remind", "undo", "redo", "customize", "new"];

export interface FormMenuEntry {
  id: FormMenuId;
  /** Separator groups: output (print, email, links), document, history (undo / redo), setup (customize, new). */
  group: "output" | "document" | "history" | "setup";
  shortcut?: string;
  destructive?: boolean;
  /** Ask before running. */
  confirm?: boolean;
  disabled?: boolean;
  /** Shown but refused: the right the user is known to lack (0.11.0-dev.16 — disabled with the reason, not hidden). */
  deniedRight?: PermType;
}

export interface FormMenuInput {
  meta: DocTypeMeta;
  doc: FrappeDoc;
  /** Level-0 rights (`usePermissions(...).can`). */
  can: (ptype: PermType) => boolean;
  /** The form has unsaved changes. */
  dirty?: boolean;
  /** Print Settings from the host's boot (`allow_print_for_draft` default 1, `allow_print_for_cancelled` default 0). */
  printSettings?: PrintSettingsInput;
  /** The session's roles (Customize needs System Manager / Administrator). Unknown → no Customize. */
  roles?: readonly string[];
  /** Host capabilities: entries whose action the host must provide are left out when false / missing. */
  has?: Partial<Record<"links" | "duplicate" | "reload" | "new" | "remind" | "print" | "email" | "customize", boolean>>;
  /** Host undo state: undo / redo appear only with it. */
  undo?: { canUndo: boolean; canRedo: boolean };
  /** Leave these ids out. */
  exclude?: readonly string[];
  /** The rights are known (`usePermissions().known`): an entry the user may not use is shown DISABLED (`deniedRight`)
   *  instead of left out. Unknown / omitted → left out, as before. */
  known?: boolean;
}

/** A Frappe Check value that is on (1 / "1" / true). 0.12.0 final (dedup "Checkbox-ish option helper on() x2"): the ONE
 *  reading for the form menu and the list's print helpers (list/print.ts imports it). Internal (not re-exported). */
export const on = (v: unknown): boolean => v === true || v === 1 || v === "1";
const isNew = (doc: FrappeDoc) => on(doc.__islocal);

/** Desk's print status rule (toolbar.js:345-355). */
export function printAllowedForStatus(meta: DocTypeMeta, doc: FrappeDoc, settings?: PrintSettingsInput, opts: { administrator?: boolean } = {}): boolean {
  const ds = Number(doc.docstatus ?? 0);
  const draft = settings?.allow_print_for_draft ?? 1;
  const cancelled = settings?.allow_print_for_cancelled ?? 0;
  // 0.12.0-record.5 (dedup #12): the ONE draft / cancelled print rule; `administrator` is Desk's bulk-print bypass
  // (bulk_operations.js:16-45 `frappe.user.has_role("Administrator")`) for the list's checkPrintable — the form has none
  return !on(meta.is_submittable) || ds === 1 || (on(cancelled) && ds === 2) || (on(draft) && ds === 0) || !!opts.administrator;
}

/**
 * 0.11.0-rc.3 (D-C3): where a setup entry (Import, User Permissions, Role Permissions, Customize) leads, given by the
 * host. A URL (navigated through the host's `onNavigate` / `onCustomize`, else `location.assign`), `{ onSelect }` (the
 * host's own action), `{ href, allowed: false }` / `false` (not offered). `allowed` can only narrow the package's
 * permission rule (System Manager for the admin entries, `canImport` for Import), never widen it.
 */
export type MenuDestination = string | false | { href?: string; onSelect?: () => void; allowed?: boolean };
/** A destination or a function of the DocType (name) giving one. */
export type MenuTarget = MenuDestination | ((doctype: string) => MenuDestination);
/** Resolve a target for a DocType: null = not offered (no destination, `false`, or `allowed: false`). */
export function resolveMenuTarget(target: MenuTarget | undefined, doctype: string): { href?: string; onSelect?: () => void } | null {
  const d = typeof target === "function" ? target(doctype) : target;
  if (!d) return null;
  if (typeof d === "string") return d ? { href: d } : null;
  if (d.allowed === false || (!d.href && !d.onSelect)) return null;
  return { href: d.href, onSelect: d.onSelect };
}

/** Customize target (toolbar.js:545-559): a custom DocType opens its DocType form, any other Customize Form. Desk URLs. */
export function customizeHref(meta: DocTypeMeta): string {
  return on(meta.custom) ? `/app/doctype/${encodeURIComponent(meta.name)}` : `/app/customize-form?doc_type=${encodeURIComponent(meta.name)}`;
}

/** The applicable menu entries in Desk order (see the table above). */
export function formMenuItems(input: FormMenuInput): FormMenuEntry[] {
  const { meta, doc, can, printSettings, roles, has = {}, undo, exclude = [], known = false } = input;
  const single = on(meta.issingle);
  const fresh = isNew(doc);
  const ds = Number(doc.docstatus ?? 0);
  const out: FormMenuEntry[] = [];
  const add = (e: FormMenuEntry, when: boolean) => { if (when && !exclude.includes(e.id)) out.push(e); };

  add({ id: "print", group: "output", shortcut: "Ctrl+P" }, has.print !== false && !single && !fresh && can("print") && printAllowedForStatus(meta, doc, printSettings));
  add({ id: "email", group: "output", shortcut: "Ctrl+E" }, has.email !== false && !fresh && can("email") && ds < 2);
  add({ id: "links", group: "output" }, !!has.links && !single && !fresh);
  const gate = (right: PermType) => (can(right) ? {} : { disabled: true, deniedRight: right });
  add({ id: "duplicate", group: "document", shortcut: "Shift+D", ...gate("create") }, !!has.duplicate && (can("create") || known) && !on(meta.allow_copy));
  add({ id: "copy", group: "document" }, true);
  add({ id: "rename", group: "document", ...gate("write") }, !fresh && (can("write") || known) && on(meta.allow_rename));
  add({ id: "reload", group: "document", confirm: !!input.dirty }, !!has.reload && !fresh);
  add({ id: "delete", group: "document", shortcut: "Shift+Ctrl+D", destructive: true, confirm: true, ...gate("delete") }, ds !== 1 && !fresh && !single && (can("delete") || known));
  add({ id: "remind", group: "document", shortcut: "Shift+R" }, has.remind !== false && !fresh);
  // 0.11.0 (owner task §5.2): Undo / Redo change the form — only for a user who may (write; create on a new document).
  // Their disabled state stays a business state (nothing to undo yet).
  const mayEdit = fresh ? can("create") || can("write") : can("write");
  add({ id: "undo", group: "history", shortcut: "Ctrl+Z", disabled: !undo?.canUndo }, !!undo && mayEdit);
  add({ id: "redo", group: "history", shortcut: "Ctrl+Y", disabled: !undo?.canRedo }, !!undo && mayEdit);
  // the canonical System Manager test (services/permissions `actsAsSystemManagerFor`; unknown roles → not a manager)
  const manager = !!roles && actsAsSystemManagerFor(roles);
  add({ id: "customize", group: "setup" }, has.customize !== false && manager && meta.name !== "DocType" && !single);
  add({ id: "new", group: "setup", shortcut: "Ctrl+B" }, !!has.new && !fresh && can("create") && !single && !on(meta.in_create));
  return out;
}
