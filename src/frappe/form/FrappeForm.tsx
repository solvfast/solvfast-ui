/**
 * FrappeForm — `<FrappeForm doctype name />`: FrappeFormView over the foundation hooks (CONTRACT §2):
 * `useMetaBundle` (getdoctype), `useDoc` (getdoc + docinfo), `usePermissions` (Desk's frm.perm, display ladder),
 * `useSaveDoc` (savedocs; cache rules), `useDocAction().cancel` (desk.form.save.cancel).
 * Without `name` (or with a `new-…` name) it opens a new document with Desk's defaults (session user from the
 * FrappeProvider). Loading → skeleton; failure → FrappeErrorState with retry.
 * Workflow (A4's record layer): the state badge, `canCancelDocument`, and — for a saved clean document with
 * transitions for the user — FrappeWorkflowActions in the toolbar replacing Save / Submit / Cancel (toolbar.js:593,
 * 668-699). Cancel posts the workflow state field and its current value (save.js:48-52). Cancel pre-flight:
 * `get_submitted_linked_docs` / `cancel_all_linked_docs`; Amend is disabled when `is_document_amended`.
 * P35 integration (Desk parity, default ON): the "⋯" menu is `FrappeRecordMenu` in the view's `menu` slot — Duplicate /
 * New open the local copy / new document in this form (as Amend does), Reload = the form's reload, Undo / Redo = the
 * controller's history, Print / Email / Remind Me = the package's dialogs, Links = the Connections tab; `menu={false}`
 * removes it, an options object configures it, any other node replaces it. The Connections tab (`FrappeConnections`)
 * is added through `extraTabs` when the DocType has a dashboard (`connectionsFromMeta`); `connections={false}` removes it.
 */
import { isNewName } from "../record/data";
import * as React from "react";
import { isAdministrator, rolePermissions } from "../services/permissions";
import type { DocTypeMeta, FrappeDoc, RealtimePort } from "../contract";
import { useRealtimeInvalidation } from "../hooks/useRealtime";
import { useFrappeClient, useFrappeSettings } from "../FrappeProvider";
import { useDoc, useMetaBundle } from "../hooks/useDoc";
import { useDocAction, useSaveDoc } from "../hooks/useDocMutations";
import { failClosedPermissions, usePermissions } from "../hooks/usePermissions";
import { useCan } from "../hooks/useCan";
import { FrappeErrorState } from "../feedback/FrappeErrorState";
import { useFrappeApi } from "../FrappeProvider";
import { useWorkflow } from "../record/useWorkflow";
import { FrappeWorkflowActions, workflowActionsDrawn } from "../record/FrappeWorkflowActions";
import { newDoc, type DefaultsContext } from "./model/defaults";
import { FrappeFormView, type FrappeFormViewProps, type LinkedDoc } from "./FrappeFormView";
import type { FormController } from "./events";
import { FrappeFormServices } from "./services";
import { useQuickEntryHost } from "./FrappeQuickEntry";
import type { FrappeFormMenuContext } from "./FrappeFormView";
import { FrappeRecordMenu, type FrappeRecordMenuProps } from "../record/FrappeRecordMenu";
import { FrappeConnections, type FrappeConnectionsProps } from "../record/FrappeConnections";
import { connectionsFromMeta } from "../record/connections";
import { useOpenCounts } from "../record/useOpenCounts";
import { useLocale } from "../../theme/ThemeProvider";
import { useIsPhone } from "../../theme/breakpoints";

/** Configuration of FrappeForm's default "⋯" menu (`FrappeRecordMenu`). Host callbacks given here replace the built-in
 *  wiring of that entry (e.g. `onDuplicate` / `onNew` to route instead of opening the document in this form). */
export interface FrappeFormMenuOptions extends Partial<Pick<FrappeRecordMenuProps,
  "exclude" | "extra" | "printSettings" | "onDuplicate" | "onRenamed" | "onDeleted" | "onNew" | "onPrint" | "onEmail" | "onRemind" | "onCustomize" | "rename"
  | "deskUrl" | "onCopied" | "writeClipboard" | "printProps" | "emailProps" | "onReminderCreated" | "className" | "shortcuts" | "menuTargets"
  // rc.4 (R-Y8): a failed menu action the host shows itself (true = claimed, no inline copy)
  | "onError">> {
  /** The built-in Duplicate / New opened this unsaved document in the form (route to it if the app routes by name). */
  onOpened?: (doc: FrappeDoc, via: "duplicate" | "new") => void;
}
/** Configuration of FrappeForm's Connections tab (`FrappeConnections`). */
export interface FrappeFormConnectionsOptions extends Partial<Omit<FrappeConnectionsProps, "meta" | "doc">> {
  /** Tab label. Default "Connections" (translated). */
  label?: string;
  /** 0.11.0-rc.3 (D-A3), opt-in: show the tab only when this record has linked records — the real counts
   *  (`frappe.desk.notifications.get_open_count`, the same request the tab makes) are read first and the tab is left out
   *  while they load, on a new record, and when every count is 0. A dashboard without `fieldname` (no counts) or a failed
   *  count request shows the tab as without this option. Default: the tab whenever the DocType has a dashboard. */
  hideWhenEmpty?: boolean;
}

const isMenuOptions = (m: unknown): m is FrappeFormMenuOptions =>
  typeof m === "object" && m !== null && !React.isValidElement(m) && !(Symbol.iterator in m);

export interface FrappeFormProps extends Omit<FrappeFormViewProps, "bundle" | "doc" | "docinfo" | "permissions" | "onSave" | "onCancelDoc" | "menu"> {
  /** The "⋯" menu (P35, default ON): omitted / `true` / an options object → `FrappeRecordMenu` wired to this form;
   *  `false` → none; any other node (or a `(ctx) => node` function) → rendered instead. */
  menu?: boolean | FrappeFormMenuOptions | React.ReactNode | ((ctx: FrappeFormMenuContext) => React.ReactNode);
  /** The Connections tab (P35, default ON when the DocType has a dashboard — `connectionsFromMeta`): `false` → none;
   *  an options object → passed to `FrappeConnections` (`onOpenList`, `listHref`, `onNew`, `canRead`, `canCreate`, …).
   *  It comes before the app's own `extraTabs`. */
  connections?: boolean | FrappeFormConnectionsOptions;
  doctype: string;
  /** A saved document's name; omit (or pass a `new-…` name) for a new document. */
  name?: string;
  /** Defaults for a new document: route options, user defaults (`userDefaults` — default: the FrappeProvider's, i.e.
   *  `boot.userDefaults`; P35), typed name (`nameField`). */
  newDocDefaults?: DefaultsContext;
  /** Quick Entry's "Edit Full Form" / a not-eligible target (P35): route to the full form with this unsaved document. */
  onOpenFullForm?: (doc: FrappeDoc) => void;
  /** Run 1 (C-79): the realtime port (Socket.IO `doc_subscribe`): another user's save refreshes a clean form and shows
   *  "modified after you opened it" with Reload on a dirty one. Without it the change shows with the next read. */
  realtime?: RealtimePort;
  /** Run 1 (C-67): the document was renamed from its title dialog (route to the new name). The menu's Rename uses
   *  `menu.onRenamed`; this one is used for both when the menu has none. */
  onRenamed?: (newName: string) => void;
  /** 0.12.0-record.4: count the rights as known only once the session's roles are (`useCan(doctype).known`). Until then
   *  the form reads (fields, ⋯ read-only entries) and offers no change — no Save / Submit / section Edit, no ⋯ write —
   *  even when getdoc sent `docinfo.permissions` (`failClosedPermissions`). Default false (Desk-like FrappeForm keeps
   *  trusting the server's docinfo); FrappeRecordPage / SayrRecordPage turn it on. */
  requireKnownRoles?: boolean;
  /** 0.12.0-record.4: the Frappe Workflow's Actions in the toolbar (default true). `false` when another lifecycle (Sayr's)
   *  draws the record's Actions, so the page has one Actions button. Save / Submit / Cancel follow the workflow as before. */
  workflowActions?: boolean;
}


type SessionLike = { user?: string; roles?: string[] } | undefined;

/**
 * Desk `frappe.model.can_cancel(doctype)` (model.js:400-402): the DocType is in boot `can_cancel`, which the server
 * builds from the user's roles × the DocType's level-0 permission rows (utils/user.py:149-150 over `get_valid_perms`).
 * The Administrator USER (keyed on the user name — `isAdministrator` from services, P3-6): true for every DocType, with or
 * without a role list — `cancel_all_linked_docs` → `linked_doc.cancel()` is never refused to it (permissions.py:107-109;
 * Desk's boot list would name only DocTypes with some cancel row, since its roles are every Role, :506-507 — the server
 * is the authority). The "Administrator" ROLE on another user is just a role (its rows): the server never reports it for
 * anyone else (automatic role, permissions.py:37, excluded from `Has Role` at :515). Without roles: unknown (undefined),
 * and the form then offers no "Cancel All" (rule 9, P3-1).
 */
export function canCancelDoctype(meta: DocTypeMeta, session: SessionLike): boolean | undefined {
  if (isAdministrator(session)) return true;
  if (!session?.roles) return undefined;
  return !!rolePermissions(meta.permissions, session.roles).levels[0]?.cancel;
}

export { FormSkeleton } from "./FormSkeleton";
import { FormSkeleton } from "./FormSkeleton";

/** 0.12.0-rc.1 (acceptance D3): the unsaved documents the menu opened (Duplicate / New), per provider client — Desk's
 *  `locals`. A host that routes to the copy (`menu.onOpened`) may REMOUNT the form there (a router keyed by the name):
 *  the remounted form finds the copy under its name instead of starting from the defaults. Dropped once saved. */
const openedLocals = new WeakMap<object, Map<string, FrappeDoc>>();
const localsOf = (client: object) => { let m = openedLocals.get(client); if (!m) openedLocals.set(client, (m = new Map())); return m; };
const localKey = (doctype: string, name: string | undefined) => `${doctype}\u0000${name ?? ""}`;

export function FrappeForm({ doctype, name, newDocDefaults, onOpenFullForm, menu, connections, realtime, onRenamed, requireKnownRoles = false, workflowActions = true, ...rest }: FrappeFormProps) {
  const { session, userDefaults } = useFrappeSettings();
  const { t } = useLocale();
  const meta = useMetaBundle(doctype);
  const creating = isNewName(name);
  const loaded = useDoc(doctype, creating ? undefined : name);
  const save = useSaveDoc();
  const { cancel } = useDocAction();
  const bundle = meta.data;
  const [fresh, setFresh] = React.useState<FrappeDoc | null>(null);
  React.useEffect(() => {
    if (creating && bundle && !fresh) {
      setFresh(newDoc(bundle, { user: session?.user, userFullname: session?.fullName, userDefaults, ...newDocDefaults }));
    }
  }, [creating, bundle, fresh, session, newDocDefaults, userDefaults]);
  const [saved, setSaved] = React.useState<FrappeDoc | null>(null);
  // P35: a document the menu opened in this form (Duplicate / New) — unsaved, until it is saved or the route changes
  // 0.12.0-rc.1 (acceptance D3): kept per provider client under its name, so a form mounted afresh on that name shows it
  const frappeClient = useFrappeClient();
  const locals = localsOf(frappeClient);
  const [local, setLocal] = React.useState<FrappeDoc | null>(() => (creating && name ? locals.get(localKey(doctype, name)) ?? null : null));
  // 0.12.0-rc.1: a host that routes to the opened copy (`menu.onOpened`, as documented) lands on that copy's own name — keep it
  // (it used to be dropped there, so ⋯ Duplicate showed an empty form); any other route drops it (or finds that route's copy)
  React.useEffect(() => {
    setLocal((l) => (l && l.doctype === doctype && l.name === name ? l : creating && name ? locals.get(localKey(doctype, name)) ?? null : null));
  }, [doctype, name]); // eslint-disable-line react-hooks/exhaustive-deps
  // 0.11.0 (§5.5): the answer to a save belongs to ITS record — after navigating to another name (or DocType) it is
  // dropped, so the form never shows (nor computes rights for, nor saves) the previous record. A just-created document
  // the host routes to under its new name is kept.
  React.useEffect(() => { setSaved((s) => (s && (s.doctype !== doctype || s.name !== name) ? null : s)); }, [doctype, name]);
  // the newer of the server's answer to a save and the loaded copy (Run 1 C-79: a later change by someone else — a
  // realtime doc_update, a refetch — is shown, not hidden behind this session's own save)
  const loadedDoc = loaded.data?.doc;
  const doc = local ?? (saved && (!loadedDoc || saved.name !== loadedDoc.name || String(saved.modified ?? "") > String(loadedDoc.modified ?? "")) ? saved : loadedDoc ?? fresh);
  // 0.11.0-rc.1: the provider's port when none is given (FrappeProvider realtime, opt-in)
  const providerRealtime = useFrappeSettings().realtime;
  useRealtimeInvalidation(realtime ?? providerRealtime, creating ? undefined : doctype, creating ? undefined : name);
  // the loaded docinfo belongs to the loaded name only (not to a duplicate, a new document or a saved amendment)
  const docinfo = doc && loaded.data && doc.name === loaded.data.doc.name ? loaded.data.docinfo : undefined;
  const serverPermissions = usePermissions(bundle, doc ?? undefined, docinfo);
  // 0.12.0-record.4: unknown session roles → fail closed (a record page's default; see `requireKnownRoles`)
  const rolesKnown = useCan(doctype).known;
  const permissions = React.useMemo(() => (requireKnownRoles && !rolesKnown ? failClosedPermissions(serverPermissions) : serverPermissions),
    [requireKnownRoles, rolesKnown, serverPermissions]);
  const api = useFrappeApi();
  const wf = useWorkflow({ doc: doc ?? undefined, user: session?.user ?? "", roles: session?.roles, enabled: !!doc });
  const phone = useIsPhone();
  // 0.12.0: the form's own dirty state (FrappeFormView onDirtyChange): the phone frame row drops the blocked Actions
  const [viewDirty, setViewDirty] = React.useState(false);
  // "Create a new X" on a quick-entry eligible target opens FrappeQuickEntry (unless the app handles onCreateNew)
  const [quickEntry, quickEntryHost] = useQuickEntryHost(onOpenFullForm);
  const innerCtrl = React.useRef<FormController | null>(null);
  const ctrlRef = rest.controllerRef ?? innerCtrl;
  // after_workflow_action runs once the view holds the server's document (child effects run before this one)
  const [afterWf, setAfterWf] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!afterWf) return;
    const frm = ctrlRef.current;
    setAfterWf(null);
    if (!frm) return;
    frm.selectedWorkflowAction = null;
    void frm.trigger("after_workflow_action");
  }, [afterWf]); // eslint-disable-line react-hooks/exhaustive-deps
  const [amended, setAmended] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    setAmended(false);
    if (doc && doc.docstatus === 2 && !doc.__islocal) {
      void api.call("frappe.client.is_document_amended", { doctype, docname: doc.name })
        .then((r) => { if (live) setAmended(!!r.message); }, () => {});
    }
    return () => { live = false; };
  }, [api, doctype, doc?.name, doc?.docstatus]); // eslint-disable-line react-hooks/exhaustive-deps

  // Connections (D-A3): the DocType's dashboard groups the user may read; with `hideWhenEmpty` also the real counts
  const connData = bundle ? connectionsFromMeta(bundle.meta) : null;
  const connObj = typeof connections === "object" ? connections : undefined;
  // 0.11.0 (fail closed, see FrappeConnections): only the linked DocTypes the host says the user may read — without
  // `connections={{ canRead }}` there is no Connections tab (and no ⋯ Links entry)
  const connItems = (connData?.transactions ?? []).flatMap((g) => g.items).filter((d) => !!connObj?.canRead && connObj.canRead(d));
  const savedName = doc && !doc.__islocal ? doc.name : undefined;
  const connCounts = useOpenCounts(doctype, savedName, connItems, { enabled: !!connObj?.hideWhenEmpty && !!connData?.fieldname, method: connData?.method });
  // no `fieldname` (nothing can be counted) or a failed count: the tab shows as without the option (it says why itself)
  const connHasLinks = !connObj?.hideWhenEmpty || !connData?.fieldname || connCounts.isError ? true
    : !savedName || !connCounts.data ? false
    : [...connCounts.data.values()].some((c) => c.count === "?" || Number(c.count) > 0);

  if (meta.isError) return <FrappeErrorState error={meta.error} onRetry={() => void meta.refetch()} />;
  if (!creating && loaded.isError) return <FrappeErrorState error={loaded.error} onRetry={() => void loaded.refetch()} />;
  if (!bundle || !doc) return <FormSkeleton />;
  // 0.12.0: the workflow Actions in the toolbar row. Inside a record frame's toolbar on a phone (FrappeRecordPage), not
  // while the page has unsaved edits: they cannot run then (Desk hides them; apply_workflow would drop the edits), the
  // header says Not saved, and Save takes their place — so Back · Details · Save · ⋯ fit a 360 px row (en / ar).
  const wfInRow = workflowActions && !(requireKnownRoles && !rolesKnown) && !!wf.workflow && !doc.__islocal && !!session?.user
    && !(phone && rest.toolbarContainer !== undefined && (viewDirty || !!doc.__unsaved || wf.needsSave));

  const openLocal = (d: FrappeDoc, via: "duplicate" | "new") => { locals.set(localKey(doctype, d.name), d); setLocal(d); menuOpts?.onOpened?.(d, via); };
  const menuOpts: FrappeFormMenuOptions | null = menu === undefined || menu === true ? {} : isMenuOptions(menu) ? menu : null;
  // rc.3: no tab when `canRead` leaves no group (it would be empty), nor — with `hideWhenEmpty` — without linked records
  const connOpts: FrappeFormConnectionsOptions | null = connections === false || !connData || !connItems.length || !connHasLinks
    ? null : typeof connections === "object" ? connections : {};
  const { label: connLabel, hideWhenEmpty: _hide, ...connProps } = connOpts ?? {};
  const extraTabs = connOpts
    ? [{ key: "connections", label: connLabel ?? t("r35Connections"), render: () => <FrappeConnections {...connProps} meta={bundle.meta} doc={doc} /> }, ...(rest.extraTabs ?? [])]
    : rest.extraTabs;
  const menuSlot = menuOpts ? (ctx: FrappeFormMenuContext) => {
    const { onOpened: _o, ...opts } = menuOpts;
    return (
      <FrappeRecordMenu shortcuts={rest.hotkeys !== false} {...(requireKnownRoles && !rolesKnown ? { permissions, rightsUnknown: true } : {})} {...opts} onRenamed={opts.onRenamed ?? onRenamed} bundle={bundle} doc={ctx.doc} docinfo={docinfo} dirty={ctx.dirty}
        onDuplicate={opts.onDuplicate ?? ((copy) => openLocal(copy, "duplicate"))}
        onNew={opts.onNew ?? (() => openLocal(newDoc(bundle, { user: session?.user, userFullname: session?.fullName, userDefaults, ...newDocDefaults }), "new"))}
        onReload={ctx.reload}
        onShowConnections={connOpts && ctx.tabs.includes("extra:connections") ? () => ctx.showTab("extra:connections") : undefined}
        undo={{ canUndo: ctx.frm.canUndo, canRedo: ctx.frm.canRedo, onUndo: () => ctx.frm.undo(), onRedo: () => ctx.frm.redo() }}
        extra={ctx.overflow?.length ? [...(opts.extra ?? []), ...ctx.overflow.map((a) => ({ id: `overflow:${a.id ?? a.label}`, label: a.label, group: "overflow", disabled: a.disabled, destructive: a.destructive, hidden: a.hidden, onSelect: () => a.onSelect() }))] : opts.extra} />
    );
  } : menu === false ? undefined : (menu as FrappeFormViewProps["menu"]);

  return (
    <FrappeFormServices value={quickEntry}>
    <FrappeFormView
      {...rest}
      onDirtyChange={(d) => { setViewDirty(d); rest.onDirtyChange?.(d); }}
      controllerRef={ctrlRef}
      bundle={bundle}
      doc={doc}
      docinfo={docinfo}
      permissions={permissions}
      defaults={{ user: session?.user, userDefaults, ...rest.defaults }}
      menu={menuSlot}
      menuTakesOverflow={!!menuOpts}
      // 0.13.0: the agent's `delete` (asked first by the agent layer); then the menu's onDeleted, as the menu's Delete does
      agentDelete={rest.agentDelete ?? (doc && !doc.__islocal && permissions?.can?.("delete", 0) !== false ? async () => {
        await api.deleteDoc(doctype, String(doc.name));
        menuOpts?.onDeleted?.();
      } : undefined)}
      extraTabs={extraTabs}
      onSave={async (d, action) => { const r = await save.mutateAsync({ doc: d, action }); locals.delete(localKey(doctype, d.name)); setSaved(r); setLocal(null); return r; }}
      onCancelDoc={async (d) => {
        const w = permissions.workflow;
        const state = w ? d[w.workflow_state_field] : undefined;
        const r = await cancel.mutateAsync({ doctype, name: d.name, ...(w ? { workflowStateField: w.workflow_state_field, ...(typeof state === "string" && state ? { workflowState: state } : {}) } : {}) });
        setSaved(r);
        return r;
      }}
      // a reload re-reads the loaded name: not offered for a new document, a local copy or another saved name (amendment)
      // Run 1 C-67: the title dialog (update_document_title); a new name goes to `onRenamed` (route to it), else reload
      onRenameTitle={rest.onRenameTitle ?? (async ({ docname, name: next, title, merge }) => {
        const res = await api.call("frappe.model.rename_doc.update_document_title", { doctype, docname, name: next, title, merge: merge ? 1 : 0, enqueue: 0 });
        const newName = typeof res.message === "string" && res.message ? res.message : next;
        if (newName !== docname) {
          const opts = isMenuOptions(menu) ? menu : undefined;
          (onRenamed ?? opts?.onRenamed)?.(newName);
        }
        setSaved(null);
        await loaded.refetch?.();
      })}
      onReload={creating || local || (loaded.data && doc.name !== loaded.data.doc.name) ? undefined : async () => {
        const r = await loaded.refetch();
        const data = r.data as unknown as (FrappeDoc & { doc?: FrappeDoc }) | undefined;
        setSaved(null);
        return data?.doc ?? data;
      }}
      getSubmittedLinkedDocs={async (d) => {
        const r = await api.call("frappe.desk.form.linked_with.get_submitted_linked_docs", { doctype, name: d.name });
        const m = (r.message ?? {}) as { docs?: LinkedDoc[]; count?: number };
        return { docs: m.docs ?? [], count: Number(m.count) || 0 };
      }}
      cancelAllLinkedDocs={async (docs) => { await api.call("frappe.desk.form.linked_with.cancel_all_linked_docs", { docs: JSON.stringify(docs) }); }}
      canCancelAllLinked={session?.roles || isAdministrator(session) ? async (docs) => {
        const dts = [...new Set(docs.map((d) => d.doctype))];
        if (isAdministrator(session)) return true;
        const metas = await Promise.all(dts.map((dt) => api.getMetaBundle(dt)));
        return metas.every((b) => canCancelDoctype(b.meta, session));
      } : undefined}
      canCancelWithWorkflow={rest.canCancelWithWorkflow ?? (wf.workflow ? wf.standardActions.showCancel : undefined)}
      // R2-F4 / R3-F2: for a saved, clean document of a DocType that HAS a workflow (known from its meta at once), keep
      // Save / Cancel hidden until both the workflow definition and the user's transitions are known — no flash. A failed
      // load gives the standard buttons back.
      // The workflow actions are rendered only for a known session user (below): without one, nothing replaces Save /
      // Cancel, so they are not hidden (P2-3).
      workflowActionsShown={rest.workflowActionsShown ?? (
        !!session?.user && !doc.__unsaved && !doc.__islocal && !!permissions.workflow && !wf.error && (wf.isLoading || !wf.workflow || wf.transitions.length > 0)
      )}
      alreadyAmended={rest.alreadyAmended ?? amended}
      // 0.11.0 (§5.2): nothing in the toolbar slot when the workflow actions draw nothing (zero transitions with the state
      // in the header) — the phone toolbar strip is then not rendered at all (no empty row, no gap)
      toolbarExtra={!rest.toolbarExtra && !(wfInRow && workflowActionsDrawn(wf, "compact", !!rest.stateInHeader)) ? undefined : (
        <>
          {wfInRow && (
            <FrappeWorkflowActions doc={doc} user={session.user} roles={session.roles} onApplied={(d) => setSaved(d)} hideCurrent={!!rest.stateInHeader}
              // P35 F2 (form/workflow.js:96-121): check_mandatory (mandatory_depends_on included — the server never
              // checks it) → before_workflow_action with frm.selectedWorkflowAction → apply → after_workflow_action
              beforeApply={async (action) => {
                const frm = ctrlRef.current;
                if (!frm) return true;
                frm.selectedWorkflowAction = action;
                const ok = frm.checkMandatory() && (await frm.trigger("before_workflow_action"));
                if (!ok) frm.selectedWorkflowAction = null;
                return ok;
              }}
              afterApply={(action) => setAfterWf(action)} />
          )}
          {rest.toolbarExtra}
        </>
      )}
    />
    {quickEntryHost}
    </FrappeFormServices>
  );
}
