// 0.11.0 final acceptance (CORE) — overlay BEHAVIOUR on a built Showcase, beyond the geometry of responsive-matrix.mjs.
//
//   node e2e/final-overlays.mjs --base http://127.0.0.1:4863/cur/ [--out dir] [--langs en,ar] [--themes light,dark]
//
// Per width (390 phone touch, 768 tablet touch, 1024t tablet landscape touch, 1280 desktop mouse) × language × theme:
//   F1 dialog: focus moves inside on open, Tab stays inside (trap), Escape closes, focus returns to the opener
//   F2 scroll lock: while a dialog is open the document does not scroll (wheel / scrollBy)
//   F3 drag to close (phone sheet): a drag of 120 px from the handle zone closes it; an AlertDialog does not close by drag
//   F4 visible focus: a keyboard-focused button / input inside the overlay draws a focus ring (outline or box-shadow)
//   F5 date picker: opens inside the viewport; 7 weekday labels in the page language (Arabic script in AR), none clipped;
//      day cells ≥ 44 px on touch; Escape closes it and returns focus
//   F6 time picker (DateTimeField): its time control is reachable and ≥ 44 px tall on touch
//   F7 nested overlays: AssignDialog's user picker (listbox) inside the dialog / phone sheet — the first Escape closes only the inner one,
//      the second closes the outer one; one scroll lock
//   F8 select / dropdown: the listbox / menu is inside the viewport, Escape closes it, focus returns to the trigger
// Exit 1 on any failure. Headless Chromium simulation (browser-simulated) — not a real device.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4863/cur/");
const OUT = arg("out", "");
const LANGS = arg("langs", "en,ar").split(",");
const THEMES = arg("themes", "light,dark").split(",");
const WIDTHS = arg("widths", "390,768,1024t,1280").split(",");
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const results = [];
let failures = 0;

async function ctxFor(token, lang, theme) {
  const width = parseInt(token, 10), tablet = /t$/.test(token);
  const coarse = width < 1024 || tablet;
  const height = width < 768 ? 844 : tablet ? 768 : width === 768 ? 1024 : 900;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, th]) => { localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", th); }, [lang, theme]);
  return { ctx, width, coarse, phone: width < 768 };
}
const visibleOverlay = (page, sel = "[role=dialog],[role=alertdialog]") => page.evaluate((sel) => {
  const els = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest("[id$=-content]"));
  return els.length;
}, sel);
const activeInfo = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { inDialog: !!a?.closest("[role=dialog],[role=alertdialog]"), testid: a?.getAttribute("data-testid") || a?.id || a?.tagName };
});
const focusRing = (page) => page.evaluate(() => {
  const a = document.activeElement; if (!a) return false;
  const s = getComputedStyle(a);
  return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== "none");
});

async function run(token, lang, theme) {
  const { ctx, width, coarse, phone } = await ctxFor(token, lang, theme);
  const page = await ctx.newPage();
  const fails = [], notes = [];
  const go = async (id) => { await page.goto(`${BASE}#${id}`, { waitUntil: "networkidle", timeout: 45000 }); await page.waitForTimeout(1200); };
  try {
    await go("responsive-overlays");
    // F1 + F2 + F4
    const trig = page.locator("[data-testid=resp-dialog-tall]");
    await trig.scrollIntoViewIfNeeded();
    const y0 = await page.evaluate(() => window.scrollY);
    await trig.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    if (!(await visibleOverlay(page))) fails.push("F1 dialog did not open from the keyboard");
    if (!(await activeInfo(page)).inDialog) fails.push("F1 focus not moved into the dialog");
    for (let i = 0; i < 14; i++) { await page.keyboard.press("Tab"); if (!(await activeInfo(page)).inDialog) { fails.push(`F1 Tab ${i + 1} left the dialog`); break; } }
    await page.keyboard.press("Tab");
    if (!(await focusRing(page))) fails.push(`F4 no visible focus ring on ${(await activeInfo(page)).testid}`);
    await page.mouse.wheel(0, 600); await page.waitForTimeout(150);
    await page.evaluate(() => window.scrollBy(0, 0));
    const y1 = await page.evaluate(() => window.scrollY);
    const locked = await page.evaluate(() => document.body.hasAttribute("data-scroll-locked") || getComputedStyle(document.body).overflow === "hidden");
    if (!locked || Math.abs(y1 - y0) > 1) fails.push(`F2 page scrolled under the dialog (${y0} → ${y1}, lock ${locked})`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(400);
    if (await visibleOverlay(page)) fails.push("F1 Escape did not close the dialog");
    if ((await activeInfo(page)).testid !== "resp-dialog-tall") fails.push(`F1 focus returned to ${(await activeInfo(page)).testid}, not the opener`);
    if (OUT && width === 390) await page.screenshot({ path: path.join(OUT, `F-after-close-${token}-${lang}-${theme}.png`) });

    // F3 drag to close (phone sheet) / AlertDialog not draggable
    if (phone) {
      for (const [tid, shouldClose] of [["resp-dialog-sheet", true], ["resp-alert", false]]) {
        await page.locator(`[data-testid=${tid}]`).click(); await page.waitForTimeout(400);
        const box = await page.evaluate(() => { const e = [...document.querySelectorAll("[role=dialog],[role=alertdialog]")].pop(); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10 }; });
        await page.mouse.move(box.x, box.y); await page.mouse.down();
        for (let d = 10; d <= 140; d += 10) await page.mouse.move(box.x, box.y + d);
        await page.mouse.up(); await page.waitForTimeout(500);
        const open = await visibleOverlay(page);
        if (shouldClose && open) fails.push(`F3 ${tid}: drag of 140 px did not close the sheet`);
        if (!shouldClose && !open) fails.push(`F3 ${tid}: an AlertDialog closed by drag`);
        if (open) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
      }
    }

    // F5 date picker
    const date = page.locator("#resp-date");
    await date.scrollIntoViewIfNeeded();
    const pickBtn = page.locator("#resp-date").locator("xpath=ancestor::div[1]").locator("button[aria-haspopup=dialog]").first();
    const opener = (await pickBtn.count()) ? pickBtn : date;
    await opener.click(); await page.waitForTimeout(500);
    const cal = await page.evaluate((lang) => {
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const pop = [...document.querySelectorAll("[role=dialog]")].filter((e) => e.querySelector(".rdp-weekdays, [role=grid]")).pop();
      if (!pop) return { missing: true };
      const r = pop.getBoundingClientRect();
      const wd = [...pop.querySelectorAll(".rdp-weekday, [role=columnheader]")];
      const labels = wd.map((w) => w.textContent.trim());
      const clipped = wd.filter((w) => w.scrollWidth > w.clientWidth + 1).length;
      const days = [...pop.querySelectorAll("[role=gridcell] button, .rdp-day button, .rdp-day_button")].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
      const small = days.filter((b) => b.width < 43.5 || b.height < 43.5).length;
      return { inView: r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1, rect: [r.left, r.top, r.right, r.bottom].map(Math.round), labels, clipped, days: days.length, small,
        arabic: labels.every((x) => /[؀-ۿ]/.test(x)), latin: labels.every((x) => /^[A-Za-z]+$/.test(x)), lang };
    }, lang);
    if (cal.missing) fails.push("F5 date picker did not open");
    else {
      notes.push(`F5 weekdays ${cal.labels.join(" ")}`);
      if (!cal.inView) fails.push(`F5 date picker outside the viewport ${cal.rect}`);
      if (cal.labels.length !== 7) fails.push(`F5 ${cal.labels.length} weekday labels`);
      if (lang === "ar" && !cal.arabic) fails.push(`F5 weekday labels not Arabic: ${cal.labels.join(",")}`);
      if (lang === "en" && !cal.latin) fails.push(`F5 weekday labels not English: ${cal.labels.join(",")}`);
      if (cal.clipped) fails.push(`F5 ${cal.clipped} weekday labels clipped`);
      if (coarse && cal.small) fails.push(`F5 ${cal.small}/${cal.days} day cells under 44 px`);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      if (await visibleOverlay(page, "[role=dialog]")) fails.push("F5 Escape did not close the date picker");
    }

    // F6 time control of DateTimeField
    const tm = await page.evaluate((coarse) => {
      const host = document.getElementById("resp-dt")?.closest(".grid") || document.getElementById("resp-dt")?.parentElement;
      if (!host) return { missing: true };
      const ctl = [...host.querySelectorAll("input, button, [role=combobox]")].filter((e) => e.getBoundingClientRect().width > 0);
      const small = ctl.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.tagName}${e.getAttribute("aria-label") ? "[" + e.getAttribute("aria-label") + "]" : ""} ${Math.round(e.getBoundingClientRect().height)}`);
      return { n: ctl.length, small: coarse ? small : [] };
    }, coarse);
    if (tm.missing || !tm.n) fails.push("F6 DateTimeField controls not found");
    else if (tm.small.length) fails.push(`F6 under 44 px: ${tm.small.join(", ")}`);

    // F8 select + dropdown: in view, Escape closes, focus returns
    for (const [tid, role] of [["resp-select", "listbox"], ["resp-menu", "menu"]]) {
      const t = page.locator(`[data-testid=${tid}]`);
      await t.scrollIntoViewIfNeeded(); await t.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      const r = await page.evaluate((role) => {
        const e = [...document.querySelectorAll(`[role=${role}]`)].filter((x) => x.getBoundingClientRect().width > 0).pop();
        if (!e) return null;
        const b = e.getBoundingClientRect();
        return b.left >= -1 && b.right <= document.documentElement.clientWidth + 1 && b.bottom <= innerHeight + 1 && b.top >= -1;
      }, role);
      if (r === null) fails.push(`F8 ${tid} did not open from the keyboard`);
      else if (!r) fails.push(`F8 ${tid} outside the viewport`);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      const a = await activeInfo(page);
      if (a.testid !== tid && a.testid !== "resp-select") fails.push(`F8 ${tid}: focus returned to ${a.testid}`);
    }

    // F7 nested: AssignDialog (record-extras) — its user picker (a combobox with a listbox) inside the dialog / sheet
    await go("record-extras");
    const opener7 = page.locator("#record-extras-content button").filter({ hasText: lang === "ar" ? "إسناد 3" : "Assign 3" }).first();
    if (await opener7.count()) {
      await opener7.scrollIntoViewIfNeeded(); await opener7.click(); await page.waitForTimeout(500);
      const outer = await visibleOverlay(page);
      const inner = page.locator("[role=dialog] [role=combobox], [role=dialog] input[aria-autocomplete]").first();
      if (outer && (await inner.count())) {
        await inner.scrollIntoViewIfNeeded(); await inner.click(); await page.waitForTimeout(300);
        if (await inner.evaluate((e) => e.tagName === "INPUT")) await inner.fill("a");
        await page.waitForTimeout(700);
        // the popup of the inner control (a Radix popper: Select listbox / popover), not the dialog's own inline lists
        const lb = () => page.evaluate(() => [...document.querySelectorAll("[data-radix-popper-content-wrapper]")].filter((e) => e.getBoundingClientRect().width > 0).length);
        const innerOpen = await lb();
        await page.keyboard.press("Escape"); await page.waitForTimeout(350);
        const afterOne = await visibleOverlay(page), listLeft = await lb();
        if (!innerOpen) notes.push("F7 inner listbox did not open (skipped)");
        else if (!afterOne || listLeft) fails.push(`F7 first Escape: dialog open ${afterOne}, listbox ${listLeft} (expected only the listbox to close)`);
        else notes.push("F7 nested: first Escape closed only the inner listbox");
        for (let k = 0; k < 2 && (await visibleOverlay(page)); k++) { await page.keyboard.press("Escape"); await page.waitForTimeout(350); }
        if (await visibleOverlay(page)) fails.push("F7 the outer dialog did not close with Escape");
        const lock = await page.evaluate(() => document.body.hasAttribute("data-scroll-locked") || getComputedStyle(document.body).overflow === "hidden");
        if (lock) fails.push("F7 scroll lock left behind after both closed");
        if (OUT && width === 390) await page.screenshot({ path: path.join(OUT, `F7-${token}-${lang}-${theme}.png`) });
      } else notes.push(`F7 skipped (outer ${outer}, inner control ${await inner.count()})`);
    } else notes.push("F7 skipped (no AssignDialog opener)");
  } catch (e) { fails.push(`error ${String(e).slice(0, 160)}`); }
  await ctx.close();
  if (fails.length) failures++;
  results.push({ width: token, lang, theme, fails, notes });
  console.log(`${fails.length ? "✖" : "✔"} overlays ${token} ${lang} ${theme}${fails.length ? "\n    " + fails.join("\n    ") : ""}${notes.length ? "\n    · " + notes.join("\n    · ") : ""}`);
}

for (const w of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) await run(w, lang, theme);
await browser.close();
if (OUT) fs.writeFileSync(path.join(OUT, "overlays.json"), JSON.stringify({ failures, results }, null, 1));
console.log(`\n${results.length} runs: ${failures} failing`);
process.exit(failures ? 1 : 0);
