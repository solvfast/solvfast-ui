import { chromium } from "/home/frappe/sfui-dev/rc6-fix/node_modules/playwright-core/index.mjs";
const b = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome" });
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
await p.goto((process.argv[2] ?? "http://127.0.0.1:5185") + "/requests/SR-00012"); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => {
  const e = document.querySelector("[data-section-edit]"); const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2;
  const s = e.closest("section").getBoundingClientRect();
  const at = (y) => { const t = document.elementFromPoint(cx, y); return `${y}:${t === e || e.contains(t) ? "BTN" : t?.tagName}`; };
  return `section.top=${s.top} btn=${r.top}..${r.bottom} ` + [371.5, 372, 372.25, 372.5, 372.75, 373, 415.5, 415.75, 416, 416.25].map(at).join(" ") + ` dpr=${devicePixelRatio}`;
}));
await b.close();
