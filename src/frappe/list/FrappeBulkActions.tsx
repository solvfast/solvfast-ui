/**
 * The list's Actions (docs 13 §3) — the items of the header-mode Actions menu (`useFrappeBulkActions`, the default) or the
 * content of the opt-in bar (`FrappeBulkActions` in `renderBulkActions`) — in Desk's order
 * (`list_view.js:2088-2128`, workflow last `:163-168`): Edit, Export, Assign To, Clear Assignment, Apply Assignment Rule,
 * Add Tags, Print, Submit, Cancel, Delete, Workflow. Destructive ones confirm; the outcome is announced through
 * `onMessage`; the selection and the list then follow Desk per action (`selectionAfterBulk`). Gated by `bulkMenu` (permissions + workflow rules). `onBusy` lets the list pause
 * realtime refresh (Desk's `disable_list_update`).
 *
 * Outcome wording follows what the SERVER answers: a list of failed names (`submit_cancel_or_update_docs`) is shown as
 * is; a method that answers nothing per document (`silent`: delete, clear assignment, assignment rule, tags, workflow)
 * says "N requested — the server reports failures in its messages", never a success count; `queued` says so.
 */
import * as React from "react";
import { useFrappeTranslate } from "../services/useTranslate";
import { Ban, ChevronDown, Download, Pencil, Printer, Send, Shuffle, Tags, Trash2, UserMinus, UserPlus, Workflow } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../../primitives/alert-dialog";
import { Button } from "../../primitives/button";
import { Denied } from "../../primitives/denied";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../primitives/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../primitives/dropdown-menu";
import { Input } from "../../primitives/input";
import { Textarea } from "../../primitives/textarea";
import { DateField, DateTimeField } from "../../primitives/date-time-field";
import { LinkInput } from "../../fields/LinkInput";
import { NumberInput, type NumberKind } from "../../fields/NumberInput";
import { TimeInput } from "../../fields/TimeInput";
import type { FrappeDocField, PermType, RealtimePort } from "../contract";
import { hasRealtimeEvents } from "../services/realtime";
import { pluralCategory } from "../../lib/plural";
import { AssignDialog, AssignPicker } from "../../record";
import type { UserOption } from "../../record/types";
import type { BulkAction } from "../../list/parts/ListFooter";
import { TagInput } from "../../fields/TagInput";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../primitives/select";
import { useLocale } from "../../theme/ThemeProvider";
import { withFrappeApi, type FrappeClient } from "../client";
import type { DocTypeMeta } from "../contract";
import { useFrappeSettings } from "../FrappeProvider";
import { useFrappeMessages } from "../feedback/messages";
import type { FrappeListMeta } from "../meta";
import { invalidateFrappeList } from "../useFrappeList";
import {
  bulkAddTags, bulkApplyAssignmentRule, bulkAssign, bulkClearAssignment, bulkDelete, bulkDeleteChunked, bulkSubmitCancelOrUpdate, bulkSubmitCancelOrUpdateChunked, listActionsMenu, selectionAfterBulk,
  type BulkOutcome, type BulkPermissions, type ListActionKind,
} from "./bulk";
import { checkPrintable, MAX_PRINT_LIMIT, type PrintSettingsInput, type PrintTaskSubscriber } from "./print";
import { FrappePrintDialog } from "./FrappePrintDialog";
import { bulkWorkflowApproval, commonTransitionActions, workflowDocs } from "./workflowBulk";
import { commaAnd } from "../record/timeline";
import { userGroupSource } from "../record/userGroups";
import { errorText } from "../../lib/errorText";

export interface FrappeBulkOptions {
  /** The user's rights on the DocType (`usePermissions().levels[0]` or `can`). Without it no action is offered. */
  permissions?: BulkPermissions;
  /** The DocType has a Workflow (Desk hides Edit / Delete / Submit / Cancel then, and adds the workflow's actions).
   *  `FrappeListView` reads it from the DocType's `__workflow_docs`; this overrides. */
  hasWorkflow?: boolean;
  /** List View Settings `allow_edit`. */
  allowEdit?: boolean;
  /** Offer only these. */
  only?: ListActionKind[];
  /** 0.11.0-rc.1 (GAP-09): never offer these (applied after `only`). */
  exclude?: ListActionKind[];
  /** 0.11.0-rc.1 (GAP-09): an extra right an action needs on the DocType, on top of Desk's rule — e.g.
   *  `{ assignment_rule: "write" }` (Sayr's Apply-Assignment-Rule guard; Frappe's bulk_apply checks none). */
  rights?: Partial<Record<ListActionKind, PermType>>;
  /** 0.11.0-rc.1 (GAP-09): run Delete / Edit / Submit / Cancel in synchronous batches (Delete ≤ 10, the others ≤ 19 —
   *  below the server's queue thresholds) so every failure is named and nothing is queued. `true` = those sizes. */
  chunk?: boolean | { delete?: number; update?: number };
  /** 0.11.0-rc.1 (GAP-09): the entries' labels (e.g. `{ clear_assignment: "إلغاء الإسناد" }`). */
  labels?: Partial<Record<ListActionKind, BulkLabel>>;
  /** 0.11.0-rc.2: the fields bulk Edit offers — a predicate over the list's editable fields (`{ name, label, fieldtype }`)
   *  and / or a fieldtype allow-list (e.g. `["Data", "Select", "Link", "Check", "Date", "Int"]`). Both apply. Default:
   *  every editable field (Desk). With none left, Edit is not offered. */
  editFieldFilter?: (field: { name: string; label: string; fieldtype: string }) => boolean;
  editableFieldtypes?: readonly string[];
  /** Offer Export only with the `export` right — also when the provider has no session (the rights are then unknown: no
   *  Export). Added opt-in in 0.11.0-rc.2; **default true since 0.11.0 final acceptance** (an unauthorized action is not
   *  rendered; reverses Phase 27 #1). `false` restores Desk's unconditional Export (the server refuses without the right,
   *  exporter.py:116-126). See `listActionsMenu` (bulk.ts). */
  exportNeedsRight?: boolean;
  /**
   * Bulk Print (`bulk_operations.js:7-167`). `settings`: the site's Print Settings (Desk has them in boot; most users
   * cannot read them — pass them from your boot payload; default: the DocType defaults, drafts allowed, cancelled not).
   * `subscribeTask`: wait for `task_complete:<task_id>` of a background print (the contract's RealtimePort has none).
   */
  print?: { settings?: PrintSettingsInput; subscribeTask?: PrintTaskSubscriber; /** rc.2: see FrappePrintDialog `taskTimeoutMs`. */ taskTimeoutMs?: number };
  // (0.11.0-rc.1: with `FrappeProvider realtime` carrying named events and no `subscribeTask`, Print waits for
  //  `task_complete:<task_id>` through it — see `printTaskSubscriberOf`.)
  /** After each action (also failures), e.g. for the app's own refresh or toast. `action` is the workflow action's name. */
  onDone?: (kind: ListActionKind, outcome: BulkOutcome, names: string[], action?: string) => void;
  onError?: (error: unknown, kind: ListActionKind) => void;
  /** P36c: "Assign To User Group" in the Assign To dialog (Desk's AssignToDialog, bulk_operations.js:225-238 +
   *  assign_to.js:191-197). Default on; `false` hides it. The bar's popover (`FrappeBulkActions`) never shows it. */
  userGroups?: boolean;
  /** 0.11.0-rc.3 (D-B1): the whitelisted method bulk Add Tags calls instead of `frappe.desk.doctype.tag.tag.add_tags`
   *  (same `{ tags, dt, docs }` arguments) — e.g. the app's permission-checked wrapper. */
  tagsMethod?: string;
  /** 0.12.0-dev.3: the whitelisted method Apply Assignment Rule calls instead of Frappe's `assignment_rule.bulk_apply`
   *  (same `{ doctype, docnames }` arguments) — e.g. Sayr's assignment profiles (`SAYR_BULK_DEFAULTS` in
   *  `@solvfast/ui/sayr`). Rename the entry with `labels.assignment_rule`. */
  assignmentRuleMethod?: string;
  /**
   * 0.11.0-rc.3 (host veto per row, e.g. Sayr lifecycle restrictions): asked for every checked document before an action
   * runs (every kind but Export). Return a reason (string) or `true` to leave that document out; `false` / `null` /
   * `undefined` keeps it. Left-out documents are never sent to the server and are named in the outcome line
   * ("Skipped …"); with none left nothing is sent. The guard only narrows — the server still decides for the rest
   * (never a direct state write: the actions stay Frappe's own methods). `row` is `undefined` for a checked document
   * whose row is not loaded (e.g. "select all matching" beyond the page): return a reason to leave such documents out
   * when the guard needs the row. Bulk Edit's field choice is `editFieldFilter` / `editableFieldtypes` — leave a
   * lifecycle's state field out there (the guard decides per document, not per field).
   */
  rowGuard?: (kind: ListActionKind, row: Record<string, unknown> | undefined, name: string) => string | boolean | null | undefined;
  /**
   * 0.11.0-rc.4 (DSGAPS R-L1): an ASYNC check before an action (every kind but Export) — awaited before its confirmation
   * or form opens. Return a refusal sentence per checked name (null = allowed), same meaning as `rowGuard`'s string;
   * names not in the answer are allowed. A rejection fails CLOSED: the action does not open and `onError` is told.
   */
  prepare?: (kind: ListActionKind, names: string[]) => Promise<Record<string, string | null>>;
  /** 0.11.0-rc.3: Submit only drafts (docstatus 0) and Cancel only submitted documents (docstatus 1) among the
   *  checked rows whose docstatus is loaded; the others are skipped and named (Frappe's bulk method would pass over them
   *  without a word, bulk_update.py), and Submit / Cancel are not offered when no checked document is eligible.
   *  **Default on since 0.12.0-record.3**; `false` restores Desk's behaviour (every checked name is sent). */
  docstatusAware?: boolean;
}

/** 0.11.0-rc.2: one label, one per language, or a function of the language. */
export type BulkLabel = string | { en: string; ar: string } | ((language: "en" | "ar") => string);
const labelText = (l: BulkLabel, language: "en" | "ar") => (typeof l === "string" ? l : typeof l === "function" ? l(language) : l[language]);

const ICON = { delete: Trash2, submit: Send, cancel: Ban, edit: Pencil, assign: UserPlus, export: Download, clear_assignment: UserMinus, assignment_rule: Shuffle, add_tags: Tags, print: Printer, workflow: Workflow } as const;
const LABEL = {
  delete: "listBulkDelete", submit: "listBulkSubmit", cancel: "listBulkCancel", edit: "listBulkEdit", assign: "listBulkAssign", export: "listBulkExport",
  clear_assignment: "listBulkClearAssignment", assignment_rule: "listBulkAssignmentRule", add_tags: "listBulkAddTags", print: "listBulkPrint", workflow: "listBulkWorkflow",
} as const;
type Confirmable = "delete" | "submit" | "cancel" | "clear_assignment";
const permitted = (p: BulkPermissions | undefined, r: PermType) => !!p && (typeof p === "function" ? p(r) : !!p[r]);

/** 0.11.0 final acceptance: the workflow's actions are asked per selection only up to Desk's bulk-approval limit
 *  (workflow.py:253 refuses more than 500 documents). */
const WORKFLOW_PREFETCH_MAX = 500;

/** 0.11.0-rc.1: a background print's completion (`task_complete:<task_id>`, bulk_operations.js) through a realtime hub
 *  with named events (`createSocketRealtime` / `createManualRealtime`); undefined without one. */
export function printTaskSubscriberOf(port: RealtimePort | undefined): PrintTaskSubscriber | undefined {
  if (!hasRealtimeEvents(port)) return undefined;
  return (taskId, onComplete) => {
    const offRoom = port.subscribeTask?.(taskId);
    const off = port.on(`task_complete:${taskId}`, (d) => onComplete((d ?? {}) as { file_url?: string }));
    return () => { off(); offRoom?.(); };
  };
}

export interface FrappeBulkActionsProps<T> {
  client: FrappeClient; meta: FrappeListMeta; doctype: string; keys: string[]; clear: () => void; options: FrappeBulkOptions; onBusy?: (busy: boolean) => void;
  /** The checked rows (`docstatus` for Print, the row objects for the workflow's common actions — Desk's `get_checked_items()`). */
  rows?: T[];
  /** The DocType's getdoctype meta: Print formats (`__print_formats`, `default_print_format`). */
  docMeta?: DocTypeMeta;
  /** Session roles (Print: Desk lets the Administrator role print drafts / cancelled). Default: the provider's session. */
  roles?: readonly string[];
  /** The outcome line; the host shows it (the bar disappears once the selection is cleared). */
  onMessage?: (message: string) => void;
  /** Offer Export in Desk's position (the host owns the dialog). Desk offers it to everyone (`list_view.js:2092`). */
  onExport?: () => void;
  exportLabel?: string;
  /** The export right is known to be missing: Export is offered DISABLED with this reason. */
  exportDenied?: string;
}

/**
 * Desk's Actions for a selection as DATA: the typed `BulkAction`s (Desk's order and gates, `listActionsMenu`), the
 * workflow's items (asked from the server each time the menu opens: `onMenuOpenChange`), and the dialogs the actions open
 * (confirmations, Edit, Add Tags, Print, and — in the Actions menu — Desk's Assign To dialog). `ListView`'s default
 * `selectionMode="header"` renders `actions` in its Actions menu; `FrappeBulkActions` renders the same as bar buttons.
 * `keys` are Frappe DOCUMENT NAMES (sent to the server), not the list's UI row keys.
 */
/** 0.12.0-dev.3: a list's `bulk` over the provider's `bulkDefaults`: key by key, `labels` and `rights` entry by entry. */
export function withBulkDefaults(defaults: FrappeBulkOptions | undefined, own: FrappeBulkOptions): FrappeBulkOptions {
  if (!defaults) return own;
  return {
    ...defaults, ...own,
    ...((defaults.labels || own.labels) ? { labels: { ...defaults.labels, ...own.labels } } : {}),
    ...((defaults.rights || own.rights) ? { rights: { ...defaults.rights, ...own.rights } } : {}),
  };
}

export function useFrappeBulkActions<T = Record<string, unknown>>({ client, meta, doctype, keys, rows, docMeta, roles, clear, options: ownOptions, onBusy, onMessage, onExport, exportLabel, exportDenied }: FrappeBulkActionsProps<T>) {
  const { t, tn, language } = useLocale();
  const trTranslate = useFrappeTranslate();
  const trAction = (a: string) => trTranslate(a, null); // Run 1 B-38: Desk __(action) (list_view.js:1810)
  const qc = useQueryClient();
  const { session, bulkDefaults } = useFrappeSettings();
  // 0.12.0-rc.1: a bulk Submit / Cancel outcome line is ALSO a Desk alert (show_alert) — the list's own status line sits under the rows and is
  // off-screen on a long list, so the outcome went unseen (apps added their own toasts). The status line stays (a11y, tests).
  const messages = useFrappeMessages();
  // record.3: `docstatusAware` defaults on (the selection's docstatus decides Submit / Cancel eligibility)
  const options = React.useMemo(() => { const o = withBulkDefaults(bulkDefaults, ownOptions); return { ...o, docstatusAware: o.docstatusAware !== false }; }, [bulkDefaults, ownOptions]);
  const api = React.useMemo(() => withFrappeApi(client), [client]);
  // rc.2: the host may narrow the fields bulk Edit offers
  const editable = React.useMemo(() => meta.editable.filter((f) => (!options.editableFieldtypes || options.editableFieldtypes.includes(f.fieldtype)) && (!options.editFieldFilter || options.editFieldFilter(f))),
    [meta.editable, options.editableFieldtypes, options.editFieldFilter]);
  // 0.11.0 final acceptance: Export needs the export right unless `exportNeedsRight: false` (listActionsMenu)
  const kinds = listActionsMenu({ permissions: options.permissions, isSubmittable: meta.isSubmittable, hasWorkflow: !!options.hasWorkflow, allowEdit: !!options.allowEdit, hasEditableFields: editable.length > 0, exportable: !!onExport,
    // dev.15: the export right known to be missing (`exportDenied`) ⇒ Export stays in the menu, disabled with the reason
    exportNeedsRight: exportDenied ? false : options.exportNeedsRight })
    .filter((k) => !options.only || options.only.includes(k))
    .filter((k) => !options.exclude?.includes(k))
    .filter((k) => { const r = options.rights?.[k]; return !r || permitted(options.permissions, r); });
  const chunk = options.chunk === true ? {} : options.chunk || null;
  const del = (names: string[]) => (chunk ? bulkDeleteChunked(client, doctype, names, chunk.delete) : bulkDelete(client, doctype, names));
  const scu = (names: string[], action: "submit" | "cancel" | "update", data?: Record<string, unknown>) =>
    (chunk ? bulkSubmitCancelOrUpdateChunked(client, doctype, names, action, data, chunk.update) : bulkSubmitCancelOrUpdate(client, doctype, names, action, data));
  const lbl = (k: ListActionKind) => { const l = options.labels?.[k]; return l != null ? labelText(l, language) : t(LABEL[k]); };
  const msgs = t as unknown as (k: string) => string;
  const plural = (key: "listBulkDeleteConfirm" | "listBulkSubmitConfirm" | "listBulkCancelConfirm", count = keys.length) => {
    const cat = pluralCategory(count, language);
    const form = msgs(`${key}_${cat}`);
    return (form && form !== `${key}_${cat}` ? form : t(key)).replace("{n}", String(count));
  };
  const providerRealtime = useFrappeSettings().realtime;
  const subscribeTask = options.print?.subscribeTask ?? printTaskSubscriberOf(providerRealtime);
  const [asking, setAsking] = React.useState<Confirmable | null>(null);
  const [form, setForm] = React.useState<"edit" | "add_tags" | null>(null);
  const [busy, setBusy] = React.useState<ListActionKind | null>(null);
  const [printing, setPrinting] = React.useState<string[] | null>(null);
  const [assigning, setAssigning] = React.useState(false);
  const setMessage = (m: string) => onMessage?.(m);
  const [field, setField] = React.useState(editable[0]?.name ?? "");
  // The views (Report / Image) mount this hook before the DocType meta has loaded (a placeholder with no editable fields):
  // follow the meta once it arrives so Edit opens on Desk's first editable field (P36c integration fix).
  React.useEffect(() => {
    if (!editable.some((f) => f.name === field)) setField(editable[0]?.name ?? "");
  }, [editable]); // eslint-disable-line react-hooks/exhaustive-deps
  const [value, setValue] = React.useState("");
  const [tags, setTags] = React.useState<string[]>([]);
  const [wf, setWf] = React.useState<{ loading: boolean; actions: string[]; stale?: boolean }>({ loading: false, actions: [] });
  // rc.3: the host's row guard and the opt-in docstatus rule decide which checked documents an action is sent for
  const rowByName = React.useMemo(() => new Map(((rows ?? []) as unknown[]).map((r) => [String((r as { name?: unknown })?.name ?? ""), r as Record<string, unknown>])), [rows]);
  // R-L1: the host's async verdicts for the action being opened (kind + the checked names they were asked for)
  const prepared = React.useRef<{ kind: ListActionKind; sig: string; veto: Record<string, string | null> } | null>(null);
  const preparedVeto = (kind: ListActionKind) => (prepared.current && prepared.current.kind === kind && prepared.current.sig === keys.join("\u0001") ? prepared.current.veto : null);
  const targetsFor = (kind: ListActionKind): { names: string[]; skipped: { name: string; reason?: string }[] } => {
    const pv = kind === "export" ? null : preparedVeto(kind);
    if (kind === "export" || (!options.rowGuard && !options.docstatusAware && !pv)) return { names: keys, skipped: [] };
    const names: string[] = [];
    const skipped: { name: string; reason?: string }[] = [];
    for (const name of keys) {
      const row = rowByName.get(name);
      const ds = row?.docstatus == null ? null : Number(row.docstatus);
      if (options.docstatusAware && ds != null && ((kind === "submit" && ds !== 0) || (kind === "cancel" && ds !== 1))) {
        skipped.push({ name, reason: t(kind === "submit" ? "listBulkSkipNotDraft" : "listBulkSkipNotSubmitted") });
        continue;
      }
      const veto = pv?.[name] || options.rowGuard?.(kind, row, name);
      if (veto) skipped.push({ name, reason: typeof veto === "string" ? veto : undefined });
      else names.push(name);
    }
    return { names, skipped };
  };
  const skippedLine = (skipped: { name: string; reason?: string }[]) =>
    !skipped.length ? "" : t("listBulkSkipped").replace("{n}", String(skipped.length)).replace("{names}", skipped.map((x) => (x.reason ? `${x.name} (${x.reason})` : x.name)).join(", "));

  const run = async (kind: ListActionKind, call: (names: string[]) => Promise<BulkOutcome>, action?: string) => {
    const { names: sendNames, skipped } = targetsFor(kind);
    if (!sendNames.length) { setMessage(skippedLine(skipped)); options.onDone?.(kind, { failed: [], queued: false, skipped: skipped.map((x) => x.name) }, [], action); return; }
    // the documents actually sent (the checked ones minus those the guard left out)
    const keys = sendNames;
    const n = String(keys.length);
    setBusy(kind); setMessage(""); onBusy?.(true);
    try {
      const out0 = await call(keys);
      const out = skipped.length ? { ...out0, skipped: skipped.map((x) => x.name) } : out0;
      options.onDone?.(kind, out, keys, action);
      // the server's own list of failed names (`submit_cancel_or_update_docs` answers it; bulk_update.py) is shown as is —
      // never a plain success line when some failed
      const result = t("listBulkResult").replace("{ok}", String(keys.length - out.failed.length)).replace("{failed}", String(out.failed.length));
      // methods that answer nothing per document (delete_items: reportview.py:608-616; remove_multiple; bulk_apply;
      // add_tags; bulk_workflow_approval: workflow.py:309-328 sends the result by realtime): never claim "0 failed"
      const requested = t("listBulkRequested").replace("{action}", action ?? lbl(kind)).replace("{n}", n);
      // Submit / Cancel with failures: Desk's own sentence too — "Cannot submit {comma_and(names)}." (bulk_operations.js:286-298)
      const cannot = kind === "submit" || kind === "cancel" ? ` ${t(kind === "submit" ? "listBulkCannotSubmit" : "listBulkCannotCancel").replace("{names}", commaAnd(out.failed, t("recAnd")))}` : "";
      const line = out.queued ? t("listBulkQueued") : out.silent || (kind === "delete" && !out.checked) ? requested : out.failed.length ? (cannot ? `${result}.${cannot}` : `${result}: ${out.failed.join(", ")}`) : result;
      const shownLine = skipped.length ? `${line} ${skippedLine(skipped)}` : line;
      setMessage(shownLine);
      if (kind === "submit" || kind === "cancel") messages.alert?.(shownLine, out.failed.length ? "orange" : out.queued || out.silent ? "blue" : "green");
      // Desk's selection outcome per action (`selectionAfterBulk`): Edit / Workflow keep the selection; Submit / Cancel clear
      // it only when every document went through; the others clear once the server answered
      const after = selectionAfterBulk(kind, out, keys.length);
      if (after.clear) clear();
      if (after.refresh) await invalidateFrappeList(qc, doctype);
    } catch (e) {
      options.onError?.(e, kind);
      setMessage(errorText(e, { stringify: true }));
    } finally {
      setBusy(null); onBusy?.(false);
      // the selection may stay (Edit / Workflow / a partly failed Submit): its transitions changed — ask again, quietly
      if (kinds.includes("workflow") && keys.length) void loadWorkflowActions(true, true);
    }
  };

  // Desk's Clear Assignment confirm has a reject action (list_view.js:1919-1921): No, Escape or closing the dialog clears the
  // selection and refreshes. `fulfilled` tells the confirm button's close from a dismissal (Desk's primary_action_fulfilled).
  const fulfilled = React.useRef(false);
  const dismissed = (kind: Confirmable | null) => {
    if (kind === "clear_assignment" && !fulfilled.current) { clear(); void invalidateFrappeList(qc, doctype); }
    fulfilled.current = false;
    setAsking(null);
  };
  const confirmed = (kind: Confirmable) => {
    fulfilled.current = true;
    setAsking(null);
    if (kind === "delete") void run(kind, (ns) => del(ns));
    else if (kind === "submit") void run(kind, (ns) => scu(ns, "submit"));
    else if (kind === "cancel") void run(kind, (ns) => scu(ns, "cancel"));
    else if (kind === "clear_assignment") void run(kind, (ns) => bulkClearAssignment(client, doctype, ns));
  };
  const editField = editable.find((f) => f.name === field);
  const submitForm = () => {
    const f = form; setForm(null);
    if (f === "edit" && editField) void run("edit", (ns) => scu(ns, "update", { [field]: bulkEditValue(value, editField.fieldtype) }));
    if (f === "add_tags" && tags.length) { const chosen = tags; setTags([]); void run("add_tags", (ns) => bulkAddTags(client, doctype, ns, chosen, options.tagsMethod)); }
  };

  // Print: Desk's checks before the dialog (bulk_operations.js:16-45) — the server would silently leave such documents
  // out of the PDF (print_format.py:145-147), so a refused selection never reaches it
  const startPrint = () => {
    const { names: printable, skipped } = targetsFor("print");
    if (!printable.length) { setMessage(skippedLine(skipped)); return; }
    const check = checkPrintable(printable, (rows ?? []) as Array<{ name?: unknown; docstatus?: unknown }>, { isSubmittable: meta.isSubmittable, settings: options.print?.settings, roles: roles ?? session?.roles });
    if (!check.ok) {
      setMessage(check.reason === "draft_or_cancelled" ? t("listPrintDraftOrCancelled") : check.reason === "none" ? t("listPrintNone") : tn("listPrintTooMany", MAX_PRINT_LIMIT));
      return;
    }
    setMessage(skippedLine(skipped));
    setPrinting(check.names);
  };

  // Workflow: ask the server which actions apply to every checked document each time the menu opens (list_view.js:1426-1428, 1831-1853)
  // a newer selection's answer wins (0.11.0 final acceptance: asked on every selection change); the previous actions stay
  // shown while the same selection is re-asked (menu opening), never another selection's
  const wfSeq = React.useRef(0);
  const wfFor = React.useRef("");
  // `fresh`: Desk asks again on every menu opening; the selection-change prefetch shares one request per selection between
  // the hook's users (the header menu and the bar render through separate instances) through the query cache
  // `silent` (the selection-change prefetch): a failure says nothing — it is reported when the user opens the menu.
  // While a NEW selection is asked, the previous answer stays shown but inert (`stale`), so the trigger does not flicker;
  // a selection with no answer yet shows nothing.
  const loadWorkflowActions = async (fresh = true, silent = false) => {
    const seq = ++wfSeq.current;
    const sig = keys.join("\u0001");
    setWf((w) => ({ loading: true, actions: w.actions, stale: wfFor.current !== sig }));
    try {
      const docs = workflowDocs(keys, (rows ?? []) as unknown[], (r) => String((r as { name?: unknown }).name));
      const actions = await qc.fetchQuery({ queryKey: ["sf-frappe", "workflow-actions", doctype, sig], queryFn: () => commonTransitionActions(client, doctype, docs), staleTime: fresh ? 0 : 2000, gcTime: 10_000 });
      if (seq !== wfSeq.current) return;
      wfFor.current = sig;
      setWf({ loading: false, actions });
    } catch (e) {
      if (seq !== wfSeq.current) return;
      wfFor.current = "";
      setWf({ loading: false, actions: [] });
      if (silent) return;
      options.onError?.(e, "workflow");
      setMessage(errorText(e, { stringify: true }));
    }
  };

  const searchUsers = async (q: string): Promise<UserOption[]> =>
    (await client.searchLink("User", q, { referenceDoctype: doctype })).map((u) => ({ id: u.value, label: u.label || u.value, description: u.description }));
  // P36c: Desk's bulk Assign To is the same AssignToDialog (bulk_operations.js:225-238), "Assign To User Group" included
  const assignGroups = React.useMemo(() => (options.userGroups === false ? undefined : userGroupSource(client)), [client, options.userGroups]);
  const assignTo = (users: UserOption[], d: Parameters<typeof bulkAssign>[4]) => run("assign", (ns) => bulkAssign(client, doctype, ns, users.map((u) => u.id), d));
  // the same click for a bar button and a menu item (Assign To: the bar keeps its popover; the menu opens Desk's dialog)
  const trigger = (k: ListActionKind) => {
    if (!options.prepare || k === "export" || k === "workflow") { open(k); return; }
    const sig = keys.join("\u0001");
    setBusy(k);
    options.prepare(k, [...keys]).then((veto) => { prepared.current = { kind: k, sig, veto: veto ?? {} }; setBusy(null); open(k); },
      (e) => { prepared.current = null; setBusy(null); options.onError?.(e, k); setMessage(errorText(e, { stringify: true })); });
  };
  const open = (k: ListActionKind) => {
    if (k === "edit" || k === "add_tags") setForm(k);
    else if (k === "export") onExport?.();
    else if (k === "print") startPrint();
    // Apply Assignment Rule runs without a confirmation in Desk (list_view.js:1929-1942)
    else if (k === "assignment_rule") void run(k, (ns) => bulkApplyAssignmentRule(client, doctype, ns, options.assignmentRuleMethod));
    else if (k === "assign") setAssigning(true);
    else if (k !== "workflow") { fulfilled.current = false; setAsking(k); }
  };
  const labelOf = (k: ListActionKind) => (k === "export" && exportLabel ? exportLabel : lbl(k));
  // 0.11.0 final acceptance (owner task §5.7 mixed selections): an action is offered only when it may act on at least ONE
  // checked document — the host's `rowGuard` and the opt-in docstatus rule veto per document; with every checked document
  // vetoed it is not offered at all (no trigger opening onto a refusal). For a partly vetoed selection it stays and the
  // vetoed documents are skipped and named (BulkOutcome.skipped). The async `prepare` cannot run before the menu opens:
  // it keeps refusing on click.
  const eligible = (k: ListActionKind) => k === "export" || !keys.length || targetsFor(k).names.length > 0;
  const actions: BulkAction<T>[] = kinds.filter((k) => k !== "workflow").map((k) => ({
    key: k, label: labelOf(k), icon: ICON[k], tone: k === "delete" ? "destructive" : "default", group: k === "delete" ? "delete" : "main",
    hidden: () => !eligible(k), disabled: () => (k === "export" && exportDenied ? exportDenied : !!busy), run: () => trigger(k),
  }));
  // Desk appends the workflow's actions to the menu (list_view.js:163-168) and asks the server for them on every opening.
  // 0.11.0 final acceptance (owner task §5.2/§5.6, the reported Lifecycle Actions defect in list form): the server's answer
  // for this selection is asked as soon as the selection changes, so the menu (and its trigger) can leave the section out
  // when the user may perform NONE of them — no "No workflow actions" placeholder. While the answer is pending the
  // section counts as empty (a "Loading…" row only inside an already open menu).
  const [menuOpen, setMenuOpen] = React.useState(false);
  const wfOn = kinds.includes("workflow");
  const keysSig = keys.join("\u0001");
  // debounced (a run of checkbox ticks asks once), and not above Desk's bulk-approval limit (workflow.py:253: 500)
  React.useEffect(() => {
    if (!wfOn || !keys.length || keys.length > WORKFLOW_PREFETCH_MAX) { wfFor.current = ""; setWf({ loading: false, actions: [] }); return; }
    const timer = setTimeout(() => void loadWorkflowActions(false, true), 150);
    return () => clearTimeout(timer);
  }, [wfOn, keysSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const workflowMenu = wfOn && wf.actions.length ? (
    <>
      <DropdownMenuSeparator />
      {wf.actions.map((a) => (
        <DropdownMenuItem key={a} data-action={`workflow:${a}`} disabled={!!wf.stale} onSelect={() => runWorkflow(a)}>
          <Workflow className="me-2 h-4 w-4" aria-hidden />{trAction(a)}
        </DropdownMenuItem>
      ))}
    </>
  ) : wfOn && wf.loading && menuOpen ? <><DropdownMenuSeparator /><DropdownMenuItem disabled>{t("loading")}</DropdownMenuItem></> : null;
  const onMenuOpenChange = (open: boolean) => { setMenuOpen(open); if (open && wfOn) void loadWorkflowActions(); };
  const dialogs = (
    <>
        <AlertDialog open={!!asking} onOpenChange={(o) => { if (!o) dismissed(asking); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{asking ? lbl(asking) : ""}</AlertDialogTitle>
              <AlertDialogDescription>
                {asking === "delete" ? plural("listBulkDeleteConfirm", targetsFor("delete").names.length) : asking === "submit" ? plural("listBulkSubmitConfirm", targetsFor("submit").names.length)
                  : asking === "clear_assignment" ? t("listBulkClearAssignmentConfirm") : plural("listBulkCancelConfirm", targetsFor("cancel").names.length)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction asChild onClick={() => asking && confirmed(asking)}>
                <Button variant={asking === "delete" ? "destructive" : "default"}>{t("confirm")}</Button>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
  
        <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>{form ? lbl(form) : ""}</DialogTitle></DialogHeader>
            {form === "edit" ? (
              <div className="space-y-3">
                <label className="block space-y-1 text-sm"><span>{t("listBulkField")}</span>
                  <Select value={field} onValueChange={(v) => { setField(v); setValue(""); }}>
                    <SelectTrigger aria-label={t("listBulkField")}><SelectValue /></SelectTrigger>
                    <SelectContent>{editable.map((f) => <SelectItem key={f.name} value={f.name}>{f.label}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
                <BulkEditValue field={editField} value={value} onChange={setValue} client={client} doctype={doctype} fieldDef={meta.fieldDefs[field]} />
                {/* Desk's help text when the value is empty (bulk_operations.js:406-417) */}
                {editField && value === "" && <p className="text-xs text-muted-foreground" role="status">{t("listBulkEditEmpty")}</p>}
              </div>
            ) : form === "add_tags" ? (
              // Desk's MultiSelectPills over `frappe.db.get_link_options("Tag", txt)` (bulk_operations.js:429-437); a typed tag
              // that does not exist yet is accepted — the server creates the Tag (tag.py:92-93)
              <label className="block space-y-1 text-sm"><span>{t("listBulkTags")}</span>
                <TagInput aria-label={t("listBulkTags")} value={tags} onChange={setTags} allowCreate
                  search={async (q) => (await client.searchLink("Tag", q)).map((r) => ({ value: r.value, label: r.label || r.value, description: r.description }))} />
              </label>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setForm(null)}>{t("cancel")}</Button>
              {/* Tags are required (reqd: true, bulk_operations.js:433) */}
              <Button onClick={submitForm} disabled={form === "add_tags" && !tags.length}>{form === "add_tags" ? t("listBulkAdd") : t("listBulkApply")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
  
        {printing && (
          <FrappePrintDialog api={api} doctype={doctype} names={printing} meta={docMeta} settings={options.print?.settings} subscribeTask={subscribeTask} taskTimeoutMs={options.print?.taskTimeoutMs}
            open onOpenChange={(o) => { if (!o) setPrinting(null); }}
            onDone={(r) => options.onDone?.("print", { failed: [], queued: !!r.taskId, silent: true }, printing)} />
        )}
  
      <AssignDialog open={assigning} onOpenChange={setAssigning} details count={keys.length} searchUsers={searchUsers} groups={assignGroups}
        me={session?.user && session.user !== "Guest" ? { id: session.user, label: session.fullName || session.user } : undefined}
        onAssign={(users, d) => assignTo(users, d)} />
    </>
  );
  const runWorkflow = (a: string) => {
    const go = () => void run("workflow", (ns) => bulkWorkflowApproval(client, doctype, ns, a), a);
    if (!options.prepare) { go(); return; }
    const sig = keys.join("\u0001");
    options.prepare("workflow", [...keys]).then((veto) => { prepared.current = { kind: "workflow", sig, veto: veto ?? {} }; go(); },
      (e) => { prepared.current = null; options.onError?.(e, "workflow"); setMessage(errorText(e, { stringify: true })); });
  };
  return { kinds, actions, workflowMenu, onMenuOpenChange, dialogs, busy, trigger, searchUsers, assignTo, labelOf, wf, loadWorkflowActions, runWorkflow };
}

/** Desk's Actions as buttons in the opt-in selection bar (`selectionMode="bar"`, not Desk's layout). Same actions, dialogs
 *  and selection outcomes as `useFrappeBulkActions`. */
export function FrappeBulkActions<T = Record<string, unknown>>(props: FrappeBulkActionsProps<T>) {
  const trTranslate = useFrappeTranslate();
  const trAction = (a: string) => trTranslate(a, null); // Run 1 B-38: Desk __(action) (list_view.js:1810)
  const { kinds, actions, dialogs, busy, trigger, searchUsers, assignTo, labelOf, wf, loadWorkflowActions, runWorkflow } = useFrappeBulkActions<T>(props);
  const { keys, rows, clear } = props;
  // 0.11.0 final acceptance: an action no checked document is eligible for is not offered; the workflow button only when
  // the server answered at least one action for this selection
  const offered = kinds.filter((k) => (k === "workflow" ? wf.actions.length > 0 : !actions.find((a) => a.key === k)?.hidden?.({ keys, rows: rows ?? [], clear } as never)));
  if (!offered.length) return dialogs;
  return (
    <>
      {offered.map((k) => {
        const Icon = ICON[k];
        if (k === "assign") {
          // Desk's Assign To fields (comment / due date / priority) in the bar's popover; applies to every selected document
          return (
            <AssignPicker key={k} withDetails disabled={!!busy} searchUsers={searchUsers} onAssign={(users, d) => assignTo(users, d)}
              trigger={<Button size="sm" variant="outline" className="gap-1.5" loading={busy === k} disabled={!!busy}><Icon className="h-4 w-4" /> {labelOf(k)}</Button>} />
          );
        }
        if (k === "workflow") {
          return (
            <DropdownMenu key={k} onOpenChange={(o) => { if (o) void loadWorkflowActions(); }}>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1.5" loading={busy === k} disabled={!!busy} data-testid="sf-bulk-workflow"><Icon className="h-4 w-4" /> {labelOf(k)} <ChevronDown className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {wf.actions.map((a) => (
                    <DropdownMenuItem key={a} disabled={!!wf.stale} onSelect={() => runWorkflow(a)}>{trAction(a)}</DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }
        return (
          <Denied key={k} reason={k === "export" ? props.exportDenied : undefined}>
            <Button size="sm" variant={k === "delete" ? "destructive" : "outline"} className="gap-1.5" loading={busy === k} disabled={!!busy} onClick={() => trigger(k)}>
              <Icon className="h-4 w-4" /> {labelOf(k)}
            </Button>
          </Denied>
        );
      })}
      {dialogs}
    </>
  );
}

const NUMBER_KIND: Record<string, NumberKind> = { Int: "int", Float: "float", Currency: "currency", Percent: "percent" };

/** The value Desk's bulk Edit sends (bulk_operations.js:343-356, `value || null`): empty → null, Check / numbers typed. */
export function bulkEditValue(value: string, fieldtype: string): unknown {
  if (value === "") return null;
  if (fieldtype === "Check") return Number(value);
  if (NUMBER_KIND[fieldtype]) { const n = Number(value); return Number.isNaN(n) ? value : n; }
  return value;
}

/**
 * Bulk Edit's Value control: the chosen field's own control, as Desk swaps in the field's df (bulk_operations.js:381-404)
 * — Select options, Check Yes/No, Link search (`search_link` on the target DocType), Date / Datetime pickers, Time,
 * numbers, multi-line text; plain text otherwise. The value is kept as a string (`bulkEditValue` types it on send).
 */
export function BulkEditValue({ field, value, onChange, client, doctype, fieldDef }: {
  field: FrappeListMeta["editable"][number] | undefined; value: string; onChange: (v: string) => void; client: FrappeClient; doctype: string; fieldDef?: FrappeDocField;
}) {
  const { t } = useLocale();
  const label = t("listBulkValue");
  if (!field) return null;
  const ft = field.fieldtype;
  if (field.options?.length) return (
    <Select value={value || "__none__"} onValueChange={(v) => onChange(v === "__none__" ? "" : v)}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="__none__">—</SelectItem>{field.options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
  if (ft === "Check") return (
    <Select value={value || "__none__"} onValueChange={(v) => onChange(v === "__none__" ? "" : v)}>
      <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="1">{t("yes")}</SelectItem><SelectItem value="0">{t("no")}</SelectItem></SelectContent>
    </Select>
  );
  if (ft === "Link" && fieldDef?.options) {
    const target = String(fieldDef.options);
    return <LinkInput aria-label={label} value={value || null} onChange={(v) => onChange(v ?? "")} clearable
      search={async (q) => (await client.searchLink(target, q, { referenceDoctype: doctype })).map((r) => ({ value: r.value, label: r.label || r.value, description: r.description }))} />;
  }
  if (ft === "Date") return <DateField aria-label={label} value={value} onChange={onChange} />;
  if (ft === "Datetime") return <DateTimeField aria-label={label} value={value} onChange={onChange} />;
  if (ft === "Time") return <TimeInput aria-label={label} value={value || null} onChange={(v) => onChange(v ?? "")} />;
  if (NUMBER_KIND[ft]) return <NumberInput aria-label={label} kind={NUMBER_KIND[ft]} value={value === "" ? null : Number(value)} onChange={(n) => onChange(n === null ? "" : String(n))} />;
  if (["Small Text", "Text", "Long Text", "Text Editor", "Code"].includes(ft)) return <Textarea aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} rows={3} />;
  return <Input aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />;
}
