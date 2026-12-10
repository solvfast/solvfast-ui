// 0.12.0 final consolidation: guards that keep the handed-off dedup sites on their one canonical helper.
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { errorText } from "../src/lib/errorText";
import { intlLocale } from "../src/lib/intlLocale";

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? sources(p) : /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}
const SRC = sources("src");

describe("error text rule: one implementation (lib/errorText)", () => {
  it("no inline `e instanceof Error ? e.message : String(e)` copy is left in src", () => {
    const hits = SRC.filter((f) => f !== path.join("src", "lib", "errorText.ts"))
      .filter((f) => fs.readFileSync(f, "utf8").includes("e instanceof Error ? e.message : String(e)"));
    expect(hits).toEqual([]);
  });
  it("errorText(e, { stringify: true }) equals the inline expression it replaced", () => {
    const inline = (e: unknown) => (e instanceof Error ? e.message : String(e));
    for (const e of [new Error("boom"), new TypeError(""), "text", "", 0, 42, null, undefined, { a: 1 }, ["x", "y"], Symbol.for("s").description]) {
      expect(errorText(e, { stringify: true })).toBe(inline(e));
    }
  });
});

describe("rail lifecycle cards: dates through intlLocale", () => {
  it("rail.tsx and railCards.tsx no longer pass the bare UI language to Intl", () => {
    for (const f of ["src/frappe/record/lifecycleCards/rail.tsx", "src/frappe/record/lifecycleCards/railCards.tsx"]) {
      const s = fs.readFileSync(f, "utf8");
      expect(s).not.toMatch(/new Intl\.DateTimeFormat\(language\b/);
      expect(s).toContain('intlLocale(language, { numerals: "latn", english: "en" })');
    }
  });
  it("the pinned tag formats like the bare tag did for both UI languages", () => {
    const at = Date.UTC(2026, 11, 10, 9, 5);
    for (const lang of ["en", "ar"] as const) {
      for (const opts of [{ dateStyle: "medium", timeStyle: "short" }, { month: "short", day: "numeric" }] as Intl.DateTimeFormatOptions[]) {
        expect(new Intl.DateTimeFormat(intlLocale(lang, { numerals: "latn", english: "en" }), opts).format(at))
          .toBe(new Intl.DateTimeFormat(lang, opts).format(at));
      }
    }
  });
});

describe("Frappe Check reading: share.ts uses formMenu on()", () => {
  it("no local `const on =` copy in frappe/record/share.ts", () => {
    const s = fs.readFileSync("src/frappe/record/share.ts", "utf8");
    expect(s).toContain('import { on } from "./formMenu"');
    expect(s).not.toMatch(/const on = /);
  });
});
