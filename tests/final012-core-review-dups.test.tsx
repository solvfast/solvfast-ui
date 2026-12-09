/**
 * 0.12.0 final consolidation — true duplicates found by the verdict review (docs/final/dedup-verdict-review.tsv) in the
 * core domain (lib / shell / i18n): positional `{0}` filling x3, the shell search list keys x2, the side-panel Escape
 * listener x2, the HH:mm emitter x2. Frozen copies (1c8364e) vs the canonical helper.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillPositional } from "../src/lib/positional";
import { fmt as recordFmt } from "../src/record/format";
import { fillArgs } from "../src/record/docstatus";
import { fmt as importFmt } from "../src/list/io/importLabels";
import { toTimeString } from "../src/fields/lib/time";
import { toTimeValue } from "../src/lib/datetime";

const src = (f: string) => readFileSync(`${process.cwd()}/src/${f}`, "utf8");

// ---- frozen copies (1c8364e) ------------------------------------------------------------------------------------------
const oldRecordFmt = (template: string, ...args: Array<string | number>): string => template.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ""));
const oldKeep = (template: string, args: readonly unknown[]): string => template.replace(/\{(\d+)\}/g, (m, i: string) => (args[Number(i)] !== undefined ? String(args[Number(i)]) : m));
const pad = (n: number) => String(n).padStart(2, "0");
const oldToTimeString = (p: { h: number; m: number; s: number }, withSeconds = true) => (withSeconds ? `${pad(p.h)}:${pad(p.m)}:${pad(p.s)}` : `${pad(p.h)}:${pad(p.m)}`);

describe("FINAL.review — core-domain duplicates found by the verdict review", () => {
  it("FINAL.review.fmt.1 one positional filler: record fmt (missing → ''), docstatus fillArgs and import fmt (missing → kept)", () => {
    const templates = ["{0} changed {1}", "{1} before {0}", "no args", "{0}{0}{2}", "{10} ten", "{ 0 } spaced", "{0} of {1} from {2}"];
    const argSets: unknown[][] = [[], ["a"], ["a", "b"], ["a", 2, "c"], [0, "", "x"], ["", undefined, "z"], Array.from({ length: 11 }, (_, i) => `v${i}`)];
    for (const t of templates) for (const a of argSets) {
      expect(recordFmt(t, ...(a as (string | number)[]))).toBe(oldRecordFmt(t, ...(a as (string | number)[])));
      expect(importFmt(t, ...(a as (string | number)[]))).toBe(oldKeep(t, a));
      expect(fillArgs(t, a as string[])).toBe(oldKeep(t, a));
      expect(fillPositional(t, a, { missing: "keep" })).toBe(oldKeep(t, a));
    }
    for (const f of ["record/format.ts", "record/docstatus.ts", "list/io/importLabels.ts"]) expect([f, /replace\(\/\\\{\(\\d\+\)\\\}\//.test(src(f))]).toEqual([f, false]);
  });

  it("FINAL.review.time.1 HH:mm: toTimeString(p, false) is lib toTimeValue; with seconds unchanged", () => {
    for (const h of [0, 5, 9, 10, 12, 23]) for (const m of [0, 7, 30, 59]) for (const s of [0, 9, 59]) {
      expect(toTimeString({ h, m, s })).toBe(oldToTimeString({ h, m, s }));
      expect(toTimeString({ h, m, s }, false)).toBe(oldToTimeString({ h, m, s }, false));
      expect(toTimeValue(h, m)).toBe(oldToTimeString({ h, m, s }, false));
    }
  });

  it("FINAL.review.keys.1 the shell search bar and dialog use the one list-key handler (handleListKey)", () => {
    for (const f of ["shell/search/GlobalSearchBar.tsx", "shell/search/GlobalSearchDialog.tsx"]) {
      expect([f, src(f).includes("handleListKey(e, {")]).toEqual([f, true]);
      expect([f, /setCursor\(\(c\) => \(c [<>]/.test(src(f))]).toEqual([f, false]);
    }
  });

  it("FINAL.review.panel.1 NotificationPanel and AssistantLauncher share one Escape listener (useEscapeToClose)", () => {
    for (const f of ["shell/NotificationPanel.tsx", "shell/AssistantLauncher.tsx"]) {
      expect([f, src(f).includes("useEscapeToClose(open,")]).toEqual([f, true]);
      expect([f, src(f).includes('document.addEventListener("keydown"')]).toEqual([f, false]);
    }
  });
});
