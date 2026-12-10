/**
 * 0.12 icon standard: the deliberate class changes of Button / DropdownMenuItem / SubTrigger, mapped back to their 0.11
 * spelling so a DOM capture recorded before the standard still proves "nothing else changed":
 *  - the 16 px icon default is zero-specificity (`[:where(&)_svg]:size-4`, was `[&_svg]:size-4`; items: `>svg`);
 *  - Button `size="icon"` / `"icon-sm"` carries the `sf-icon-button` hook.
 * Icon classes changed to keep rendering identical (`h-3.5 w-3.5` → `size-4` inside a Button) are listed per call site
 * in `iconClassFixes` (none may change anything but the spelling of a 16 px glyph).
 */
export function undoIconStandard(html: string, iconClassFixes: Array<[from: string, to: string]> = []): string {
  let h = html
    .replace(/\[:where\((&amp;|&)\)_svg\]:size-4/g, "[$1_svg]:size-4")
    .replace(/\[:where\((&amp;|&)\)(&gt;|>)svg\]:size-4/g, "[$1$2svg]:size-4")
    .replace(/(["\s])sf-icon-button /g, "$1")
    .replace(/ sf-icon-button(?=["\s])/g, "");
  for (const [from, to] of iconClassFixes) h = h.split(to).join(from);
  return h;
}
