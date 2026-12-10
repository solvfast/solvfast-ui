// Shared helpers of the icon-standard proofs (Showcase over a static server; Chromium via playwright-core).
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

export const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

export function chromiumPath() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = path.join(process.env.HOME || "", ".cache/ms-playwright");
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split("-")[1] - +a.split("-")[1]) : [];
  for (const d of c) { const p = path.join(dir, d, "chrome-linux64/chrome"); if (fs.existsSync(p)) return p; }
  return undefined;
}
export const launch = () => chromium.launch({ executablePath: chromiumPath(), args: ["--disable-gpu", "--font-render-hinting=none"] });

/** A Showcase target: a section id (opened with `#id`), or a full route; `open` = a trigger to click inside the section. */
export async function openTarget(browser, base, t, { width, height, touch, lang, theme }) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce", deviceScaleFactor: 1 });
  await ctx.addInitScript(([l, th]) => {
    localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", th);
    // freeze the clock so relative times ("2 minutes ago") render the same in both builds
    const fixed = new Date("2026-06-15T09:00:00Z").valueOf(); const RealDate = Date;
    // eslint-disable-next-line no-global-assign
    Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
  }, [lang, theme]);
  const page = await ctx.newPage();
  await page.goto(t.route ? `${base}${t.route}` : `${base}#${t.id}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(t.route ? 900 : 1500);
  await page.addStyleTag({ content: "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;caret-color:transparent!important}" });
  if (t.open) {
    const trig = page.locator(t.route ? t.open : `#${t.id}-content ${t.open}`).first();
    await trig.scrollIntoViewIfNeeded();
    await trig.click({ timeout: 8000 });
    await page.waitForTimeout(700);
  }
  return { ctx, page };
}

export async function pool(jobs, n) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => { while (i < jobs.length) { const j = jobs[i++]; await j(); } }));
}
