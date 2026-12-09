/**
 * 0.12.0 final consolidation — dedup "Intl locale from the UI language".
 * Characterization: each call site's old locale expression (1c8364e, copied below) against `intlLocale(language, options)`
 * with the options the site now passes — same tag, so the same digits, separators, month names and date order — for
 * English and Arabic, plus rendered samples (Arabic-Indic vs Latin digits) so the two numeral systems are pinned.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { intlLocale, type IntlLocaleOptions } from "../src/lib/intlLocale";

type Site = { file: string; old: (language: string) => string; opts: IntlLocaleOptions; call: string };
const usAr = (language: string) => (language === "ar" ? "ar-EG" : "en-US");
const gbAr = (language: string) => (language === "ar" ? "ar-EG" : "en-GB");
const SITES: Site[] = [
  { file: "cards/StatCard.tsx", old: usAr, opts: {}, call: "v.toLocaleString(intlLocale(language))" },
  { file: "cards/StatCard.tsx", old: usAr, opts: {}, call: "new Intl.NumberFormat(intlLocale(language), { notation: \"compact\"" },
  { file: "fields/FileDropzone.tsx", old: usAr, opts: {}, call: "new Intl.NumberFormat(intlLocale(language), {" },
  { file: "fields/MonthInput.tsx", old: usAr, opts: {}, call: "const loc = (language: \"en\" | \"ar\") => intlLocale(language);" },
  { file: "frappe/views/useFrappeViewList.tsx", old: usAr, opts: {}, call: "toLocaleString(intlLocale(language))}+`" },
  { file: "frappe/views/FrappeReportView.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(language), { maximumFractionDigits: 2 })" },
  { file: "frappe/useFrappeList.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(language))" },
  { file: "list/ListView.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(language))" },
  { file: "list/parts/ListFooter.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(language))" },
  { file: "list/parts/GroupBySidebar.tsx", old: usAr, opts: {}, call: "i.count.toLocaleString(intlLocale(language))" },
  { file: "list/io/ListPrintDialog.tsx", old: gbAr, opts: { english: "en-GB" }, call: "const locale = intlLocale(language, { english: \"en-GB\" });" },
  { file: "list/io/ListPrintDialog.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(language), ft === \"Currency\"" },
  { file: "list/io/ListPrintDialog.tsx", old: usAr, opts: {}, call: "const fmtN = (n: number) => n.toLocaleString(intlLocale(language));" },
  { file: "list/views/CalendarMonth.tsx", old: gbAr, opts: { english: "en-GB" }, call: "const locale = intlLocale(language, { english: \"en-GB\" });" },
  { file: "list/parts/ListTable.tsx", old: gbAr, opts: { english: "en-GB" }, call: "d.toLocaleDateString(intlLocale(lang, { english: \"en-GB\" }), {" },
  { file: "list/parts/ListTable.tsx", old: usAr, opts: {}, call: "n.toLocaleString(intlLocale(lang), currency ?" },
  { file: "calendar/SchedulingCalendar.tsx", old: (l) => (l === "ar" ? "ar-u-nu-latn" : "en-GB"), opts: { numerals: "latn", english: "en-GB" }, call: "const locale = intlLocale(language, { numerals: \"latn\", english: \"en-GB\" });" },
  { file: "record/Timeline.tsx", old: (l) => (l === "ar" ? "ar-u-nu-latn" : "en"), opts: { numerals: "latn", english: "en" }, call: "new Intl.DateTimeFormat(intlLocale(language, { numerals: \"latn\", english: \"en\" }), {" },
  // bare `language` ("ar" / "en"): in Chromium 1255 and Node "ar" formats with Latin digits — the explicit tag is the same text
  { file: "frappe/record/FrappeWorkflowActions.tsx", old: (l) => l, opts: { numerals: "latn", english: "en" }, call: "new Intl.DateTimeFormat(intlLocale(language, { numerals: \"latn\", english: \"en\" }), { month: \"short\"" },
  { file: "frappe/family/FrappeNewFamilyRecord.tsx", old: (l) => l, opts: { numerals: "latn", english: "en" }, call: "new Intl.DateTimeFormat(intlLocale(language, { numerals: \"latn\", english: \"en\" }), { dateStyle: \"medium\" })" },
];
const BARE = new Set(["frappe/record/FrappeWorkflowActions.tsx", "frappe/family/FrappeNewFamilyRecord.tsx"]);

describe("FINAL.locale — one intlLocale()", () => {
  it("FINAL.locale.1 every site keeps its tag in English and Arabic", () => {
    for (const s of SITES.filter((x) => !BARE.has(x.file))) for (const lang of ["en", "ar"]) expect([s.file, lang, intlLocale(lang, s.opts)]).toEqual([s.file, lang, s.old(lang)]);
    // the bare-language sites: same formatted text as the old bare tag
    const at = new Date(Date.UTC(2026, 7, 18, 10, 30));
    for (const lang of ["en", "ar"]) for (const o of [{ month: "short", day: "numeric" }, { dateStyle: "medium", timeStyle: "short" }, { dateStyle: "medium" }] as Intl.DateTimeFormatOptions[])
      expect(new Intl.DateTimeFormat(intlLocale(lang, { numerals: "latn", english: "en" }), { ...o, timeZone: "UTC" }).format(at)).toBe(new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC" }).format(at));
  });

  it("FINAL.locale.2 the two numeral systems: Arabic-Indic by default, Latin with numerals: 'latn'", () => {
    expect((1234567).toLocaleString(intlLocale("ar"))).toBe("١٬٢٣٤٬٥٦٧");
    expect((1234567).toLocaleString(intlLocale("en"))).toBe("1,234,567");
    const at = new Date(Date.UTC(2026, 7, 18, 10, 30));
    const latn = new Intl.DateTimeFormat(intlLocale("ar", { numerals: "latn" }), { dateStyle: "medium", timeZone: "UTC" }).format(at);
    expect(latn).toMatch(/18/);
    expect(latn).not.toMatch(/[٠-٩]/);
    const arab = new Intl.DateTimeFormat(intlLocale("ar"), { dateStyle: "medium", timeZone: "UTC" }).format(at);
    expect(arab).toMatch(/١٨/);
    expect(new Intl.DateTimeFormat(intlLocale("en", { english: "en-GB" }), { dateStyle: "short", timeZone: "UTC" }).format(at)).toBe("18/08/2026");
  });

  it("FINAL.locale.3 each site calls intlLocale with its options; no inline ternary left", () => {
    for (const s of SITES) {
      const src = readFileSync(`${process.cwd()}/src/${s.file}`, "utf8");
      expect([s.file, src.includes(s.call)]).toEqual([s.file, true]);
      expect([s.file, /"ar-EG"|"ar-u-nu-latn"/.test(src)]).toEqual([s.file, false]);
    }
  });
});
