// Scenario E (0.11.0 final acceptance, LIST) — permissions × responsive on the Showcase Permissions Playground list
// (`#perm-<profile>` → section `ref-permissions-list`, FrappeViews over the simulated server for that user).
//   node e2e/responsive-list-e.mjs <showcase base url, e.g. http://127.0.0.1:4862/> [--quick]
// Per profile × width × language × theme: no page-level horizontal overflow; no "No actions available" / "No workflow
// actions" placeholder; read-only (print only) → Actions = Print only, no Export anywhere (⋯ menu, phone sheet);
// restricted (no export right) → no Export; full → checkboxes, an Actions trigger whose menu has ≥ 1 item;
// mixed records (1280 EN) → Delete of SR-0004 + SR-0005 reports SR-0005 refused. Browser-simulated (headless Chromium +
// the Showcase simulator) — never real-backend or real-device evidence.
import { launch, check, done } from "./responsive-list-common.mjs";
const base = (process.argv[2] ?? "http://127.0.0.1:4862/").replace(/#.*$/, "");
const quick = process.argv.includes("--quick");
const WIDTHS = quick ? [390, 1280] : [360, 375, 390, 414, 430, 768, 1024, 1280, 1440];
const browser = await launch();

async function openProfile(profile, width, lang, theme) {
  const coarse = width < 1024;
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, isMobile: width < 768, hasTouch: coarse, reducedMotion: "reduce" });
  await ctx.addInitScript(([t, l]) => { localStorage.setItem("sfui-showcase-theme", t); localStorage.setItem("sfui-showcase-lang", l); }, [theme, lang]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${base}#perm-${profile}`, { waitUntil: "networkidle" });
  const list = page.locator(`[data-perm-profile="${profile}"] [data-testid=perm-list]`).first();
  await list.waitFor({ timeout: 20000 });
  await list.scrollIntoViewIfNeeded();
  await list.locator("tbody tr td, [data-card]").first().waitFor({ timeout: 20000 });
  return { ctx, page, list, errors };
}
const overflow = (page) => page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
const placeholder = (page) => page.evaluate(() => /No actions available|No workflow actions|لا توجد إجراءات/.test(document.body.innerText));

async function menuNames(page, trigger) {
  await trigger.click();
  const menu = page.getByRole("menu").last();
  await menu.waitFor({ timeout: 5000 });
  const names = (await menu.getByRole("menuitem").allInnerTexts()).map((s) => s.trim());
  await page.keyboard.press("Escape");
  return names;
}

const PROFILES = quick ? ["full", "read-only", "restricted-actions"] : ["full", "read-only", "restricted-actions", "zero-transitions", "mixed-records"];
for (const profile of PROFILES) {
  for (const width of WIDTHS) {
    for (const lang of ["en", "ar"]) {
      for (const theme of width === 390 || width === 1280 ? ["light", "dark"] : ["light"]) {
        const tag = `E ${profile} ${width} ${lang} ${theme}`;
        let o;
        try { o = await openProfile(profile, width, lang, theme); } catch (e) { check(false, `${tag}: list rendered (${String(e).slice(0, 80)})`); continue; }
        const { ctx, page, list, errors } = o;
        check(await overflow(page) <= 1, `${tag}: no page-level horizontal overflow`);
        const boxes = await list.getByRole("checkbox").count();
        if (profile === "read-only") {
          // Lina (Support Viewer: read / report / print / select): Print is her only bulk action — the Actions menu, when a
          // row is checked, holds Print and nothing else (no Export, Edit, Assign, Delete…)
          check(await list.getByTestId("sf-list-actions").count() === 0, `${tag}: read-only → no Actions trigger before a selection`);
          if (boxes > 0) {
            await list.getByRole("checkbox").nth(width < 768 ? 0 : 1).click();
            const trig = list.getByTestId("sf-list-actions");
            await trig.waitFor({ timeout: 5000 }).catch(() => {});
            const items = (await trig.count()) ? await menuNames(page, trig.first()) : [];
            check(items.length > 0 && items.every((n) => /^(Print|طباعة)$/.test(n)), `${tag}: read-only → Actions = Print only (${items.join(", ")})`);
          }
        }
        if (profile === "full") {
          check(boxes > 0, `${tag}: full → checkboxes`);
          await list.getByRole("checkbox").nth(width < 768 ? 0 : 1).click();
          const trig = list.getByTestId("sf-list-actions");
          await trig.waitFor({ timeout: 5000 }).catch(() => {});
          if (await trig.count()) { const items = await menuNames(page, trig.first()); check(items.length > 0, `${tag}: full → Actions menu has ${items.length} item(s)`); }
          else check(false, `${tag}: full → Actions trigger after selecting`);
        }
        if (profile === "read-only" || profile === "restricted-actions") {
          const menu = list.getByTestId("sf-list-menu");
          if (width >= 768 && await menu.count()) check(!(await menuNames(page, menu.first())).some((n) => /^(Export|تصدير)$/.test(n)), `${tag}: no Export in the ⋯ menu`);
          else check(true, `${tag}: no ⋯ menu (nothing authorized) or phone layout`);
          if (width < 768) {
            await list.getByTestId("sf-list-controls").click();
            const sheet = page.getByTestId("sf-list-sheet");
            await sheet.waitFor();
            const more = sheet.locator("[data-sheet-section=more] [data-testid=sf-list-menu]");
            if (await more.count()) check(!(await menuNames(page, more.first())).some((n) => /^(Export|تصدير)$/.test(n)), `${tag}: sheet ⋯ has no Export`);
            check(await overflow(page) <= 1, `${tag}: no overflow with the sheet open`);
            await page.keyboard.press("Escape");
          }
        }
        check(!(await placeholder(page)), `${tag}: no "no actions" placeholder`);
        check(errors.length === 0, `${tag}: no page errors ${errors.slice(0, 1).join("")}`);
        await ctx.close();
      }
    }
  }
}

if (!quick) {
  // mixed records: Khaled owns SR-0004 (if_owner delete), not SR-0005 → the server refuses SR-0005; the outcome names it
  const { ctx, page, list } = await openProfile("mixed-records", 1280, "en", "light");
  const rowBox = (name) => list.locator("tbody tr", { hasText: name }).getByRole("checkbox");
  if (await rowBox("SR-0004").count() && await rowBox("SR-0005").count()) {
    await rowBox("SR-0004").click(); await rowBox("SR-0005").click();
    await list.getByTestId("sf-list-actions").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    const refused = await page.waitForFunction(() => /SR-0005/.test([...document.querySelectorAll("[role=status]")].map((e) => e.textContent).join(" ")), null, { timeout: 8000 }).then(() => true, () => false);
    check(refused, "E mixed-records: partly refused Delete names SR-0005 in the outcome line");
  } else check(false, "E mixed-records: SR-0004 and SR-0005 rows present");
  await ctx.close();
}
await browser.close();
done();
