// R3 RESPLAYOUT — the cross-page responsive regression matrix over a built Showcase (exit 1 on any failure).
//
//   node e2e/responsive-matrix.mjs --base http://127.0.0.1:4853/cur/ [--baseline http://127.0.0.1:4853/showcase/] \
//        [--out dir] [--widths 360,375,390,414,430,768,1280] [--langs en,ar] [--themes light,dark] [--only id,id]
//
// Per target × width × language × theme (phones/tablet with a touch pointer, desktop with a mouse):
//   A  no document overflow (scrollWidth ≤ viewport)
//   B  no element beyond the viewport, and none cut off by an overflow:hidden ancestor (masked)
//   C  headers stay one line: every [data-sf-header] row has its children on one line and is ≤ 72 px tall (a 44 px control row; a title with a one-line sub-line)
//   D  touch targets ≥ 44 × 44 on a coarse pointer, for the package's controls (inside headers, dialogs / sheets, record
//      pages, child-table cards, the R3 demos) — a ::after hit area counts
//   O  overlay targets: the opened dialog / sheet / menu is inside the viewport; a phone dialog is a bottom sheet
//      (left 0, right = viewport, bottom = viewport)
// Scenario E (with --baseline, desktop 1280, EN/AR, light): the geometry of every element of the target's section in this
// build vs the baseline (rc.3) build — reports elements that moved or resized > 1 px; fails above --tolerance (default 0).
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4853/cur/");
const BASELINE = arg("baseline", "");
const OUT = arg("out", "");
const WIDTHS = arg("widths", "360,375,390,414,430,768,1280").split(",").map(Number);
const LANGS = arg("langs", "en,ar").split(",");
const THEMES = arg("themes", "light,dark").split(",");
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
const TOLERANCE = Number(arg("tolerance", "0"));
/** --touch: every width with a touch (coarse) pointer — e.g. an iPad in landscape at 1024 / 1280 gets the desktop layout
 *  with 44 px controls. Default: touch below 1024, mouse from 1024. */
const TOUCH_ALL = process.argv.includes("--touch");
if (OUT) fs.mkdirSync(OUT, { recursive: true });

/** id: Showcase section (or route); open: overlay trigger inside the section; e: part of Scenario E (exists in rc.3). */
const TARGETS = [
  { id: "responsive-headers" },
  { id: "responsive-overlays" },
  { id: "responsive-overlays", key: "responsive-overlays:sheet", open: "[data-testid=resp-dialog-tall]", sheet: true },
  { id: "responsive-overlays", key: "responsive-overlays:full", open: "[data-testid=resp-dialog-full]" },
  { id: "responsive-overlays", key: "responsive-overlays:alert", open: "[data-testid=resp-alert]", sheet: true },
  { id: "responsive-overlays", key: "responsive-overlays:panel", open: "[data-testid=resp-sheet]" },
  { id: "responsive-overlays", key: "responsive-overlays:menu", open: "[data-testid=resp-menu]" },
  { id: "responsive-overlays", key: "responsive-overlays:select", open: "[data-testid=resp-select]" },
  { id: "responsive-overlays", key: "responsive-overlays:date", open: "#resp-date" },
  { id: "responsive-dashboard" },
  { id: "page-header", e: true },
  { id: "record-page-crm", e: true },
  { id: "record-page-dental", e: true },
  { id: "ref-form" },
  { id: "ref-record" },
  { id: "dialog", e: true, open: "[aria-haspopup=dialog]", sheet: true },
  { id: "chart", e: true },
  { id: "stat-cards", e: true },
  { id: "app-shell-demo", route: "#/demo/app-shell", e: true },
  // child tables as cards → the row editor sheet; the Sayr record page's Details sheet (rail: lifecycle, SLA, playbook,
  // attachments) — phone-only openers
  { id: "frappe-forms" },
  { id: "frappe-forms", key: "frappe-forms:row", open: "[data-grid-card]", sheet: true, phoneOnly: true },
  { id: "ref-sayr" },
  { id: "ref-sayr", key: "ref-sayr:details", open: "[data-record-aside-open]", sheet: true, phoneOnly: true },
  // other owners' components under the global coarse-pointer rule (lists, type configuration, form builder layout)
  { id: "ref-list", others: true },
  { id: "list-view", others: true },
  { id: "frappe-list-view", others: true },
  { id: "type-config", others: true },
  { id: "fieldtypes-layout", others: true },
];

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try { if (fs.existsSync(chromium.executablePath())) return undefined; } catch { /* fall through */ }
  const dir = path.join(process.env.HOME || "", ".cache/ms-playwright");
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split("-")[1] - +a.split("-")[1]) : [];
  for (const d of c) { const p = path.join(dir, d, "chrome-linux64/chrome"); if (fs.existsSync(p)) return p; }
  return undefined;
}

const PKG_ROOTS = "[data-sf-header], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-record-page], [data-sayr-record-page], [data-grid-cards], [data-testid^=resp-], [data-doctype]";

async function check(page, scope, coarse) {
  return page.evaluate(({ scope, coarse, PKG_ROOTS }) => {
    const vw = document.documentElement.clientWidth;
    const root = scope ? (document.getElementById(scope + "-content") || document.getElementById(scope)) : document.body;
    if (!root) return { missing: true };
    const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && !el.closest(".sr-only"); };
    const label = (el) => (el.tagName.toLowerCase() + (el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : "") + " " + (el.textContent || "").trim().slice(0, 30)).replace(/\s+/g, " ");
    const holder = (el) => {
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "visible") continue;
        const r = p.getBoundingClientRect();
        if (r.left < -1 || r.right > vw + 1) continue;
        return /auto|scroll/.test(ox) ? "scroll" : "masked";
      }
      return null;
    };
    const fails = [];
    if (document.documentElement.scrollWidth > vw) fails.push(`A document ${document.documentElement.scrollWidth} > ${vw}`);
    const scopes = [root, ...document.querySelectorAll("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]")];
    const seen = new Set();
    for (const s of scopes) for (const el of [s, ...s.querySelectorAll("*")]) {
      if (seen.has(el) || !visible(el)) continue;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) {
        const h = holder(el);
        if (h === null) fails.push(`B beyond: ${label(el)} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
        else if (h === "masked") fails.push(`B masked: ${label(el)} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
      }
    }
    for (const row of document.querySelectorAll("[data-sf-header]")) {
      if (!visible(row) || !(root.contains(row) || row.closest("[data-sf-header=shell]"))) continue;
      const kids = [...row.children].filter(visible).map((k) => k.getBoundingClientRect());
      const hr = row.getBoundingClientRect();
      if (kids.some((k) => k.top >= kids[0].bottom - 2) || hr.height > 72) fails.push(`C header ${row.getAttribute("data-sf-header")} wraps (h ${Math.round(hr.height)})`);
    }
    if (coarse) {
      for (const el of document.querySelectorAll("button, a[href], [role=button], [role=tab], [role=menuitem], [role=option], [role=checkbox], [role=switch], [role=radio], [role=combobox], input:not([type=hidden]), select, textarea")) {
        if (!visible(el) || !el.closest(PKG_ROOTS) || !(root.contains(el) || el.closest("[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-sf-header=shell]"))) continue;
        if (el.closest("[aria-hidden=true]") || el.closest(".rdp-weekdays")) continue;
        const r = el.getBoundingClientRect();
        if (r.right < 0 || r.left > vw || r.bottom < 0) continue;
        if (el.tagName === "A" && !el.getAttribute("aria-label") && getComputedStyle(el).display === "inline") continue; // inline text links (WCAG 2.5.8 exception)
        const a = getComputedStyle(el, "::after");
        const abs = a.content && a.content !== "none" && a.position === "absolute";
        const w = Math.max(r.width, abs ? parseFloat(a.width) || 0 : 0), h = Math.max(r.height, abs ? parseFloat(a.height) || 0 : 0);
        if (w < 44 - 0.5 || h < 44 - 0.5) fails.push(`D target ${label(el)} ${Math.round(w)}×${Math.round(h)}`);
      }
    }
    return { vw, fails };
  }, { scope, coarse, PKG_ROOTS });
}

async function overlay(page, sheet, phone) {
  return page.evaluate(({ sheet, phone }) => {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const el = [...document.querySelectorAll("[role=dialog],[role=alertdialog],[role=menu],[role=listbox]")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[id$=-content]")).pop();
    if (!el) return ["O nothing opened"];
    const r = el.getBoundingClientRect();
    const f = [];
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) f.push(`O overlay outside the viewport [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    if (sheet && phone && (Math.abs(r.left) > 1 || Math.abs(r.right - vw) > 1 || Math.abs(r.bottom - vh) > 1)) f.push(`O not a bottom sheet [${Math.round(r.left)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    if (el.scrollHeight > el.clientHeight + 1 && !/auto|scroll/.test(getComputedStyle(el).overflowY)) f.push("O content cut off (no internal scroll)");
    return f;
  }, { sheet, phone });
}

async function geometry(page, scope) {
  return page.evaluate((scope) => {
    const root = document.getElementById(scope + "-content") || document.getElementById(scope) || document.body;
    const top = root.getBoundingClientRect();
    return [...root.querySelectorAll("*")].map((el, i) => {
      const r = el.getBoundingClientRect();
      return { i, tag: el.tagName, x: Math.round(r.left - top.left), y: Math.round(r.top - top.top), w: Math.round(r.width), h: Math.round(r.height) };
    });
  }, scope);
}

const browser = await chromium.launch({ executablePath: chromiumPath() });
let failures = 0, rows = 0;
const report = [];
async function open(base, t, width, lang, theme) {
  const coarse = width < 1024 || TOUCH_ALL;
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce", deviceScaleFactor: 1 });
  await ctx.addInitScript(([l, th]) => { localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", th); }, [lang, theme]);
  const page = await ctx.newPage();
  await page.goto(t.route ? `${base}${t.route}` : `${base}#${t.id}`, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(t.route ? 600 : 1500);
  return { ctx, page, coarse };
}
for (const t of TARGETS) {
  const key = t.key ?? t.id;
  if (ONLY && !ONLY.has(t.id) && !ONLY.has(key)) continue;
  for (const width of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) {
    if (t.phoneOnly && width >= 768) continue;
    rows++;
    let fails = [];
    const { ctx, page, coarse } = await open(BASE, t, width, lang, theme).catch((e) => ({ ctx: null, page: null, err: e }));
    if (!page) { fails = [`load failed`]; }
    else {
      try {
        if (t.open) {
          const trig = page.locator(t.route ? t.open : `#${t.id}-content ${t.open}`).first();
          await trig.scrollIntoViewIfNeeded();
          await trig.click({ timeout: 8000 });
          await page.waitForTimeout(600);
          fails.push(...(await overlay(page, !!t.sheet, width < 768)));
        }
        if (coarse && !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches))) fails.push("emulation: no coarse pointer");
        const r = await check(page, t.route ? null : t.id, coarse);
        if (r.missing) fails.push("section missing"); else fails.push(...r.fails);
        if (OUT && (width === 390 || width === 1280) && theme === "light") await page.screenshot({ path: path.join(OUT, `${key.replace(/:/g, "-")}-${width}-${lang}-${theme}.png`) });
      } catch (e) { fails.push(`error ${String(e).slice(0, 120)}`); }
      await ctx.close();
    }
    const uniq = [...new Set(fails)];
    if (uniq.length) failures++;
    report.push({ key, width, lang, theme, others: !!t.others, fails: uniq });
    console.log(`${uniq.length ? "✖" : "✔"} ${key} ${width} ${lang} ${theme}${uniq.length ? "\n    " + uniq.slice(0, 6).join("\n    ") + (uniq.length > 6 ? `\n    … +${uniq.length - 6}` : "") : ""}`);
  }
}

// Scenario E — desktop regression against the baseline build
const scenarioE = [];
if (BASELINE) {
  for (const t of TARGETS.filter((x) => x.e && !x.key)) {
    if (ONLY && !ONLY.has(t.id)) continue;
    for (const lang of LANGS) {
      const a = await open(BASELINE, t, 1280, lang, "light");
      const b = await open(BASE, t, 1280, lang, "light");
      const ga = await geometry(a.page, t.route ? "" : t.id), gb = await geometry(b.page, t.route ? "" : t.id);
      if (OUT) { await a.page.screenshot({ path: path.join(OUT, `E-${t.id}-${lang}-rc3.png`) }); await b.page.screenshot({ path: path.join(OUT, `E-${t.id}-${lang}-now.png`) }); }
      await a.ctx.close(); await b.ctx.close();
      let moved = 0;
      const n = Math.min(ga.length, gb.length);
      for (let i = 0; i < n; i++) {
        const p = ga[i], q = gb[i];
        if (p.tag !== q.tag || Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1 || Math.abs(p.w - q.w) > 1 || Math.abs(p.h - q.h) > 1) moved++;
      }
      const delta = { id: t.id, lang, elements: [ga.length, gb.length], moved };
      scenarioE.push(delta);
      const bad = moved > TOLERANCE || ga.length !== gb.length;
      if (bad) failures++;
      console.log(`${bad ? "✖" : "✔"} E ${t.id} 1280 ${lang}: ${gb.length} elements (rc.3 ${ga.length}), ${moved} moved/resized`);
    }
  }
}
await browser.close();
if (OUT) fs.writeFileSync(path.join(OUT, "matrix.json"), JSON.stringify({ rows, failures, report, scenarioE }, null, 1));
console.log(`\n${rows} rows${BASELINE ? ` + ${scenarioE.length} Scenario E checks` : ""}: ${failures} failing`);
process.exit(failures ? 1 : 0);
