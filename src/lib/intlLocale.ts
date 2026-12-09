/**
 * 0.12.0 final consolidation (dedup "Intl locale from the UI language"): the one place that turns the UI language into
 * an `Intl` locale tag. Was `language === "ar" ? "ar-EG" : "en-US"` (and variants) written ~16 times.
 *
 * Two numeral systems are in use and both stay, per call site (owner decision: keep each site's current digits):
 * - `numerals: "arab"` (default) — Arabic-Indic digits in Arabic (`ar-EG`: ١٬٢٣٤): counts, stat tiles, list footers,
 *   file sizes, month pickers, list dates;
 * - `numerals: "latn"` — Latin digits in Arabic (`ar-u-nu-latn`: 1,234): the timeline's absolute time and the
 *   scheduling calendar, as the DS date formatter (lib/datetime.ts) does.
 * English is `en-US` by default; a site that shows day-month dates passes `english: "en-GB"` (list dates, calendars),
 * the timeline passes `english: "en"`.
 * Framework-free (src/lib).
 */

export type NumeralSystem = "arab" | "latn";

export interface IntlLocaleOptions {
  /** Digits in Arabic: `"arab"` (default, Arabic-Indic, `ar-EG`) or `"latn"` (Latin, `ar-u-nu-latn`). */
  numerals?: NumeralSystem;
  /** The English tag (default `"en-US"`). */
  english?: "en-US" | "en-GB" | "en";
}

/** The `Intl` / `toLocaleString` locale for a UI language ("ar" → Arabic, anything else — also none — → English). */
export function intlLocale(language: string | null | undefined, options: IntlLocaleOptions = {}): string {
  if (language === "ar") return options.numerals === "latn" ? "ar-u-nu-latn" : "ar-EG";
  return options.english ?? "en-US";
}
