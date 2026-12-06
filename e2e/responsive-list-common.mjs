// Shared bits of the R3 responsive-list e2e (Scenarios A–D). The page under test is the Showcase's
// `showcase/src/pages/responsive-list.tsx` (SHOWCASE wires it as `#responsive-list`), or any page that renders it.
import { chromium } from "playwright-core";
export const CHROME = process.env.CHROME ?? "/home/frappe/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
export const PHONES = [360, 375, 390, 414, 430];
export async function launch() { return chromium.launch({ executablePath: CHROME, headless: true }); }
export async function open(browser, url, { width = 390, lang = "en", theme = "light" } = {}) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: phone, hasTouch: phone, reducedMotion: "reduce" });
  await ctx.addInitScript(([t, l]) => { for (const k of ["sfui-showcase-theme", "sf-theme", "app_theme"]) localStorage.setItem(k, t); for (const k of ["sfui-showcase-lang", "sf-lang", "app_lang"]) localStorage.setItem(k, l); }, [theme, lang]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-testid=rl-list] [data-list-rows] [data-row-index], [data-testid=rl-list] [data-card]", { timeout: 20000 });
  return { ctx, page, errors };
}
let failures = 0;
export function check(ok, label) { if (!ok) failures++; console.log(`${ok ? "✔" : "✖"} ${label}`); }
export function done() { console.log(failures ? `${failures} check(s) failed` : "all checks passed"); process.exit(failures ? 1 : 0); }
