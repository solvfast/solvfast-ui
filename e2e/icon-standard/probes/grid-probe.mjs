// Probe (DS-1 follow-up): the DataGrid row-action buttons' 44 x 44 hit boxes at a touch width — the 7 x 7 lattice, and the
// grid container's / table's / cells' widths.  node e2e/icon-standard/probes/grid-probe.mjs <base> <section> <width> [lang]
import { launch, openTarget } from "../common.mjs";
const [,, base, id, width, lang = "en"] = process.argv;
const b = await launch();
const { ctx, page } = await openTarget(b, base, { id }, { width: +width, height: 1024, touch: true, lang, theme: "light" });
const out = await page.evaluate(async () => {
  const res = [];
  for (const e of document.querySelectorAll('button[aria-label^="Row "][aria-label$=" actions"], button[aria-label*="إجراءات"]')) {
    e.scrollIntoView({ block: "center", inline: "center" });
    await new Promise((r) => requestAnimationFrame(() => r()));
    const r = e.getBoundingClientRect(); const C = e.closest(".overflow-x-auto"); const T = e.closest("table"); const td = e.closest("td");
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const miss = [];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const dx = -21 + 7 * i, dy = -21 + 7 * j; const h = document.elementFromPoint(cx + dx, cy + dy); if (!(h === e || e.contains(h))) miss.push([dx, dy]); }
    res.push({ label: e.getAttribute("aria-label"), miss, sw: C?.scrollWidth, cw: C?.clientWidth, sl: C?.scrollLeft, table: Math.round(T.getBoundingClientRect().width * 10) / 10, td: Math.round(td.getBoundingClientRect().width * 10) / 10, cell: [Math.round(td.getBoundingClientRect().right - r.right), Math.round(td.getBoundingClientRect().bottom - r.bottom)] });
  }
  return res;
});
for (const o of out) console.log(JSON.stringify(o));
await ctx.close(); await b.close();
