/**
 * Bulk-action contracts of the Desk list (docs 13 §3). Server methods, not UI: delete (`reportview.delete_items`),
 * submit / cancel / edit (`bulk_update.submit_cancel_or_update_docs`), assign (`assign_to.add_multiple`), clear
 * assignment (`assign_to.remove_multiple`), apply assignment rule (`assignment_rule.bulk_apply`), add tags
 * (`tag.add_tags`). Print lives in `print.ts`, workflow approval in `workflowBulk.ts`. The server enforces permissions
 * per document where it checks them at all; the guards here only reproduce Desk's menu (client-side) and never replace them.
 */
import type { FrappeClient } from "../client";
import type { PermType } from "../contract";

/** The 0.4.0-dev.26 actions (kept as is: apps key records by it). */
export type BulkKind = "edit" | "submit" | "cancel" | "assign" | "delete";
/**
 * Every item of Desk's Actions menu (`list_view.js:1855-2128`), named after `BulkOperations` (`bulk_operations.js`), plus
 * `"workflow"`: the workflow's transition actions (`:1802-1853`), which the SERVER picks when the menu opens.
 */
export type ListActionKind = BulkKind | "export" | "clear_assignment" | "assignment_rule" | "add_tags" | "print" | "workflow";
const BULK_KINDS: readonly string[] = ["edit", "submit", "cancel", "assign", "delete"];
export const isBulkKind = (k: ListActionKind): k is BulkKind => BULK_KINDS.includes(k);
/** Rights of the user on the DocType: a map (`DocPermissions[0]`) or A1's `can()`. */
export type BulkPermissions = Partial<Record<PermType, boolean>> | ((ptype: PermType) => boolean);
const can = (p: BulkPermissions | undefined, t: PermType) => !!p && (typeof p === "function" ? p(t) : !!p[t]);

export interface BulkMenuInput {
  permissions: BulkPermissions | undefined;
  isSubmittable: boolean;
  /** The DocType has a Workflow: Desk then hides Edit / Delete / Submit / Cancel (docs 13 §12, C06) … */
  hasWorkflow: boolean;
  /** … unless List View Settings `allow_edit` is set (Edit and Delete only). */
  allowEdit: boolean;
  hasEditableFields: boolean;
  /** The host renders Export (it owns the dialog). Desk pushes Export unconditionally (`list_view.js:2092`). */
  exportable?: boolean;
  /** Offer Export only with the `export` right (so nothing while the rights are unknown, e.g. no session).
   *  **Default true since 0.11.0 final acceptance** (owner task §5.2: an unauthorized action is not rendered — this
   *  reverses Phase 27 #1). `false` restores Desk's unconditional entry (the server refuses without the right,
   *  exporter.py:116-126). */
  exportNeedsRight?: boolean;
}

/**
 * Which actions the Actions menu offers, IN DESK'S ORDER (`list_view.js:2088-2128`): Edit, Export, Assign To, Clear
 * Assignment, Apply Assignment Rule, Add Tags, Print, Submit, Cancel, Delete, then the workflow's actions (`"workflow"`,
 * `:163-168`, see `workflowBulk.ts`). Everything except Export is denied without permissions.
 */
export function listActionsMenu(i: BulkMenuInput): ListActionKind[] {
  const editAllowed = i.hasEditableFields && (!i.hasWorkflow || i.allowEdit);
  const out: ListActionKind[] = [];
  if (editAllowed && can(i.permissions, "write")) out.push("edit");
  // Export: no client check in Desk (list_view.js:2092) — owner decision Phase 27 #1; the server refuses (exporter.py:116-126)
  // 0.11.0-rc.2 (consumer finding), opt-in `exportNeedsRight`: only with the `export` right (unknown rights: none)
  // 0.11.0 final acceptance: Export only with the right unless the host opts out (`exportNeedsRight: false`)
  if (i.exportable && (i.exportNeedsRight === false || can(i.permissions, "export"))) out.push("export");
  // 0.12.0-record.3 — Assign To / Clear Assignment follow Frappe's real rule: READ on the document (docs/FRAPPE.md
  // "Assignment needs read, not write"; the record rail offers assigning to readers). Verified on Frappe v15.110:
  // `add_multiple` (assign_to.py:142-151) calls `add` per name, which runs `get_doc(...).check_permission()` — default
  // ptype "read" — unless ignore_permissions (:67-68); `remove_multiple` (:181-192) → `remove` → `set_status` checks the
  // same read right (:206-207) unless ignore_permissions, which Desk's Clear Assignment passes (then no check at all).
  // Desk offers both to every user (list_view.js:2095-2101). Before record.3 the package asked for WRITE here (0.11.0
  // final acceptance), hiding them from read-only users whom the server and the record rail both allow.
  // `rights: { assign: "write", clear_assignment: "write" }` restores the stricter gate.
  if (can(i.permissions, "read")) out.push("assign", "clear_assignment");
  // Apply Assignment Rule / Add Tags stay on WRITE (0.11.0 final acceptance, "do not infer write from read"): Frappe's
  // bulk_apply (assignment_rule.py:231-245) and add_tags (tag.py:42-49) check nothing, so there is no server rule to
  // follow; they run the site's rules / change the documents' tags, an editor's action. Hiding is UX only.
  if (can(i.permissions, "write")) out.push("assignment_rule", "add_tags");
  // Print: `frappe.model.can_print(doctype)` = the level-0 `print` right (model.js:452-455; list_view.js:2104-2106)
  if (can(i.permissions, "print")) out.push("print");
  if (i.isSubmittable && !i.hasWorkflow && can(i.permissions, "submit")) out.push("submit");
  if (i.isSubmittable && !i.hasWorkflow && can(i.permissions, "cancel")) out.push("cancel");
  if ((!i.hasWorkflow || i.allowEdit) && can(i.permissions, "delete")) out.push("delete");
  // Workflow items come last (set_actions_menu_items concatenates them, list_view.js:163-168). Desk adds them for every
  // user; the server computes the actions for the session user and checks READ on each document (workflow.py:38-72,
  // 332-353). The package asks for read like the other read-level actions (rule 9).
  if (i.hasWorkflow && can(i.permissions, "read")) out.push("workflow");
  return out;
}

/** `listActionsMenu` restricted to the five `BulkKind`s (Edit, Assign To, Submit, Cancel, Delete), in Desk's order. */
export function bulkMenu(i: BulkMenuInput): BulkKind[] {
  return listActionsMenu(i).filter(isBulkKind);
}

/**
 * What Desk does with the selection and the list once a bulk action has answered (Frappe 15.110 `list_view.js:1855-2068`,
 * `bulk_operations.js`): each standard action passes a `done` callback, and only some of them call
 * `clear_checked_items()`.
 * - Assign To (:1890-1903), Clear Assignment (:1905-1927), Apply Assignment Rule (:1929-1942), Add Tags (:1944-1957),
 *   Delete (:1967-1997): `clear_checked_items(); refresh()` once the server answered — `delete` only when not every name
 *   failed (`bulk_operations.js:214-221`).
 * - Submit / Cancel (:1999-2051): `submit_or_cancel` throws on ANY failed name and skips `done` when the server queued the
 *   job (no answer: `undefined < n` is false, `bulk_operations.js:286-305`) — so the selection is cleared only when every
 *   document went through. With some failed, Desk's realtime `list_update` re-renders the changed rows and keeps the checks
 *   (`list_view.js:1520-1583`); the package pauses realtime while rows are selected, so it reloads instead.
 * - Edit (:2053-2073): `done` = `refresh()` only — the selection STAYS.
 * - Workflow (:1802-1826): no `done` at all; the rows change through realtime with the checks kept — the selection
 *   STAYS (the package reloads, for the same reason as above).
 * - Export, Print: no callback — nothing changes (they do not go through here).
 * A thrown error (refusal, network) keeps the selection and does not reload, as Desk's `frappe.throw` does.
 */
export function selectionAfterBulk(kind: ListActionKind, outcome: BulkOutcome, count: number): { clear: boolean; refresh: boolean } {
  const someDone = outcome.failed.length < count;
  if (kind === "submit" || kind === "cancel") {
    if (outcome.queued) return { clear: false, refresh: false };
    return { clear: someDone && outcome.failed.length === 0, refresh: someDone };
  }
  if (kind === "edit" || kind === "workflow") return { clear: false, refresh: someDone };
  if (kind === "export" || kind === "print") return { clear: false, refresh: false };
  return { clear: someDone, refresh: someDone };
}

export interface BulkOutcome {
  /** Documents the server reported as failed. */
  failed: string[];
  /** The server queued the job (no result list): the outcome arrives by realtime, not in this response. */
  queued: boolean;
  /**
   * The server's answer carries no per-document result (remove_multiple, bulk_apply, add_tags, bulk_workflow_approval;
   * delete_items too, though `bulkDelete` keeps its dev.26 shape): `failed: []` then means "not reported", never "none
   * failed" — say "N requested", not a count.
   */
  silent?: boolean;
  /** 0.11.0-rc.3: checked documents the host's `rowGuard` (or `docstatusAware`) left out — never sent. */
  skipped?: string[];
  /** 0.11.0-rc.1: `failed` was CHECKED (chunked delete reads back which documents still exist) — a real count. */
  checked?: boolean;
}

const json = (v: unknown) => JSON.stringify(v);
const chunks = <X,>(xs: X[], n: number): X[][] => { const out: X[][] = []; for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n)); return out; };

/**
 * 0.11.0-rc.1 (GAP-09, WS1 request 3): Delete in synchronous batches. `delete_items` runs inline for at most 10 names
 * (reportview.py:582-585) and reports failures only by realtime msgprint; each batch is therefore followed by a read of
 * the names that still exist — those are the failed ones (named, `checked`). Nothing is queued.
 */
export async function bulkDeleteChunked(client: FrappeClient, doctype: string, names: string[], size = 10): Promise<BulkOutcome> {
  const n = Math.max(1, Math.min(10, Math.trunc(size) || 10));
  const failed: string[] = [];
  for (const part of chunks(names, n)) {
    try { await client.call("frappe.desk.reportview.delete_items", { doctype, items: json(part) }); } catch { /* a refusal of the whole batch: read back below */ }
    const left = await client.getList<{ name: string }>(doctype, { fields: ["name"], filters: [["name", "in", part]], limit_page_length: part.length });
    failed.push(...left.map((r) => String(r.name)));
  }
  return { failed, queued: false, checked: true };
}

/**
 * 0.11.0-rc.1 (GAP-09, WS1 request 3): submit / cancel / update in synchronous batches below the server's queue threshold
 * (fewer than 20 names run inline, bulk_update.py:56-57) — the failed names of every batch are merged; never queued.
 */
export async function bulkSubmitCancelOrUpdateChunked(client: FrappeClient, doctype: string, names: string[], action: "submit" | "cancel" | "update", data?: Record<string, unknown>, size = 19): Promise<BulkOutcome> {
  const n = Math.max(1, Math.min(19, Math.trunc(size) || 19));
  const failed: string[] = [];
  for (const part of chunks(names, n)) failed.push(...(await bulkSubmitCancelOrUpdate(client, doctype, part, action, data)).failed);
  return { failed, queued: false };
}

/** `delete_items`: more than 10 are enqueued by the server; it answers nothing either way — failures arrive as a REALTIME
 *  msgprint ("Failed to delete {0} documents: {1}", reportview.py:608-616). Up to 10 (inline) the names still present
 *  afterwards are read back as `failed` (`checked`, 0.11.0 final acceptance); queued ones stay "requested". */
export async function bulkDelete(client: FrappeClient, doctype: string, names: string[]): Promise<BulkOutcome> {
  const res = await client.call("frappe.desk.reportview.delete_items", { doctype, items: json(names) });
  // more than 10: the server queues the job — the outcome arrives by realtime only
  if (names.length > 10) return { failed: [], queued: true };
  // 0.11.0 final acceptance (§5.9 item 12, mixed permissions): up to 10 run inline (`delete_bulk`) and the server refuses
  // per document (e.g. an if_owner delete right on a record the user does not own: delete_doc → PermissionError, caught
  // per name, reportview.py:589-624) — its answer is the list of undeleted names (`return undeleted_items` / `[]`). Use it
  // when present; otherwise read back which names still exist (those were refused). `checked`: a real count, named in the
  // outcome line. A failing read-back keeps the old "requested" outcome.
  if (Array.isArray(res.message)) return { failed: res.message.map(String), queued: false, checked: true };
  try {
    const left = await client.getList<{ name: string }>(doctype, { fields: ["name"], filters: [["name", "in", names]], limit_page_length: names.length });
    return { failed: left.map((r) => String(r.name)), queued: false, checked: true };
  } catch {
    return { failed: [], queued: false };
  }
}

/**
 * `submit_cancel_or_update_docs`: the response is the list of failed names; for 20–500 submit/cancel documents the server
 * enqueues and returns nothing (`queued`). UNVERIFIED at runtime (read from bulk_update.py).
 */
export async function bulkSubmitCancelOrUpdate(client: FrappeClient, doctype: string, names: string[], action: "submit" | "cancel" | "update", data?: Record<string, unknown>): Promise<BulkOutcome> {
  const res = await client.call("frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs", {
    doctype, docnames: json(names), action, ...(data ? { data: json(data) } : {}),
  });
  return Array.isArray(res.message) ? { failed: res.message.map(String), queued: false } : { failed: [], queued: res.message === undefined || res.message === null };
}

export interface BulkAssignOptions { description?: string; priority?: "Low" | "Medium" | "High"; date?: string }

/** `assign_to.add_multiple`, as the list's Assign To dialog calls it (`bulk_assign` and `re_assign` set). */
export async function bulkAssign(client: FrappeClient, doctype: string, names: string[], users: string[], o: BulkAssignOptions = {}): Promise<BulkOutcome> {
  await client.call("frappe.desk.form.assign_to.add_multiple", {
    doctype, name: json(names), assign_to: json(users), bulk_assign: true, re_assign: true,
    ...(o.description ? { description: o.description } : {}), ...(o.priority ? { priority: o.priority } : {}), ...(o.date ? { date: o.date } : {}),
  });
  return { failed: [], queued: false };
}

/**
 * Clear Assignment, exactly as Desk sends it (`bulk_operations.js:243-262`): `assign_to.remove_multiple` with
 * `ignore_permissions: true`. Server facts (`assign_to.py:182-192`): for each name it cancels the open ToDos returned by
 * `get` — at most 5 per document (`get … limit=5`, `:25-38`) — and, because Desk passes `ignore_permissions`, `set_status`
 * skips `check_permission` (`:206-207`): the server performs NO permission check on this path. An exception rolls the
 * whole request back. The answer is empty (`silent`).
 */
export async function bulkClearAssignment(client: FrappeClient, doctype: string, names: string[]): Promise<BulkOutcome> {
  await client.call("frappe.desk.form.assign_to.remove_multiple", { doctype, names: json(names), ignore_permissions: true });
  return { failed: [], queued: false, silent: true };
}

/**
 * Apply Assignment Rule (`bulk_operations.js:264-273`): `assignment_rule.bulk_apply(doctype, docnames)`. More than 5
 * names are enqueued one job per document (`assignment_rule.py:231-245`, `background = len(docnames) > 5`); the answer is
 * empty either way, and a DocType without an enabled rule is a silent no-op (`apply :283-296`). No permission check.
 */
export const ASSIGNMENT_RULE_METHOD = "frappe.automation.doctype.assignment_rule.assignment_rule.bulk_apply";
/**
 * `method`: 0.12.0-dev.3 — an app's whitelisted method with the same arguments (`doctype`, `docnames`), e.g. Sayr's
 * `SAYR_ASSIGNMENT_METHOD`. The outcome stays `silent` ("N requested"): a record the method left alone is neither a
 * success nor a failure, and the method says what it did in its own message. `failed` (names) in its answer reach
 * `onDone`; `queued: true` says it runs in the background.
 */
export async function bulkApplyAssignmentRule(client: FrappeClient, doctype: string, names: string[], method: string = ASSIGNMENT_RULE_METHOD): Promise<BulkOutcome> {
  const res = await client.call(method, { doctype, docnames: json(names) });
  const answer = (res as { message?: unknown } | undefined)?.message as { failed?: unknown; queued?: unknown } | null | undefined;
  if (method === ASSIGNMENT_RULE_METHOD) return { failed: [], queued: names.length > 5, silent: true };
  return { failed: Array.isArray(answer?.failed) ? answer.failed.map(String) : [], queued: answer?.queued === true, silent: true };
}

/**
 * Add Tags (`bulk_operations.js:425-461`): `tag.add_tags(tags, dt, docs)` — every tag on every document; a Tag master
 * that does not exist yet is created (`tag.py:87-94`). No permission check on the server (`DocTags.update` →
 * `db.set_value`, `:105-116`). The answer is empty (`silent`).
 */
export const ADD_TAGS_METHOD = "frappe.desk.doctype.tag.tag.add_tags";
/** `method`: 0.11.0-rc.3 — an app's whitelisted wrapper with the same arguments (e.g. permission-checked, D-B1). */
export async function bulkAddTags(client: FrappeClient, doctype: string, names: string[], tags: string[], method: string = ADD_TAGS_METHOD): Promise<BulkOutcome> {
  await client.call(method, { tags: json(tags), dt: doctype, docs: json(names) });
  return { failed: [], queued: false, silent: true };
}
