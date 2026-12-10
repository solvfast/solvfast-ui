#!/usr/bin/env node
/**
 * 0.12.0 final consolidation — re-runs EXACTLY the evidence tests listed in docs/final/feature-preservation-final.tsv
 * and prints the totals per final category (and per result), so the lead can re-run it on the integrated commit.
 *
 *   node scripts/final-fp-check.mjs                 run vitest on the evidence files, match each row's named tests
 *   node scripts/final-fp-check.mjs --json <file>   use an existing vitest JSON report instead of running
 *   node scripts/final-fp-check.mjs --write         also rewrite the TSV's `result` column
 *   node scripts/final-fp-check.mjs --tsv <path>    another TSV (same columns)
 *
 * evidence_test: items separated by " ;; ", each `tests/<file>::<vitest full name>` (describe titles + test title) or
 * `cmd:<shell command>` (exit 0 = pass). A row's result: pass (every item passed) | fail | not-found (a named test is
 * not in the report: renamed or removed) | skipped (e.g. Chromium tests without the pinned browser; never counted as
 * pass) | none (no evidence: rows whose category needs none). Exit 1 when a *-verified row is not `pass`.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const TSV = path.resolve(ROOT, opt("--tsv") ?? "docs/final/feature-preservation-final.tsv");
const SEP = " ;; ";

/** Tab-separated with optional "…" quoting ("" = a quote), as spreadsheet tools write it. */
function parseTsv(text) {
  const rows = []; let row = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const text = fs.readFileSync(TSV, "utf8");
const [head, ...body] = parseTsv(text);
const col = Object.fromEntries(head.map((h, i) => [h, i]));
for (const need of ["id", "final_status", "evidence_test", "result"]) if (!(need in col)) { console.error(`TSV lacks column ${need}`); process.exit(2); }
const items = (r) => (r[col.evidence_test] ?? "").split(SEP).map((s) => s.trim()).filter(Boolean);
const split = (it) => { const k = it.indexOf("::"); return [it.slice(0, k), it.slice(k + 2)]; };

const files = [...new Set(body.flatMap(items).filter((it) => !it.startsWith("cmd:")).map((it) => split(it)[0]))].sort();
for (const f of files) if (!fs.existsSync(path.join(ROOT, f))) console.warn(`warning: evidence file missing: ${f}`);

let reportPath = opt("--json");
if (!reportPath) {
  reportPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "final-fp-")), "vitest.json");
  console.log(`running vitest on ${files.length} evidence files …`);
  const res = spawnSync("npx", ["vitest", "run", ...files.filter((f) => fs.existsSync(path.join(ROOT, f))), "--reporter=dot", "--reporter=json", `--outputFile.json=${reportPath}`,
    "--testTimeout=20000", "--maxWorkers=6", "--minWorkers=1"], { cwd: ROOT, stdio: ["ignore", "inherit", "inherit"] });
  if (!fs.existsSync(reportPath)) { console.error(`vitest wrote no report (exit ${res.status})`); process.exit(2); }
}
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const status = new Map(); // "file::fullName" -> passed | failed | skipped | pending | todo
for (const f of report.testResults) {
  const rel = path.relative(ROOT, f.name);
  for (const a of f.assertionResults) {
    const k = `${rel}::${a.fullName}`;
    // a duplicated full name (parameterised titles): the worst result wins
    const prev = status.get(k);
    status.set(k, prev === "failed" ? prev : a.status);
  }
}

const cmdCache = new Map();
const runCmd = (c) => {
  if (!cmdCache.has(c)) { try { execSync(c, { cwd: ROOT, stdio: "ignore" }); cmdCache.set(c, "pass"); } catch { cmdCache.set(c, "fail"); } }
  return cmdCache.get(c);
};
const itemResult = (it) => {
  if (it.startsWith("cmd:")) return runCmd(it.slice(4));
  const s = status.get(it);
  if (s == null) return "not-found";
  return s === "passed" ? "pass" : s === "failed" ? "fail" : "skipped";
};
const RANK = { fail: 4, "not-found": 3, skipped: 2, pass: 1 };

const totals = {}; const bad = [];
for (const r of body) {
  const ev = items(r);
  const res = ev.length ? ev.map(itemResult).reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "pass") : "none";
  r[col.result] = res;
  const cat = r[col.final_status];
  (totals[cat] ??= {})[res] = (totals[cat][res] ?? 0) + 1;
  if (/-verified$/.test(cat) && res !== "pass") bad.push(`${r[col.id]}\t${cat}\t${res}\t${ev.filter((it) => itemResult(it) !== "pass").join(SEP).slice(0, 300)}`);
}

const ORDER = ["preserved-verified", "moved-verified", "existing-unverified", "previously-incomplete", "existing-backlog", "blocked-external", "missing-or-regressed"];
const cats = [...ORDER, ...Object.keys(totals).filter((c) => !ORDER.includes(c))];
console.log(`\nfeature preservation (${path.relative(ROOT, TSV)}): ${body.length} rows`);
console.log("category".padEnd(24) + "rows".padStart(6) + "  results");
for (const c of cats) {
  const t = totals[c] ?? {};
  const n = Object.values(t).reduce((a, b) => a + b, 0);
  console.log(c.padEnd(24) + String(n).padStart(6) + "  " + Object.entries(t).map(([k, v]) => `${k} ${v}`).join(", "));
}
if (bad.length) { console.log(`\n${bad.length} verified row(s) not passing:`); for (const b of bad) console.log("  " + b); }

if (args.includes("--write")) {
  const esc = (s) => (/[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  fs.writeFileSync(TSV, [head, ...body].map((r) => r.map((c) => esc(c ?? "")).join("\t")).join("\n") + "\n");
  console.log(`\nresult column written to ${path.relative(ROOT, TSV)}`);
}
process.exit(bad.length ? 1 : 0);
