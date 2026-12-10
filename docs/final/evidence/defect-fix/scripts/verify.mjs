import { chromium } from "/home/frappe/sfui-dev/rc6-fix/node_modules/playwright-core/index.mjs";
const base = process.argv[2]; const tag = process.argv[3];
const EV = "/home/frappe/sfui-dev/rc6-fix/docs/final/evidence/defect-fix";
const b = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome" });
const out = [];
const log = (k, v) => { out.push(`${k}: ${v}`); console.log(`[${tag}] ${k}: ${v}`); };
const dialogs = (p) => p.evaluate(() => [...document.querySelectorAll("[role=alertdialog]")].map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 80)));
const mob = (p) => p.evaluate(() => window.__simStore.docs.get("Customer").get("CUST-0003").mobile_no);
// D2a sidebar link right after typing (the click's mousedown commits the field)
{ const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(base + "/customers/CUST-0003"); await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /^Edit · / }).first().click(); await p.waitForTimeout(300);
  await p.getByLabel("Mobile").fill("+966 50 777 7777"); await p.waitForTimeout(200);
  await p.locator('aside a[href="/appliances"]').first().click(); await p.waitForTimeout(800);
  log("D2.sidebar", `url=${new URL(p.url()).pathname} dialogs=${JSON.stringify(await dialogs(p))} field=${await p.getByLabel("Mobile").inputValue().catch(() => "gone")}`);
  await p.screenshot({ path: `${EV}/d2-sidebar-${tag}.png` });
  const ad = p.locator("[role=alertdialog]");
  if (await ad.count()) { await ad.getByRole("button", { name: "Discard" }).click(); await p.waitForTimeout(800); log("D2.sidebar.discard", `url=${new URL(p.url()).pathname} stored=${await mob(p)}`); }
  await p.context().close(); }
// D2b browser Back with focus still in the field; then Keep editing; then beforeunload
{ const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(base + "/customers"); await p.waitForTimeout(2000);
  await p.locator('main a[href="/customers/CUST-0003"]').first().click(); await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /^Edit · / }).first().click(); await p.waitForTimeout(300);
  await p.getByLabel("Mobile").fill("+966 50 888 8888"); await p.waitForTimeout(200);
  await p.goBack(); await p.waitForTimeout(1200);
  log("D2.back", `url=${new URL(p.url()).pathname} dialogs=${JSON.stringify(await dialogs(p))} field=${await p.getByLabel("Mobile").inputValue().catch(() => "gone")}`);
  await p.screenshot({ path: `${EV}/d2-back-${tag}.png` });
  const ad = p.locator("[role=alertdialog]");
  if (await ad.count()) {
    await ad.getByRole("button", { name: "Keep editing" }).click(); await p.waitForTimeout(800);
    log("D2.back.keep", `url=${new URL(p.url()).pathname} field=${await p.getByLabel("Mobile").inputValue().catch(() => "gone")}`);
    const prevented = await p.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
    log("D2.beforeunload.handled", prevented);
    await p.goBack(); await p.waitForTimeout(1000);
    await p.locator("[role=alertdialog]").getByRole("button", { name: "Discard" }).click(); await p.waitForTimeout(1200);
    log("D2.back.discard", `url=${new URL(p.url()).pathname} listRows=${await p.locator('main a[href^="/customers/CUST-"]').count()} stored=${await mob(p)}`);
  }
  await p.context().close(); }
// D2c clean record: sidebar and Back leave at once
{ const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(base + "/customers"); await p.waitForTimeout(1800);
  await p.locator('main a[href="/customers/CUST-0003"]').first().click(); await p.waitForTimeout(1800);
  await p.goBack(); await p.waitForTimeout(800);
  log("D2.clean.back", `url=${new URL(p.url()).pathname} dialogs=${(await dialogs(p)).length}`);
  await p.goForward(); await p.waitForTimeout(1500);
  await p.locator('aside a[href="/appliances"]').first().click(); await p.waitForTimeout(800);
  log("D2.clean.sidebar", `url=${new URL(p.url()).pathname} dialogs=${(await dialogs(p)).length}`);
  await p.context().close(); }
// D3 duplicate
for (const [path, check] of [["/customers/CUST-0003", "customer"], ["/invoices/SINV-00004", "invoice"], ["/requests/SR-00012", "request"]]) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(base + path); await p.waitForTimeout(2200);
  await p.getByRole("button", { name: "Menu", exact: true }).click(); await p.waitForTimeout(300);
  await p.getByRole("menuitem", { name: /^Duplicate/ }).click(); await p.waitForTimeout(1800);
  const info = await p.evaluate(() => {
    const val = (l) => { const lab = [...document.querySelectorAll("label")].find((x) => x.textContent.trim().replace(/\s*\*$/, "") === l); const id = lab?.getAttribute("for"); const el = id ? document.getElementById(id) : null; return el ? el.value : null; };
    return { url: location.pathname, name: val("Customer Name"), customer: val("Customer"), subject: val("Subject"), rows: document.querySelectorAll("[data-child-row], tbody tr").length };
  });
  log(`D3.${check}`, JSON.stringify(info));
  await p.screenshot({ path: `${EV}/d3-dup-${check}-${tag}.png` });
  await p.context().close(); }
// R1 phone tabs
{ const p = await (await b.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true })).newPage();
  await p.goto(base + "/requests/SR-00012"); await p.waitForTimeout(2500);
  const box = await p.getByRole("tab", { name: "Activity" }).boundingBox();
  await p.touchscreen.tap(325, box.y + box.height / 2); await p.waitForTimeout(700);
  log("R1.after-tap", await p.evaluate(() => { const t = [...document.querySelectorAll("[role=tab]")].find((e) => e.innerText.trim() === "Activity"); const r = t.getBoundingClientRect(); const l = t.closest("[role=tablist]").getBoundingClientRect(); return `selected=${t.getAttribute("aria-selected")} tab ${r.left.toFixed(0)}..${r.right.toFixed(0)} bar ${l.left.toFixed(0)}..${l.right.toFixed(0)} inView=${r.left >= l.left && r.right <= l.right} pageScrollX=${scrollX}`; }));
  await p.screenshot({ path: `${EV}/r1-tabs-360-${tag}.png`, clip: { x: 0, y: 250, width: 360, height: 150 } });
  await p.context().close(); }
await b.close();
