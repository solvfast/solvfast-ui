/**
 * 0.12.0 final consolidation (verdict review: "Placeholder / plural helpers" fragment): the one positional `{0}` `{1}` …
 * filler (Frappe's `str.format` / `__(text, [args])`). Was three: record/format.ts `fmt`, record/docstatus.ts `fillArgs`
 * and list/io/importLabels.ts `fmt` (the last two identical). Their one difference is an option:
 * - `missing: "empty"` (default; record `fmt`): an absent or null argument → "";
 * - `missing: "keep"` (docstatus `fillArgs`, import labels `fmt`): an absent (undefined) argument leaves `{n}` in the
 *   text, so a translator sees it; anything else is written with String().
 * Framework-free (src/lib).
 */
export function fillPositional(template: string, args: readonly unknown[], options: { missing?: "empty" | "keep" } = {}): string {
  const keep = options.missing === "keep";
  return template.replace(/\{(\d+)\}/g, (m, i: string) => {
    const v = args[Number(i)];
    if (keep) return v !== undefined ? String(v) : m;
    return String(v ?? "");
  });
}
