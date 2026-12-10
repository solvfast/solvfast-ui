/** FR-NAV-04: `find_page` over the app's Site Map — word and prefix matches on title, keywords, description and field
 *  labels, Arabic letter forms folded (أ/إ/آ → ا, ة → ه, ى → ي, the article "ال" and tashkeel dropped). */
import type { SiteMapEntry } from "./types";

export function fold(s: string): string {
  return s.toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
const words = (s: string) => fold(s).split(" ").filter(Boolean).map((w) => (w.length > 3 && w.startsWith("ال") ? w.slice(2) : w));

export interface PageMatch { route: string; title: string; score: number; fields?: SiteMapEntry["fields"] }

export function findPage(siteMap: readonly SiteMapEntry[], query: string, limit = 5): PageMatch[] {
  const q = words(query);
  if (!q.length) return [];
  const scored = siteMap.map((e) => {
    const parts: [string, number][] = [[e.title, 3], ...(e.keywords ?? []).map((k): [string, number] => [k, 3]),
      [e.description ?? "", 1], ...(e.fields ?? []).flatMap((f): [string, number][] => [[f.label, 2], [f.hint ?? "", 1]]), [e.route, 1]];
    let score = 0;
    for (const w of q) {
      let best = 0;
      for (const [text, weight] of parts) {
        for (const t of words(text)) {
          if (t === w) best = Math.max(best, weight * 2);
          else if (t.startsWith(w) || (w.length >= 4 && w.startsWith(t) && t.length >= 3)) best = Math.max(best, weight);
        }
      }
      score += best;
    }
    // whole phrase in the title or a keyword
    const fq = fold(query);
    if ([e.title, ...(e.keywords ?? [])].some((k) => fold(k).includes(fq))) score += 4;
    return { route: e.route, title: e.title, score, fields: e.fields };
  });
  return scored.filter((m) => m.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
