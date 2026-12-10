import { chromium } from "/home/frappe/sfui-dev/rc6-fix/node_modules/playwright-core/index.mjs";
const base = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome" });
const dialogs = (p) => p.evaluate(() => document.querySelectorAll("[role=alertdialog]").length);
const mob = (p) => p.evaluate(() => window.__simStore.docs.get("Customer").get("CUST-0003").mobile_no);
const open = async () => { const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(base + "/customers"); await p.waitForTimeout(1800);
  await p.locator('main a[href="/customers/CUST-0003"]').first().click(); await p.waitForTimeout(1800);
  await p.getByRole("button", { name: /^Edit · / }).first().click(); await p.waitForTimeout(300);
  await p.getByLabel("Mobile").fill("+966 50 999 9999"); await p.waitForTimeout(200); return p; };
{ const p = await open();
  await p.getByRole("button", { name: "Customers", exact: true }).first().click(); await p.waitForTimeout(800);
  console.log("ownBack dialog", await dialogs(p));
  await p.locator("[role=alertdialog]").getByRole("button", { name: "Discard" }).click(); await p.waitForTimeout(1500);
  console.log("ownBack discard →", new URL(p.url()).pathname, "dialogs", await dialogs(p)); }
{ const p = await open();
  await p.goBack(); await p.waitForTimeout(1000);
  await p.locator("[role=alertdialog]").getByRole("button", { name: "Save and leave" }).click(); await p.waitForTimeout(2000);
  console.log("back save&leave →", new URL(p.url()).pathname, "dialogs", await dialogs(p), "stored", await mob(p)); }
{ const p = await open();
  await p.getByRole("button", { name: "Customers", exact: true }).first().click(); await p.waitForTimeout(800);
  await p.locator("[role=alertdialog]").getByRole("button", { name: "Save and leave" }).click(); await p.waitForTimeout(2000);
  console.log("ownBack save&leave →", new URL(p.url()).pathname, "dialogs", await dialogs(p), "stored", await mob(p)); }
await b.close();
