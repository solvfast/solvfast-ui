// record.3 mobile density: a few sanity screenshots of the canonical record page (#ref-record) on the Showcase.
//   node e2e/record3-shots/shots.mjs <base-url> <prefix> [width] [lang] [theme] [binding] [--sheet]
// Phones (< 768) use a touch context (hasTouch + isMobile); 1440 a fine pointer. Prints a few geometry facts.
import { chromium } from "playwright-core";
import path from "node:path";
const [base, prefix, w = "390", lang = "en", theme = "light", binding = "frappe"] = process.argv.slice(2);
const sheet = process.argv.includes("--sheet");
const width = +w; const touch = width < 768;
const out = path.dirname(new URL(import.meta.url).pathname);
const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome` });
const ctx = await browser.newContext({ viewport: { width, height: touch ? 844 : 1000 }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
await ctx.addInitScript(([l, t, b]) => {
  localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", t);
  localStorage.setItem("sfui-showcase-record-variant", b); localStorage.setItem("sfui-showcase-perm-profile", "full");
}, [lang, theme, binding]);
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${base}#ref-record`);
const root = page.locator('#ref-record-content [data-testid="record-binding"]');
await root.locator("[data-record-header]").first().waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
await root.locator("[data-record-page]").first().evaluate((e) => { e.scrollIntoView({ block: "start" }); window.scrollBy(0, -130); });
await page.waitForTimeout(300);
if (sheet) { await root.locator("[data-record-aside-open]").first().click(); await page.waitForTimeout(900); }
const facts = await page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)}`; };
  return {
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    back: r("[data-record-page] [data-header-back]"), details: r("[data-record-aside-open]"),
    icon: r("[data-record-header-icon]"), tab: r("[data-record-page] [role=tab]"), edit: r("[data-record-page] [data-section-edit], [data-record-page] [data-sf-section-edit]"),
  };
});
console.log(JSON.stringify(facts));
const file = path.join(out, `${prefix}-${binding}-${width}-${lang}-${theme}${sheet ? "-sheet" : ""}.png`);
await page.screenshot({ path: file, fullPage: !sheet && !touch ? false : false });
console.log(file);
await browser.close();
