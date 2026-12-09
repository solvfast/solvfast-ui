const { chromium } = require("/home/frappe/sfui-dev/rc6-form/node_modules/playwright-core");
const os = require("os"), path = require("path"), fs = require("fs");
const BASE = process.env.BASE; const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const norm = (s) => s.replace(/ (id|aria-controls|aria-labelledby|aria-describedby|for)="[^"]*"/g, "").replace(/radix-[^" ]*/g, "");
(async () => {
  const browser = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome") });
  const res = {};
  for (const w of [1440, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem("i")) { localStorage.clear(); localStorage.setItem("sf-lang", "en"); localStorage.setItem("sf-theme", "light"); sessionStorage.setItem("i", "1"); } });
    const page = await ctx.newPage();
    const dump = async (k) => {
      res[`${w}:${k}`] = norm(await page.evaluate(() => [...document.querySelectorAll("[data-not-saved],[data-section-not-saved],[data-form-indicator],[data-form-indicator-placeholder],main [data-tone],[role=dialog],[role=alertdialog]")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.outerHTML).join("\n")
        + "\nBUTTONS:" + [...document.querySelectorAll("main button, [role=dialog] button")].filter((e) => e.getBoundingClientRect().width > 0).map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).join("|")));
      await page.screenshot({ path: `${OUT}/${w}-${k}.png` });
    };
    const go = async (h) => { await page.goto(BASE + h); await page.waitForTimeout(3000); };
    // record frame
    await go("#ref-record"); await dump("record-load");
    const ed = page.locator("[data-section-edit], [data-record-edit]").first();
    if (await ed.count()) { await ed.click().catch(() => {}); await page.waitForTimeout(400); const i = page.locator("input[type=text]:not([readonly]):visible").first(); if (await i.count()) { await i.click(); await page.keyboard.type(" x"); await page.waitForTimeout(500); } }
    await dump("record-dirty");
    await go("#ref-record");
    const more = page.locator('button[aria-haspopup=menu]:has(svg.lucide-ellipsis)').first();
    if (await more.count()) { await more.click().catch(() => {}); await page.waitForTimeout(400); const rn = page.getByRole("menuitem", { name: /^Rename/ }); if (await rn.count()) { await rn.first().click(); await page.waitForTimeout(500); } }
    await dump("record-rename"); await page.keyboard.press("Escape");
    // standalone form states
    for (const st of ["New (unsaved)", "Draft SR-0001", "Submitted SR-0002", "Cancelled SR-0003 (Amend)", "Amended SR-0003-1", "With a Workflow SR-0004"]) {
      await go("#ref-form"); const b = page.getByRole("button", { name: st }); if (await b.count()) { await b.first().click(); await page.waitForTimeout(2500); }
      await dump("form-" + st.replace(/\W+/g, "_"));
    }
    await go("#ref-form"); const te = page.locator("[data-title-edit]").first(); if (await te.count()) { await te.click(); await page.waitForTimeout(500); } await dump("form-titledialog");
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/dump.json`, JSON.stringify(res, null, 1));
  await browser.close();
})();
