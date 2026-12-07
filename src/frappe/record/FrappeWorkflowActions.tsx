import * as React from "react";
import { cn } from "../../lib/cn";
import { ActionBar, type ActionBarLabels } from "../../record/ActionBar";
import { StatusBadge } from "../../record/StatusBadge";
import { LifecycleRail, type LifecycleRailLabels, type LifecycleRailNext, type LifecycleRailStep } from "../../record/LifecycleRail";
import type { LifecycleActionItem } from "../../record/types";
import { errorText, fmt } from "../../record/format";
import { Skeleton } from "../../primitives/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../../primitives/alert-dialog";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc } from "../contract";
import { FrappeErrorState } from "../feedback/FrappeErrorState";
import { useFrappeMessages } from "../feedback/messages";
import { isBlockingRefusalError } from "../feedback/refusalModel";
import { useRecordDocInfo } from "./data";
import { stateEntries } from "./stateHistory";
import { useWorkflow } from "./useWorkflow";
import { lifecycleActions, lifecycleStates, workflowLifecycle } from "./workflow";
import { LifecycleActions } from "../../record/LifecycleActions";
import { lifecycleNext, visitedLifecyclePath } from "../../record/lifecycle";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../primitives/dialog";
import { useMetaBundle } from "../hooks/useDoc";
import { useFrappeApi } from "../FrappeProvider";
import { useFrappeTranslate } from "../services/useTranslate";
import { useFormServices } from "../form/services";
import { checkMandatory, type MandatoryLine } from "../form/model/mandatory";
import { missingLineText } from "../form/missingLines";
import type { FormController } from "../form/events";

export interface FrappeWorkflowActionsProps {
  /** `compact` (default) = state badge + Actions menu (StatusBadge + ActionBar: Desk's form toolbar); `actions` = the
   *  Actions menu alone (LifecycleActions: a record page header's menu; blocked with a reason while the document is
   *  unsaved or `blockedReason` is set); `rail` = the record's Lifecycle card (LifecycleRail: the states it went through
   *  with who · when, where it can go next, End of lifecycle) — read-only unless `applyFromRail`. */
  variant?: "compact" | "actions" | "rail";
  /** The Actions menu's strings (ActionBar / LifecycleActions; default from the ThemeProvider's language). */
  actionLabels?: ActionBarLabels;
  className?: string;
  /** `rail`: its ways forward are buttons that apply the transition (the 0.8.0-dev.1–dev.4 rail). Default false: a
   *  read-only rail showing every state the workflow leads to from here (whoever may perform it), the transitions
   *  being run from the Actions menu (`variant="actions"`). */
  applyFromRail?: boolean;
  /** `actions`: the menu is unavailable for a reason the page knows (e.g. unsaved changes on the page). */
  blockedReason?: string;
  /** `actions`: the blocked button's leading icon. */
  blockedIcon?: React.ComponentType<{ className?: string }>;
  /** `rail`: shows "View full lifecycle" (e.g. to open a LifecycleDiagramDialog). */
  onViewAll?: () => void;
  /** `rail`: the rail's chrome strings (default from the ThemeProvider's language). */
  railLabels?: LifecycleRailLabels;
  /** `compact`: no badge of the current state — the page shows it elsewhere (a record page header, `stateInHeader`). */
  hideCurrent?: boolean;
  doc: FrappeDoc;
  user: string;
  roles?: string[];
  /** Server labels → translations. Default (Run 1 D-54): the provider's translations (Desk `__(action)` /
   *  `__(state)`, form/workflow.js:77-104); before, identity — Arabic users saw English workflow actions. */
  translate?: (text: string) => string;
  /** Ask before applying: `true` for every action, or a predicate (Desk applies immediately). Default: no confirmation. */
  confirm?: boolean | ((action: string) => boolean);
  /** Called with the document the server returned (after the cache was updated). */
  onApplied?: (doc: FrappeDoc, action: string) => void;
  /** Page-held docinfo; otherwise fetched (`rail` only: it supplies the path and who · when per state). */
  docinfo?: DocInfo;
  /** Rendered instead of nothing when the DocType has no workflow. */
  fallback?: React.ReactNode;
  /** Runs before `apply_workflow` (Desk form/workflow.js:96-108: `check_mandatory`, then `before_workflow_action`);
   *  false (or a throw) stops the action — nothing is sent. FrappeForm supplies it. */
  beforeApply?: (action: string) => boolean | Promise<boolean>;
  /** Runs after the server applied the action and `onApplied` ran (Desk: `after_workflow_action`). */
  afterApply?: (action: string, doc: FrappeDoc) => void | Promise<void>;
  /** Run 1 (D-55 / K1): the form whose document this is (`FrappeFormView controllerRef`). The action then runs Desk's
   *  sequence on it (form/workflow.js:96-121): `frm.selectedWorkflowAction` → `check_mandatory` (Missing Fields) →
   *  `before_workflow_action` (false stops it) → `apply_workflow` → `after_workflow_action`. Ignored when `beforeApply`
   *  is given (FrappeForm wires its own). A ref is read when the action runs. */
  frm?: FormController | null | React.RefObject<FormController | null>;
  /** Run 1 (D-55 / K1): without `frm` and `beforeApply`, the DocType's meta is loaded and its mandatory fields
   *  (`reqd`, `mandatory_depends_on`; child rows too) are checked on `doc` before `apply_workflow` — a missing one opens
   *  Desk's Missing Fields dialog and nothing is sent (the server does not check `mandatory_depends_on`). Default true;
   *  false skips the check (the host checks itself). When the meta cannot be loaded the action proceeds (the server
   *  still checks `reqd`). */
  checkMandatory?: boolean;
}

/** What `useWorkflow` gives that decides whether FrappeWorkflowActions draws anything. */
type WorkflowView = Pick<ReturnType<typeof useWorkflow>, "workflow" | "isLoading" | "error" | "transitions" | "heldTransitions" | "needsSave" | "transitionsKnown">;

/**
 * 0.11.0 (owner task §5.2 / §5.6): does FrappeWorkflowActions draw anything for this workflow state? One rule, used by
 * the component and by FrappeForm (so the phone toolbar strip is not rendered empty):
 *  - `actions`: only when the user has transitions (the server's answer) — while the page has unsaved edits, only when
 *    the saved version had some (then a disabled "save first" trigger) — or the transitions failed to load (the error
 *    with Retry, never a menu). Loading / zero / unknown user → nothing.
 *  - `compact`: the state badge (unless `hideCurrent`), the actions as above, or the error / "Read only" notice.
 *  - `rail`: always (the path is display).
 * @internal
 */
export function workflowActionsDrawn(w: WorkflowView, variant: "compact" | "actions" | "rail" = "compact", hideCurrent = false): boolean {
  if (!w.workflow) return false;
  if (variant === "rail") return true;
  const offered = w.needsSave ? w.heldTransitions.length > 0 : w.transitions.length > 0;
  if (variant === "actions") return offered || !!w.error;
  if (w.isLoading || !hideCurrent || offered || !!w.error) return true;
  return !w.transitionsKnown && !w.needsSave;
}

/**
 * Workflow state + the actions the user may apply (Desk’s Actions menu). Renders nothing for new documents or DocTypes without a workflow.
 * For unsaved documents the actions are disabled with the reason (Desk hides them; `apply_workflow` discards unsaved edits).
 * The actions are the server's `get_transitions` answer (authoritative, `useWorkflow`). When it cannot be had, the state
 * stays visible and the reason is shown instead of an empty Actions slot (rule 9, P2-3): the error (`FrappeErrorState`,
 * Retry for transient kinds) when the call failed; the "Read only" notice marked `data-permissions="unknown"` when the
 * user is unknown (only `allow_self_approval` transitions can then be offered). A refused `apply_workflow` (403
 * `PermissionError`, `WorkflowTransitionError`, self-approval) is shown by the action bar; nothing is applied locally.
 */
export function FrappeWorkflowActions({ doc, user, roles, translate: translateProp, confirm, onApplied, beforeApply, afterApply, fallback = null, variant = "compact", docinfo, onViewAll, railLabels, hideCurrent, applyFromRail = false, blockedReason, blockedIcon, frm, checkMandatory: mandatoryCheck = true, ...rest }: FrappeWorkflowActionsProps) {
  const { t, language } = useLocale();
  const trProvider = useFrappeTranslate();
  const translate = translateProp ?? ((x: string) => trProvider(x, null));
  // 0.12.0: the read-only rail shows where the workflow goes from the DEFINITION — it never asks for this user's
  // transitions (no get_transitions next to the form's own)
  const w = useWorkflow({ doc, user, roles, transitions: !(variant === "rail" && !applyFromRail) });
  const withHistory = variant === "rail";
  const info = useRecordDocInfo(withHistory && !doc.__islocal ? doc.doctype : undefined, doc.name, docinfo);
  const formOf = (): FormController | null => (frm && "current" in frm ? frm.current : (frm as FormController | null | undefined) ?? null);
  const ownCheck = !beforeApply && !frm && mandatoryCheck && !doc.__islocal;
  const bundle = useMetaBundle(ownCheck ? doc.doctype : undefined);
  const services = useFormServices();
  const api = useFrappeApi();
  const [missing, setMissing] = React.useState<MandatoryLine[] | null>(null);
  const messages = useFrappeMessages();
  if (doc.__islocal) return <>{fallback}</>;
  // `actions` (a header's menu): nothing until the transitions are known — no skeleton, no trigger flashing in (fail closed)
  if (w.isLoading && !w.workflow) return variant === "actions" ? null : <Skeleton className="h-8 w-40" />;
  if (!w.workflow) return <>{fallback}</>;
  if (!workflowActionsDrawn(w, variant, hideCurrent)) return null;
  const base = lifecycleStates(w.workflow, translate);
  const entries = withHistory ? stateEntries({ doc, docinfo: info.data, stateField: w.workflow.workflow_state_field, states: base.map((b) => b.id), translate }) : undefined;
  const actions = lifecycleActions(w.transitions, translate, (tr) => (typeof confirm === "function" ? confirm(tr.action) : confirm));
  const runAction = async (actionId: string) => {
    const form = beforeApply ? null : formOf();
    if (beforeApply) {
      let go = false;
      try { go = await beforeApply(actionId); } catch { go = false; }
      if (!go) return;
    } else if (form) {
      // Desk form/workflow.js:96-108 on the host's form
      form.selectedWorkflowAction = actionId;
      let go = false;
      try { go = form.checkMandatory() && (await form.trigger("before_workflow_action")); } catch { go = false; }
      if (!go) { form.selectedWorkflowAction = null; return; }
    } else if (ownCheck) {
      // the meta may still be loading when the user acts: read it now (the server still checks `reqd` if it fails)
      const b = bundle.data ?? (await api.getMetaBundle(doc.doctype).catch(() => undefined));
      if (b) {
        const check = checkMandatory(b, doc, { ...services.evaluator, translate: (l) => services.translate(b, l) });
        if (!check.ok) { setMissing(check.lines); return; }
      }
    }
    let saved: FrappeDoc;
    try {
      saved = await w.apply(actionId);
    } catch (e) {
      // §5.6 D/E: a refused transition (403 PermissionError, WorkflowTransitionError, ValidationError …) — e.g. a stale
      // action after the user's rights changed — opens the one refusal dialog, and the transitions are read again so the
      // stale action disappears. A 500 / network error stays the bar's own line (re-thrown).
      if (isBlockingRefusalError(e)) {
        w.refetchTransitions();
        if (messages.showError) { messages.showError(e); return; }
      }
      throw e;
    }
    onApplied?.(saved, actionId);
    await afterApply?.(actionId, saved);
    if (form) { form.selectedWorkflowAction = null; await form.trigger("after_workflow_action"); }
  };
  if (variant === "actions") {
    const blocked = blockedReason ?? (w.needsSave ? t("recSaveBeforeAction") : undefined);
    // unsaved edits: the saved version's transitions, shown blocked ("save first") — never run from here
    const offered = w.needsSave ? lifecycleActions(w.heldTransitions, translate) : actions;
    return wrapStatus(
      <LifecycleActions actions={offered.map((a) => ({ id: a.id, label: a.label, confirm: a.confirm }))} onAction={runAction}
        blockedReason={blocked} blockedIcon={blockedIcon} busy={w.applying} labels={rest.actionLabels} className={rest.className} />,
    );
  }
  if (variant === "rail") {
    // The record's path: the states it entered, oldest first (workflow logs / versions), ending with the current state.
    const pathIds = visitedLifecyclePath(entries ?? new Map(), w.state);
    const day = new Intl.DateTimeFormat(language, { month: "short", day: "numeric" });
    const full = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
    const path: LifecycleRailStep[] = pathIds.map((id) => {
      const e = entries?.get(id);
      return { id, label: base.find((b) => b.id === id)?.label ?? translate(id), meta: e ? `${e.by} · ${day.format(e.at)}` : undefined, metaTitle: e ? `${e.by} · ${full.format(e.at)}` : undefined };
    });
    if (!applyFromRail) {
      // Read-only (default): where the workflow goes from here — every transition out of the state, whoever may run it
      // (lifecycleNext), once per target state; a target already on the path is a move back. End of lifecycle: none.
      const next = lifecycleNext(workflowLifecycle(w.workflow, translate), w.state, pathIds)
        .map((n): LifecycleRailNext => ({ id: n.id, label: n.label, back: n.back }));
      return (
        <div className={rest.className} data-workflow-actions="rail">
          <LifecycleRail path={path} next={next} ended={next.length === 0} onViewAll={onViewAll} labels={railLabels} />
        </div>
      );
    }
    // Ways forward: the server's transitions for this user (one per action), named by the state they lead to.
    const byAction = new Map(w.transitions.map((tr) => [tr.action, tr]));
    const targets = [...byAction.values()].map((tr) => tr.next_state);
    const next: LifecycleRailNext[] = [...byAction.values()].map((tr) => ({
      id: tr.action,
      label: targets.filter((x) => x === tr.next_state).length > 1 ? `${translate(tr.action)} → ${translate(tr.next_state)}` : translate(tr.next_state),
      back: pathIds.slice(0, -1).includes(tr.next_state),
      disabled: w.needsSave || w.applying,
      disabledReason: w.needsSave ? t("recSaveBeforeAction") : undefined,
    }));
    // End of lifecycle: no transition leaves this state for anyone (not just "none for this user").
    const ended = !w.workflow.transitions.some((tr) => tr.state === w.state);
    const railEl = (
      <RailActions path={path} next={next} ended={ended && !w.needsSave} actions={actions} onRun={runAction}
        note={w.needsSave && w.heldTransitions.length > 0 ? t("recSaveBeforeAction") : undefined} viewAll={onViewAll} labels={railLabels} actionLabels={rest.actionLabels} className={rest.className} />
    );
    return wrapStatus(railEl);
  }
  // `compact` (default): the current state's badge (its Workflow State style as the tone; a state the workflow does not
  // list shows its translated name, neutral) and the Actions menu for the user's transitions.
  const cur = base.find((b) => b.id === w.state);
  const bar = (
    <div className={cn("flex flex-col gap-3", rest.className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hideCurrent ? null : <StatusBadge label={cur?.label ?? (w.state ? translate(w.state) : undefined) ?? w.state ?? "—"} tone={cur?.tone ?? "neutral"} />}
        {actions.length > 0 ? (
          <ActionBar actions={actions} onAction={(a) => runAction(a.id)} busy={w.applying} disabled={w.needsSave}
            disabledReason={w.needsSave ? t("recSaveBeforeAction") : undefined} labels={rest.actionLabels} />
        ) : null}
      </div>
    </div>
  );
  return wrapStatus(bar);

  function wrapStatus(inner: React.ReactElement) {
    const el = !ownCheck ? inner : (
      <>
        {inner}
        <Dialog open={!!missing} onOpenChange={(o) => { if (!o) setMissing(null); }}>
          <DialogContent data-workflow-missing="">
            <DialogHeader>
              <DialogTitle>{t("formMissingFields")}</DialogTitle>
              <DialogDescription>{t("formMissingIntro")}</DialogDescription>
            </DialogHeader>
            <ul className="list-disc space-y-1 ps-5 text-sm">{missing?.map((l, i) => <li key={i}>{missingLineText(l, t as (key: string) => string)}</li>)}</ul>
          </DialogContent>
        </Dialog>
      </>
    );
    if (w.error) {
      return (
        <div className="flex flex-col gap-2" data-workflow-actions="unavailable">
          {el}
          <FrappeErrorState error={w.error} compact onRetry={w.refetchTransitions} />
        </div>
      );
    }
    if (!w.transitionsKnown && !w.isLoading && !w.needsSave) {
      return (
        <div className="flex flex-col gap-2" data-workflow-actions="unknown">
          {el}
          <p role="status" data-permissions="unknown" className="text-xs text-muted-foreground">{t("formReadOnly")}</p>
        </div>
      );
    }
    return el;
  }
}

/** The `rail` variant: LifecycleRail whose ways forward apply the transition (asking first where `confirm` says so). */
function RailActions({ path, next, ended, actions, onRun, note, viewAll, labels, actionLabels, className }: {
  path: LifecycleRailStep[]; next: LifecycleRailNext[]; ended: boolean; actions: LifecycleActionItem[]; onRun: (actionId: string) => Promise<void>;
  /** Why no way forward is offered right now (e.g. unsaved changes: Desk hides the actions, apply_workflow would drop them). */
  note?: string;
  viewAll?: () => void; labels?: LifecycleRailLabels; actionLabels?: ActionBarLabels; className?: string;
}) {
  const { t } = useLocale();
  const L = {
    confirmTitle: actionLabels?.confirmTitle ?? t("recConfirmTitle"), confirmBody: actionLabels?.confirmBody ?? t("recConfirmBody"),
    confirm: actionLabels?.confirm ?? t("recConfirm"), cancel: actionLabels?.cancel ?? t("recCancel"), working: actionLabels?.working ?? t("recWorking"),
  };
  const [pending, setPending] = React.useState<LifecycleActionItem | null>(null);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState("");
  const messages = useFrappeMessages();
  const mounted = React.useRef(true);
  React.useEffect(() => () => { mounted.current = false; }, []);
  const run = async (a: LifecycleActionItem) => {
    setError(""); setRunning(true);
    try { await onRun(a.id); } catch (e) {
      if (!mounted.current) return;
      if (messages.showError && isBlockingRefusalError(e)) messages.showError(e); else setError(errorText(e) || "Error");
    }
    finally { if (mounted.current) setRunning(false); }
  };
  const choose = (n: LifecycleRailNext) => {
    const a = actions.find((x) => x.id === n.id);
    if (!a) return;
    if (a.confirm) setPending(a); else void run(a);
  };
  const shown = running ? next.map((n) => ({ ...n, disabled: true, disabledReason: L.working })) : next;
  return (
    <div className={className} data-workflow-actions="rail" data-busy={running || undefined}>
      <LifecycleRail path={path} next={shown} ended={ended} onViewAll={viewAll} onSelectNext={choose} labels={labels} />
      {note ? <p role="status" data-workflow-note="" className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
      {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
      <AlertDialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{fmt(L.confirmTitle, pending?.label ?? "")}</AlertDialogTitle>
            <AlertDialogDescription>{typeof pending?.confirm === "string" ? pending.confirm : L.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{L.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const a = pending; setPending(null); if (a) void run(a); }}>{L.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
