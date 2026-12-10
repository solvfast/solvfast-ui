// 0.12.0 final consolidation: guards that keep the handed-off dedup sites on their one canonical helper.
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { errorText } from "../src/lib/errorText";
import { browserLocale, intlLocale } from "../src/lib/intlLocale";
import { formatDate } from "../src/lib/datetime";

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

describe("browser-locale formatting: one documented helper (lib/intlLocale browserLocale)", () => {
  const LIB = path.join("src", "lib", "intlLocale.ts");
  it("no implicit browser locale left in src: no empty toLocale*String(), no \"default\" tag, no navigator.language", () => {
    const hits = SRC.filter((f) => f !== LIB).filter((f) => {
      const s = fs.readFileSync(f, "utf8");
      return /\.toLocale(Date|Time)?String\(\)/.test(s) || /\.toLocale(Date|Time)?String\("default"/.test(s) || /navigator\.language/.test(s) || /new Intl\.\w+\(\)/.test(s);
    });
    expect(hits).toEqual([]);
  });
  it("the intentional browser-locale sites name it through browserLocale()", () => {
    for (const f of ["src/primitives/calendar.tsx", "src/chart/chart.tsx", "src/record/railParts.tsx", "src/record/Timeline.tsx"]) {
      expect(fs.readFileSync(f, "utf8"), f).toContain("browserLocale()");
    }
  });
  it("no hand-written UI-language → locale ternary outside lib/intlLocale", () => {
    const hits = SRC.filter((f) => f !== LIB).filter((f) => /\? "ar(-EG)?" : "en-(US|GB)"/.test(fs.readFileSync(f, "utf8")) && /toLocale|Intl\./.test(fs.readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
  it("browserLocale() formats exactly like the forms it replaced (no argument, the \"default\" tag)", () => {
    expect(browserLocale()).toBeUndefined();
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 3, 14, 5, 9);
      expect(d.toLocaleString(browserLocale(), { month: "short" })).toBe(d.toLocaleString("default", { month: "short" }));
      expect(d.toLocaleDateString(browserLocale())).toBe(d.toLocaleDateString());
      expect(d.toLocaleString(browserLocale())).toBe(d.toLocaleString());
    }
    expect(new Date(NaN).toLocaleString(browserLocale())).toBe(new Date(NaN).toLocaleString());
    for (const v of [0, 1234.5, -9876543.21, "1234", "text"]) expect((v as number).toLocaleString(browserLocale())).toBe(v.toLocaleString());
  });
  it("lib/datetime formatDate: month names through intlLocale equal the bare \"ar\" / \"en-US\" tags", () => {
    for (let m = 0; m < 12; m++) {
      const d = new Date(2026, m, 18);
      for (const isAr of [true, false]) {
        expect(formatDate(d, isAr)).toBe(`${d.getDate()} ${d.toLocaleString(isAr ? "ar" : "en-US", { month: "short" })} ${d.getFullYear()}`);
      }
    }
  });
});
