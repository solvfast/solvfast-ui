/**
 * Harvest every deep-linkable Showcase address from the live DOM (record.5 baseline / coverage input).
 *   node e2e/showcase-anchors.mjs <base-url> <out.txt>
 * For each section id of showcase/src/routes.ts: open `#<id>`, wait for `#<id>-content`, let lazy content settle, then
 * collect every element id inside it that the Showcase's address resolver can reach as an inner anchor (the id starts
 * with `<page>-`, or is one of App.tsx's INNER keys). Writes one address per line (page ids first, then inner anchors),
 * plus the plain-hash families (`perm-<profile>`, `demo-*`, `vp<w>-<page>`) and the PAGE_ALIASES of doc/anchor-map.ts.
 */
import fs from "node:fs";
import { chromium } from "playwright-core";

const [BASE = "http://127.0.0.1:5205/", OUT = "showcase-addresses.txt"] = process.argv.slice(2);
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const routes = read("../showcase/src/routes.ts");
const groupIds = new Set(routes.split("\n").filter((l) => /icon:/.test(l) && /pages: \[/.test(l)).map((l) => /\bid: "([a-z0-9-]+)"/.exec(l)?.[1]));
const pageIds = [...new Set([...routes.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]))].filter((id) => !groupIds.has(id));
const app = read("../showcase/src/App.tsx");
const innerKeys = [...(/const INNER[^{]*\{([^}]*)\}/.exec(app)?.[1] ?? "").matchAll(/"([a-z0-9-]+)":/g)].map((m) => m[1]);
const aliasSrc = read("../showcase/src/doc/anchor-map.ts");
const aliases = [...(/PAGE_ALIASES[^{]*\{([^}]*)\}/.exec(aliasSrc)?.[1] ?? "").matchAll(/"([a-z0-9-]+)":\s*"[a-z0-9-]+"/g)].map((m) => m[1]);
const profiles = [...(/PROFILE_ORDER[^=]*=\s*\[([^\]]*)\]/.exec(read("../playground/src/demo/permission-profiles.ts"))?.[1] ?? "").matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const inner = new Map();
for (const id of pageIds) {
  try {
    await page.goto("about:blank");
    await page.goto(`${BASE}#${id}`);
    const root = id === "overview" ? `#${id}` : `#${id}-content`;
    await page.locator(root).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(2500);
    const ids = await page.locator(`${root} [id]`).evaluateAll((els) => els.map((e) => e.id));
    for (const x of ids) {
      if (!/^[a-z][a-z0-9-]*$/.test(x) || x === `${id}-content`) continue;
      const reachable = innerKeys.includes(x) || (x.startsWith(`${id}-`) && !pageIds.some((p) => p !== id && p.length > id.length && x.startsWith(`${p}-`)));
      if (reachable && !pageIds.includes(x)) inner.set(x, id);
    }
    process.stdout.write(`ok   ${id} (${ids.length} ids)\n`);
  } catch (e) { process.stdout.write(`FAIL ${id} ${String(e.message ?? e).split("\n")[0]}\n`); }
}
await browser.close();
const lines = [
  ...pageIds, ...[...inner.keys()].sort(), ...aliases,
  ...profiles.map((p) => `perm-${p}`),
  "demo-app-shell", "demo-app-shell-breadcrumbs", "demo-app-shell-page-header", "demo-perm-app", "demo-assistant-panel", ...profiles.map((p) => `demo-perm-app-${p}`),
  "vp390-ref-record", "vp768-ref-record", "vp390-ref-list", "vp768-ref-list", "vp390-ref-form", "vp1280-ref-record",
];
fs.writeFileSync(OUT, `${[...new Set(lines)].join("\n")}\n`);
console.log(`${pageIds.length} pages, ${inner.size} inner anchors, ${lines.length} addresses → ${OUT}`);
