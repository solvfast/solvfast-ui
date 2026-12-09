/**
 * 0.12.0-record.5 (dedup): the package's one "#RGB" / "#RRGGBB" parser. Was three: theme/brand.ts (6 digits only —
 * "#fff" read as rgb(0, 15, 255)), theme/workspaceBackground.ts (3 or 6 digits) and record/lifecycle.ts (3 or 6, strict).
 * Framework-free (src/lib).
 */

/** "#RGB" / "#RRGGBB" (the "#" optional) → [r, g, b] 0–255. Not a hex colour → `fallback` (default black, as before). */
export function hexToRgb(hex: string | null | undefined, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  let h = String(hex ?? "").trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) {
    // the old parsers' leniency: parseInt of whatever is there (a bad value reads as black, never throws)
    const n = parseInt(h || "0", 16);
    if (Number.isNaN(n)) return fallback;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [r, g, b] 0–255 → [hue°, saturation 0–1, lightness 0–1] (unrounded). */
export function rgbToHsl([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const r = r8 / 255, g = g8 / 255, b = b8 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
