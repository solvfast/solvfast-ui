// Scenario B — List → filter → record → linked record → Back → Back → refresh keeps the filters (phone 390, EN/AR).
//   node e2e/responsive-list-b.mjs "<showcase url>#responsive-list"
import { launch, open, check, done } from "./responsive-list-common.mjs";
const url = process.argv[2];
const browser = await launch();
for (const lang of ["en", "ar"]) {
  const { ctx, page } = await open(browser, url, { width: 390, lang });
  const list = page.locator("[data-testid=rl-list]");
  await list.getByRole("searchbox").fill("visa");
  await page.waitForFunction(() => location.search.includes("_q=visa"));
  // a filter through the sheet: sort by the first offered field, then close
  await list.getByTestId("sf-list-controls").click();
  const sheet = page.getByTestId("sf-list-sheet");
  await sheet.locator("[data-sort-selector=inline] button[aria-pressed]").first().click();
  await page.getByTestId("sf-list-sheet-done").click();
  await page.waitForFunction(() => location.search.includes("_sort="));
  const listUrl = await page.evaluate(() => location.search);
  const len0 = await page.evaluate(() => history.length);
  check(true, `B ${lang}: list URL ${decodeURIComponent(listUrl)}`);
  await list.locator("[data-card]").first().click();
  await page.getByTestId("rl-record").waitFor();
  await page.getByTestId("rl-linked").click();
  await page.getByTestId("rl-linked-record").waitFor();
  check(await page.evaluate(() => history.length) === len0 + 2, `B ${lang}: record + linked record are two history entries (refinements added none)`);
  check(await page.getByTestId("rl-back").getAttribute("data-can-go-back") === "true", `B ${lang}: Back is an in-app step`);
  await page.getByTestId("rl-back").click();
  await page.getByTestId("rl-record").waitFor();
  await page.getByTestId("rl-back").click();
  await page.locator("[data-testid=rl-list] [data-card]").first().waitFor();
  check(await page.evaluate(() => location.search) === listUrl, `B ${lang}: Back, Back → the same list URL`);
  check(await list.getByRole("searchbox").inputValue() === "visa", `B ${lang}: search restored`);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("[data-testid=rl-list] [data-card]").first().waitFor();
  check(await page.evaluate(() => location.search) === listUrl && await list.getByRole("searchbox").inputValue() === "visa", `B ${lang}: refresh keeps the filters, search and sort`);
  await ctx.close();
}
await browser.close();
done();
