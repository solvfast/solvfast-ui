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

/**
 * The locale argument for the sites that INTENTIONALLY follow the browser's (runtime default) locale rather than the UI
 * language — `undefined`, which ECMA-402 resolves to the runtime's default locale (what a missing argument and the old
 * `"default"` tag also resolved to). Kept browser-locale (owner decision, 0.12.0: switching them to `intlLocale` changes
 * their output):
 * - primitives/calendar.tsx — the month dropdown names and the `data-day` attribute (shadcn/react-day-picker behaviour);
 * - chart/chart.tsx — tooltip values;
 * - record/railParts.tsx — the absolute-time `title` tooltip of a rail entry;
 * - record/Timeline.tsx — `absoluteTime`'s fallback when the UI-language formatter throws.
 * Every other site formats in the UI language through `intlLocale`. Guard: tests/final-dedup-guards.test.ts.
 */
export function browserLocale(): undefined {
  return undefined;
}
