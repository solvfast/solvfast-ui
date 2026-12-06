#!/usr/bin/env node
/**
 * Validates showcase/src/pages/reference/coverage.json against the source tree and writes the coverage matrix as markdown.
 *  - every `Symbol@file`: the file exists and exports the symbol, and the symbol is reachable from its entry's index
 *    (src/index.ts, src/frappe/index.ts, src/sayr/index.ts, src/toast/index.ts …, following `export *` / named re-exports);
 *  - every demo anchor: a section id in showcase/src/routes.ts (or a responsive page id). Missing anchors are reported.
 * Usage: node showcase/scripts/coverage.mjs [out.md]   (exit 1 on a broken reference)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const data = JSON.parse(fs.readFileSync(path.join(root, "showcase/src/pages/reference/coverage.json"), "utf8"));
const out = process.argv[2];

const ENTRIES = [
  ["src/frappe/testing/", "@solvfast/ui/frappe/testing", "src/frappe/testing/index.ts"],
  ["src/frappe/", "@solvfast/ui/frappe", "src/frappe/index.ts"],
  ["src/sayr/", "@solvfast/ui/sayr", "src/sayr/index.ts"],
  ["src/toast/", "@solvfast/ui/toast", "src/toast/index.ts"],
  ["src/chart/", "@solvfast/ui/chart", "src/chart/index.ts"],
  ["src/form/", "@solvfast/ui/form", "src/form/index.ts"],
  ["src/fields/code/", "@solvfast/ui/fields/code", "src/fields/code/index.ts"],
  ["src/fields/map/", "@solvfast/ui/fields/map", "src/fields/map/index.ts"],
  ["src/lifecycle-diagram/", "@solvfast/ui/lifecycle-diagram", "src/lifecycle-diagram/index.ts"],
  ["src/", "@solvfast/ui", "src/index.ts"],
];
const entryOf = (file) => ENTRIES.find(([p]) => file.startsWith(p));

const resolveModule = (from, spec) => {
  const base = path.resolve(path.dirname(path.join(root, from)), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.relative(root, c);
  }
  return null;
};
const cache = new Map();
/** Names a module exports (values and types), following re-exports. */
function exportsOf(file, seen = new Set()) {
  if (cache.has(file)) return cache.get(file);
  if (seen.has(file)) return new Set();
  seen.add(file);
  const src = fs.readFileSync(path.join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const names = new Set();
  for (const m of src.matchAll(/export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
    for (const part of m[1].split(",")) {
      const p = part.trim().replace(/^type\s+/, "");
      if (!p) continue;
      const as = p.split(/\s+as\s+/);
      names.add((as[1] ?? as[0]).trim());
    }
  }
  for (const m of src.matchAll(/export\s+\*\s+from\s+["']([^"']+)["']/g)) {
    const mod = resolveModule(file, m[1]);
    if (mod) for (const n of exportsOf(mod, seen)) names.add(n);
  }
  cache.set(file, names);
  return names;
}

const routes = fs.readFileSync(path.join(root, "showcase/src/routes.ts"), "utf8");
const anchors = new Set([...routes.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]));
for (const f of fs.readdirSync(path.join(root, "showcase/src/pages"))) {
  const m = /^responsive-(.+)\.tsx$/.exec(f);
  if (m && m[1] !== "layout") anchors.add(`responsive-${m[1]}`);
}

const problems = [];
const rows = data.rows.map((r) => {
  const comps = r.ds.map((s) => {
    const [sym, file] = s.split("@");
    const entry = entryOf(file);
    const okFile = fs.existsSync(path.join(root, file));
    const okDef = okFile && exportsOf(file).has(sym);
    const okEntry = entry && exportsOf(entry[2]).has(sym);
    if (!okFile) problems.push(`${r.id}: ${file} does not exist`);
    else if (!okDef) problems.push(`${r.id}: ${file} does not export ${sym}`);
    if (!okEntry) problems.push(`${r.id}: ${sym} is not exported from ${entry?.[1] ?? "?"}`);
    return { sym, file, entry: entry?.[1], ok: okFile && okDef && okEntry };
  });
  const live = r.demo.filter((a) => anchors.has(a));
  const planned = r.demo.filter((a) => !anchors.has(a));
  return { ...r, comps, live, planned };
});

const KIND = { ds: "DS", "ds-partial": "DS (partial)", "app-only": "App-only", "sayr-business": "Sayr business", "not-built": "Not built" };
const count = (f) => rows.filter(f).length;
const totals = {
  total: rows.length,
  dsImplemented: count((r) => r.kind === "ds" || r.kind === "ds-partial"),
  dsFull: count((r) => r.kind === "ds"),
  dsPartial: count((r) => r.kind === "ds-partial"),
  exported: count((r) => (r.kind === "ds" || r.kind === "ds-partial") && r.comps.length && r.comps.every((c) => c.ok)),
  demonstrated: count((r) => (r.kind === "ds" || r.kind === "ds-partial") && r.live.length),
  documented: count((r) => (r.kind === "ds" || r.kind === "ds-partial") && r.docs.length),
  appOnly: count((r) => r.kind === "app-only"),
  sayr: count((r) => r.kind === "sayr-business"),
  sayrWithDsPieces: count((r) => r.kind === "sayr-business" && r.ds.length),
  sayrDemonstrated: count((r) => r.kind === "sayr-business" && r.live.length),
  notBuilt: count((r) => r.kind === "not-built"),
  dsGaps: count((r) => r.gap),
};

const esc = (s) => String(s ?? "").replace(/\|/g, "\\|");
const lines = [];
lines.push("# R3-SHOWCASE — coverage matrix (89 items → DS · export · Showcase · docs)", "");
lines.push(`Generated by \`showcase/scripts/coverage.mjs\` from \`showcase/src/pages/reference/coverage.json\` (branch feat/0.11.x/r3-showcase). Every reference is checked against the source: the file exists and exports the symbol, the symbol is reachable from its package entry, and each Showcase anchor exists in \`showcase/src/routes.ts\`. Anchors marked *(planned)* are not wired yet. **Showcase demos are L3 (simulated backend), never real-backend verification.** The original checklist figures are unchanged; this matrix only says where each item lives and where a developer can see it.`, "");
lines.push("Showcase URL form: `<showcase>/#<anchor>` (e.g. `#ref-form`).", "");
lines.push("## Totals", "");
lines.push("| Measure | Count |", "|---|---|");
lines.push(`| Items | ${totals.total} |`);
lines.push(`| Implemented in the DS (full + partial) | ${totals.dsImplemented} (${totals.dsFull} full, ${totals.dsPartial} partial) |`);
lines.push(`| … every listed component exported from its entry | ${totals.exported} |`);
lines.push(`| … demonstrated interactively in the Showcase (anchor live) | ${totals.demonstrated} |`);
lines.push(`| … documented with a usage example (docs/) | ${totals.documented} |`);
lines.push(`| Available only inside Sayr/ServeFast apps (no DS component) | ${totals.appOnly} |`);
lines.push(`| Sayr business capability (not a DS component — not missing) | ${totals.sayr} (${totals.sayrWithDsPieces} with DS presentational pieces; ${totals.sayrDemonstrated} of them shown in the Showcase) |`);
lines.push(`| Not built anywhere (decision recorded) | ${totals.notBuilt} |`);
lines.push(`| Rows with a DS gap noted (→ Requests to DSGAPS) | ${totals.dsGaps} |`);
lines.push("");
lines.push(problems.length ? `**Reference problems (${problems.length}):**\n${problems.map((p) => `- ${p}`).join("\n")}\n` : "Reference check: all files, exports and anchors resolve.\n");
let section = "";
const SECTIONS = { A: "A. Form view", B: "B. Form sidebar and timeline", C: "C. List view", D: "D. Feedback", E: "E. Global UI", F: "F. Sayr Studio modules", G: "G. Sayr record / app integration" };
for (const r of rows) {
  const s = r.id[0];
  if (s !== section) {
    section = s;
    lines.push(`## ${SECTIONS[s]}`, "", "| ID | Item | Kind | DS component · file | Exported (import path) | Showcase (#anchor) | Documented | App-only / Sayr business | DS gap |", "|---|---|---|---|---|---|---|---|---|");
  }
  const comp = r.comps.map((c) => `\`${c.sym}\` · ${c.file}${c.ok ? "" : " ⚠"}`).join("<br>") || "—";
  const exp = [...new Set(r.comps.map((c) => c.entry))].map((e) => `\`${e}\``).join("<br>") || "—";
  const demo = [...r.live.map((a) => `#${a}`), ...r.planned.map((a) => `#${a} *(planned)*`)].join(" ") || "—";
  lines.push(`| ${r.id} | ${esc(r.item)} | ${KIND[r.kind]} | ${comp} | ${exp} | ${demo} | ${esc(r.docs.join("; ")) || "—"} | ${esc(r.app ?? r.sayr ?? "") || "—"} | ${esc(r.gap ?? "") || "—"} |`);
}
lines.push("");
const md = lines.join("\n");
if (out) fs.writeFileSync(out, md);
else process.stdout.write(md);
console.error(JSON.stringify(totals));
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
