// Package audit (release checklist): run after `npm run build`.   node scripts/check-package.mjs
// - every `exports` target exists, and every JS entry has its types;
// - every bare import in dist/**/*.js and *.d.ts is a declared dependency or peer dependency (or Node built-in);
// - every declared dependency is actually used;
// - nothing in the tarball holds an absolute local path or a credential, and the tarball holds no repository-only
//   folder (showcase, playground, tests, e2e, tools, reference copies) and no .npmrc.
import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const problems = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

// 1. exports
for (const [key, target] of Object.entries(pkg.exports)) {
  const targets = typeof target === "string" ? [target] : Object.values(target);
  for (const t of targets) if (!fs.existsSync(path.join(root, t))) problems.push(`exports["${key}"] → ${t} does not exist`);
  if (typeof target === "object" && !target.types) problems.push(`exports["${key}"] has no types`);
}

// 2–3. imports vs declared dependencies
const declared = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {})]);
const builtins = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));
const used = new Set();
const pkgName = (spec) => spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/");
const files = walk(path.join(root, "dist")).filter((f) => /\.(js|cjs|d\.ts|d\.cts)$/.test(f));
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  for (const m of src.matchAll(/(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (!spec || spec.startsWith(".") || spec.startsWith("/")) continue;
    const name = pkgName(spec);
    if (builtins.has(spec) || builtins.has(name)) continue;
    used.add(name);
    if (!declared.has(name)) problems.push(`${path.relative(root, f)} imports "${spec}", which is not a dependency or peer dependency`);
  }
}
// Types-only dependencies that a peer's own .d.ts needs but does not declare. recharts 2.x types import "lodash"
// without depending on @types/lodash; dist/chart re-exports recharts types, so consumers need it without skipLibCheck.
const TYPES_FOR_PEER = { "@types/lodash": "recharts" };
for (const d of Object.keys(pkg.dependencies ?? {})) {
  if (TYPES_FOR_PEER[d] && used.has(TYPES_FOR_PEER[d])) continue;
  if (!used.has(d)) problems.push(`dependency "${d}" is declared but never imported by dist/`);
}

// 4. tarball contents: no absolute local paths, no credentials, no repository-only folders; 5. maps without source text
const listing = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))[0];
const CREDENTIAL = /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|npm_[A-Za-z0-9]{30,}|_authToken=(?!\$\{)[A-Za-z0-9_.-]{20,}/;
const REPO_ONLY = /^(showcase|playground|tests|e2e|tools|upstream|scripts)\/|(^|\/)\.npmrc$/;
for (const { path: p } of listing.files) {
  if (REPO_ONLY.test(p)) problems.push(`${p} is repository-only and must not be in the tarball`);
  const full = path.join(root, p);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, "utf8");
  if (/\/home\/|\/tmp\/|\/Users\//.test(text)) problems.push(`${p} contains an absolute local path`);
  if (CREDENTIAL.test(text)) problems.push(`${p} contains what looks like a credential (token) — remove it`);
  // 5. source maps must not embed the TypeScript source (owner decision, Phase 27): no non-empty `sourcesContent`.
  if (p.endsWith(".map")) {
    let map; try { map = JSON.parse(text); } catch { problems.push(`${p} is not valid JSON`); continue; }
    if (Array.isArray(map.sourcesContent) && map.sourcesContent.some((c) => typeof c === "string" && c.length > 0)) problems.push(`${p} embeds source text (sourcesContent)`);
    if ((map.sources ?? []).some((s) => /^\/|^[A-Za-z]:\\/.test(s))) problems.push(`${p} has an absolute source path`);
  }
}

console.log(`  exports: ${Object.keys(pkg.exports).length} · built files scanned: ${files.length} · npm imports: ${[...used].sort().join(", ")}`);
console.log(`  tarball: ${listing.entryCount} files, ${(listing.size / 1024).toFixed(1)} kB packed (${listing.name}@${listing.version})`);
if (problems.length) { console.error(problems.map((p) => `✖ ${p}`).join("\n")); process.exit(1); }
console.log("✔ package OK");
