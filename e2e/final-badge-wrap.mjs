// 0.11.0 final acceptance (CORE) — Badge squash detector, baseline-free.
//   node e2e/final-badge-wrap.mjs --base http://127.0.0.1:4863/fin4/ [--widths 360,390,768,1024] [--langs en,ar] [--out dir] [--jobs 3] [--only id,id]
// Badge's `[overflow-wrap:anywhere]` (for long e-mails, F-17) lowers its min-content to one character in any shrink-to-fit
// parent (a table cell — fixed 28c240c — or a shrinkable flex / grid child). A squashed badge shows a word broken across
// lines ("O-p-e-n"). For every visible Badge of every routes.ts section (and the phone record Details sheet), the text's
// line boxes are counted: more lines than words means a word was split — a failure. Long single tokens wider than the
// available space (e-mails, URLs) are allowed to wrap: a token longer than 24 characters is not counted as a word.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4863/fin4/");
const WIDTHS = arg("widths", "360,390,768,1024").split(",").map(Number);
const LANGS = arg("langs", "en,ar").split(",");
const OUT = arg("out", "");
const JOBS = Number(arg("jobs", "3"));
const routes = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "../showcase/src/routes.ts"), "utf8");
const ids = [...new Set([...routes.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]))];
const groups = new Set(routes.split("\n").filter((l) => /icon:/.test(l) && /pages: \[/.test(l)).flatMap((l) => [...l.matchAll(/\bid: "([a-z0-9-]+)"/g)].slice(0, 1).map((m) => m[1])));
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
const sections = ids.filter((id) => !groups.has(id) && (!ONLY || ONLY.has(id)));

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const jobs = [];
for (const id of sections) for (const w of WIDTHS) for (const lang of LANGS) jobs.push({ id, w, lang });
const report = [];
let badges = 0;

const scan = (page, id) => page.evaluate((id) => {
  const root = document.getElementById(id + "-content") || document.getElementById(id);
  if (!root) return null;
  const scopes = [root, ...document.querySelectorAll("[role=dialog]")];
  const out = { n: 0, bad: [] };
  for (const s of scopes) for (const b of s.querySelectorAll("div.inline-flex.rounded-md.border")) {
    if (!String(b.className).includes("[overflow-wrap:anywhere]")) continue; // the package Badge
    const r = b.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    out.n++;
    const text = (b.textContent || "").replace(/\s+/g, " ").trim(); if (!text) continue;
    // line boxes of the TEXT only (an icon beside the text has its own box at another top), tops within 4 px are one line
    const tops = [];
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(t);
      for (const x of range.getClientRects()) if (x.width > 0 && !tops.some((y) => Math.abs(y - x.top) < 4)) tops.push(x.top);
    }
    tops.size = tops.length;
    const words = text.split(" ").filter((t) => t.length <= 24).length || 1;
    if (tops.size > words) out.bad.push(`"${text.slice(0, 40)}" ${Math.round(r.width)}×${Math.round(r.height)} ${tops.size} lines for ${words} word(s) (in ${b.closest("td") ? "td" : b.parentElement?.tagName.toLowerCase()})`);
  }
  return out;
}, id);

async function one({ id, w, lang }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 1000 }, hasTouch: w < 1024, isMobile: w < 768 });
  if (lang === "ar") await ctx.addInitScript(() => { try { localStorage.setItem("sfui-showcase-lang", "ar"); } catch {} });
  const page = await ctx.newPage();
  const fails = [];
  let n = 0;
  try {
    await page.goto(`${BASE}#${id}`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForTimeout(1200);
    if (lang === "ar" && (await page.evaluate(() => document.documentElement.dir)) !== "rtl") {
      await page.evaluate(() => { [...document.querySelectorAll("button")].find((x) => /ع|Arabic|العربية/.test(x.getAttribute("aria-label") || x.textContent))?.click(); });
      await page.waitForTimeout(1000);
    }
    const a = await scan(page, id);
    if (!a) { await ctx.close(); return; }
    n += a.n; fails.push(...a.bad);
    // the phone record Details sheet carries status / meta badges
    const aside = page.locator(`#${id}-content [data-record-aside-open]`).first();
    if (w < 768 && (await aside.count()) && (await aside.isVisible().catch(() => false))) {
      try { await aside.click({ timeout: 4000 }); await page.waitForTimeout(500); const s = await scan(page, id); n += s.n; fails.push(...s.bad.map((f) => f + " [Details sheet]")); } catch { /* covered */ }
    }
  } catch (e) { fails.push(`error ${String(e).slice(0, 120)}`); }
  await ctx.close();
  badges += n;
  const uniq = [...new Set(fails)];
  report.push({ id, width: w, lang, badges: n, fails: uniq });
  if (n || uniq.length) console.log(`${uniq.length ? "✖" : "✔"} ${id} ${w} ${lang}: ${n} badges${uniq.length ? "\n    " + uniq.slice(0, 6).join("\n    ") : ""}`);
}
const queue = [...jobs];
await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) await one(queue.shift()); }));
await browser.close();
const failing = report.filter((r) => r.fails.length).length;
if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "badge-wrap.json"), JSON.stringify({ rows: report.length, badges, failing, report }, null, 1)); }
console.log(`\n${report.length} section × width × language rows, ${badges} badges measured: ${failing} rows with a split word`);
process.exit(failing ? 1 : 0);
