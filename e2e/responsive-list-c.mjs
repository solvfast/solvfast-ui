// Scenario C — the phone filter sheet: apply a filter, the REAL request params (the simulator's request log), sort, clear,
// secondary actions. 390 px, EN/AR.   node e2e/responsive-list-c.mjs "<showcase url>#responsive-list"
import { launch, open, check, done } from "./responsive-list-common.mjs";
const url = process.argv[2];
const browser = await launch();
const lastGet = (page) => page.evaluate(() => { const c = (window.__sfSimCalls?.() ?? []).filter((x) => x.method === "frappe.desk.reportview.get"); return c.at(-1)?.args ?? null; });
for (const lang of ["en", "ar"]) {
  const { ctx, page } = await open(browser, url, { width: 390, lang });
  const list = page.locator("[data-testid=rl-list]");
  await list.getByTestId("sf-list-controls").click();
  const sheet = page.getByTestId("sf-list-sheet");
  await sheet.waitFor();
  check(await sheet.locator("[data-filter-builder=inline]").count() === 1, `C ${lang}: filter editor in the sheet`);
  check(await sheet.locator("[data-sheet-section=saved]").count() === 1, `C ${lang}: saved filters in the sheet`);
  check(await sheet.locator("[data-sheet-section=more] button").count() >= 1, `C ${lang}: secondary actions (columns / ⋯) in the sheet`);
  // add a filter row (first field, default operator) and type a value
  await sheet.locator("[data-filter-builder=inline] button").filter({ hasText: /Add filter|إضافة/ }).click();
  const input = sheet.locator("[data-filter-row] input").first();
  if (await input.count()) await input.fill("visa");
  await page.waitForTimeout(800);
  const badge = await list.getByTestId("sf-list-controls").getAttribute("aria-label");
  check(/\(1\)/.test(badge ?? ""), `C ${lang}: active-filter indicator "${badge}"`);
  const g1 = await lastGet(page);
  check(!!g1 && String(g1.filters).includes("visa"), `C ${lang}: server request carries the filter ${String(g1?.filters).slice(0, 80)}`);
  await sheet.locator("[data-sort-selector=inline] button[aria-pressed]").nth(1).click();
  await page.waitForTimeout(600);
  const g2 = await lastGet(page);
  check(!!g2 && g2.order_by !== g1?.order_by, `C ${lang}: sort changes order_by → ${g2?.order_by}`);
  await page.getByTestId("sf-list-sheet-clear").click();
  await page.waitForTimeout(800);
  const g3 = await lastGet(page);
  check(!!g3 && !String(g3.filters).includes("visa"), `C ${lang}: Clear removes the filter from the request`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `C ${lang}: no horizontal overflow with the sheet open`);
  await ctx.close();
}
await browser.close();
done();
