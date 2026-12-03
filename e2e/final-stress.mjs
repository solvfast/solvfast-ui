// 0.11.0 final acceptance (CORE) — the stress page (e2e/final-stress/) at every width × EN/AR × light/dark.
//
//   STRESS_OUT=<dir> npx vite build --config e2e/final-stress/vite.config.ts      # build once
//   node e2e/final-stress.mjs --base http://127.0.0.1:4863/stress/ [--out dir] [--widths …] [--jobs 4]
//
// Per run, the shared responsive checks over the whole page with every control under the coarse rule (A overflow,
// B beyond / masked, C one-line headers, D 44 px targets, M placeholder / empty menus, T small text warnings), plus:
//   S1 the "zero authorized actions" PageHeader draws no ⋯, no primary and no empty action row
//   S2 the toast (long EN/AR text + URL) is inside the viewport and wraps (no horizontal overflow)
//   S3 the SchedulingCalendar and the chart stay inside their blocks
// Browser-simulated (headless Chromium) — not a real device.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { check } from "./responsive-checks.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4863/stress/");
const WIDTHS = arg("widths", "360,375,390,414,430,768,1024t,1024,1280,1440").split(",");
const LANGS = arg("langs", "en,ar").split(",");
const THEMES = arg("themes", "light,dark").split(",");
const JOBS = Number(arg("jobs", "4"));
const OUT = arg("out", "");
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const report = [];
let failing = 0;
async function one(token, lang, theme) {
  const width = parseInt(token, 10), tablet = /t$/.test(token), coarse = width < 1024 || tablet;
  const height = width < 768 ? 844 : tablet ? 768 : width === 768 ? 1024 : 900;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const fails = [];
  let warns = [];
  try {
    await page.goto(`${BASE}?lang=${lang}&theme=${theme}`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForTimeout(1200);
    // the stress page has no "<id>-content" root: check the whole document, every block as an "all controls" area
    const r = await check(page, null, coarse, true, width < 768);
    fails.push(...r.fails); warns = r.warns;
    fails.push(...(await page.evaluate(() => {
      const f = [];
      const vw = document.documentElement.clientWidth, vh = innerHeight;
      const h = document.querySelector("[data-stress=header-denied]");
      if (h.querySelector("[data-header-overflow], [data-header-primary]")) f.push("S1 unauthorized header actions drawn");
      if (h.querySelector(".shrink-0.items-center.gap-2:empty")) f.push("S1 empty action row");
      for (const t of document.querySelectorAll("[data-sonner-toast]")) {
        const b = t.getBoundingClientRect();
        if (b.left < -1 || b.right > vw + 1 || b.bottom > vh + 1) f.push(`S2 toast outside the viewport [${Math.round(b.left)},${Math.round(b.right)},${Math.round(b.bottom)}]`);
        if (t.scrollWidth > t.clientWidth + 1) f.push("S2 toast text overflows");
      }
      for (const id of ["schedule", "stats"]) {
        const blk = document.querySelector(`[data-stress=${id}]`).getBoundingClientRect();
        for (const el of document.querySelectorAll(`[data-stress=${id}] .recharts-wrapper, [data-stress=${id}] [role=grid], [data-stress=${id}] table`)) {
          const b = el.getBoundingClientRect();
          if (b.width > 0 && (b.left < blk.left - 1 || b.right > blk.right + 1)) f.push(`S3 ${id}: ${el.className || el.tagName} outside its block`);
        }
      }
      return f;
    })));
    if (OUT && (width === 390 || width === 1280 || token === "1024t") && theme === "light") await page.screenshot({ path: path.join(OUT, `stress-${token}-${lang}.png`), fullPage: true });
  } catch (e) { fails.push(`error ${String(e).slice(0, 140)}`); }
  await ctx.close();
  const uniq = [...new Set(fails)];
  if (uniq.length) failing++;
  report.push({ width: token, lang, theme, fails: uniq, warns });
  console.log(`${uniq.length ? "✖" : "✔"} stress ${token} ${lang} ${theme}${uniq.length ? "\n    " + uniq.slice(0, 12).join("\n    ") + (uniq.length > 12 ? `\n    … +${uniq.length - 12}` : "") : ""}${warns.length ? ` (${warns.length} small-text warnings)` : ""}`);
}
const jobs = [];
for (const w of WIDTHS) for (const l of LANGS) for (const t of THEMES) jobs.push(() => one(w, l, t));
let i = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (i < jobs.length) await jobs[i++](); }));
await browser.close();
if (OUT) fs.writeFileSync(path.join(OUT, "stress.json"), JSON.stringify({ rows: report.length, failing, report }, null, 1));
console.log(`\n${report.length} rows: ${failing} failing`);
process.exit(failing ? 1 : 0);
