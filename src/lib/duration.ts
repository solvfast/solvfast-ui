/**
 * 0.12.0 final consolidation (dedup "secondsToDuration / formatDuration x2", owner decision: consolidate): the one
 * seconds → days / hours / minutes / seconds splitter and the one `1d 2h 3m 4s` formatter. Was two pairs:
 * fields/lib/time.ts (the Duration input's boxes) and frappe/services/format.ts (Desk's read-only display). Their two
 * purposes stay as a `mode`, and each public entry passes its own, so every text is unchanged:
 *
 * - `mode: "editor"` (default; fields `secondsToDuration` / `formatDuration`, DurationInput): the value is truncated to
 *   whole seconds and clamped at 0 (an input box cannot show "−"); `hideSeconds` DROPS the seconds (90 s → 1m).
 * - `mode: "display"` (frappe/services `secondsToDuration` / `formatDuration`, formatValue): Desk's
 *   `seconds_to_duration` — each part floored toward zero, so a negative value shows negative parts (−90 → "-1m -30s");
 *   `hideSeconds` FOLDS round(seconds / 60) into the minutes (90 s → 2m; can reach 60, as Desk).
 * Both: `hideDays` counts everything in hours; zero parts are omitted; nothing to show → "0s" (in the given units).
 * Framework-free (src/lib).
 */

export interface DurationParts { days: number; hours: number; minutes: number; seconds: number }
export interface DurationUnits { d: string; h: string; m: string; s: string }
export type DurationMode = "editor" | "display";

export interface DurationSplitOptions {
  hideDays?: boolean;
  hideSeconds?: boolean;
  /** `"editor"` (default) or `"display"` (Desk) — see the module comment. */
  mode?: DurationMode;
}

export const DURATION_UNITS_EN: DurationUnits = { d: "d", h: "h", m: "m", s: "s" };

/** Seconds → parts. */
export function durationParts(total: unknown, opts: DurationSplitOptions = {}): DurationParts {
  if (opts.mode === "display") {
    const seconds = Number(total);
    const floor = seconds > 0 ? Math.floor : Math.ceil;
    const out = { days: floor(seconds / 86400), hours: floor((seconds % 86400) / 3600), minutes: floor((seconds % 3600) / 60), seconds: floor(seconds % 60) };
    if (opts.hideDays) { out.hours = floor(seconds / 3600); out.days = 0; }
    if (opts.hideSeconds) { out.minutes += Math.round(out.seconds / 60); out.seconds = 0; }
    return out;
  }
  const v = Math.max(0, Math.trunc(Number(total) || 0));
  const days = opts.hideDays ? 0 : Math.floor(v / 86400);
  const hours = opts.hideDays ? Math.floor(v / 3600) : Math.floor((v % 86400) / 3600);
  const minutes = Math.floor((v % 3600) / 60);
  const seconds = opts.hideSeconds ? 0 : v % 60;
  return { days, hours, minutes, seconds };
}

/** Seconds → `1d 2h 3m 4s` (zero parts omitted; `0s` when nothing to show). */
export function durationText(total: unknown, opts: DurationSplitOptions & { units?: DurationUnits } = {}): string {
  const u = opts.units ?? DURATION_UNITS_EN;
  if (opts.mode === "display" && !Number(total)) return `0${u.s}`;
  const p = durationParts(total, opts);
  const parts: string[] = [];
  if (p.days) parts.push(`${p.days}${u.d}`);
  if (p.hours) parts.push(`${p.hours}${u.h}`);
  if (p.minutes) parts.push(`${p.minutes}${u.m}`);
  if (p.seconds) parts.push(`${p.seconds}${u.s}`);
  return parts.length ? parts.join(" ") : `0${u.s}`;
}
