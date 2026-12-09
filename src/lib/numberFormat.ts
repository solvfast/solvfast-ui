/**
 * 0.12.0 final consolidation (dedup "Number format separator tables x2"): the one table of Frappe's number formats
 * (System Settings `number_format`, Desk number_format.js `number_format_info`) and the one reader of a pattern.
 * Was two tables: fields/lib/number.ts KNOWN (the number inputs) and frappe/services/format.ts SEPARATORS (formatValue).
 *
 * Unknown patterns (characterization table: tests/final012-core-number-format.test.ts) — both readers use "." and ","
 * as separators; they differ only in the precision:
 *  - `unknownPrecision: "pattern"` (default, Desk's `get_number_format_info`): the digits after the "." of the pattern
 *    ("#,###.####" → 4, "garbage" → 0) — formatValue / formatNumber / numberFormatPrecision;
 *  - `unknownPrecision: "default"`: the default pattern's 2 — the number inputs (fields `numberFormatInfo`).
 * Framework-free (src/lib).
 */

/** Decimal ("" for the group-only patterns) and group separator of each known pattern. */
export const NUMBER_FORMAT_SEPARATORS: Readonly<Record<string, Readonly<{ decimal: string; group: string }>>> = {
  "#,###.##": { decimal: ".", group: "," },
  "#.###,##": { decimal: ",", group: "." },
  "# ###.##": { decimal: ".", group: " " },
  "# ###,##": { decimal: ",", group: " " },
  "#'###.##": { decimal: ".", group: "'" },
  "#, ###.##": { decimal: ".", group: ", " },
  "#,##,###.##": { decimal: ".", group: "," },
  "#,###.###": { decimal: ".", group: "," },
  "#.###": { decimal: "", group: "." },
  "#,###": { decimal: "", group: "," },
};

export const DEFAULT_NUMBER_FORMAT = "#,###.##";
/** The Indian pattern: groups of 3, then 2. */
export const INDIAN_NUMBER_FORMAT = "#,##,###.##";

export interface NumberPatternInfo {
  decimal: string;
  group: string;
  /** Digits after the decimal separator. */
  precision: number;
  indian: boolean;
  /** Whether the pattern is one of the known ones. */
  known: boolean;
}

export interface NumberPatternOptions {
  /** Precision of an unknown pattern: `"pattern"` (default, Desk) or `"default"` (2, the default pattern's). */
  unknownPrecision?: "pattern" | "default";
}

/** Read a number format pattern. `null` / `undefined` → the default pattern; "" is read as given (unknown). */
export function numberPatternInfo(format: string | null | undefined, options: NumberPatternOptions = {}): NumberPatternInfo {
  const f = format ?? DEFAULT_NUMBER_FORMAT;
  const entry = NUMBER_FORMAT_SEPARATORS[f];
  const { decimal, group } = entry ?? NUMBER_FORMAT_SEPARATORS[DEFAULT_NUMBER_FORMAT];
  const fromPattern = decimal ? (f.split(decimal)[1] ?? "").length : 0;
  const precision = entry || options.unknownPrecision !== "default" ? fromPattern : 2;
  return { decimal, group, precision, indian: f === INDIAN_NUMBER_FORMAT, known: !!entry };
}
