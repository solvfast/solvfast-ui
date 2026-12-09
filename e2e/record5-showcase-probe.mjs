import { chromium } from "playwright-core";
/** record.5 showcase probe: the Record Page in each new configuration (text, capabilities, buttons, screenshot) and the
 *  Permissions Playground Sayr part padding.  node e2e/record5-showcase-probe.mjs <base-url> <out-dir> */
const [BASE, OUT] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
const cfgs = {
  "frappe-denied": { binding: "frappe", rights: "denied" },
  "frappe-nonsub": { binding: "frappe", rights: "known", submittable: "no", frappeRecord: "SR-0001" },
  "frappe-wf": { binding: "frappe", rights: "known", submittable: "yes", workflow: "on", wfState: "Draft" },
  "generic-nolc": { binding: "generic", rights: "known", genLifecycle: "off", surface: "plain" },
  "generic-denied": { binding: "generic", rights: "denied" },
  "sayr-denied": { binding: "sayr", rights: "denied", sayrRecord: "saved" },
  "sayr-noplaybook": { binding: "sayr", rights: "known", sayrRecord: "saved", sayrStatus: "Waiting on Customer", sla: "none" },
};
for (const [name, c] of Object.entries(cfgs)) {
  await p.goto("about:blank"); await p.goto(BASE);
  await p.evaluate((c) => { localStorage.setItem("sfui-showcase-record-config", JSON.stringify(c)); localStorage.setItem("sfui-showcase-record-variant", c.binding); }, c);
  await p.goto(`${BASE}#ref-record-page`);
  await p.waitForTimeout(6000);
  const el = p.locator('[data-testid="record-binding"]');
  const txt = (await el.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
  const caps = await p.locator('[data-capability]').evaluateAll((els) => els.map((e) => `${e.getAttribute("data-available")}:${e.getAttribute("data-capability")}`));
  const btns = await el.locator("button").evaluateAll((els) => els.map((e) => e.textContent.trim()).filter(Boolean).slice(0, 25));
  console.log(`== ${name}\n${txt}\ncaps ${caps.join(" | ")}\nbuttons ${btns.join(", ")}`);
  await el.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {});
}
// permissions padding: sayr part
await p.goto(`${BASE}#ref-permissions-sayr`); await p.waitForTimeout(7000);
const pad = await p.evaluate(() => { const s = document.querySelector('[data-testid="perm-sayr"]'); const ex = s?.closest('[data-example-sticky]'); const inner = ex?.querySelector(':scope > div:last-child'); const page = s?.querySelector('[data-sayr-record-page]');
  const r1 = inner?.getBoundingClientRect(), r2 = page?.firstElementChild?.getBoundingClientRect?.(); return { exampleBodyPad: inner ? getComputedStyle(inner).paddingLeft : null, pagePad: page ? getComputedStyle(page).paddingLeft : null }; });
console.log("perm sayr padding", JSON.stringify(pad));
console.log("errors", errs.slice(0, 5).join("\n"));
await b.close();
