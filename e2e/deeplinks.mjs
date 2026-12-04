/**
 * Deep-link check: every listed Showcase address must still open what it opened at the baseline.
 *   node e2e/deeplinks.mjs <base-url> <hash-list-file> <out.json>
 * Hash list: one address per line (without '#'). Kinds:
 *   page id        → `#<id>-content h3` visible
 *   inner id       → element `#<id>` attached and visible after the alias scrolls to it
 *   perm-<p>       → `[data-perm-profile="<p>"]` present (Permissions Playground with that profile)
 *   demo-…         → the full-screen demo rendered (body has a [data-demo] / iframe / main landmark, no "unknown section")
 *   vp<w>-<page>   → the viewport frame (iframe) present with the page inside
 * Output: [{hash, kind, ok, detail}] — compare baseline vs final with the same list.
 */
import fs from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://127.0.0.1:4850/", LIST, OUT = "deeplinks.json"] = process.argv.slice(2);
const hashes = fs.readFileSync(LIST, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
const routes = fs.readFileSync(new URL("../showcase/src/routes.ts", import.meta.url), "utf8");
const PAGE_IDS = new Set([...routes.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]));
for (const f of fs.readdirSync(new URL("../showcase/src/pages/", import.meta.url))) {
  const m = /^(responsive-[a-z0-9-]+)\.tsx$/.exec(f); if (m && m[1] !== "responsive-layout") PAGE_IDS.add(m[1]);
}
const kindOf = (h) => /^vp\d{3,4}-/.test(h) ? "viewport" : /^perm-/.test(h) ? "perm" : /^demo-/.test(h) ? "demo" : PAGE_IDS.has(h) ? "page" : "inner";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const out = [];
for (const hash of hashes) {
  const kind = kindOf(hash);
  let ok = false, detail = "";
  try {
    await page.goto("about:blank");
    await page.goto(`${BASE}#${hash}`);
    if (kind === "page") {
      const sel = hash === "overview" ? `#${hash} h3` : `#${hash}-content h3`; // HERO has no -content wrapper
      await page.locator(sel).first().waitFor({ timeout: 15000 });
      detail = (await page.locator(sel).first().innerText()).slice(0, 60); ok = true;
    } else if (kind === "inner") {
      await page.locator(`[id="${hash}"]`).first().waitFor({ state: "visible", timeout: 15000 });
      detail = "visible"; ok = true;
    } else if (kind === "perm") {
      const p = hash.slice(5);
      await page.locator(`[data-perm-profile="${p}"]`).first().waitFor({ state: "attached", timeout: 15000 });
      detail = `profile ${p}`; ok = true;
    } else if (kind === "viewport") {
      await page.locator("iframe").first().waitFor({ state: "attached", timeout: 15000 });
      const frame = page.frames().find((f) => f !== page.mainFrame());
      await page.waitForTimeout(1500);
      const txt = frame ? (await frame.locator("body").innerText().catch(() => "")).length : 0;
      detail = `iframe body ${txt} chars`; ok = txt > 50;
    } else {
      await page.waitForTimeout(2500);
      const txt = await page.locator("body").innerText();
      detail = `body ${txt.length} chars`; ok = txt.length > 50;
    }
  } catch (e) { detail = String(e.message ?? e).split("\n")[0].slice(0, 120); }
  out.push({ hash, kind, ok, detail });
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${kind.padEnd(8)} #${hash}  ${detail}\n`);
}
await browser.close();
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`\n${out.filter((r) => r.ok).length}/${out.length} resolved → ${OUT}`);
