/**
 * 0.12.0 final consolidation — dedup "secondsToDuration / formatDuration x2" (owner: consolidate, texts preserved).
 * Characterization: the two old pairs (1c8364e, copied below) against the public entries, which now delegate to the one
 * lib/duration.ts with mode "editor" (fields) or "display" (Desk, frappe/services), over values × hide options × units.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { durationText } from "../src/lib/duration";
import { formatDuration as fieldsFormat, secondsToDuration as fieldsSplit } from "../src/fields/lib/time";
import { formatDuration as deskFormat, secondsToDuration as deskSplit } from "../src/frappe/services/format";

// ---- frozen copies (1c8364e) ------------------------------------------------------------------------------------------
type Opts = { hideDays?: boolean; hideSeconds?: boolean };
type Units = { d: string; h: string; m: string; s: string };
function oldFieldsSplit(total: number | null | undefined, opts: Opts = {}) {
  const v = Math.max(0, Math.trunc(Number(total) || 0));
  const days = opts.hideDays ? 0 : Math.floor(v / 86400);
  const hours = opts.hideDays ? Math.floor(v / 3600) : Math.floor((v % 86400) / 3600);
  const minutes = Math.floor((v % 3600) / 60);
  const seconds = opts.hideSeconds ? 0 : v % 60;
  return { days, hours, minutes, seconds };
}
function oldFieldsFormat(total: number | null | undefined, opts: Opts & { units?: Units } = {}) {
  const u = opts.units ?? { d: "d", h: "h", m: "m", s: "s" };
  const p = oldFieldsSplit(total, opts);
  const parts: string[] = [];
  if (p.days) parts.push(`${p.days}${u.d}`);
  if (p.hours) parts.push(`${p.hours}${u.h}`);
  if (p.minutes) parts.push(`${p.minutes}${u.m}`);
  if (p.seconds) parts.push(`${p.seconds}${u.s}`);
  return parts.length ? parts.join(" ") : `0${u.s}`;
}
function oldDeskSplit(seconds: number, opts: Opts = {}) {
  const floor = seconds > 0 ? Math.floor : Math.ceil;
  const out = { days: floor(seconds / 86400), hours: floor((seconds % 86400) / 3600), minutes: floor((seconds % 3600) / 60), seconds: floor(seconds % 60) };
  if (opts.hideDays) { out.hours = floor(seconds / 3600); out.days = 0; }
  if (opts.hideSeconds) { out.minutes += Math.round(out.seconds / 60); out.seconds = 0; }
  return out;
}
const cint = (v: unknown): number => {
  if (typeof v === "boolean") return Number(v);
  if (typeof v === "number") return Number.isFinite(v) ? Math.trunc(v) : 0;
  const n = parseInt(String(v ?? ""), 10);
  return Number.isNaN(n) ? 0 : n;
};
function oldDeskFormat(value: unknown, df: Record<string, unknown> = {}, ctx: { durationUnits?: Units } = {}) {
  const u = ctx.durationUnits ?? { d: "d", h: "h", m: "m", s: "s" };
  const n = Number(value);
  if (!value || Number.isNaN(n) || !n) return `0${u.s}`;
  const d = oldDeskSplit(n, { hideDays: !!cint(df.hide_days), hideSeconds: !!cint(df.hide_seconds) });
  const parts: string[] = [];
  if (d.days && cint(df.hide_days) !== 1) parts.push(`${d.days}${u.d}`);
  if (d.hours) parts.push(`${d.hours}${u.h}`);
  if (d.minutes) parts.push(`${d.minutes}${u.m}`);
  if (d.seconds && cint(df.hide_seconds) !== 1) parts.push(`${d.seconds}${u.s}`);
  return parts.join(" ") || `0${u.s}`;
}

const VALUES: unknown[] = [-90061, -3600, -90, -59.5, -1, -0.5, 0, 0.4, 0.5, 1, 29, 30, 59, 60, 89.6, 90, 90.5, 3599, 3600, 3629.5, 86399, 86400, 90061, 172800.9, 1e7, NaN, Infinity, null, undefined, "", "90", "abc", "0", false, true];
const OPTS: Opts[] = [{}, { hideDays: true }, { hideSeconds: true }, { hideDays: true, hideSeconds: true }];
const AR: Units = { d: "ي", h: "س", m: "د", s: "ث" };

describe("FINAL.duration — one lib/duration.ts, two modes", () => {
  it("FINAL.duration.1 editor (fields): parts and text unchanged", () => {
    for (const v of VALUES) for (const o of OPTS) {
      expect([v, o, fieldsSplit(v as number, o)]).toEqual([v, o, oldFieldsSplit(v as number, o)]);
      for (const units of [undefined, AR]) expect([v, o, fieldsFormat(v as number, { ...o, units })]).toEqual([v, o, oldFieldsFormat(v as number, { ...o, units })]);
    }
  });

  it("FINAL.duration.2 display (Desk, frappe/services): parts and text unchanged", () => {
    for (const v of VALUES) for (const o of OPTS) {
      if (typeof v === "number") expect([v, o, deskSplit(v, o)]).toEqual([v, o, oldDeskSplit(v, o)]);
      for (const df of [{}, { hide_days: o.hideDays ? 1 : 0, hide_seconds: o.hideSeconds ? "1" : 0 }, { hide_days: 2 }])
        for (const ctx of [{}, { durationUnits: AR }]) expect([v, df, deskFormat(v, df, ctx)]).toEqual([v, df, oldDeskFormat(v, df, ctx)]);
    }
  });

  it("FINAL.duration.3 the two purposes, documented by example", () => {
    expect(durationText(90, { hideSeconds: true })).toBe("1m"); // editor drops the seconds
    expect(durationText(90, { hideSeconds: true, mode: "display" })).toBe("2m"); // Desk folds them into the minutes
    expect(durationText(-90)).toBe("0s"); // an input cannot show a negative duration
    expect(durationText(-90, { mode: "display" })).toBe("-1m -30s");
    expect(durationText(90061, { mode: "display", hideDays: true })).toBe("25h 1m 1s");
  });

  it("FINAL.duration.4 no second splitter left in fields/lib/time.ts or frappe/services/format.ts", () => {
    for (const f of ["fields/lib/time.ts", "frappe/services/format.ts"]) {
      const src = readFileSync(`${process.cwd()}/src/${f}`, "utf8");
      expect([f, /% 86400|\/ 86400/.test(src)]).toEqual([f, false]);
    }
  });
});
