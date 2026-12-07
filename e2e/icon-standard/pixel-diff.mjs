// Desktop pixel identity (fine pointer, 1440 × 900, no touch): screenshots of Showcase sections in two builds, compared
// pixel by pixel (e2e/compare.py semantics: any channel delta counts; > 2/255 is "visible").
//   node e2e/icon-standard/pixel-diff.mjs --a http://127.0.0.1:5190/base/ --b http://127.0.0.1:5190/cur/ \
//        --out e2e/icon-standard/shots [--combos en-light,en-dark,ar-light] [--only id,id] [--jobs 3] [--flat-bg]
// Then: python3 e2e/icon-standard/compare-shots.py <out>/a <out>/b <out>/diff > results/pixel-diff.txt
import fs from "node:fs";
import path from "node:path";
import { arg, launch, openTarget, pool } from "./common.mjs";

const A = arg("a"), B = arg("b"), OUT = arg("out");
const COMBOS = arg("combos", "en-light,en-dark,ar-light,ar-dark").split(",").map((c) => c.split("-"));
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
const FLAT = process.argv.includes("--flat-bg");
export const SECTIONS = [
  { id: "app-shell-demo", route: "#/demo/app-shell" },
  { id: "app-shell" }, { id: "shell-parts" }, { id: "navigation-menu" }, { id: "breadcrumb" }, { id: "pagination" },
  { id: "ref-list" }, { id: "list-view" }, { id: "frappe-list-view" }, { id: "frappe-list" }, { id: "p35-list" }, { id: "adv-list" },
  { id: "record-page-crm" }, { id: "ref-record" }, { id: "ref-sayr" }, { id: "record-p35" }, { id: "frappe-record-actions" },
  { id: "frappe-form-sidebar" }, { id: "ref-form" }, { id: "frappe-forms" }, { id: "fields" }, { id: "core-fields" },
  { id: "type-config" }, { id: "page-header" }, { id: "button" }, { id: "tabs" }, { id: "menubar" }, { id: "release-010" },
  { id: "dropdown-menu", key: "dropdown-menu-open", open: "button[aria-haspopup=menu]", viewport: true },
  { id: "record-page-crm", key: "record-page-crm-menu", open: "button[aria-haspopup=menu]", viewport: true },
  { id: "ref-list", key: "ref-list-menu", open: "[data-testid=sf-list-menu]", viewport: true },
  { id: "dialog", key: "dialog-open", open: "[aria-haspopup=dialog]", viewport: true },
  { id: "sheet", key: "sheet-open", open: "button[aria-haspopup=dialog]", viewport: true },
  { id: "alert-dialog", key: "alert-dialog-open", open: ".p-6 button", viewport: true },
];

const browser = await launch();
for (const s of ["a", "b"]) fs.mkdirSync(path.join(OUT, s), { recursive: true });
const jobs = [];
for (const t of SECTIONS) {
  const key = t.key ?? t.id;
  if (ONLY && !ONLY.has(t.id) && !ONLY.has(key)) continue;
  for (const [lang, theme] of COMBOS) for (const [label, base] of [["a", A], ["b", B]]) jobs.push(async () => {
    const file = path.join(OUT, label, `${key}-${lang}-${theme}.png`);
    try {
      const { ctx, page } = await openTarget(browser, base, t, { width: 1440, height: 900, touch: false, lang, theme });
      try {
        // --flat-bg: without the body's page-relative gradients, so a section that moved on the page (content above it
        // changed) is compared on its own pixels (0.12.0-record.2 List View check)
        if (FLAT) await page.addStyleTag({ content: "html,body{background-image:none!important}" });
        await page.mouse.move(0, 899); // no hover state
        await page.waitForTimeout(300);
        if (t.route || t.viewport) await page.screenshot({ path: file });
        else {
          const el = page.locator(`#${t.id}`);
          await el.scrollIntoViewIfNeeded();
          await page.waitForTimeout(200);
          await el.screenshot({ path: file });
        }
      } finally { await ctx.close(); }
      console.log(`✔ ${label} ${key} ${lang} ${theme}`);
    } catch (e) { console.log(`✖ ${label} ${key} ${lang} ${theme} ${String(e).slice(0, 160)}`); }
  });
}
await pool(jobs, Number(arg("jobs", "3")));
await browser.close();
