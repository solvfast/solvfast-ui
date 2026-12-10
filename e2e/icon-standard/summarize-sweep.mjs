// Before / after table of two touch-sweep results (baseline build vs this build).
//   node e2e/icon-standard/summarize-sweep.mjs <base.json> <cur.json>  → markdown on stdout
import fs from "node:fs";
const [bf, cf] = process.argv.slice(2);
const B = JSON.parse(fs.readFileSync(bf, "utf8")), C = JSON.parse(fs.readFileSync(cf, "utf8"));
const stat = (d) => {
  const by = new Map();
  for (const r of d.rows) {
    const k = `${r.key} @${r.width}`;
    const e = by.get(k) ?? { runs: 0, controls: 0, hooked: 0, sizes: new Map(), glyphs: new Set(), minHit: Infinity, failCtl: 0, corner: 0, langs: new Set() };
    e.runs++; e.langs.add(r.lang);
    for (const c of r.controls ?? []) {
      e.controls++; if (c.hook) e.hooked++;
      const s = `${c.w}×${c.h}`; e.sizes.set(s, (e.sizes.get(s) ?? 0) + 1);
      if (c.glyph) e.glyphs.add(c.glyph);
      e.minHit = Math.min(e.minHit, Math.min(c.after ? Math.max(c.after.w, c.w) : c.w, c.after ? Math.max(c.after.h, c.h) : c.h));
      if (c.fails) e.failCtl++;
      if (c.corners) e.corner++;
    }
    by.set(k, e);
  }
  return by;
};
const sb = stat(B), sc = stat(C);
const fmtSizes = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => `${s}×${n}`).join(", ");
const lines = ["| target @width (en+ar) | icon-only | hooked before→after | visible before | visible after | glyphs before → after | min hit after | failing controls before → after |", "|---|---|---|---|---|---|---|---|"];
for (const k of [...new Set([...sb.keys(), ...sc.keys()])]) {
  const b = sb.get(k), c = sc.get(k);
  if (!c) continue;
  lines.push(`| ${k} | ${c.controls} | ${b?.hooked ?? "-"} → ${c.hooked} | ${b ? fmtSizes(b.sizes) : "-"} | ${fmtSizes(c.sizes)} | ${b ? [...b.glyphs].join(" ") : "-"} → ${[...c.glyphs].join(" ")} | ${c.minHit === Infinity ? "-" : c.minHit} | ${b?.failCtl ?? "-"} → ${c.failCtl} |`);
}
console.log(lines.join("\n"));
const tot = (s) => [...s.values()].reduce((a, e) => ({ controls: a.controls + e.controls, fail: a.fail + e.failCtl, hooked: a.hooked + e.hooked }), { controls: 0, fail: 0, hooked: 0 });
console.log(`\nTotals — before: ${JSON.stringify(tot(sb))}; after: ${JSON.stringify(tot(sc))}`);
