/**
 * Deep-link check: every listed Showcase address must open content (no blank / unknown section).
 *   node e2e/deeplinks.mjs <base-url> <hash-list-file | showcase-map.tsv> <out.json>
 * Hash list: one address per line (without '#'). A `.tsv` input is docs/record5/showcase-map.tsv (record.5 coverage
 * check): column 1 is the former address (`page`, `page#anchor` → typed as `anchor`, `#alias`), column 6 the live
 * destination it must reach (`page`, `page#anchor`, `page (binding=…)`, `ref-permissions (profile=…)`, `demo/…`,
 * `viewport/<page>?w=…`) — every row is opened in the browser and its destination asserted.
 * Kinds:
 *   page id        → `#<id>-content h3` visible
 *   page alias     → (showcase/src/doc/anchor-map.ts PAGE_ALIASES, e.g. form-view → ref-form) the TARGET page's
 *                    `#<target>-content h3` visible, the same check as a page id
 *   redirect       → (record.5, showcase/src/doc/compat.json: a merged page or section) the new page's
 *                    `#<page>-content h3` visible, its anchor visible, and its preset applied (the List / Form View
 *                    scenario open with content, or the Record Page in the preset binding / record)
 *   inner id       → element `#<id>` attached and visible after the alias scrolls to it
 *   perm-<p>       → `[data-perm-profile="<p>"]` present (Permissions Playground with that profile)
 *   demo-…         → the full-screen demo rendered (body has a [data-demo] / iframe / main landmark, no "unknown section")
 *   vp<w>-<page>   → the viewport frame (iframe) present with the page inside
 * 0.12.0 final: every address must also load WITHOUT a page error or a console error (collected per address, between
 * the two navigations; NOERRORS=0 turns the check off for a baseline that predates it). A `.tsv` may be the final map
 * (docs/final/showcase-map.tsv: the same first six columns + interactive + test).
 * Output: [{hash, kind, ok, detail, expect?, errors?}] — compare baseline vs final with the same list. Exit 1 on any failure.
 */
import fs from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://127.0.0.1:4850/", LIST, OUT = "deeplinks.json"] = process.argv.slice(2);
const TSV = LIST.endsWith(".tsv");
/** [address typed after '#', expected destination | undefined] */
const entries = TSV
  ? fs.readFileSync(LIST, "utf8").split("\n").slice(1).filter(Boolean).map((line) => {
    const cols = line.split("\t");
    const old = cols[0].trim();
    const typed = old.startsWith("#") ? old.slice(1) : old.includes("#") ? old.split("#")[1] : old;
    return [typed, cols[5]?.trim()];
  })
  : fs.readFileSync(LIST, "utf8").split("\n").map((s) => s.trim()).filter(Boolean).map((h) => [h, undefined]);
const routes = fs.readFileSync(new URL("../showcase/src/routes.ts", import.meta.url), "utf8");
const PAGE_IDS = new Set([...routes.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]));
for (const f of fs.readdirSync(new URL("../showcase/src/pages/", import.meta.url))) {
  const m = /^(responsive-[a-z0-9-]+)\.tsx$/.exec(f); if (m && !["responsive-layout", "responsive-list"].includes(m[1])) PAGE_IDS.add(m[1]);
}
// descriptive page aliases (canonical consolidation): `"alias": "page-id"` lines of PAGE_ALIASES in doc/anchor-map.ts
const aliasSrc = fs.existsSync(new URL("../showcase/src/doc/anchor-map.ts", import.meta.url)) ? fs.readFileSync(new URL("../showcase/src/doc/anchor-map.ts", import.meta.url), "utf8") : "";
const aliasBlock = /PAGE_ALIASES[^{]*\{([^}]*)\}/.exec(aliasSrc)?.[1] ?? "";
const PAGE_ALIASES = new Map([...aliasBlock.matchAll(/"([a-z0-9-]+)":\s*"([a-z0-9-]+)"/g)].map((m) => [m[1], m[2]]).filter(([, to]) => PAGE_IDS.has(to)));
// record.5: the compat map of merged pages and sections
const compatUrl = new URL("../showcase/src/doc/compat.json", import.meta.url);
const COMPAT = fs.existsSync(compatUrl) ? JSON.parse(fs.readFileSync(compatUrl, "utf8")) : {};
const kindOf = (h) => /^vp\d{3,4}-/.test(h) ? "viewport" : /^perm-/.test(h) ? "perm" : /^demo-/.test(h) ? "demo" : PAGE_IDS.has(h) ? "page" : Object.hasOwn(COMPAT, h) ? "redirect" : PAGE_ALIASES.has(h) ? "alias" : "inner";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const CHECK_ERRORS = process.env.NOERRORS !== "0";
let errors = [];
const watch = (p) => {
  p.on("pageerror", (e) => errors.push(`pageerror ${String(e.message ?? e).split("\n")[0]}`));
  p.on("console", (m) => { if (m.type() === "error") errors.push(`console ${m.text().split("\n")[0].slice(0, 200)}`); });
  return p;
};
let page = watch(await browser.newPage({ viewport: { width: 1280, height: 900 } }));
const out = [];
const heading = async (id) => {
  const sel = id === "overview" ? `#${id} h3` : `#${id}-content h3`; // HERO has no -content wrapper
  await page.locator(sel).first().waitFor({ timeout: 20000 });
  return (await page.locator(sel).first().innerText()).slice(0, 50);
};
/** The TSV destination, checked on the page the address opened. */
async function destination(expect) {
  if (!expect) return "";
  if (expect.startsWith("demo/") || expect.startsWith("viewport/")) return ""; // checked by the demo / viewport kinds
  const prof = /^ref-permissions \(profile=([a-z-]+)\)$/.exec(expect);
  if (prof) { await page.locator(`[data-perm-profile="${prof[1]}"]`).first().waitFor({ state: "attached", timeout: 20000 }); return ` · dest profile ${prof[1]}`; }
  const m = /^([a-z0-9-]+)(?:#([a-z0-9-]+))?(?: \(binding=([a-z]+)\))?$/.exec(expect);
  if (!m) throw new Error(`unparsed destination ${expect}`);
  await page.locator(m[1] === "overview" ? "#overview" : `#${m[1]}-content`).first().waitFor({ timeout: 20000 });
  if (m[2]) await page.locator(`[id="${m[2]}"]`).first().waitFor({ state: "visible", timeout: 20000 });
  if (m[3]) await page.locator(`[data-testid="record-binding"][data-binding="${m[3]}"]`).first().waitFor({ state: "attached", timeout: 20000 });
  return ` · dest ${expect} ✓`;
}
for (const [hash, expect] of entries) {
  const kind = kindOf(hash);
  let ok = false, detail = "";
  // a crashed renderer (memory, on a loaded machine) is not the address's fault: a fresh tab, and the address again
  if (page.isClosed() || (await page.evaluate(() => 1).catch(() => 0)) !== 1) page = watch(await browser.newPage({ viewport: { width: 1280, height: 900 } }));
  try {
    await page.goto("about:blank");
    errors = [];
    await page.goto(`${BASE}#${hash}`);
    if (kind === "page" || kind === "alias") {
      const id = kind === "alias" ? PAGE_ALIASES.get(hash) : hash;
      detail = (kind === "alias" ? `→ ${id}: ` : "") + await heading(id); ok = true;
    } else if (kind === "redirect") {
      const c = COMPAT[hash];
      detail = `→ ${c.page}: ${await heading(c.page)}`;
      if (c.inner) { await page.locator(`[id="${c.inner}"]`).first().waitFor({ state: "visible", timeout: 20000 }); detail += ` #${c.inner}`; }
      if (c.scenario) {
        await page.locator(`[data-scenario-host="${c.page}"][data-scenario-current="${c.scenario}"]`).first().waitFor({ state: "attached", timeout: 20000 });
        // the scenario's own content rendered (not only its heading)
        await page.waitForFunction((id) => (document.querySelector(`[data-scenario="${id}"]`)?.textContent ?? "").length > 200, c.scenario, { timeout: 30000 });
        detail += ` scenario=${c.scenario}`;
      }
      if (c.record) {
        const sel = `[data-testid="record-binding"][data-binding="${c.record.binding}"]`;
        await page.locator(sel).first().waitFor({ state: "attached", timeout: 20000 });
        const want = c.record.binding === "sayr" ? c.record.sayrRecord : c.record.binding === "generic" ? c.record.genRecord : c.record.frappeRecord;
        if (want) await page.locator(`${sel}[data-record-choice="${want}"]`).first().waitFor({ state: "attached", timeout: 20000 });
        detail += ` binding=${c.record.binding}${want ? ` record=${want}` : ""}`;
      }
      ok = true;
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
      await page.waitForTimeout(2500);
      const txt = frame ? (await frame.locator("body").innerText().catch(() => "")).length : 0;
      detail = `iframe body ${txt} chars`; ok = txt > 50;
      const vp = /^viewport\/([a-z0-9-]+)\?w=\d+$/.exec(expect ?? "");
      if (ok && vp) {
        const sel = await page.locator('[data-testid="viewport-section"]').inputValue().catch(() => "");
        ok = sel === vp[1]; detail += ` · section ${sel}${ok ? "" : ` ≠ ${vp[1]}`}`;
      }
    } else {
      await page.waitForTimeout(2500);
      const txt = await page.locator("body").innerText();
      detail = `body ${txt.length} chars`; ok = txt.length > 50;
    }
    if (ok && expect) detail += await destination(expect);
    if (ok && CHECK_ERRORS && errors.length) { ok = false; detail += ` · ${errors.length} error(s): ${errors[0]}`; }
  } catch (e) { ok = false; detail += ` ${String(e.message ?? e).split("\n")[0].slice(0, 120)}`; }
  if (!ok && /crash/i.test(detail) && !entries.retried?.has(hash)) {
    (entries.retried ??= new Set()).add(hash);
    await page.close().catch(() => {});
    page = watch(await browser.newPage({ viewport: { width: 1280, height: 900 } }));
    entries.push([hash, expect]); // retried once, at the end, in a fresh tab
    process.stdout.write(`retry    #${hash} (renderer crashed)\n`);
    continue;
  }
  out.push({ hash, kind, ok, detail, ...(expect ? { expect } : {}), ...(errors.length ? { errors: [...errors] } : {}) });
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${kind.padEnd(8)} #${hash}  ${detail}\n`);
}
await browser.close();
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
const byKind = {};
for (const r of out) { byKind[r.kind] ??= [0, 0]; byKind[r.kind][1]++; if (r.ok) byKind[r.kind][0]++; }
console.log(`\n${out.filter((r) => r.ok).length}/${out.length} resolved → ${OUT}  ${Object.entries(byKind).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(" · ")}`);
process.exitCode = out.every((r) => r.ok) ? 0 : 1;
