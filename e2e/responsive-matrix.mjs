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
//   M  (0.11.0 final) no permission placeholder ("No actions available", [data-no-actions]) and no opened menu without
//      items; a coarse pointer at tablet landscape ("1024t" = 1024 × 768 touch) and desktop 1440 are in the default widths
//   T  (warning only) text under 12 px inside the package's roots on a phone
// --jobs N runs N pages at once (default 4). --baseline accepts "label=url,label=url" (e.g. rc5=…,v0110=…).
// Scenario E (with --baseline, desktop 1280, EN/AR, light): the geometry of every element of the target's section in this
// build vs the baseline (rc.3) build — reports elements that moved or resized > 1 px; fails above --tolerance (default 0).
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { check, overlay } from "./responsive-checks.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4853/cur/");
const BASELINE = arg("baseline", "");
const OUT = arg("out", "");
/** A width token: a number, or "1024t" = tablet landscape (1024 × 768, touch). */
const WIDTHS = arg("widths", "360,375,390,414,430,768,1024t,1024,1280,1440").split(",").map((w) => ({ token: w, width: parseInt(w, 10), tablet: /t$/.test(w) }));
const JOBS = Number(arg("jobs", "4"));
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
  { id: "responsive-list" }, { id: "ref-permissions", others: true },
  { id: "page-header", e: true },
  { id: "record-page-crm", root: "ref-record", e: true },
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
  { id: "ref-sayr", root: "ref-record" },
  { id: "ref-sayr", root: "ref-record", key: "ref-sayr:details", open: "[data-record-aside-open]", sheet: true, phoneOnly: true },
  // other owners' components under the global coarse-pointer rule (lists, type configuration, form builder layout)
  { id: "ref-list", others: true },
  { id: "list-view", others: true },
  { id: "frappe-list-view", others: true },
  { id: "type-config", others: true },
  { id: "fieldtypes-layout", others: true },
  // 0.11.0 final (CORE): every CORE-owned component section, all controls under the coarse-pointer rule (`all`)
  { id: "fields", all: true, e: true }, { id: "choices", all: true }, { id: "radio-group", all: true }, { id: "select", all: true, e: true },
  { id: "select", key: "select:open", open: "[role=combobox]", all: true, e: true },
  { id: "tabs", all: true, e: true }, { id: "avatar" }, { id: "feedback", all: true }, { id: "calendar", all: true },
  { id: "date-time-fields", all: true }, { id: "date-time-fields", key: "date-time-fields:date", open: "button[aria-haspopup=dialog]", all: true, e: true },
  { id: "search-combobox", all: true }, { id: "rich-text", all: true }, { id: "form", all: true }, { id: "toggle", all: true },
  { id: "slider", all: true }, { id: "accordion", all: true }, { id: "status-pill" }, { id: "progress" }, { id: "table", all: true, e: true },
  { id: "toast", all: true }, { id: "alert", e: true }, { id: "alert-dialog", open: ".p-6 button", sheet: true, all: true },
  { id: "sheet", all: true }, { id: "popover", all: true }, { id: "popover", key: "popover:open", open: ".p-6 button[aria-haspopup=dialog]", all: true, e: true },
  { id: "dropdown-menu", all: true }, { id: "dropdown-menu", key: "dropdown-menu:open", open: "button[aria-haspopup=menu]", all: true, e: true },
  { id: "command", all: true }, { id: "context-menu" }, { id: "menubar", all: true }, { id: "breadcrumb" }, { id: "pagination", all: true, e: true },
  { id: "stepper", all: true }, { id: "core-fields", all: true, e: true }, { id: "file-dropzone", all: true }, { id: "combobox-p35", all: true, e: true },
  { id: "empty-trend" }, { id: "p36b-attachimage", all: true },
  { id: "fieldtypes-inventory", all: true }, { id: "ref-optional-fields", all: true }, { id: "card", e: true }, { id: "badge", e: true }, { id: "button", all: true, e: true },
];

// 0.11.0 final: every Showcase section of routes.ts is a target (others' sections under the global rules, `others`), so
// nothing is skipped silently. --no-routes keeps the hand-picked list only.
if (!process.argv.includes("--no-routes")) {
  const routes = fs.readFileSync(arg("routes", path.join(path.dirname(new URL(import.meta.url).pathname), "../showcase/src/routes.ts")), "utf8");
  const have = new Set(TARGETS.map((t) => t.id));
  for (const line of routes.split("\n")) for (const m of line.matchAll(/\bid: "([a-z0-9-]+)"/g)) {
    if (/\bicon:/.test(line.slice(m.index)) && /pages: \[/.test(line)) continue; // a group, not a section
    if (!have.has(m[1])) { have.add(m[1]); TARGETS.push({ id: m[1], others: true, fromRoutes: true }); }
  }
  for (const id of ["demo-perm-app", "demo-app-shell-breadcrumbs"]) if (!have.has(id)) TARGETS.push({ id, route: `#${id}`, others: true, fromRoutes: true });
}

function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try { if (fs.existsSync(chromium.executablePath())) return undefined; } catch { /* fall through */ }
  const dir = path.join(process.env.HOME || "", ".cache/ms-playwright");
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split("-")[1] - +a.split("-")[1]) : [];
  for (const d of c) { const p = path.join(dir, d, "chrome-linux64/chrome"); if (fs.existsSync(p)) return p; }
  return undefined;
}

/** The opened overlay (last visible dialog / menu / listbox) and its descendants, in page coordinates. */
async function overlayGeometry(page) {
  return page.evaluate(() => {
    const el = [...document.querySelectorAll("[role=dialog],[role=menu],[role=listbox]")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[id$=-content]")).pop();
    if (!el) return [];
    return [el, ...el.querySelectorAll("*")].filter((e) => !e.closest(".sr-only")).map((e, i) => { const r = e.getBoundingClientRect(); return { i, tag: e.tagName, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
  });
}
async function geometry(page, scope) {
  return page.evaluate((scope) => {
    const root = document.getElementById(scope + "-content") || document.getElementById(scope) || document.body;
    const top = root.getBoundingClientRect();
    // visually hidden text (.sr-only, 1 × 1 px, clipped) is not geometry a user sees: 0.11.0 pins it to the start of its box
    return [...root.querySelectorAll("*")].filter((el) => !el.closest(".sr-only")).map((el, i) => {
      const r = el.getBoundingClientRect();
      // intrinsically sized (inline-level or a button): its size does not depend on the page's other content, so a size
      // change of the same element (tag + text) is a library change even when the Showcase page itself changed
      const d = getComputedStyle(el).display, txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      const sig = txt && txt.length <= 60 && (d.startsWith("inline") || el.tagName === "BUTTON") ? `${el.tagName}|${txt}` : "";
      return { i, tag: el.tagName, sig, x: Math.round(r.left - top.left), y: Math.round(r.top - top.top), w: Math.round(r.width), h: Math.round(r.height) };
    });
  }, scope);
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || chromiumPath() });
let failures = 0, rows = 0;
const report = [];
async function open(base, t, w, lang, theme) {
  const { width, tablet } = typeof w === "number" ? { width: w, tablet: false } : w;
  const coarse = width < 1024 || tablet || TOUCH_ALL;
  const height = width < 768 ? 844 : tablet ? 768 : width === 768 ? 1024 : width >= 1440 ? 900 : 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce", deviceScaleFactor: 1 });
  await ctx.addInitScript(([l, th]) => { localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", th); }, [lang, theme]);
  const page = await ctx.newPage();
  await page.goto(t.route ? `${base}${t.route}` : `${base}#${t.id}`, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(t.route ? 600 : 1500);
  return { ctx, page, coarse };
}
async function pool(jobs, n) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.max(1, n) }, async () => { while (i < jobs.length) { const j = jobs[i++]; await j(); } }));
}
const jobs = [];
for (const t of TARGETS) {
  const key = t.key ?? t.id;
  if (ONLY && !ONLY.has(t.id) && !ONLY.has(key)) continue;
  for (const w of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) {
    const { width, token } = w;
    if (t.phoneOnly && width >= 768) continue;
    jobs.push(async () => {
      rows++;
      let fails = [], warns = [];
      const o = await open(BASE, t, w, lang, theme).catch((e) => ({ ctx: null, page: null, err: e }));
      const { ctx, page, coarse } = o;
      if (!page) { fails = [`load failed ${String(o.err).slice(0, 80)}`]; }
      else {
        try {
          if (t.open) {
            const trig = page.locator(t.route ? t.open : `#${t.root ?? t.id}-content ${t.open}`).first();
            await trig.scrollIntoViewIfNeeded();
            await trig.click({ timeout: 8000 });
            await page.waitForTimeout(600);
            fails.push(...(await overlay(page, !!t.sheet, width < 768)));
          }
          if (coarse && !(await page.evaluate(() => matchMedia("(pointer: coarse)").matches))) fails.push("emulation: no coarse pointer");
          const r = await check(page, t.route ? null : (t.root ?? t.id), coarse, t.all, width < 768);
          if (r.missing) fails.push("section missing"); else { fails.push(...r.fails); warns = r.warns; }
          if (OUT && (width === 390 || width === 1280 || token === "1024t") && theme === "light") await page.screenshot({ path: path.join(OUT, `${key.replace(/:/g, "-")}-${token}-${lang}-${theme}.png`) });
        } catch (e) { fails.push(`error ${String(e).slice(0, 120)}`); }
        await ctx.close();
      }
      const uniq = [...new Set(fails)];
      if (uniq.length) failures++;
      report.push({ key, width: token, lang, theme, others: !!t.others, fails: uniq, warns });
      console.log(`${uniq.length ? "✖" : "✔"} ${key} ${token} ${lang} ${theme}${uniq.length ? "\n    " + uniq.slice(0, 6).join("\n    ") + (uniq.length > 6 ? `\n    … +${uniq.length - 6}` : "") : ""}${warns.length ? ` (${warns.length} small-text warnings)` : ""}`);
    });
  }
}
// --e-ids id,id | all: also run Scenario E on these targets (all = every section target) (e.g. sections of other owners touched by a late fix)
if (arg("e-ids", "")) { const ids = new Set(arg("e-ids").split(",")); for (const t of TARGETS) if ((ids.has("all") || ids.has(t.id)) && !t.open) t.e = true; }
// --e-only: only Scenario E (desktop regression)
if (!process.argv.includes("--e-only")) await pool(jobs, JOBS);

// Scenario E — desktop regression against each baseline build ("label=url,label=url"; a bare url is labelled "baseline")
const scenarioE = [];
const baselines = BASELINE ? BASELINE.split(",").map((b) => { const m = /^([\w.-]+)=(.+)$/.exec(b); return m ? { label: m[1], url: m[2] } : { label: "baseline", url: b }; }) : [];
for (const bl of baselines) {
  for (const t of TARGETS.filter((x) => x.e)) {
    if (ONLY && !ONLY.has(t.id) && !ONLY.has(t.key)) continue;
    for (const lang of LANGS) {
      const a = await open(bl.url, t, 1280, lang, "light");
      const b = await open(BASE, t, 1280, lang, "light");
      if (t.open) for (const x of [a, b]) { const trig = x.page.locator(`#${t.root ?? t.id}-content ${t.open}`).first(); await trig.scrollIntoViewIfNeeded(); await trig.click({ timeout: 8000 }); await x.page.waitForTimeout(600); }
      const ga = t.open ? await overlayGeometry(a.page) : await geometry(a.page, t.route ? "" : (t.root ?? t.id)), gb = t.open ? await overlayGeometry(b.page) : await geometry(b.page, t.route ? "" : (t.root ?? t.id));
      if (OUT) { await a.page.screenshot({ path: path.join(OUT, `E-${(t.key ?? t.id).replace(/:/g, "-")}-${lang}-${bl.label}.png`) }); await b.page.screenshot({ path: path.join(OUT, `E-${(t.key ?? t.id).replace(/:/g, "-")}-${lang}-now.png`) }); }
      await a.ctx.close(); await b.ctx.close();
      let moved = 0;
      const n = Math.min(ga.length, gb.length);
      for (let i = 0; i < n; i++) {
        const p = ga[i], q = gb[i];
        if (p.tag === q.tag && !p.w && !p.h && !q.w && !q.h) continue; // not rendered in either (hidden tab panels)
        if (p.tag !== q.tag || Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1 || Math.abs(p.w - q.w) > 1 || Math.abs(p.h - q.h) > 1) moved++;
      }
      // content-independent sizes: the same intrinsically sized element (tag + text) in both builds, sizes compared in order
      const bySig = (g) => { const m = new Map(); for (const e of g) if (e.sig && (e.w || e.h)) (m.get(e.sig) ?? m.set(e.sig, []).get(e.sig)).push(e); return m; };
      const sa = bySig(ga), sb = bySig(gb); let compared = 0; const resized = [];
      for (const [k, xs] of sb) { const ys = sa.get(k); if (!ys) continue; for (let i = 0; i < Math.min(xs.length, ys.length); i++) { compared++; if (Math.abs(xs[i].w - ys[i].w) > 1 || Math.abs(xs[i].h - ys[i].h) > 1) resized.push(`${k} ${ys[i].w}×${ys[i].h}→${xs[i].w}×${xs[i].h}`); } }
      const content = ga.length !== gb.length;
      const delta = { baseline: bl.label, id: t.key ?? t.id, lang, elements: [ga.length, gb.length], moved, content, compared, resized: resized.length, resizedSample: resized.slice(0, 8) };
      scenarioE.push(delta);
      // a page whose content changed since the baseline (different element count) moves everything below the change: then
      // only the content-independent size check decides; with the same content every element must stay put
      const bad = resized.length > TOLERANCE || (!content && moved > TOLERANCE);
      if (bad) failures++;
      console.log(`${bad ? "✖" : "✔"} E[${bl.label}] ${t.key ?? t.id} 1280 ${lang}: ${gb.length} elements (${bl.label} ${ga.length})${content ? " [page content changed]" : ""}, ${moved} moved/resized; intrinsic sizes: ${compared} compared, ${resized.length} changed${resized.length ? "\n    " + resized.slice(0, 6).join("\n    ") : ""}`);
    }
  }
}
await browser.close();
const warnRows = report.filter((r) => r.warns?.length).length;
if (OUT) fs.writeFileSync(path.join(OUT, "matrix.json"), JSON.stringify({ rows, failures, warnRows, report, scenarioE }, null, 1));
console.log(`\n${rows} rows${baselines.length ? ` + ${scenarioE.length} Scenario E checks` : ""}: ${failures} failing (${warnRows} rows with small-text warnings)`);
process.exit(failures ? 1 : 0);
