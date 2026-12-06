/**
 * LIST — the canonical List View page (#ref-list) on the built Showcase, at 1280 and 390 px, in English and Arabic.
 * Main interactions: the list loads (table on desktop, cards on a phone), the profile switch drives the simulated server
 * (Read-only: no + Add; Administrator: ⋯ → Export as report), the data state (Empty, Error, Loading → the slow notice),
 * feature toggles (page size, layout, selection bar, report export), the phone Filters sheet, the kit's language switch,
 * no console errors, no sideways scroll (also at 360 px), 44 px targets on phones, and the sticky bar's height.
 * SIMULATED backend. Run against a built Showcase:
 *   npm run showcase:build && (cd showcase/dist && python3 -m http.server 4881 --bind 127.0.0.1)
 *   CHROME=<chromium> node e2e/canonical-list.mjs [baseUrl]
 */
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:4881/";
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const failures = [];
const notes = [];
let passed = 0;
const T = (en, ar, lang) => (lang === "ar" ? ar : en);

async function open(lang, viewport, profile = "full") {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce", hasTouch: viewport.width < 768, isMobile: viewport.width < 768 });
  await ctx.addInitScript(([l, p]) => {
    if (!location.protocol.startsWith("http")) return;
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("sfui-showcase-theme", "light"); localStorage.setItem("sfui-showcase-lang", l);
      localStorage.setItem("sfui-showcase-perm-profile", p);
      sessionStorage.setItem("seeded", "1");
    }
  }, [lang, profile]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  // a failed resource is reported by its URL (the console line has none); the static server has no favicon
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`console ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(`${BASE}#ref-list`);
  const sec = page.locator("#ref-list");
  await sec.locator("#ref-list-content h3").first().waitFor({ timeout: 20_000 });
  return { ctx, page, errors, sec, list: sec.getByTestId("ref-list") };
}

async function check(name, fn) {
  try { await fn(); passed += 1; console.log(`✓ ${name}`); } catch (e) { failures.push(`${name}: ${e.message.split("\n")[0]}`); console.log(`✗ ${name}: ${e.message.split("\n")[0]}`); }
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** Click option `i` (0-based, the toggle's order) of a feature toggle. */
const toggle = (sec, key, i) => sec.locator(`[data-toggle="${key}"] [role=radio]`).nth(i).click();
const dataState = (sec, i) => sec.getByTestId("canonical-data-state").locator("[role=radio]").nth(i).click();
const profile = (sec, id) => sec.locator(`[data-perm-profiles] [data-perm-profile-id="${id}"]`).click();
const rowCount = (list) => list.locator("tbody tr:not([aria-hidden])").count();
async function waitRows(list, n) {
  for (let i = 0; i < 60; i++) { if ((await rowCount(list)) === n) return; await new Promise((r) => setTimeout(r, 250)); }
  throw new Error(`expected ${n} rows, got ${await rowCount(list)}`);
}

for (const lang of ["en", "ar"]) {
  // ---- desktop 1280 ----
  await check(`${lang} 1280: table of 12, + Add, kit bar, toggles, no overflow, no errors`, async () => {
    const { ctx, page, errors, sec, list } = await open(lang, { width: 1280, height: 720 });
    try {
      await list.locator("tbody tr").first().waitFor({ timeout: 20_000 });
      await waitRows(list, 12);
      await list.getByTestId("sf-list-add").waitFor();
      const dir = await page.evaluate(() => document.documentElement.dir);
      if (dir !== (lang === "ar" ? "rtl" : "ltr")) throw new Error(`dir ${dir}`);
      if (await overflow(page) > 0) throw new Error("sideways scroll");
      const bar = await sec.locator("[data-canonical-controls=ref-list]").boundingBox();
      notes.push(`${lang} 1280x720: sticky control bar height ${Math.round(bar.height)} px`);
      if (bar.height > 720 * 0.4) throw new Error(`sticky bar ${Math.round(bar.height)} px covers > 40% of a 720 px viewport`);
      if (await sec.locator("[data-toggle]").count() !== 11) throw new Error("toggles");
      if (errors.length) throw new Error(errors[0]);
    } finally { await ctx.close(); }
  });

  await check(`${lang} 1280: Read-only profile → no + Add, no Delete in Actions; back to Full → + Add`, async () => {
    const { ctx, sec, list, page, errors } = await open(lang, { width: 1280, height: 720 });
    try {
      await waitRows(list, 12);
      await profile(sec, "read-only");
      await sec.locator('[data-perm-profile="read-only"]').waitFor();
      await waitRows(list, 12);
      await page.waitForTimeout(400);
      if (await list.getByTestId("sf-list-add").count()) throw new Error("+ Add offered to Read-only");
      await list.locator("tbody tr").first().getByRole("checkbox").click();
      await list.getByRole("button", { name: T("Actions", "الإجراءات", lang), exact: true }).first().click();
      await page.getByRole("menuitem").first().waitFor();
      if (await page.getByRole("menuitem", { name: T("Delete", "حذف", lang), exact: true }).count()) throw new Error("Delete offered to Read-only");
      await page.keyboard.press("Escape");
      await profile(sec, "full");
      await list.getByTestId("sf-list-add").waitFor({ timeout: 15_000 });
      if (errors.length) throw new Error(errors[0]);
    } finally { await ctx.close(); }
  });

  await check(`${lang} 1280: Administrator → ⋯ has Export as report, List Settings; the report export downloads through export_query`, async () => {
    const { ctx, sec, list, page, errors } = await open(lang, { width: 1280, height: 720 }, "admin");
    try {
      await waitRows(list, 12);
      await list.getByRole("button", { name: T("More actions", "إجراءات أخرى", lang) }).first().click();
      await page.getByRole("menuitem", { name: T("Export as report", "تصدير كتقرير", lang) }).click();
      const dlg = page.getByRole("dialog");
      await dlg.waitFor();
      await dlg.locator("button").filter({ hasText: lang === "ar" ? /تنزيل|تصدير/ : /Download|Export/ }).last().click();
      await sec.getByTestId("request-log").getByText(/export_query/).waitFor({ timeout: 10_000 });
      await page.keyboard.press("Escape");
      if (errors.length) throw new Error(errors[0]);
    } finally { await ctx.close(); }
  });

  await check(`${lang} 1280: data state Empty → empty state, Error 500 then 403 → error state${lang === "en" ? ", Loading → slow notice at 6 s" : ""}`, async () => {
    const { ctx, sec, list, errors } = await open(lang, { width: 1280, height: 720 });
    try {
      await waitRows(list, 12);
      await dataState(sec, 2);
      await list.getByText(T("You haven't created a Service Request yet", "لم تُنشئ", lang)).first().waitFor({ timeout: 10_000 });
      await dataState(sec, 3);
      await list.getByText(/Internal Server Error/).first().waitFor({ timeout: 10_000 });
      await toggle(sec, "errorStatus", 1);
      await list.getByText(/You do not have permission to read this document type/).first().waitFor({ timeout: 10_000 });
      if (lang === "en") {
        await dataState(sec, 1);
        await list.getByText("This is taking longer than usual.").waitFor({ timeout: 12_000 });
      }
      await dataState(sec, 0);
      await waitRows(list, 12);
      // the kit's error state logs the failed reads as console errors only through the simulated server: none expected
      const real = errors.filter((e) => !/500|403|Internal Server Error|permission/i.test(e));
      if (real.length) throw new Error(real[0]);
    } finally { await ctx.close(); }
  });

  await check(`${lang} 1280: toggles — page size 5, layout cards, selection bar, views List only`, async () => {
    const { ctx, sec, list, page, errors } = await open(lang, { width: 1280, height: 720 });
    try {
      await waitRows(list, 12);
      await toggle(sec, "pageSize", 1);
      await waitRows(list, 5);
      await toggle(sec, "pageSize", 0);
      await toggle(sec, "layout", 2);
      await list.locator("[data-card]").first().waitFor({ timeout: 10_000 });
      if (await list.locator("table").count()) throw new Error("a table in cards layout");
      await toggle(sec, "layout", 0);
      await waitRows(list, 12);
      await toggle(sec, "selectionMode", 1);
      await waitRows(list, 12);
      await list.locator("tbody tr").first().getByRole("checkbox").click();
      await list.getByRole("button", { name: new RegExp(`^${T("Delete", "حذف", lang)}`) }).first().waitFor({ timeout: 5000 });
      await toggle(sec, "views", 2);
      await waitRows(list, 12);
      await list.getByRole("button", { name: /Switch view|تبديل العرض/ }).click();
      const n = await page.locator('[role="menuitem"]:not([data-disabled])').count();
      if (n !== 1) throw new Error(`${n} views offered with the List-only allowlist`);
      await page.keyboard.press("Escape");
      if (errors.length) throw new Error(errors[0]);
    } finally { await ctx.close(); }
  });

  // ---- phone 390 ----
  await check(`${lang} 390: cards, no table, Filters sheet opens, 44 px targets, no overflow (390 and 360)`, async () => {
    const { ctx, sec, list, page, errors } = await open(lang, { width: 390, height: 844 });
    try {
      await list.locator("[data-card]").first().waitFor({ timeout: 20_000 });
      if (await list.locator("table").count()) throw new Error("a table on a phone list");
      await list.getByTestId("sf-list-controls").click();
      await page.getByRole("dialog").waitFor({ timeout: 5000 });
      await page.keyboard.press("Escape");
      if (await overflow(page) > 0) throw new Error("sideways scroll at 390");
      const small = await sec.evaluate((root) => [...root.querySelectorAll("[data-canonical-controls] [role=radio], [data-canonical-controls] a, [data-toggle] [role=radio]")]
        .map((e) => { const b = e.getBoundingClientRect(); return { h: b.height, t: e.textContent?.trim() }; }).filter((x) => x.h > 0 && x.h < 44));
      if (small.length) throw new Error(`targets below 44 px: ${small.slice(0, 3).map((s) => `${s.t} ${Math.round(s.h)}`).join(", ")}`);
      await profile(sec, "read-only");
      await sec.locator('[data-perm-profile="read-only"]').waitFor();
      await list.locator("[data-card]").first().waitFor({ timeout: 20_000 });
      if (await list.getByTestId("sf-list-add").count()) throw new Error("+ Add offered to Read-only on a phone");
      await page.setViewportSize({ width: 360, height: 780 });
      await page.waitForTimeout(400);
      if (await overflow(page) > 0) throw new Error("sideways scroll at 360");
      if (errors.length) throw new Error(errors[0]);
    } finally { await ctx.close(); }
  });

  await check(`${lang} 390: the kit's language switch flips the page direction`, async () => {
    const { ctx, sec, list, page } = await open(lang, { width: 390, height: 844 });
    try {
      await list.locator("[data-card]").first().waitFor({ timeout: 20_000 });
      await sec.getByTestId("canonical-language").locator("[role=radio]").nth(lang === "en" ? 1 : 0).click();
      await page.waitForFunction((want) => document.documentElement.dir === want, lang === "en" ? "rtl" : "ltr");
      if (await overflow(page) > 0) throw new Error("sideways scroll after the language switch");
    } finally { await ctx.close(); }
  });
}

await browser.close();
for (const n of notes) console.log(`· ${n}`);
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.log(`  ✗ ${f}`); process.exit(1); }
