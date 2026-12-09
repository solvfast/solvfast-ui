// usage: BASE=.. URLS="#a,#b" W=1440,390 OUT=dir PREFIX=before SEL="css" node shot.cjs
const { chromium } = require("/home/frappe/sfui-dev/rc6-form/node_modules/playwright-core");
const os = require("os"), path = require("path"), fs = require("fs");
const BASE = process.env.BASE || "http://127.0.0.1:5198/";
const OUT = process.env.OUT || "."; fs.mkdirSync(OUT, { recursive: true });
const urls = (process.env.URLS || "#ref-form").split(",");
const widths = (process.env.W || "1440,390").split(",").map(Number);
(async () => {
  const browser = await chromium.launch({ executablePath: path.join(os.homedir(), ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome") });
  for (const w of widths) for (const theme of (process.env.THEMES || "light").split(",")) for (const lang of (process.env.LANGS || "en").split(",")) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 768 ? 844 : 900 }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript(([theme, lang]) => { if (!sessionStorage.getItem("i")) { localStorage.clear(); localStorage.setItem("sf-theme", theme); localStorage.setItem("sf-lang", lang); sessionStorage.setItem("i", "1"); } }, [theme, lang]);
    const page = await ctx.newPage();
    for (const u of urls) {
      await page.goto(BASE + u); await page.waitForTimeout(+(process.env.WAIT || 2500));
      if (process.env.ACTION) await eval(process.env.ACTION);
      const name = `${process.env.PREFIX || "shot"}-${u.replace(/\W+/g, "_")}-${w}-${theme}-${lang}`;
      if (process.env.SEL) {
        const info = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => ({ html: e.outerHTML.slice(0, 600) })), process.env.SEL);
        console.log(name, JSON.stringify(info));
        const el = page.locator(process.env.CLIP || process.env.SEL).first();
        if (process.env.CLIP && await el.count()) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(OUT, name + ".png") }); continue; }
      }
      await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: !!process.env.FULL });
    }
    await ctx.close();
  }
  await browser.close();
})();
