// record.3 mobile density: at 360 / 390 / 430 (touch), en + ar, per binding — page overflow and a B4-style lattice over the
// controls this change made compact (toolbar buttons, section Edit, tabs, header actions, Customize, the sheet ×): every
// point of a 7 × 7 lattice over the control's max(box, 44) square that is on screen must resolve (elementFromPoint) to the
// control itself or a descendant (not clipped by an overflow ancestor, not covered by a neighbour).
//   node e2e/record3-shots/touch-check.mjs <base-url> [bindings=frappe,generic,sayr] [theme=light]
import { chromium } from "playwright-core";
const [base, bindingsArg = "frappe,generic,sayr", theme = "light"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome` });
const SEL = [
  '[data-sf-header="record-toolbar"] button', "[data-section-edit]", "section[data-record-card] > header .sf-button",
  "section[data-section] > header > button[aria-expanded]", '[data-record-page] [role="tab"]', "[data-record-actions] .sf-button",
];
const SHEET_SEL = ["[data-record-aside-sheet] > .sf-dialog-close", "[data-record-rail] > div:first-child > .sf-button"];
let fails = 0;
async function lattice(page, sels) {
  return page.evaluate(async (sels) => {
    const out = [];
    const els = sels.flatMap((s) => [...document.querySelectorAll(s)]).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[aria-hidden="true"]'); });
    for (const el of els.slice(0, 40)) {
      el.scrollIntoView({ block: "center", inline: "nearest" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const r = el.getBoundingClientRect();
      const W = Math.max(r.width, 44), H = Math.max(r.height, 44), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let bad = 0, n = 0;
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
        const x = cx - W / 2 + 1 + (W - 2) * i / 6, y = cy - H / 2 + 1 + (H - 2) * j / 6;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        n++; const hit = document.elementFromPoint(x, y); if (!hit || !(hit === el || el.contains(hit))) bad++;
      }
      if (bad) out.push(`${(el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)} ${bad}/${n}`);
    }
    return { count: els.length, out };
  }, sels);
}
for (const binding of bindingsArg.split(",")) for (const width of (process.env.WIDTHS ?? "360,390,430").split(",").map(Number)) for (const lang of ["en", "ar"]) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, t, b]) => { localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", t); localStorage.setItem("sfui-showcase-record-variant", b); localStorage.setItem("sfui-showcase-perm-profile", "full"); }, [lang, theme, binding]);
  const page = await ctx.newPage();
  await page.goto(`${base}#ref-record`);
  const root = page.locator('#ref-record-content [data-testid="record-binding"]');
  await root.locator("[data-record-header]").first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  // the Showcase's own floating header covers the top of the page: hide it for the check
  await page.addStyleTag({ content: "body > div header.fixed, [data-showcase-header]{visibility:hidden!important}" });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const a = await lattice(page, SEL);
  if (width < 768) { await root.locator("[data-record-aside-open]").first().click(); await page.waitForTimeout(900); }
  const sheetOverflow = await page.evaluate(() => { const s = document.querySelector("[data-record-aside-sheet]"); return s ? s.scrollWidth - s.clientWidth : -1; });
  const b = await lattice(page, SHEET_SEL);
  const bad = overflow > 0 || sheetOverflow > 0 || a.out.length || b.out.length;
  if (bad) fails++;
  console.log(`${bad ? "✖" : "✔"} ${binding} ${width} ${lang}: overflow ${overflow}, sheet ${sheetOverflow}; page ${a.count} controls${a.out.length ? " FAIL " + a.out.join(" | ") : ""}; sheet ${b.count}${b.out.length ? " FAIL " + b.out.join(" | ") : ""}`);
  await ctx.close();
}
await browser.close();
process.exit(fails ? 1 : 0);
