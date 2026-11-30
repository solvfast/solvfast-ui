// Scenario A — no horizontal overflow and stacked cards on phones (360–430, EN/AR, light/dark); the table at 768+.
//   node e2e/responsive-list-a.mjs "<showcase url>#responsive-list"
import { launch, open, check, done, PHONES } from "./responsive-list-common.mjs";
const url = process.argv[2];
const browser = await launch();
for (const width of [...PHONES, 768, 1280]) for (const lang of ["en", "ar"]) for (const theme of width === 390 || width === 1280 ? ["light", "dark"] : ["light"]) {
  const { ctx, page, errors } = await open(browser, url, { width, lang, theme });
  const m = await page.evaluate(() => {
    const list = document.querySelector("[data-testid=rl-list]");
    const sx = [...list.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowX));
    const out = [...list.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); });
    return { doc: document.documentElement.scrollWidth, vw: innerWidth, cards: list.querySelectorAll("[data-layout=cards] [data-card]").length, tables: list.querySelectorAll("table").length,
      sx: sx.length, out: out.length, phoneBar: !!list.querySelector("[data-list-toolbar=phone]"), title: list.querySelector("[data-card-title]")?.textContent?.length ?? 0 };
  });
  const phone = width < 768;
  check(m.doc <= m.vw && m.out === 0, `A ${width} ${lang} ${theme}: page ${m.doc}/${m.vw}px, ${m.out} elements outside the viewport`);
  if (phone) check(m.cards > 0 && m.tables === 0 && m.sx === 0 && m.phoneBar && m.title > 0, `A ${width} ${lang} ${theme}: ${m.cards} cards, ${m.tables} tables, ${m.sx} sideways scrollers, phone toolbar ${m.phoneBar}`);
  else check(m.tables === 1 && m.cards === 0, `A ${width} ${lang} ${theme}: desktop table unchanged (${m.tables} table)`);
  check(errors.length === 0, `A ${width} ${lang} ${theme}: no page errors ${errors.join(" | ").slice(0, 120)}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-${width}-${lang}-${theme}.png` });
  await ctx.close();
}
await browser.close();
done();
