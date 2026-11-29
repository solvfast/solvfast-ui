/**
 * 0.11.0-rc.2: a message in the right plural form. For a key `k`, the messages may carry `k_zero`, `k_one`, `k_two`,
 * `k_few`, `k_many`, `k_other` (CLDR categories, `Intl.PluralRules`); the form for `n` is used when present, else `k`.
 * Arabic has all six (1 / 2 / 3–10 / 11–99 / 100…); English uses one / other.
 */
export type PluralCategory = "zero" | "one" | "two" | "few" | "many" | "other";

export function pluralCategory(n: number, language: string): PluralCategory {
  try { return new Intl.PluralRules(language).select(n) as PluralCategory; } catch { return n === 1 ? "one" : "other"; }
}

/** `messages[key_<category>]` for `n`, else `messages[key]`, with `{n}` filled. */
export function pluralMessage(messages: Record<string, string | undefined>, key: string, n: number, language: string): string {
  const form = messages[`${key}_${pluralCategory(n, language)}`] ?? messages[key] ?? key;
  return form.replace(/\{n\}/g, String(n));
}
