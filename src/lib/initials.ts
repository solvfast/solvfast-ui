/**
 * 0.12.0 final consolidation (dedup "initials helpers x8" + "Initials in shell"): the package's one avatar-initials
 * function. Was eight copies (record/format.ts, RecordRail, Timeline, FrappeFormView, frappe/list/cells, ImageGrid
 * initialsOf, UserMenu userInitials, shell/search ItemAvatar) that differed in which words they took, how they split,
 * whether they dropped punctuation and what an empty name showed. The options below reproduce each of them; the
 * defaults are Desk's `frappe.get_abbr` rule (first letter of the first two whitespace-separated words, upper-cased,
 * "?" when there is nothing).
 *
 * Always (all call sites, a fix that only shows on unusual input): bidi isolates (U+2068 / U+2069) are dropped first,
 * and letters are taken by code point, so a name wrapped in isolates or starting with an astral character (emoji,
 * supplementary CJK) gives a whole letter instead of an invisible mark or half a surrogate pair.
 * Framework-free (src/lib).
 */

export interface InitialsOptions {
  /** How many letters at most (default 2). */
  max?: number;
  /**
   * Which letters (default `"first-words"`):
   * - `"first-words"`: the first letter of each of the first `max` words (Desk `get_abbr`);
   * - `"first-last"`: one word → its first `max` letters ("Ali" → "AL"); several → first letter of the first and of the
   *   last word ("Ali Bin Hassan" → "AH") — the record dialogs' and record header's rule.
   */
  pick?: "first-words" | "first-last";
  /** What separates words (default whitespace). E.g. `/[\s@.]+/` also splits an e-mail address ("a.b@c.com" → "AB"). */
  separator?: RegExp;
  /** `true`: punctuation and symbols are treated as spaces before splitting ("Ali (Sales)" → "AS"; ImageGrid). Default false. */
  stripSymbols?: boolean;
  /** Shown when the name has no letters (default "?"). */
  fallback?: string;
}

const ISOLATES = /[⁨⁩]/g;
const first = (w: string): string => [...w][0] ?? "";

/** The initials of a name, upper-cased. See InitialsOptions for the variants. */
export function initials(name: string | null | undefined, options: InitialsOptions = {}): string {
  const { max = 2, pick = "first-words", separator = /\s+/, stripSymbols = false, fallback = "?" } = options;
  let text = String(name ?? "").replace(ISOLATES, "");
  if (stripSymbols) text = text.replace(/[^\p{L}\p{N}\s]/gu, " ");
  const words = text.trim().split(separator).filter(Boolean);
  if (!words.length) return fallback;
  let out: string;
  if (pick === "first-last") out = words.length === 1 ? [...words[0]].slice(0, max).join("") : first(words[0]) + first(words[words.length - 1]);
  else out = words.slice(0, max).map(first).join("");
  return out.toUpperCase() || fallback;
}
