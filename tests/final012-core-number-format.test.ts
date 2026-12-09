/**
 * 0.12.0 final consolidation — dedup "Number format separator tables x2".
 * Characterization table (docs/final/evidence/core/number-format-characterization.tsv): every Frappe number format and a
 * set of unknown patterns, read by the two old readers (1c8364e, copied below), then the same rows through the public
 * entries that now delegate to the one lib table (src/lib/numberFormat.ts).
 */
import { describe, expect, it } from "vitest";
import { NUMBER_FORMAT_SEPARATORS, numberPatternInfo } from "../src/lib/numberFormat";
import { numberFormatInfo, formatLocaleNumber, parseLocaleNumber } from "../src/fields/lib/number";
import { formatNumber, numberFormatPrecision } from "../src/frappe/services/format";

// ---- frozen copies (1c8364e) ------------------------------------------------------------------------------------------
const KNOWN: Record<string, { decimal: string; group: string }> = {
  "#,###.##": { decimal: ".", group: "," }, "#.###,##": { decimal: ",", group: "." }, "# ###.##": { decimal: ".", group: " " },
  "# ###,##": { decimal: ",", group: " " }, "#'###.##": { decimal: ".", group: "'" }, "#, ###.##": { decimal: ".", group: ", " },
  "#,##,###.##": { decimal: ".", group: "," }, "#,###.###": { decimal: ".", group: "," }, "#.###": { decimal: "", group: "." },
  "#,###": { decimal: "", group: "," },
};
/** src/fields/lib/number.ts:46 */
function oldFieldsInfo(format?: string | null) {
  const f = format || "#,###.##";
  const known = KNOWN[f] ?? KNOWN["#,###.##"];
  const precision = known.decimal ? (f.split(known.decimal)[1] ?? "").length : 0;
  return { ...known, precision: KNOWN[f] ? precision : 2, indian: f === "#,##,###.##" };
}
const SEPARATORS: Record<string, [string, string]> = {
  "#,###.##": [".", ","], "#.###,##": [",", "."], "# ###.##": [".", " "], "# ###,##": [",", " "], "#'###.##": [".", "'"],
  "#, ###.##": [".", ", "], "#,##,###.##": [".", ","], "#,###.###": [".", ","], "#.###": ["", "."], "#,###": ["", ","],
};
/** src/frappe/services/format.ts:141 */
function oldServicesInfo(format: string) {
  const [dec, group] = SEPARATORS[format] ?? [".", ","];
  const precision = dec === "" ? 0 : (format.split(dec)[1] ?? "").length;
  return { dec, group, precision };
}

const FORMATS = [...Object.keys(KNOWN)];
const UNKNOWN = ["", "#,###.####", "#.###,###", "#,###.#", "# ###", "#", "0.00", "garbage", "#.##.###,##", "#,###.", "#'###"];

describe("FINAL.numfmt — one number format table", () => {
  it("FINAL.numfmt.1 the lib table is the same ten patterns as both old tables", () => {
    expect(Object.keys(NUMBER_FORMAT_SEPARATORS).sort()).toEqual(Object.keys(SEPARATORS).sort());
    for (const [f, s] of Object.entries(NUMBER_FORMAT_SEPARATORS)) {
      expect(s).toEqual(KNOWN[f]);
      expect([s.decimal, s.group]).toEqual(SEPARATORS[f]);
    }
  });

  it("FINAL.numfmt.2 fields numberFormatInfo: known + unknown + empty/null patterns unchanged (unknown → precision 2)", () => {
    for (const f of [...FORMATS, ...UNKNOWN, null, undefined]) expect([f, numberFormatInfo(f)]).toEqual([f, oldFieldsInfo(f)]);
  });

  it("FINAL.numfmt.3 services: separators and precision unchanged (unknown → precision from the pattern, Desk)", () => {
    for (const f of [...FORMATS, ...UNKNOWN]) {
      const o = oldServicesInfo(f);
      const n = numberPatternInfo(f);
      expect([f, n.decimal, n.group, n.precision]).toEqual([f, o.dec, o.group, o.precision]);
      expect([f, numberFormatPrecision(f)]).toEqual([f, o.precision]);
    }
  });

  it("FINAL.numfmt.4 rendered samples per pattern (formatValue path and number-input path)", () => {
    const rows = [...FORMATS, ...UNKNOWN].map((f) => [f, formatNumber(-1234567.891, f), formatLocaleNumber(-1234567.891, { format: f, precision: numberFormatInfo(f).precision })]);
    expect(rows).toMatchSnapshot();
    expect(formatNumber(1234567.891, "#,##,###.##")).toBe("12,34,567.89");
    expect(formatNumber(1234567.891, "#.###,##")).toBe("1.234.567,89");
    expect(formatNumber(1234567.891, "#,###.####")).toBe("1,234,567.8910");
    expect(parseLocaleNumber("1.234,5", { format: "#.###,##" })).toBe(1234.5);
  });
});
