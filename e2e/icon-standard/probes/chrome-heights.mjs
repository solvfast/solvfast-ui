// Requirement 8 evidence: at a touch width, the heights of headers ([data-sf-header] rows, the app top bar), the phone
// bottom nav, sticky / fixed bars and the record Details sheet trigger, base vs after.
//   node e2e/icon-standard/probes/chrome-heights.mjs <base url> <after url> [width=390]
import { launch, openTarget } from "../common.mjs";
const [,, A, B, W = "390"] = process.argv;
const TARGETS = [{ id: "app-shell-demo", route: "#/demo/app-shell" }, { id: "record-page-crm" }, { id: "ref-sayr" }, { id: "ref-list" }, { id: "responsive-headers" }, { id: "page-header" }];
const browser = await launch();
const measure = (page) => page.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const box = (e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}×${Math.round(r.height)}`; };
  const out = {};
  out.headers = [...document.querySelectorAll("[data-sf-header]")].filter(vis).map(box).join(" ");
  out.topbar = [...document.querySelectorAll("header")].filter(vis).slice(0, 2).map(box).join(" ");
  out.bottomNav = [...document.querySelectorAll("nav")].filter((e) => vis(e) && getComputedStyle(e).position === "fixed").map(box).join(" ");
  out.sticky = [...document.querySelectorAll("body *")].filter((e) => vis(e) && ["sticky", "fixed"].includes(getComputedStyle(e).position) && !e.closest("nav")).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}:${box(e)}`).join(" ");
  out.details = [...document.querySelectorAll("[data-record-aside-open]")].filter(vis).map(box).join(" ");
  return out;
});
for (const t of TARGETS) for (const lang of ["en", "ar"]) {
  const row = {};
  for (const [k, base] of [["before", A], ["after", B]]) {
    const { ctx, page } = await openTarget(browser, base, t, { width: +W, height: 844, touch: true, lang, theme: "light" });
    row[k] = await measure(page); await ctx.close();
  }
  for (const f of Object.keys(row.before)) if (row.before[f] || row.after[f])
    console.log(`${t.id}\t${lang}\t${f}\t${row.before[f] || "-"}\t→ ${row.after[f] || "-"}${row.before[f] === row.after[f] ? "" : "  (changed)"}`);
}
await browser.close();
