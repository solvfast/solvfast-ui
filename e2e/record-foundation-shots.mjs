// 0.12.0 P1 record foundation — screenshots and layout measures of the record pages on the BUILT Showcase
// (browser-simulated: headless Chromium + the Showcase's simulated Frappe site / fake Sayr engine).
//   CHROME=… node e2e/record-foundation-shots.mjs http://127.0.0.1:5195/ <shotsDir>
// Per page × width (1440, 390 touch) × theme × language: a screenshot of the first record page, and the measures —
// page errors, sideways overflow, the 390 toolbar's overflow, and how many record pages / Back buttons / header cards.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5195/";
const SHOTS = process.argv[3] ?? "shots";
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const PAGES = [
  // record.5: #record-page-crm and #ref-sayr redirect to the Record Page (generic / sayr binding), listed below
  { id: "ref-record-generic", hash: "ref-record", variant: "generic" },
  { id: "ref-record-frappe-page", hash: "ref-record", variant: "frappe" }, // 0.12.0 P2: the Frappe binding is FrappeRecordPage
  { id: "ref-record-sayr", hash: "ref-record", variant: "sayr" },
];
const out = [];
for (const pg of PAGES) for (const width of [1440, 390]) for (const theme of ["light", "dark"]) for (const lang of ["en", "ar"]) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 1000 }, hasTouch: phone, isMobile: phone, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, t, v]) => {
    if (!location.protocol.startsWith("http") || sessionStorage.getItem("seeded")) return;
    localStorage.clear();
    localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", t);
    if (v) localStorage.setItem("sfui-showcase-record-variant", v);
    sessionStorage.setItem("seeded", "1");
  }, [lang, theme, pg.variant ?? null]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console ${m.text()}`); });
  await page.goto(`${BASE}#${pg.hash}`);
  const rec = page.locator("[data-record-page]").first();
  let found = true;
  try { await rec.waitFor({ timeout: 20_000 }); await page.locator("[data-record-header]").first().waitFor({ timeout: 20_000 }); } catch { found = false; }
  await page.waitForTimeout(1200);
  const m = await page.evaluate(() => {
    const root = document.querySelector("[data-record-page]");
    const tb = root?.querySelector("[data-sf-header='record-toolbar']") ?? root?.firstElementChild;
    const acts = root?.querySelector("[data-record-toolbar-actions]");
    return {
      variant: document.querySelector("[data-record-variant]")?.getAttribute("data-record-variant") ?? null,
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      toolbarOverflow: tb ? tb.scrollWidth - tb.clientWidth : null,
      toolbarActionsOverflow: acts ? acts.scrollWidth - acts.clientWidth : null,
      recordPages: root ? root.ownerDocument.querySelectorAll("[data-record-page]").length : 0,
      backInFirst: root ? root.querySelectorAll("[data-header-back], button:has(> svg) ").length : 0,
      headerCards: root ? root.querySelectorAll("[data-record-header]").length : 0,
      railCards: root ? root.querySelectorAll("[data-rail-card]").length : 0,
      detailsButton: !!root?.querySelector("[data-record-aside-open]"),
      frameToolbar: !!root?.querySelector("[data-form-toolbar='frame']"),
      dir: document.documentElement.dir,
      dark: document.documentElement.classList.contains("dark"),
    };
  });
  const file = path.join(SHOTS, `${pg.id}-${width}-${theme}-${lang}.png`);
  if (found) { await rec.scrollIntoViewIfNeeded(); await rec.screenshot({ path: file }); }
  else await page.screenshot({ path: file });
  out.push({ page: pg.id, width, theme, lang, found, ...m, errors });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(SHOTS, "measures.json"), JSON.stringify(out, null, 1));
for (const r of out) console.log(`${r.found ? "ok " : "MISS"} ${r.page} ${r.width} ${r.theme} ${r.lang} variant=${r.variant} docOv=${r.docOverflow} tbOv=${r.toolbarOverflow}/${r.toolbarActionsOverflow} pages=${r.recordPages} headers=${r.headerCards} rail=${r.railCards} details=${r.detailsButton} frameTb=${r.frameToolbar} errs=${r.errors.length}`);
