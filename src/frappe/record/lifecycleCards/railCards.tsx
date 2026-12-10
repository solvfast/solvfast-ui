/**
 * 0.12.0-record.3 — the Sayr rail cards' bodies (Lifecycle, SLA, Playbook) and the `record_page` reader, shared by
 * SayrRecordPage and FrappeRecordPage (which adds them when the site declares the `sayr` capability). Moved out of
 * SayrRecordPage.tsx unchanged; the Lifecycle body now keeps its own transition state (`SayrLifecycleBody`).
 */
import * as React from "react";
import { cn } from "../../../lib/cn";
import { Badge } from "../../../primitives/badge";
import { Skeleton } from "../../../primitives/skeleton";
import { LifecycleRail } from "../../../record/LifecycleRail";
import { LifecycleActions } from "../../../record/LifecycleActions";
import { useIsPhone } from "../../../theme/breakpoints";
import { visitedLifecyclePath } from "../../../record/lifecycle";
import { fmt } from "../../../record/format";
import { useLocale } from "../../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc, FrappeDocField, MetaBundle } from "../../contract";
import { Button } from "../../../primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../primitives/dialog";
import { FrappeField } from "../../form/FrappeField";
import { isEmptyValue } from "../../form/model/depends";
import { useFrappeApi, useFrappeSettings } from "../../FrappeProvider";
import { useFrappeMessages } from "../../feedback/messages";
import { useFrappeTranslate } from "../../services/useTranslate";
import { isBlockingRefusalError } from "../../feedback/refusalModel";
import { safeErrorText } from "../../feedback/FrappeErrorState";
import { stateEntries } from "../../record/stateHistory";
import { parseFrappeTime } from "../../record/timeline";
import { LifecycleGraphDialog } from "./LifecycleGraphDialog";
import { openLifecycleHref, sayrPhase, warnLifecycleHrefDeprecated } from "./lifecycleModel";
import { PlaybookChecklist, SlaCountdown, slaDue, slaTiming, useTicker } from "./presentational";
import { OPEN_CHECKLIST_METHOD, TICK_STEP_METHOD, TRANSITION_METHOD, type ChecklistData, type RecordPageData, type SayrTransitionAction, type SlaTargetClock } from "./recordPage";
import { Empty, dateTime, duration, type T } from "./rail";
import { intlLocale } from "../../../lib/intlLocale";

export interface SlaCountdownOptions {
  atRiskRatio?: number;
  atRiskSeconds?: number;
  /** Tick interval in ms (default 1000). */
  tickMs?: number;
  /** Clock for tests. */
  now?: () => number;
}

/** One Sayr method's answer, read again when `key` changes or on `reload`. 0.11.0 (§5.5): the answer belongs to its
 *  `key` (doctype + name [+ status]) — after navigating to another record the previous record's data (its lifecycle
 *  actions, its checklist's `can_tick`) is never shown or acted on; a failed read of the NEW key shows the error, not
 *  the old answer. A failed RE-read of the same key keeps the last good answer (the error is reported beside it). */
export function useSayrCall<D>(method: string, args: Record<string, unknown>, key: string, enabled = true) {
  const api = useFrappeApi();
  const [state, setState] = React.useState<{ key: string; data?: D; error?: Error; pending: boolean }>({ key, pending: enabled });
  const latest = React.useRef(0);
  const reload = React.useCallback(async () => {
    const run = ++latest.current;
    setState((s) => (s.key === key ? { ...s, pending: s.data === undefined } : { key, pending: true }));
    try {
      const data = (await api.call(method, args)).message as D;
      if (run === latest.current) setState({ key, data, pending: false });
    } catch (error) {
      if (run === latest.current) setState((s) => (s.key === key ? { ...s, error: error as Error, pending: false } : { key, error: error as Error, pending: false }));
    }
  }, [api, method, key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (enabled) void reload(); }, [reload, enabled]);
  const set = React.useCallback((data: D) => setState({ key, data, pending: false }), [key]);
  // fail closed during the render before the effect: another key's answer is not this record's
  const own = state.key === key ? state : { key, pending: enabled };
  return { data: own.data, error: own.error, pending: own.pending, reload, set };
}


/** 0.12.0-record.4: a lifecycle transition as the record page offers it (the rail card's next row, the toolbar's Actions). */
export interface SayrLifecycleAction {
  id: string;
  label: string;
  /** The destination state's key. */
  to: string;
  /** Shown but not available (unsaved edits, a transition running, the right known to be missing, a condition not met):
   *  the reason. */
  disabledReason?: string;
  disabled: boolean;
  /** 0.12.0-record.5: the move asks first (the server's `requires_confirmation`, or the page's `confirm`). */
  confirm?: string;
  /** 0.12.0-record.5: fields the move needs set first (asked for in its dialog). */
  requiredFields?: { field: string; label: string }[];
}

/**
 * 0.12.0-record.4: ONE transition controller for a record's Sayr lifecycle — the rail's Lifecycle card and the toolbar's
 * Actions read the same server-driven `record_page` answer (the actions Sayr lists for this user: its role and condition
 * checks already applied) and run through the same `execute_transition`, so a move made from either refreshes both.
 * 0.12.0-record.5: the complete contract — conditions (a `blocked` action shows disabled with the reason), confirmations
 * and required fields (asked in ONE dialog the page draws: `dialog`), validation (every required field set), the
 * permission (`canAct`, fail closed), the server's execution (the fields saved with `frappe.client.set_value`, then
 * `execute_transition`; a failure of either stops the move and says why — success is never assumed), then the record and
 * the lifecycle are read again (`onMoved`) and the toolbar and the rail show the same new state.
 */
export interface SayrLifecycleController {
  doctype: string;
  name: string;
  data?: RecordPageData;
  pending: boolean;
  /** The ways forward offered right now (empty: none offered — no lifecycle, no allowed action, rights unknown). */
  actions: SayrLifecycleAction[];
  /** The whole set is blocked (unsaved edits: "Save your changes first"). */
  blockedReason?: string;
  /** A transition is running. */
  moving: boolean;
  /** The last move's line (success or a non-refusal error). */
  note: { text: string; error: boolean } | null;
  /** Start a transition by its key: asks first when it needs a confirmation or fields (the `dialog`), else runs it (after
   *  `beforeMove`, e.g. the form's mandatory check). */
  run: (id: string) => Promise<void>;
  /** 0.12.0-record.5: the move's confirmation / required-fields dialog — render it once (the record page does). */
  dialog: React.ReactNode;
  /** 0.12.0-record.5: the action waiting in the dialog (null: none). */
  prompting: SayrLifecycleAction | null;
}

export interface UseSayrLifecycleArgs {
  doctype: string;
  name: string;
  data?: RecordPageData;
  pending: boolean;
  /** The form has unsaved edits: transitions wait for a save (blocked with the reason). */
  dirty: boolean;
  /**
   * The user's right to change the record (`write`, what `execute_transition` checks): `true` known and allowed,
   * `false` known and refused (actions shown disabled with `deniedReason` when given, else none), `undefined` not known
   * yet (or omitted) — no action is offered (fail closed).
   */
  canAct?: boolean;
  /** With `canAct === false`: the reason the actions show disabled (omit to leave them out). */
  deniedReason?: string;
  /** Before a move (e.g. the form's `checkMandatory()`): false stops it. */
  beforeMove?: () => boolean | Promise<boolean>;
  /** After a transition: read the record and the page again. */
  onMoved: () => Promise<void>;
  /** A refused transition: read the page again (the stale action goes). */
  onRefused: () => void;
  /** 0.12.0-record.5: the record (required fields already set on it are not asked again) and its meta (the fields' controls). */
  doc?: FrappeDoc;
  bundle?: MetaBundle;
  /** 0.12.0-record.5: ask before these moves too (the app's rule): `true` every move; a function per action (a string is
   *  the question). The server's `requires_confirmation` asks either way. */
  confirm?: boolean | ((action: SayrTransitionAction) => boolean | string);
}

/** The Sayr lifecycle's transition controller (see `SayrLifecycleController`). */
export function useSayrLifecycle({ doctype, name, data, pending, dirty, canAct, deniedReason, beforeMove, onMoved, onRefused, doc, bundle, confirm }: UseSayrLifecycleArgs): SayrLifecycleController {
  const { t, isRTL } = useLocale();
  const api = useFrappeApi();
  const messages = useFrappeMessages();
  const settings = useFrappeSettings();
  // 0.11.0: a raw server failure's text only for an authorised developer (FrappeErrorState's rule)
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  const [moving, setMoving] = React.useState(false);
  const [note, setNote] = React.useState<{ text: string; error: boolean } | null>(null);
  const [prompt, setPrompt] = React.useState<{ id: string; values: Record<string, unknown>; errors: Record<string, string>; error: string | null } | null>(null);
  // a note / a question about another record is not shown on this one
  React.useEffect(() => { setNote(null); setPrompt(null); }, [doctype, name]);
  const lc = data?.lifecycle ?? null;
  const offered = !!lc && !pending && (canAct === true || (canAct === false && !!deniedReason));
  const blockedReason = dirty ? t("rpSaveFirst") : undefined;
  const fieldLabel = (f: { field: string; label?: string | null }) => f.label || bundle?.meta.fields.find((x) => x.fieldname === f.field)?.label || f.field;
  const actions: SayrLifecycleAction[] = !offered ? [] : lc!.actions.map((a) => {
    const label = (isRTL && a.action_ar) || a.action_en;
    const condition = a.blocked ? (a.condition ? `${t("rpMoveBlocked")} (${a.condition})` : t("rpMoveBlocked")) : undefined;
    const reason = canAct === false ? deniedReason : blockedReason ?? condition;
    const to = lc!.states.find((s) => s.state_key === a.to_state);
    const toLabel = (isRTL && to?.name_ar) || to?.name_en || a.to_state;
    const own = typeof confirm === "function" ? confirm(a) : confirm;
    const question = a.requires_confirmation
      ? ((isRTL && a.confirmation_ar) || a.confirmation_en || fmt(t("rpMoveConfirmBody"), String(doc?.name ?? name), toLabel))
      : own ? (typeof own === "string" ? own : fmt(t("rpMoveConfirmBody"), String(doc?.name ?? name), toLabel)) : undefined;
    // the fields still empty on the record (the server's list, re-checked against the record as loaded)
    const required = (a.required_fields ?? []).filter((f) => !doc || isEmptyValue(doc[f.field])).map((f) => ({ field: f.field, label: fieldLabel(f) }));
    return { id: a.transition_key, label, to: a.to_state, disabledReason: reason, disabled: !!reason || moving, confirm: question, requiredFields: required.length ? required : undefined };
  });
  const execute = async (action: SayrLifecycleAction, values: Record<string, unknown>): Promise<boolean> => {
    setMoving(true);
    setNote(null);
    try {
      // the required fields are saved first (the transition takes none); a refusal stops here, nothing moves
      if (Object.keys(values).length) await api.call("frappe.client.set_value", { doctype, name, fieldname: values });
      await api.call(TRANSITION_METHOD, { doctype, name, transition_key: action.id });
      const to = lc?.states.find((s) => s.state_key === action.to);
      await onMoved();
      setNote({ text: fmt(t("rpMoved"), (isRTL && to?.name_ar) || to?.name_en || action.label), error: false });
      return true;
    } catch (e) {
      // §5.6 D/E: a refused transition opens the one refusal dialog and the page is read again, so the stale action goes;
      // a 500 / network error stays the card's own line (and the dialog's, while it is open)
      if (isBlockingRefusalError(e)) {
        onRefused();
        if (messages.showError) messages.showError(e); else setNote({ text: (e as Error).message, error: true });
      } else {
        const text = safeErrorText(e, t("feErrServer"), rawOk);
        setNote({ text, error: true });
        setPrompt((p) => (p ? { ...p, error: text } : p));
        return false;
      }
      return true;
    } finally {
      setMoving(false);
    }
  };
  const run = async (id: string) => {
    const action = actions.find((a) => a.id === id);
    if (!action || action.disabled || moving) return;
    if (beforeMove && !(await beforeMove())) return;
    if (action.confirm || action.requiredFields) {
      setPrompt({ id, values: {}, errors: {}, error: null });
      return;
    }
    await execute(action, {});
  };
  const prompting = prompt ? actions.find((a) => a.id === prompt.id) ?? null : null;
  const submit = async () => {
    if (!prompt || !prompting) return;
    // validation: every required field set (a DS field per field, Desk's mandatory rule)
    const errors: Record<string, string> = {};
    for (const f of prompting.requiredFields ?? []) if (isEmptyValue(prompt.values[f.field])) errors[f.field] = fmt(t("rpMoveFieldRequired"), f.label);
    if (Object.keys(errors).length) { setPrompt({ ...prompt, errors }); return; }
    const values = Object.fromEntries((prompting.requiredFields ?? []).map((f) => [f.field, prompt.values[f.field]]));
    if (await execute(prompting, values)) setPrompt(null);
  };
  const dialog = prompting && prompt ? (
    <Dialog open onOpenChange={(open) => { if (!open && !moving) setPrompt(null); }}>
      <DialogContent className="max-w-md" data-lifecycle-move-dialog={prompting.id}>
        <DialogHeader>
          <DialogTitle>{prompting.requiredFields ? fmt(t("rpMoveFieldsTitle"), prompting.label) : fmt(t("rpMoveConfirmTitle"), prompting.label)}</DialogTitle>
          <DialogDescription>{prompting.confirm ?? fmt(t("rpMoveFieldsBody"), (isRTL && lc?.states.find((s) => s.state_key === prompting.to)?.name_ar) || lc?.states.find((s) => s.state_key === prompting.to)?.name_en || prompting.to)}</DialogDescription>
        </DialogHeader>
        {prompting.requiredFields ? (
          <div className="space-y-3" data-lifecycle-move-fields="">
            {prompting.requiredFields.map((f) => {
              const df = { ...(bundle?.meta.fields.find((x) => x.fieldname === f.field) ?? { fieldname: f.field, fieldtype: "Data" }), label: f.label, reqd: 1, read_only: 0, hidden: 0 } as FrappeDocField;
              return (
                <FrappeField key={f.field} df={df} bundle={bundle} doc={doc ? { ...doc, ...prompt.values } : undefined} value={prompt.values[f.field] ?? null}
                  error={prompt.errors[f.field]} id={`sf-move-${f.field}`}
                  onChange={(v) => setPrompt((p) => (p ? { ...p, values: { ...p.values, [f.field]: v }, errors: { ...p.errors, [f.field]: "" } } : p))} />
              );
            })}
          </div>
        ) : null}
        {prompt?.error ? <p role="alert" className="text-xs text-destructive">{prompt.error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={moving} onClick={() => setPrompt(null)}>{t("rpMoveCancel")}</Button>
          <Button type="button" disabled={moving} onClick={() => void submit()} data-lifecycle-move-confirm="">{prompting.label || t("rpMoveConfirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null;
  return { doctype, name, data, pending, actions, blockedReason: offered ? blockedReason : undefined, moving, note, run, dialog, prompting };
}

/**
 * 0.12.0-record.4: the record toolbar's lifecycle Actions menu (`LifecycleActions`) over the page's lifecycle controller —
 * the same transitions as the rail card. Nothing is drawn without an offered action. On a phone with unsaved edits it
 * steps aside (Save takes the row's place, as the Frappe Workflow's Actions do), so Back · Details · Save · ⋯ fit.
 */
export function SayrLifecycleToolbarActions({ controller, className }: { controller?: SayrLifecycleController | null; className?: string }) {
  const phone = useIsPhone();
  if (!controller || !controller.actions.length) return null;
  if (phone && controller.blockedReason) return null;
  return (
    <LifecycleActions className={className} busy={controller.moving} blockedReason={controller.blockedReason}
      actions={controller.actions.map((a) => ({ id: a.id, label: a.label, permitted: true, disabledReason: controller.blockedReason ? undefined : a.disabledReason }))}
      onAction={(id) => controller.run(id)} />
  );
}

/** The Lifecycle card's body: the record's path, its valid next actions (Sayr's `execute_transition`), the diagram.
 *  0.12.0-record.4: give it the page's `controller` (`useSayrLifecycle`) so the toolbar's Actions and the card share one
 *  transition state; without one it keeps its own, as before. */
export function SayrLifecycleBody({ doctype, name, data, pending, doc, docinfo, dirty, typeLabel, title, lifecycleHref, onMoved, onRefused, controller }: {
  doctype: string; name: string; data?: RecordPageData; pending: boolean; doc?: FrappeDoc; docinfo?: DocInfo; dirty: boolean;
  typeLabel?: string; title: string;
  /** @deprecated see SayrRecordPage `lifecycleHref`. */
  lifecycleHref?: (lifecycle: string) => string;
  /** After a transition: read the record and the page again (not used with `controller`). */
  onMoved?: () => Promise<void>;
  /** A refused transition: read the page again (the stale action goes; not used with `controller`). */
  onRefused?: () => void;
  /** 0.12.0-record.4: the page's shared transition controller. */
  controller?: SayrLifecycleController | null;
}) {
  const { t, isRTL, language } = useLocale();
  const own = useSayrLifecycle({ doctype, name, data, pending, dirty, canAct: true, onMoved: onMoved ?? (async () => undefined), onRefused: onRefused ?? (() => undefined) });
  const ctl = controller ?? own;
  const [diagram, setDiagram] = React.useState(false);
  React.useEffect(() => { setDiagram(false); }, [doctype, name]);
  const lc = data?.lifecycle ?? null;
  const stateLabel = (s?: { name_en: string; name_ar: string | null }) => (s ? (isRTL && s.name_ar) || s.name_en : "");
  const current = lc?.states.find((s) => s.is_current);
  const path = lc ? recordLifecyclePath(lc, doc, docinfo, isRTL, language) : [];
  return (
    <>
      {pending ? <Skeleton className="h-24" /> : !lc ? (
        <Empty>{data?.lifecycle_deployed ? t("rpNotUnderLifecycle") : t("rpNoLifecycle")}</Empty>
      ) : (
        <LifecycleRail
          path={path}
          next={ctl.actions.map((a) => ({ id: a.id, label: a.label, back: false, disabled: a.disabled, disabledReason: a.disabledReason }))}
          // End of lifecycle: no transition leaves the current state FOR ANYONE (the lifecycle's graph) — not "none for this
          // user" (0.11.0, §5.6 A). Without the graph (an older server), a closed state.
          ended={lc.transitions ? !lc.transitions.some((tr) => tr.from_state === lc.status) : sayrPhase(current?.phase ?? "") === "closed"}
          // The server lists only actions this user may take; zero actions → no way forward is drawn.
          onSelectNext={(n) => void ctl.run(n.id)}
          onViewAll={() => {
            if (!lifecycleHref) return setDiagram(true);
            warnLifecycleHrefDeprecated("SayrRecordPage");
            openLifecycleHref(lifecycleHref, lc.lifecycle);
          }}
        />
      )}
      {lc ? (
        <LifecycleGraphDialog open={diagram} onOpenChange={setDiagram} lifecycle={lc} status={lc.status} path={path}
          title={fmt(t("rpLifecycleOf"), typeLabel || doctype, lc.title || lc.lifecycle)}
          subtitle={fmt(t("rpCurrently"), title, stateLabel(current))} />
      ) : null}
      {controller ? null : own.dialog}
      {ctl.note ? <p role={ctl.note.error ? "alert" : "status"} className={cn("text-xs", ctl.note.error ? "text-destructive" : "text-muted-foreground")}>{ctl.note.text}</p> : null}
    </>
  );
}

/** The states the record went through (Frappe's workflow log and versions), oldest first, ending at the current one. */
export function recordLifecyclePath(lc: NonNullable<RecordPageData["lifecycle"]>, doc: FrappeDoc | undefined, docinfo: Parameters<typeof stateEntries>[0]["docinfo"], isRTL: boolean, language: string) {
  const label = (s: { name_en: string; name_ar: string | null }) => (isRTL && s.name_ar) || s.name_en;
  const byName = new Map(lc.states.map((s) => [s.name_en, s]));
  const entries = doc ? stateEntries({ doc, docinfo, stateField: "workflow_state", states: lc.states.map((s) => s.name_en) }) : new Map();
  const current = lc.states.find((s) => s.state_key === lc.status);
  const currentEntry = current ? entries.get(current.name_en) : undefined;
  // the record's own path (shared with FrappeWorkflowActions — record/lifecycle visitedLifecyclePath), keyed by name
  const visited = visitedLifecyclePath(entries, current?.name_en).filter((n) => n !== current?.name_en)
    .map((n) => ({ state: byName.get(n)!, entry: entries.get(n) })).filter((x) => x.state && x.state.state_key !== lc.status);
  const step = (s: typeof lc.states[number], e?: { by: string; at: number }) => ({
    id: s.state_key,
    label: label(s),
    meta: e ? `${e.by.split(/\s+/)[0]} · ${new Intl.DateTimeFormat(intlLocale(language, { numerals: "latn", english: "en" }), { month: "short", day: "numeric" }).format(new Date(e.at))}` : undefined,
    metaTitle: e ? `${e.by} · ${dateTime(e.at, language)}` : undefined,
  });
  return [...visited.map((v) => step(v.state, v.entry)), ...(current ? [step(current, currentEntry)] : [])];
}


/** "gold_plus" / "goldPlus" / "GOLD-PLUS" → "Gold Plus" (an all-caps short word such as "VIP" stays). */
export function humaniseKey(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[\s_-]+/).filter(Boolean);
  return words.map((w) => (w.length <= 4 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ");
}

/** 0.12.0-record.4: an SLA level's display name — the server's label (`level_label` / `level_title`, through the site's
 *  translations), else the package's words for the built-in levels, else the level humanised (translated by the site when
 *  it has the words). Never a raw message key. */
export function slaLevelLabel(sla: { level: string | null; level_label?: string | null; level_title?: string | null }, t: T, tr: (text: string) => string): string | null {
  if (!sla.level) return null;
  const given = sla.level_label || sla.level_title;
  if (given) return tr(given);
  const key = `rpLevel${sla.level}`;
  const own = t(key as Parameters<T>[0]);
  if (own && own !== key) return own;
  const known = tr(sla.level);
  return known !== sla.level ? known : tr(humaniseKey(sla.level));
}

export function SlaBody({ data, t, language, countdown, systemTimeZone }: { data?: RecordPageData; t: T; language: string; countdown?: SlaCountdownOptions; systemTimeZone?: string }) {
  const sla = data?.sla;
  const frappeTr = useFrappeTranslate();
  const tr = React.useCallback((text: string) => frappeTr(text, null), [frappeTr]);
  const clockNow = countdown?.now ?? Date.now;
  const ticking = !!countdown && !!sla && sla.deployed && sla.clock?.status === "Running";
  const nowMs = useTicker(ticking, countdown?.tickMs ?? 1000, clockNow);
  if (!sla || !sla.deployed) return <Empty>{t("rpNoSla")}</Empty>;
  const level = slaLevelLabel(sla, t, tr);
  const clock = sla.clock;
  const breached = !!clock && (clock.first_response.breached || clock.resolution.breached);
  const status = clock ? (breached ? { text: t("rpBreached"), variant: "destructive" as const }
    : { text: t(`rpSla${clock.status}` as Parameters<T>[0]), variant: ({ Running: "info", Paused: "warning", Fulfilled: "success" } as const)[clock.status] }) : null;
  const target = (label: string, clockTarget: SlaTargetClock | undefined, seconds?: number) => {
    // GAP-07 (opt-in): time left on an open target, At risk past the host's threshold
    // only a running clock counts down: a paused one has no running time (Sayr re-plans the due time on resume)
    // R-DS-4 (ARCH): Sayr measures WORKING minutes; when the server sends its verdict (`at_risk`) or the share used
    // (`used_percent`, 0–100), it wins over the browser's wall-clock ratio, which stays only as the fallback.
    // RP F-3 (Phase 2 canonical): one rule, shared with SlaCountdown (presentational slaDue / slaTiming); no private copy.
    const due = slaDue(clockTarget, !!countdown && clock?.status === "Running", systemTimeZone);
    const { left, overdue, atRisk } = slaTiming(clockTarget, due, nowMs, { atRiskRatio: countdown?.atRiskRatio, atRiskSeconds: countdown?.atRiskSeconds, totalSeconds: seconds });
    return (
      <div className="flex items-start justify-between gap-2" data-sla-target={label}>
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("text-end font-medium", clockTarget?.breached || overdue ? "text-destructive" : atRisk ? "text-warning" : "text-foreground")}>
          {clockTarget?.met_on ? fmt(t("rpMetAt"), dateTime(parseFrappeTime(clockTarget.met_on), language))
            : clockTarget?.due ? fmt(t("rpDueAt"), dateTime(parseFrappeTime(clockTarget.due), language))
            : seconds ? fmt(t("rpTarget"), duration(seconds, t)) : "—"}
          {/* R-Y8b: the countdown is DSGAPS's SlaCountdown (same markup; server at_risk / used_percent first) */}
          {left != null && countdown && clockTarget ? (
            <SlaCountdown className="block text-[11px] font-normal" target={clockTarget} running={clock?.status === "Running"}
              systemTimeZone={systemTimeZone} atRiskRatio={countdown.atRiskRatio} atRiskSeconds={countdown.atRiskSeconds}
              totalSeconds={seconds} tickMs={countdown.tickMs} now={countdown.now} />
          ) : null}
        </span>
      </div>
    );
  };
  return (
    <div className="space-y-2 text-xs" data-sla-status={clock ? (breached ? "breached" : clock.status) : "none"}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{sla.policy_name}</p>
          {level ? <Badge variant="outline" className="mt-1 h-5 px-1.5 text-[10px]">{level}</Badge> : null}
        </div>
        {status ? <Badge variant={status.variant}>{status.text}</Badge> : null}
      </div>
      {clock ? (
        <div className="space-y-1.5 border-t border-border/40 pt-2">
          {target(t("rpFirstResponse"), clock.first_response, sla.targets?.first_response)}
          {target(t("rpResolution"), clock.resolution, sla.targets?.resolution)}
        </div>
      ) : (
        <div className="space-y-0.5 border-t border-border/40 pt-2">
          <p className="text-muted-foreground">{t("rpNoClock")}</p>
          <p className="text-[11px] text-muted-foreground/80">{t("rpNoClockHint")}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {sla.priority ? <span>{t("rpPriority")}: {sla.priority}</span> : null}
        {sla.calendar_name ? <span>{t("rpWorkingHours")}: {sla.calendar_name}</span> : null}
      </div>
    </div>
  );
}

/** The Playbook card's body. 0.12.0-record.4: `canTick` — the record's `write` right (what `tick_step` checks): `true`
 *  known allowed; `false` known refused (boxes disabled with the reason); `undefined` not known yet → no boxes (fail
 *  closed). Omitted by an older caller: `true` (the server's `can_tick` alone decides, as before). */
export function PlaybookBody({ doctype, name, status, t, onSaved, canTick = true }: { doctype: string; name: string; status: string; t: T; onSaved: () => void; canTick?: boolean | "unknown" }) {
  const api = useFrappeApi();
  const messages = useFrappeMessages();
  const settings = useFrappeSettings();
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  const checklist = useSayrCall<ChecklistData | null>(OPEN_CHECKLIST_METHOD, { doctype, name }, `${doctype}\u0001${name}\u0001${status}`);
  const [ticking, setTicking] = React.useState(false);
  const [tickError, setTickError] = React.useState<string | null>(null);
  const tick = async (step: string, done: boolean) => {
    setTicking(true);
    setTickError(null);
    try {
      checklist.set((await api.call(TICK_STEP_METHOD, { checklist: checklist.data!.name, step, done: done ? 1 : 0 })).message as ChecklistData);
      onSaved();
    } catch (e) {
      // a refused tick (rights changed: `tick_step` needs write) → the refusal dialog, and the checklist (its
      // `can_tick`) is read again; anything else stays the card's line
      if (isBlockingRefusalError(e) && messages.showError) { void checklist.reload(); messages.showError(e); }
      else setTickError(safeErrorText(e, t("feErrServer"), rawOk));
    } finally {
      setTicking(false);
    }
  };
  if (checklist.pending) return <Skeleton className="h-12" />;
  if (checklist.error) return <p role="alert" className="text-xs text-destructive">{safeErrorText(checklist.error, t("rpLoadFailed"), rawOk)}</p>;
  const c = checklist.data;
  if (!c) return <Empty>{t("rpNoPlaybook")}</Empty>;
  return <PlaybookChecklist checklist={c} onTick={(step, done) => void tick(step, done)} busy={ticking} error={tickError}
    canTick={canTick} tickDeniedReason={t("rpNoTickRight")} />;
}
