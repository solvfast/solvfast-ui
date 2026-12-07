// 0.12 icon standard — one spelling for icon sizes. Flags an icon (a lucide-react import, an `<svg>`, or a `*Icon`
// component) in src/**/*.tsx whose className spells its size as a pair `h-N w-N`: write `size-N`, or a scale class
// (`sf-icon-xs` 12 · `sf-icon-sm` 14 · `sf-icon-md` 16 · `sf-icon-lg` 20 · `sf-icon-xl` 24 — src/primitives/icon.ts).
// The spellings that existed when the standard landed are listed per file in scripts/check-icons.baseline.json (they
// are render-identical; DOM-capture fixtures pin many of them). A file may only go DOWN from its baseline count.
//   npm run check:icons                 check (exit 1 on a new pair spelling)
//   node scripts/check-icons.mjs --write-baseline   rewrite the baseline from the current tree (only after converting)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ts = createRequire(path.join(root, "package.json"))("typescript");
const BASELINE = path.join(root, "scripts/check-icons.baseline.json");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []);
const strings = (node, acc = []) => {
  if (!node) return acc;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) acc.push(node.text);
  else if (ts.isTemplateExpression(node)) { acc.push(node.head.text); node.templateSpans.forEach((s) => { strings(s.expression, acc); acc.push(s.literal.text); }); }
  else ts.forEachChild(node, (c) => strings(c, acc));
  return acc;
};

/** file → [{ line, icon, pair }] */
export function scan() {
  const found = {};
  for (const file of walk(path.join(root, "src"))) {
    const text = fs.readFileSync(file, "utf8");
    if (!/\bh-[\d.]+\b/.test(text)) continue;
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const icons = new Set(["svg"]);
    sf.statements.forEach((s) => {
      if (ts.isImportDeclaration(s) && /lucide-react/.test(s.moduleSpecifier.text) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings))
        s.importClause.namedBindings.elements.forEach((e) => icons.add(e.name.text));
    });
    const visit = (node) => {
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText();
        if (icons.has(tag) || /Icon$/.test(tag)) {
          const cls = node.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === "className");
          if (cls) for (const str of strings(cls.initializer)) {
            const toks = str.split(/\s+/);
            for (const t of toks) {
              const m = /^h-([\d.]+|\[[^\]]+\])$/.exec(t);
              if (m && toks.includes(`w-${m[1]}`)) {
                const rel = path.relative(root, file);
                (found[rel] ??= []).push({ line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, icon: tag, pair: `h-${m[1]} w-${m[1]}` });
              }
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const found = scan();
  const counts = Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length]).sort());
  if (process.argv.includes("--write-baseline")) {
    fs.writeFileSync(BASELINE, JSON.stringify({ note: "icon h-N w-N spellings present when the 0.12 icon standard landed; counts may only go down (scripts/check-icons.mjs)", files: counts }, null, 2) + "\n");
    console.log(`baseline written: ${Object.values(counts).reduce((a, b) => a + b, 0)} spellings in ${Object.keys(counts).length} files`);
    process.exit(0);
  }
  const base = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf8")).files : {};
  let bad = 0;
  for (const [f, list] of Object.entries(found)) {
    const allowed = base[f] ?? 0;
    if (list.length > allowed) {
      bad++;
      console.error(`✖ ${f}: ${list.length} icon size pair spelling(s), baseline ${allowed} — write size-N or sf-icon-*:`);
      for (const h of list) console.error(`    ${f}:${h.line} <${h.icon}> ${h.pair}`);
    }
  }
  const total = Object.values(found).reduce((n, l) => n + l.length, 0);
  const lower = Object.entries(base).filter(([f, n]) => (found[f]?.length ?? 0) < n).length;
  console.log(`${bad ? "✖" : "✔"} check:icons — ${total} legacy h-N w-N icon spellings (baseline ${Object.values(base).reduce((a, b) => a + b, 0)})${lower ? `; ${lower} file(s) below baseline: run --write-baseline to lock the gain` : ""}`);
  process.exit(bad ? 1 : 0);
}
