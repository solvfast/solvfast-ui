/**
 * 0.12.0-record.3 — the Sayr rail cards' bodies (Lifecycle, SLA, Playbook) and the `record_page` reader, shared by
 * SayrRecordPage and FrappeRecordPage (which adds them when the site declares the `sayr` capability). Moved out of
 * SayrRecordPage.tsx unchanged; the Lifecycle body now keeps its own transition state (`SayrLifecycleBody`).
 */
import * as React from "react";
import { cn } from "../../../lib/cn";
import { Badge } from "../../../primitives/badge";
import { Skeleton } from "../../../primitives/skeleton";
import { LifecycleRail, type LifecycleRailNext } from "../../../record/LifecycleRail";
import { visitedLifecyclePath } from "../../../record/lifecycle";
import { fmt } from "../../../record/format";
import { useLocale } from "../../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc } from "../../contract";
import { useFrappeApi, useFrappeSettings } from "../../FrappeProvider";
import { useFrappeMessages } from "../../feedback/messages";
import { isBlockingRefusalError } from "../../feedback/refusalModel";
import { safeErrorText } from "../../feedback/FrappeErrorState";
import { stateEntries } from "../../record/stateHistory";
import { parseFrappeTime } from "../../record/timeline";
import { LifecycleGraphDialog } from "./LifecycleGraphDialog";
import { openLifecycleHref, sayrPhase, warnLifecycleHrefDeprecated } from "./lifecycleModel";
import { PlaybookChecklist, SlaCountdown, slaDue, slaTiming, useTicker } from "./presentational";
import { OPEN_CHECKLIST_METHOD, TICK_STEP_METHOD, TRANSITION_METHOD, type ChecklistData, type RecordPageData, type SlaTargetClock } from "./recordPage";
import { Empty, dateTime, duration, type T } from "./rail";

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


/** The Lifecycle card's body: the record's path, its valid next actions (Sayr's `execute_transition`), the diagram. */
export function SayrLifecycleBody({ doctype, name, data, pending, doc, docinfo, dirty, typeLabel, title, lifecycleHref, onMoved, onRefused }: {
  doctype: string; name: string; data?: RecordPageData; pending: boolean; doc?: FrappeDoc; docinfo?: DocInfo; dirty: boolean;
  typeLabel?: string; title: string;
  /** @deprecated see SayrRecordPage `lifecycleHref`. */
  lifecycleHref?: (lifecycle: string) => string;
  /** After a transition: read the record and the page again. */
  onMoved: () => Promise<void>;
  /** A refused transition: read the page again (the stale action goes). */
  onRefused: () => void;
}) {
  const { t, isRTL, language } = useLocale();
  const api = useFrappeApi();
  const messages = useFrappeMessages();
  const settings = useFrappeSettings();
  // 0.11.0: a raw server failure's text only for an authorised developer (FrappeErrorState's rule)
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  const [moving, setMoving] = React.useState(false);
  const [diagram, setDiagram] = React.useState(false);
  const [moveNote, setMoveNote] = React.useState<{ text: string; error: boolean } | null>(null);
  // a note about another record is not shown on this one
  React.useEffect(() => { setMoveNote(null); setDiagram(false); }, [doctype, name]);
  const lc = data?.lifecycle ?? null;
  const stateLabel = (s?: { name_en: string; name_ar: string | null }) => (s ? (isRTL && s.name_ar) || s.name_en : "");
  const current = lc?.states.find((s) => s.is_current);
  const runTransition = async (next: LifecycleRailNext) => {
    setMoving(true);
    setMoveNote(null);
    try {
      await api.call(TRANSITION_METHOD, { doctype, name, transition_key: next.id });
      const to = lc?.states.find((s) => s.state_key === lc.actions.find((a) => a.transition_key === next.id)?.to_state);
      await onMoved();
      setMoveNote({ text: fmt(t("rpMoved"), (isRTL && to?.name_ar) || to?.name_en || next.label), error: false });
    } catch (e) {
      // §5.6 D/E: a refused transition opens the one refusal dialog and the page is read again, so the stale action goes;
      // a 500 / network error stays the card's own line
      if (isBlockingRefusalError(e)) {
        onRefused();
        if (messages.showError) messages.showError(e); else setMoveNote({ text: (e as Error).message, error: true });
      } else setMoveNote({ text: safeErrorText(e, t("feErrServer"), rawOk), error: true });
    } finally {
      setMoving(false);
    }
  };
  const path = lc ? recordLifecyclePath(lc, doc, docinfo, isRTL, language) : [];
  return (
    <>
      {pending ? <Skeleton className="h-24" /> : !lc ? (
        <Empty>{data?.lifecycle_deployed ? t("rpNotUnderLifecycle") : t("rpNoLifecycle")}</Empty>
      ) : (
        <LifecycleRail
          path={path}
          next={lc.actions.map((a) => ({
            id: a.transition_key,
            label: (isRTL && a.action_ar) || a.action_en,
            back: false,
            disabled: dirty || moving,
            disabledReason: dirty ? t("rpSaveFirst") : undefined,
          }))}
          // End of lifecycle: no transition leaves the current state FOR ANYONE (the lifecycle's graph) — not "none for this
          // user" (0.11.0, §5.6 A). Without the graph (an older server), a closed state.
          ended={lc.transitions ? !lc.transitions.some((tr) => tr.from_state === lc.status) : sayrPhase(current?.phase ?? "") === "closed"}
          // The server lists only actions this user may take; zero actions → no way forward is drawn.
          onSelectNext={(n) => void runTransition(n)}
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
      {moveNote ? <p role={moveNote.error ? "alert" : "status"} className={cn("text-xs", moveNote.error ? "text-destructive" : "text-muted-foreground")}>{moveNote.text}</p> : null}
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
    meta: e ? `${e.by.split(/\s+/)[0]} · ${new Intl.DateTimeFormat(language, { month: "short", day: "numeric" }).format(new Date(e.at))}` : undefined,
    metaTitle: e ? `${e.by} · ${dateTime(e.at, language)}` : undefined,
  });
  return [...visited.map((v) => step(v.state, v.entry)), ...(current ? [step(current, currentEntry)] : [])];
}


export function SlaBody({ data, t, language, countdown, systemTimeZone }: { data?: RecordPageData; t: T; language: string; countdown?: SlaCountdownOptions; systemTimeZone?: string }) {
  const sla = data?.sla;
  const clockNow = countdown?.now ?? Date.now;
  const ticking = !!countdown && !!sla && sla.deployed && sla.clock?.status === "Running";
  const nowMs = useTicker(ticking, countdown?.tickMs ?? 1000, clockNow);
  if (!sla || !sla.deployed) return <Empty>{t("rpNoSla")}</Empty>;
  const level = sla.level ? t(`rpLevel${sla.level}` as Parameters<T>[0]) || sla.level : null;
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

export function PlaybookBody({ doctype, name, status, t, onSaved }: { doctype: string; name: string; status: string; t: T; onSaved: () => void }) {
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
  return <PlaybookChecklist checklist={c} onTick={(step, done) => void tick(step, done)} busy={ticking} error={tickError} />;
}
