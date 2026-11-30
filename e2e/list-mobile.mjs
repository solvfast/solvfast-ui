// The List View on a phone: at 360 and 390 px the list is STACKED CARDS (0.11.0-rc.4 default, owner decision R3 —
// replaces the rc.3 assertion "the table scrolls inside its card"), nothing scrolls sideways (neither the document nor
// the list), and the toolbar is the phone toolbar (search + one Filters button). Sear's default list and the
// playground's every-option list, in English and Arabic.
//   node e2e/list-mobile.mjs <url> [<url> …]      exits non-zero on a table, a sideways scroller or a too-wide page
import { chromium } from "playwright-core";
const CHROME = process.env.CHROME ?? "/home/frappe/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

const urls = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: CHROME });
let failed = false;
for (const base of urls) {
  for (const demo of ["", "&demo=features"]) {
    for (const width of [360, 390]) {
      for (const lang of ["en", "ar"]) {
        const ctx = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
        await ctx.addInitScript((l) => { localStorage.setItem("app_theme", "light"); localStorage.setItem("app_lang", l); }, lang);
        const page = await ctx.newPage();
        const res = await page.goto(`${base}?view=list${demo}`, { waitUntil: "networkidle" });
        if (!res?.ok()) { await ctx.close(); continue; }
        const { doc, cards, tables, scrollers, phoneBar } = await page.evaluate(() => {
          const list = document.querySelector("[data-list-rows]")?.closest(".sf-datagrid") ?? document.body;
          const sx = [...list.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowX));
          return { doc: document.documentElement.scrollWidth, cards: list.querySelectorAll("[data-layout=cards] [data-card]").length, tables: list.querySelectorAll("table").length,
            scrollers: sx.length, phoneBar: !!list.querySelector("[data-list-toolbar=phone]") };
        });
        const ok = doc <= width && cards > 0 && tables === 0 && scrollers === 0 && phoneBar;
        if (!ok) failed = true;
        console.log(`${ok ? "✔" : "✖"} ${base}${demo || " (default)"} ${width}px ${lang}: page ${doc}px, ${cards} cards, ${tables} tables, ${scrollers} sideways scrollers, phone toolbar ${phoneBar}`);
        await ctx.close();
      }
    }
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
