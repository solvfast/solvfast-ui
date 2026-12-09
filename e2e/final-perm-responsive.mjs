// 0.11.0 final acceptance (CORE) — permissions × responsive, together (owner task §6.14, §5.2, §5.9).
//
//   node e2e/final-perm-responsive.mjs --base http://127.0.0.1:4863/cur/ [--sections permissions-playground,ref-record]
//        [--widths 360,375,390,414,430,768,1024t,1024,1280,1440] [--langs en,ar] [--themes light,dark] [--out dir] [--jobs 4]
//
// For every section × permission profile × width × language × theme (touch below 1024 and at "1024t" = tablet landscape):
//   A/B/C/D/M  the responsive-checks of the matrix (overflow, beyond / masked, one-line headers, 44 px targets, no
//              "No actions available" placeholder, no opened menu without items)
//   P1 every visible menu trigger ([aria-haspopup=menu]) in the section opens a menu with ≥ 1 item (no empty trigger)
//   P0 a restricted profile must declare its absent names (else P2 would pass vacuously); demos read them from #perm-<id>
//   P2 unauthorized actions absent: no button / link / menuitem / tab named in the profile's `data-perm-absent`
//      ("Save|Delete|حفظ|حذف"), checked on the page, inside every opened menu and inside the phone Details / row sheets
//   P3 authorized actions present: every name in `data-perm-present` is reachable (page, menus or sheets)
//   P4 no empty action group: no visible [role=toolbar] / [data-sf-actions] without a visible control
// Profiles: a radiogroup [data-perm-profiles] with [role=radio][data-perm-profile-id] radios is walked radio by radio;
// otherwise the section is one profile (its [data-perm-profile] wrapper, or "default" with only the generic checks).
// Browser-simulated (headless Chromium + Showcase simulators) — never real-backend or real-device evidence.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { check } from "./responsive-checks.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4863/cur/");
/** A section id (its "<id>-content" is the root), or "demo-perm-app@<profile>": the full-screen app demo under the stored
 *  profile (localStorage sfui-showcase-perm-profile), rooted at <body>. */
const PROFILES = ["full", "read-only", "restricted-actions", "zero-transitions", "limited-fields", "mixed-records", "admin", "developer"];
// record.5: ref-sayr and record-page-crm are the Record Page (#ref-record) under a binding; responsive-list is a List View scenario
const SECTIONS = arg("sections", ["ref-permissions", ...PROFILES.map((p) => `demo-perm-app@${p}`), "responsive-list", "frappe-permissions", "ref-record", "desk-form", "ref-list", "frappe-record-actions"].join(",")).split(",");
const WIDTHS = arg("widths", "360,375,390,414,430,768,1024t,1024,1280,1440").split(",");
const LANGS = arg("langs", "en,ar").split(",");
const THEMES = arg("themes", "light,dark").split(",");
const JOBS = Number(arg("jobs", "4"));
const OUT = arg("out", "");
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const report = [];
let failures = 0;

async function newPage(token, lang, theme) {
  const width = parseInt(token, 10), tablet = /t$/.test(token);
  const coarse = width < 1024 || tablet;
  const height = width < 768 ? 844 : tablet ? 768 : width === 768 ? 1024 : width >= 1440 ? 900 : 1000;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, th]) => { localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", th); }, [lang, theme]);
  return { ctx, page: await ctx.newPage(), width, coarse };
}

/** Accessible names of the actionable controls currently visible in `root` (and open menus / dialogs). */
const names = (page, scope) => page.evaluate((scope) => {
  const root = scope.startsWith("demo-") ? document.body : document.getElementById(scope + "-content") || document.getElementById(scope);
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
  const sel = "button, a[href], [role=button], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=tab], [role=option]";
  const els = [...(root?.querySelectorAll(sel) ?? []), ...document.querySelectorAll(`[role=menu] :is(${sel}), [role=dialog]:not([id$=-content] *) :is(${sel})`)];
  return [...new Set(els.filter(vis).map((e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean))];
}, scope);

/** Escape until no overlay (menu, sheet, dialog outside a Showcase section body) is left open — a menu nested in a sheet
 *  needs one Escape per layer, each after the previous layer has closed. */
async function closeAll(page) {
  const open = () => page.evaluate(() => [...document.querySelectorAll("[role=menu], [role=listbox], [role=dialog][data-state=open], [role=alertdialog][data-state=open]")]
    .some((e) => !e.closest("[id$=-content]") && e.getBoundingClientRect().width > 0)).catch(() => false);
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(250); if (!(await open())) break; }
}

/** P1 + collect the names inside each menu. */
async function walkMenus(page, scope) {
  const fails = [], seen = [];
  const sel = scope.startsWith("demo-") ? "body [aria-haspopup=menu]" : `#${scope}-content [aria-haspopup=menu]`;
  const n = await page.locator(sel).count();
  for (let i = 0; i < Math.min(n, 25); i++) {
    const t = page.locator(sel).nth(i);
    if (!(await t.isVisible().catch(() => false)) || (await t.isDisabled().catch(() => true))) continue;
    const label = ((await t.getAttribute("aria-label")) || (await t.textContent()) || "").trim().slice(0, 30);
    try {
      await t.scrollIntoViewIfNeeded(); await t.click({ timeout: 4000 }); await page.waitForTimeout(300);
      const items = await page.evaluate(() => [...document.querySelectorAll("[role=menu]")].filter((m) => m.getBoundingClientRect().width > 0)
        .flatMap((m) => [...m.querySelectorAll("[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]")].map((x) => (x.getAttribute("aria-label") || x.textContent || "").replace(/\s+/g, " ").trim())));
      if (!items.length) fails.push(`P1 empty menu behind trigger "${label}"`);
      if (items.some((x) => /No actions available|لا توجد إجراءات/.test(x))) fails.push(`M placeholder inside "${label}"`);
      seen.push(...items);
    } catch (e) { /* a trigger covered by another overlay: skip */ }
    await closeAll(page);
  }
  return { fails, seen };
}

/** Opens the phone-only sheets (record Details, child-table row) and collects their names. */
async function walkSheets(page, scope) {
  const seen = [];
  for (const sel of ["[data-record-aside-open]", "[data-grid-card]", "[data-testid=sf-list-controls]"]) {
    const t = page.locator(scope.startsWith("demo-") ? sel : `#${scope}-content ${sel}`).first();
    if (!(await t.count()) || !(await t.isVisible().catch(() => false))) continue;
    try {
      await t.scrollIntoViewIfNeeded(); await t.click({ timeout: 4000 }); await page.waitForTimeout(500);
      seen.push(...(await names(page, scope)));
      // the list's "More actions" moves into the Filters sheet on phones (data-sheet-section="more"): open that nested menu too
      const more = page.locator("[role=dialog] [data-testid=sf-list-menu]").first();
      if ((await more.count()) && (await more.isVisible().catch(() => false))) {
        await more.scrollIntoViewIfNeeded(); await more.click({ timeout: 4000 }); await page.waitForTimeout(400);
        const items = await page.evaluate(() => [...document.querySelectorAll("[role=menu]")].filter((m) => m.getBoundingClientRect().width > 0)
          .flatMap((m) => [...m.querySelectorAll("[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]")].map((x) => (x.getAttribute("aria-label") || x.textContent || "").replace(/\s+/g, " ").trim())));
        seen.push(...items);
      }
    } catch { /* ignore */ }
    await closeAll(page);
  }
  return seen;
}

/** Opens each record tab inside the Playground wrapper (an authorized action may live on an inactive tab, e.g. a child
 *  table's Add row on Pricing) and collects the names there; the first tab is restored afterwards. */
async function walkTabs(page, scope) {
  const seen = [];
  if (scope.startsWith("demo-")) return seen;
  const tabs = page.locator(`#${scope}-content [data-perm-profile] [role=tablist] [role=tab]`);
  const n = Math.min(await tabs.count(), 8);
  for (let i = 1; i < n; i++) {
    try { await tabs.nth(i).scrollIntoViewIfNeeded(); await tabs.nth(i).click({ timeout: 3000 }); await page.waitForTimeout(300); seen.push(...(await names(page, scope))); } catch { /* a tab covered by an overlay: skip */ }
  }
  if (n > 1) await tabs.nth(0).click({ timeout: 3000 }).catch(() => {});
  return seen;
}

/** Select the first list row / card (checkbox) and collect what the bulk bar and its menus offer; then clear. */
async function walkBulk(page, scope) {
  const seen = [], fails = [];
  const box = page.locator(`${scope.startsWith("demo-") ? "body" : `#${scope}-content`} [data-list-rows] [role=checkbox], ${scope.startsWith("demo-") ? "body" : `#${scope}-content`} [data-card] [role=checkbox]`).first();
  if (!(await box.count()) || !(await box.isVisible().catch(() => false))) return { seen, fails };
  try {
    await box.scrollIntoViewIfNeeded(); await box.click({ timeout: 4000 }); await page.waitForTimeout(400);
    seen.push(...(await names(page, scope)));
    const m = await walkMenus(page, scope);
    seen.push(...m.seen); fails.push(...m.fails.map((f) => f + " (with a selection)"));
    await box.click({ timeout: 4000 }).catch(() => {});
  } catch { /* ignore */ }
  return { seen, fails };
}

/** The absent / present lists of a profile, read from the Playground (#perm-<profile>) — for demos without a wrapper. */
async function playgroundSpec(profile, token, lang, theme) {
  const { ctx, page } = await newPage(token, lang, theme);
  try {
    await page.goto(`${BASE}#perm-${profile}`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector(`[data-perm-profile="${profile}"]`, { timeout: 20000 });
    return await page.evaluate((profile) => {
      const w = document.querySelector(`[data-perm-profile="${profile}"]`);
      const split = (v) => (v ? v.split("|").map((x) => x.trim()).filter(Boolean) : []);
      return { absent: split(w.getAttribute("data-perm-absent")), present: split(w.getAttribute("data-perm-present")) };
    }, profile);
  } finally { await ctx.close(); }
}

async function profiles(page, scope) {
  return page.evaluate((scope) => {
    const root = scope.startsWith("demo-") ? document.body : document.getElementById(scope + "-content") || document.getElementById(scope);
    if (!root || (scope.startsWith("demo-") && !document.body.textContent.trim())) return null;
    const radios = [...root.querySelectorAll("[data-perm-profiles] [role=radio][data-perm-profile-id]")].map((r) => r.getAttribute("data-perm-profile-id"));
    return radios.length ? radios : ["default"];
  }, scope);
}

async function runOne(target, token, lang, theme) {
  const [scope, demoProfile] = target.split("@");
  const { ctx, page, width, coarse } = await newPage(token, lang, theme);
  try {
    if (demoProfile) await ctx.addInitScript((p) => localStorage.setItem("sfui-showcase-perm-profile", p), demoProfile);
    await page.goto(`${BASE}#${scope}`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForTimeout(1500);
    const list = demoProfile ? [demoProfile] : await profiles(page, scope);
    if (!list) { report.push({ scope, profile: "-", width: token, lang, theme, fails: ["section missing"] }); console.log(`· ${scope} missing`); return; }
    for (const profile of list) {
      const fails = [];
      if (profile !== "default" && !demoProfile) {
        await page.locator(`#${scope}-content [data-perm-profiles] [data-perm-profile-id="${profile}"]`).first().click();
        await page.waitForTimeout(600);
      }
      let spec = await page.evaluate((scope) => {
        const root = scope.startsWith("demo-") ? document.body : document.getElementById(scope + "-content") || document.getElementById(scope);
        const w = root.querySelector("[data-perm-profile]");
        const split = (v) => (v ? v.split("|").map((x) => x.trim()).filter(Boolean) : []);
        return { absent: split(w?.getAttribute("data-perm-absent")), present: split(w?.getAttribute("data-perm-present")) };
      }, scope);
      // the demo app shows other surfaces than the Playground: only its absent list applies (present names may not exist there)
      if (demoProfile && !spec.absent.length && !spec.present.length) spec = { ...(await playgroundSpec(demoProfile, token, lang, theme)), present: [] };
      // a restricted profile with nothing declared absent would pass vacuously
      if (profile !== "default" && profile !== "full" && profile !== "admin" && profile !== "developer" && !spec.absent.length) fails.push(`P0 profile ${profile} declares no absent actions (vacuous)`);
      const r = await check(page, scope.startsWith("demo-") ? null : scope, coarse, false, width < 768);
      fails.push(...(r.fails || []));
      // P4 empty action groups
      fails.push(...(await page.evaluate((scope) => {
        const root = scope.startsWith("demo-") ? document.body : document.getElementById(scope + "-content");
        const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
        return [...root.querySelectorAll("[role=toolbar], [data-sf-actions]")].filter(vis)
          .filter((g) => ![...g.querySelectorAll("button, a[href], [role=button], [role=menuitem], input, select")].some(vis))
          .map((g) => `P4 empty action group ${g.getAttribute("role") || "data-sf-actions"}[${g.getAttribute("aria-label") || ""}]`);
      }, scope)));
      const onPage = await names(page, scope);
      const menus = await walkMenus(page, scope);
      fails.push(...menus.fails);
      const sheets = width < 768 ? await walkSheets(page, scope) : [];
      const bulk = await walkBulk(page, scope);
      fails.push(...bulk.fails);
      const tabbed = await walkTabs(page, scope);
      const all = new Set([...onPage, ...menus.seen, ...sheets, ...bulk.seen, ...tabbed]);
      // exact accessible name, or the name followed by a shortcut hint ("SaveCtrl+S") / a count ("Delete (3)")
      // compared case-insensitively ("Add Row" in a contract = the grid's "Add row"): stricter for P2, fairer for P3
      const low = (x) => x.toLocaleLowerCase();
      const sameAction = (n, a) => low(n) === low(a) || low(n.replace(/\s*((Shift\+)?(Ctrl|⌘|Alt|Shift)\+.*|\(\d+\))$/, "")) === low(a);
      for (const a of spec.absent) for (const n of all) if (sameAction(n, a)) fails.push(`P2 unauthorized "${a}" rendered (${n})`);
      // present lists hold EN and AR names: only the page language's names are expected
      const inLang = (x) => (lang === "ar" ? /[\u0600-\u06FF]/.test(x) : !/[\u0600-\u06FF]/.test(x));
      for (const p of spec.present.filter(inLang)) if (![...all].some((n) => low(n) === low(p) || low(n).includes(low(p)))) fails.push(`P3 authorized "${p}" not reachable`);
      if (OUT && (width === 390 || width === 1280) && theme === "light") await page.screenshot({ path: path.join(OUT, `${scope}-${profile}-${token}-${lang}.png`), fullPage: false });
      const uniq = [...new Set(fails)];
      if (uniq.length) failures++;
      report.push({ scope: target, profile, width: token, lang, theme, absent: spec.absent, present: spec.present, fails: uniq });
      console.log(`${uniq.length ? "✖" : "✔"} ${scope}/${profile} ${token} ${lang} ${theme}${uniq.length ? "\n    " + uniq.slice(0, 8).join("\n    ") : ""}`);
    }
  } catch (e) {
    failures++;
    report.push({ scope, profile: "?", width: token, lang, theme, fails: [`error ${String(e).slice(0, 140)}`] });
    console.log(`✖ ${scope} ${token} ${lang} ${theme}\n    error ${String(e).slice(0, 140)}`);
  } finally { await ctx.close(); }
}

const jobs = [];
for (const s of SECTIONS) for (const w of WIDTHS) for (const l of LANGS) for (const t of THEMES) jobs.push(() => runOne(s, w, l, t));
let i = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (i < jobs.length) await jobs[i++](); }));
await browser.close();
const missing = [...new Set(report.filter((r) => r.fails.includes("section missing")).map((r) => r.scope))];
const real = report.filter((r) => !r.fails.includes("section missing"));
const bad = real.filter((r) => r.fails.length).length;
if (OUT) fs.writeFileSync(path.join(OUT, "perm-responsive.json"), JSON.stringify({ rows: real.length, failing: bad, missingSections: missing, report }, null, 1));
console.log(`\n${real.length} rows: ${bad} failing${missing.length ? ` · sections not in this build: ${missing.join(", ")}` : ""}`);
process.exit(bad ? 1 : 0);
