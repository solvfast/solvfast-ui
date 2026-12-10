/**
 * 0.11.0-rc.4 (SHOWCASE matrix G-06 / G-07; ARCH R-DS-4): display-only pieces of SayrRecordPage's rail, for other
 * pages (My Work lists, dashboards). They show what Sayr's backend sends — the DS decides nothing about SLAs or
 * playbooks:
 *  - `SlaStateBadge` — Running / Paused / Fulfilled / Breached / At risk for one record. "At risk" is the SERVER's
 *    `at_risk` when sent (R-DS-4); only when absent may the host pass its own fallback (`atRisk`).
 *  - `SlaCountdown` — time left (or overdue) on one open target of a running clock, ticking; the At-risk badge comes
 *    from `atRisk` (server) or, for older servers, the host's threshold (`atRiskRatio` of `totalSeconds`, or
 *    `atRiskSeconds` left).
 *  - `PlaybookChecklist` — a checklist (Sayr `open_checklist` shape, `ChecklistData`) with ticks handed back to the host
 *    (`onTick`), which calls Sayr's `tick_step` and passes the new data in.
 */
import * as React from "react";
import { cn } from "../../../lib/cn";
import { Badge } from "../../../primitives/badge";
import { Checkbox } from "../../../primitives/checkbox";
import { fmt } from "../../../record/format";
import { htmlToText } from "../../../record/sanitize";
import { useLocale } from "../../../theme/ThemeProvider";
import { systemTimeToEpoch } from "../../services/format";
import type { ChecklistData, SlaTargetClock } from "./recordPage";

type T = ReturnType<typeof useLocale>["t"];

/** "1 d 2 h", "2 h 15 min", "15 min 20 s" — the two largest units. */
export function slaRemainingText(ms: number, t: T): string {
  const s = Math.max(0, Math.floor(Math.abs(ms) / 1000));
  const parts: Array<[number, Parameters<T>[0]]> = [[Math.floor(s / 86400), "slaDurD"], [Math.floor((s % 86400) / 3600), "slaDurH"], [Math.floor((s % 3600) / 60), "slaDurM"], [s % 60, "slaDurS"]];
  const first = parts.findIndex(([n]) => n > 0);
  if (first < 0) return fmt(t("slaDurS"), 0);
  return parts.slice(first, first + 2).filter(([n], i) => i === 0 || n > 0).map(([n, k]) => fmt(t(k), n)).join(" ");
}

export type SlaClockStatus = "Running" | "Paused" | "Fulfilled";

export interface SlaStateBadgeProps {
  /** The clock's status (`RecordPageData.sla.clock.status`); none → no badge. */
  status?: SlaClockStatus | null;
  /** Any target breached (server). */
  breached?: boolean;
  /** At risk (server `at_risk`, R-DS-4; or the host's fallback for older servers). Ignored when breached. */
  atRisk?: boolean;
  className?: string;
}

/** One record's SLA state as a badge: Breached (red) › At risk (amber) › Running / Paused / Fulfilled. */
export function SlaStateBadge({ status, breached, atRisk, className }: SlaStateBadgeProps) {
  const { t } = useLocale();
  if (breached) return <Badge variant="destructive" className={className} data-sla-state="breached">{t("rpBreached")}</Badge>;
  if (atRisk) return <Badge variant="warning" className={className} data-sla-state="at-risk">{t("slaAtRisk")}</Badge>;
  if (!status) return null;
  const variant = ({ Running: "info", Paused: "warning", Fulfilled: "success" } as const)[status];
  return <Badge variant={variant} className={className} data-sla-state={status.toLowerCase()}>{t(`rpSla${status}` as Parameters<T>[0])}</Badge>;
}

/** @internal A clock that ticks every `tickMs` while `on` (the SLA countdowns; one copy, DEDUP R2). */
export function useTicker(on: boolean, tickMs: number, now: () => number): number {
  const [at, setAt] = React.useState(now);
  React.useEffect(() => {
    if (!on) return;
    setAt(now());
    const id = setInterval(() => setAt(now()), tickMs);
    return () => clearInterval(id);
  }, [on, tickMs, now]);
  return at;
}

/** @internal The host's fallback thresholds for "At risk" (servers without `at_risk`). */
export interface SlaTimingOptions {
  atRiskRatio?: number;
  atRiskSeconds?: number;
  /** The target's length in seconds (for `atRiskRatio`). */
  totalSeconds?: number;
}

/** @internal An open target's due time (epoch ms) on a running clock; `NaN` when met, without a due time or not running. */
export function slaDue(target: SlaTargetClock | undefined, running: boolean, systemTimeZone?: string): number {
  return target?.due && !target.met_on && running ? systemTimeToEpoch(target.due, systemTimeZone) : Number.NaN;
}

/**
 * @internal Time left, overdue and At risk for one target at `nowMs` — the ONE rule (Phase 2 canonical, RP F-3) used by
 * `SlaCountdown` and SayrRecordPage's SLA card. R-DS-4: the server's verdict (`at_risk`) wins, else its share used
 * (`used_percent`, working minutes) against the host's ratio, else the browser's wall-clock fallback (`atRiskSeconds`
 * left, or `atRiskRatio` of `totalSeconds` used). Without a due time (`NaN`): `left` null, neither overdue nor at risk.
 */
export function slaTiming(target: SlaTargetClock | undefined, due: number, nowMs: number, o: SlaTimingOptions): { left: number | null; overdue: boolean; atRisk: boolean } {
  if (Number.isNaN(due)) return { left: null, overdue: false, atRisk: false };
  const left = due - nowMs;
  const overdue = left <= 0 || !!target?.breached;
  const server = target?.at_risk != null ? !!target.at_risk
    : target?.used_percent != null && o.atRiskRatio != null ? target.used_percent / 100 >= o.atRiskRatio : null;
  const atRisk = !overdue && (server ?? (
    (o.atRiskSeconds != null && left <= o.atRiskSeconds * 1000) || (o.atRiskRatio != null && !!o.totalSeconds && 1 - left / (o.totalSeconds * 1000) >= o.atRiskRatio)));
  return { left, overdue, atRisk };
}

export interface SlaCountdownProps {
  /** The target as the server sent it (`due`, `met_on`, `breached`, and R-DS-4's `at_risk` / `used_percent`). */
  target: SlaTargetClock;
  /** Only a running clock counts down (a paused one has no running time). Default true. */
  running?: boolean;
  /** The site's system time zone (`due` is system time). Default: the browser's. */
  systemTimeZone?: string;
  /** Fallback for servers without `at_risk`: At risk once this share (0–1) of `totalSeconds` is used. */
  atRiskRatio?: number;
  /** Fallback for servers without `at_risk`: At risk when this many seconds are left. */
  atRiskSeconds?: number;
  /** The target's length in seconds (for `atRiskRatio`). */
  totalSeconds?: number;
  /** Tick interval in ms (default 1000). */
  tickMs?: number;
  /** Clock (tests). */
  now?: () => number;
  className?: string;
}

/** "2 h 15 min left" / "Overdue by 5 min" for one open target; nothing when met, without a due time or not running. */
export function SlaCountdown({ target, running = true, systemTimeZone, atRiskRatio, atRiskSeconds, totalSeconds, tickMs = 1000, now = Date.now, className }: SlaCountdownProps) {
  const { t } = useLocale();
  const due = slaDue(target, running, systemTimeZone);
  const nowMs = useTicker(!Number.isNaN(due), tickMs, now);
  if (Number.isNaN(due)) return null;
  // the same rule as SayrRecordPage's SLA card (slaTiming, RP F-3)
  const { overdue, atRisk } = slaTiming(target, due, nowMs, { atRiskRatio, atRiskSeconds, totalSeconds });
  const left = due - nowMs;
  return (
    <span className={cn("text-[11px]", overdue ? "text-destructive" : atRisk ? "text-warning" : "text-muted-foreground", className)}
      data-sla-countdown={overdue ? "overdue" : atRisk ? "at-risk" : "ok"} data-sla-at-risk={atRisk || undefined} aria-live="off">
      {overdue ? fmt(t("slaOverdue"), slaRemainingText(left, t)) : fmt(t("slaLeft"), slaRemainingText(left, t))}
      {atRisk ? <Badge variant="warning" className="ms-1.5 h-4 px-1 text-[10px]">{t("slaAtRisk")}</Badge> : null}
    </span>
  );
}

export interface PlaybookChecklistProps {
  /** Sayr's checklist (`open_checklist` answer). */
  checklist: ChecklistData;
  /** A tick was asked; the host calls Sayr's `tick_step` and passes the new checklist in. */
  onTick?: (step: string, done: boolean) => void;
  /** A tick is being saved (boxes disabled). */
  busy?: boolean;
  /** The last tick's failure. */
  error?: string | null;
  /** 0.12.0-record.4: the record's rights for a tick (`write`, what `tick_step` checks), on top of the server's `can_tick`:
   *  `true` (default) known and allowed; `false` known and refused — the boxes show disabled with `tickDeniedReason`;
   *  `undefined`… pass `"unknown"`: rights not known yet — no box is drawn (the step numbers stay), fail closed. */
  canTick?: boolean | "unknown";
  /** With `canTick={false}` (or the server's `can_tick` false): the disabled boxes' reason (tooltip). */
  tickDeniedReason?: string;
  className?: string;
}

/** A playbook's steps with their done state; tickable only when the server says so (`can_tick`) and `onTick` is given. */
export function PlaybookChecklist({ checklist: c, onTick, busy, error, canTick = true, tickDeniedReason, className }: PlaybookChecklistProps) {
  const { t } = useLocale();
  return (
    <div className={cn("space-y-2", className)} data-checklist={c.name}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">{c.playbook_title}</span>
        {c.checks_total ? <span className="shrink-0 text-muted-foreground">{fmt(t("rpStepsDone"), c.checks_done, c.checks_total)}</span> : null}
      </div>
      <ol className="space-y-1.5">
        {c.steps.map((s, i) => (
          // a step's box sits in a 44 × 44 cell on a coarse pointer (data-sf-touch), so its 44 px hit area stays inside
          // the cell — adjacent steps never overlap (§6.11); mouse geometry unchanged
          <li key={s.name} className="flex items-start gap-2 text-xs" data-step-row="">
            {s.done_check && canTick !== "unknown" ? (
              <span data-sf-touch="" className="inline-flex shrink-0 items-center justify-center"
                title={(!c.can_tick || canTick === false) && tickDeniedReason ? tickDeniedReason : undefined}>
                <Checkbox checked={s.done} disabled={!c.can_tick || canTick === false || !onTick || busy} aria-label={s.step_title ?? ""}
                  data-tick-denied={!c.can_tick || canTick === false ? "" : undefined}
                  onCheckedChange={(v) => onTick?.(s.name, v === true)} className="mt-0.5" />
              </span>
            ) : s.done_check && s.done ? <span className="w-4 shrink-0 text-center text-success" aria-label={t("rpStepDone")}>✓</span>
              : <span className="w-4 shrink-0 text-center text-muted-foreground">{i + 1}</span>}
            <span className={cn("min-w-0", s.done && "text-muted-foreground line-through")}>
              {s.step_title}
              {s.instruction ? <span className="block text-[11px] text-muted-foreground">{htmlToText(s.instruction)}</span> : null}
            </span>
          </li>
        ))}
      </ol>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
