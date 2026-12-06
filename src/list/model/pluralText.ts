/**
 * rc.4 (DSGAPS R-L5): a counted message in the session language's plural form — `<key>_<category>` (Arabic has six:
 * zero / one / two / few / many / other) when the catalogue has it, else `<key>` — with `{n}` replaced.
 * `t` is `useLocale().t` (it answers the key itself for a missing entry).
 */
import { pluralCategory } from "../../lib/plural";

export function pluralText(t: (key: never) => string, key: string, n: number, language: string, shown: string = String(n)): string {
  const k = `${key}_${pluralCategory(n, language)}`;
  const form = (t as (k: string) => string)(k);
  return (form && form !== k ? form : (t as (k: string) => string)(key)).replace(/\{n\}/g, shown);
}
