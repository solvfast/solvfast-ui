// Probe (0.12.0-record.2 List View check): every element of a Showcase section — its box relative to the section and its
// computed style — in two builds, compared in DOM order. Same DOM + same styles ⇒ a pixel difference comes from the
// page around the section (its position under the page's backgrounds / backdrop blur), not from the components.
//   node e2e/icon-standard/probes/style-diff.mjs <baseA> <baseB> <section,section…> [en|ar] [light|dark] [--ignore-class]
import { launch, openTarget } from "../common.mjs";
const [,, A, B, ids, lang = "en", theme = "dark"] = process.argv.filter((x) => !x.startsWith("--"));
const NOCLASS = process.argv.includes("--ignore-class"); // compare boxes and computed styles only (a class respelling that renders the same is not a difference)
const PROPS = ["color", "backgroundColor", "backgroundImage", "borderTopColor", "borderTopWidth", "borderRadius", "boxShadow", "opacity", "backdropFilter", "filter", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "width", "height", "transform", "outlineColor"];
const b = await launch();
let diffs = 0;
for (const id of ids.split(",")) {
  const snap = {};
  for (const [k, base] of [["a", A], ["b", B]]) {
    const { ctx, page } = await openTarget(b, base, { id }, { width: 1440, height: 900, touch: false, lang, theme });
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.mouse.move(0, 899);
    await page.waitForTimeout(300);
    snap[k] = await page.evaluate(([id, PROPS, NOCLASS]) => {
      const root = document.getElementById(id); const r0 = root.getBoundingClientRect();
      return [...root.querySelectorAll("*")].map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        return `${e.tagName}|${NOCLASS ? "" : (e.getAttribute("class") || "").slice(0, 60)}|${Math.round(r.left - r0.left)},${Math.round(r.top - r0.top)},${Math.round(r.width)},${Math.round(r.height)}|${PROPS.map((p) => cs[p]).join("|")}|${e.children.length ? "" : (e.textContent || "").trim().slice(0, 30)}`; });
    }, [id, PROPS, NOCLASS]);
    await ctx.close();
  }
  const n = Math.max(snap.a.length, snap.b.length); let d = 0;
  for (let i = 0; i < n; i++) if (snap.a[i] !== snap.b[i]) { if (d < 4) console.log(`  ${id}[${i}]\n    a ${snap.a[i]}\n    b ${snap.b[i]}`); d++; }
  console.log(`${id} ${lang} ${theme}: ${snap.a.length} / ${snap.b.length} elements, ${d} differ`);
  diffs += d;
}
await b.close();
process.exit(diffs ? 1 : 0);
