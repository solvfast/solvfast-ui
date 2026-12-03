// Scenario F (0.11.0 final acceptance, LIST) — Browser Forward after the Scenario B round trip, and no extra history entry
// from opening the Filters sheet (phone 390 + desktop 1280, EN/AR).
//   node e2e/responsive-list-f.mjs "<showcase url>#responsive-list"
// Filtered list → record → linked record → Back → Back → Forward → Forward lands on the linked record again; Back from there
// returns to the record; opening and closing the Filters sheet adds no history entry. Browser-simulated.
import { launch, open, check, done } from "./responsive-list-common.mjs";
const url = process.argv[2];
const browser = await launch();
for (const width of [390, 1280]) for (const lang of ["en", "ar"]) {
  const { ctx, page } = await open(browser, url, { width, lang });
  const list = page.locator("[data-testid=rl-list]");
  await list.locator("input").first().fill("visa"); // phone: type=search; desktop: a text input with the same label
  await page.waitForFunction(() => location.search.includes("_q=visa"));
  const len0 = await page.evaluate(() => history.length);
  if (width < 768) {
    await list.getByTestId("sf-list-controls").click();
    await page.getByTestId("sf-list-sheet").waitFor();
    await page.keyboard.press("Escape");
    check(await page.evaluate(() => history.length) === len0, `F ${width} ${lang}: the Filters sheet adds no history entry`);
  }
  const listUrl = await page.evaluate(() => location.href);
  await list.locator(width < 768 ? "[data-card]" : "[data-list-rows] [data-row-index]").first().click();
  await page.getByTestId("rl-record").waitFor();
  const recordUrl = await page.evaluate(() => location.href);
  await page.getByTestId("rl-linked").click();
  await page.getByTestId("rl-linked-record").waitFor();
  const linkedUrl = await page.evaluate(() => location.href);
  await page.goBack(); await page.getByTestId("rl-record").waitFor();
  await page.goBack(); await list.locator("[data-card], [data-list-rows] [data-row-index]").first().waitFor();
  check(await page.evaluate(() => location.href) === listUrl, `F ${width} ${lang}: Back, Back → the filtered list`);
  await page.goForward(); await page.getByTestId("rl-record").waitFor();
  check(await page.evaluate(() => location.href) === recordUrl, `F ${width} ${lang}: Forward → the record`);
  await page.goForward(); await page.getByTestId("rl-linked-record").waitFor();
  check(await page.evaluate(() => location.href) === linkedUrl, `F ${width} ${lang}: Forward → the linked record`);
  await page.getByTestId("rl-back").click(); await page.getByTestId("rl-record").waitFor();
  check(await page.evaluate(() => location.href) === recordUrl, `F ${width} ${lang}: in-app Back after Forward → the record (one step)`);
  await ctx.close();
}
await browser.close();
done();
