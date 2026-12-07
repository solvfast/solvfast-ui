// Static scan: icons inside <Button> (any depth), <DropdownMenuSubTrigger> (any depth) and <DropdownMenuItem> (direct
// children) whose own className sets a size other than 16 px. Until 0.12 the container forced 16 px over the icon's
// class ([&_svg]:size-4, specificity 0,1,1); from 0.12 the container's 16 px is a zero-specificity default, so such an
// icon would start rendering at its own size. Every hit must be changed to the 16 px spelling to keep desktop identical.
//
//   node e2e/icon-standard/scan-button-icons.mjs [--json out.json] [--fix] [dirs…]   (default dirs: src showcase/src playground/src)
// --fix rewrites each hit's size classes to the 16 px `size-4` (render-identical under the 0.12 rule), except in the
// files another owner holds (PROTECTED: listed only).
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const args = process.argv.slice(2);
const jsonAt = args.indexOf("--json");
const jsonOut = jsonAt >= 0 ? args.splice(jsonAt, 2)[1] : null;
const FIX = args.includes("--fix"); if (FIX) args.splice(args.indexOf("--fix"), 1);
const PROTECTED = [/^src\/record\/RecordPage\.tsx$/, /^src\/record\/RecordRail\.tsx$/, /^src\/sayr\//, /^src\/frappe\/form\/FrappeFormView\.tsx$/, /^src\/frappe\/record\/FrappeFormSidebar\.tsx$/];
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const dirs = (args.length ? args : ["src", "showcase/src", "playground/src"]).map((d) => path.join(root, d));
const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [path.join(d, e.name)] : []) : [];

const DEEP = new Set(["Button", "DropdownMenuSubTrigger"]);
const DIRECT = new Set(["DropdownMenuItem"]);
/** px of a Tailwind size token value (`3.5` → 14, `[18px]` → 18, `[1.125rem]` → 18), or null */
function px(v) {
  if (/^\d+(\.\d+)?$/.test(v)) return Number(v) * 4;
  let m = /^\[(\d+(?:\.\d+)?)px\]$/.exec(v); if (m) return Number(m[1]);
  m = /^\[(\d+(?:\.\d+)?)rem\]$/.exec(v); if (m) return Number(m[1]) * 16;
  return null;
}
const ICON_PX = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 };
/** the size tokens of a class list: unprefixed h-*, w-*, size-*, sf-icon-* */
function sizes(tokens) {
  const out = [];
  for (const t of tokens) {
    let m = /^(h|w|size)-(.+)$/.exec(t);
    if (m && px(m[2]) != null) { out.push({ t, axis: m[1], px: px(m[2]) }); continue; }
    m = /^sf-icon-(xs|sm|md|lg|xl)$/.exec(t);
    if (m) out.push({ t, axis: "size", px: ICON_PX[m[1]] });
  }
  return out;
}
const strings = (node, acc = []) => {
  if (!node) return acc;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) acc.push(node.text);
  else if (ts.isTemplateExpression(node)) { acc.push(node.head.text); node.templateSpans.forEach((s) => { strings(s.expression, acc); acc.push(s.literal.text); }); }
  else ts.forEachChild(node, (c) => strings(c, acc));
  return acc;
};
const tagOf = (el) => (ts.isJsxElement(el) ? el.openingElement : el).tagName.getText();
const attrsOf = (el) => (ts.isJsxElement(el) ? el.openingElement : el).attributes;

const hits = [];
for (const file of dirs.flatMap(walk)) {
  const text = fs.readFileSync(file, "utf8");
  if (!/<(Button|DropdownMenuItem|DropdownMenuSubTrigger)\b/.test(text)) continue;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  // icon tags: lucide-react imports (and aliases), `svg`, and *Icon components
  const icons = new Set(["svg"]);
  sf.statements.forEach((s) => {
    if (ts.isImportDeclaration(s) && /lucide-react/.test(s.moduleSpecifier.text) && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings))
      s.importClause.namedBindings.elements.forEach((e) => icons.add(e.name.text));
  });
  // locals bound to a lucide icon (`const Chevron = rtl ? ChevronLeft : ChevronRight`, `const { icon: Icon } = …`)
  const bindLocals = (n) => {
    if ((ts.isVariableDeclaration(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name) && /^[A-Z]/.test(n.name.text) && n.initializer) {
      let hit = false; const look = (x) => { if (ts.isIdentifier(x) && icons.has(x.text)) hit = true; ts.forEachChild(x, look); }; look(n.initializer);
      if (hit) icons.add(n.name.text);
    }
    ts.forEachChild(n, bindLocals);
  };
  bindLocals(sf);
  const isIcon = (tag) => icons.has(tag) || /Icon$/.test(tag) || /^(icon|Icon)$/.test(tag);
  const check = (el, container) => {
    const tag = tagOf(el);
    if (!isIcon(tag)) return;
    const cls = attrsOf(el).properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === "className");
    if (!cls) return;
    const toks = strings(cls.initializer).join(" ").split(/\s+/).filter(Boolean);
    const sz = sizes(toks);
    const prefixed = toks.filter((t) => /^[a-z0-9[\]&_:-]+:(h|w|size)-/.test(t) && !/^\[/.test(t));
    const off = sz.filter((s) => s.px !== 16);
    if (!off.length && !prefixed.length) return;
    const { line } = sf.getLineAndCharacterOfPosition(el.getStart());
    const init = cls.initializer;
    hits.push({ file: path.relative(root, file), line: line + 1, container, icon: tag, classes: sz.map((s) => s.t).join(" "), prefixed: prefixed.join(" "), px: [...new Set(off.map((s) => s.px))],
      start: init.getStart(), end: init.getEnd(), off: off.map((s) => s.t) });
  };
  // direct children of a DropdownMenuItem in the DOM: JSX children, through fragments / {expr} / && / ?: but not elements
  const directKids = (node, cb) => {
    if (ts.isJsxElement(node) && tagOf(node) === "" /* fragment handled below */) return;
    if (ts.isJsxFragment(node)) { node.children.forEach((c) => directKids(c, cb)); return; }
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) { cb(node); return; }
    if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node) || ts.isBinaryExpression(node) || ts.isConditionalExpression(node)) ts.forEachChild(node, (c) => directKids(c, cb));
  };
  const visit = (node, deep) => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = tagOf(node);
      if (deep) check(node, deep);
      if (ts.isJsxElement(node)) {
        const nextDeep = DEEP.has(tag) ? tag : deep;
        if (DIRECT.has(tag)) node.children.forEach((c) => directKids(c, (k) => check(k, tag)));
        node.children.forEach((c) => visit(c, nextDeep));
        ts.forEachChild(node.openingElement, (c) => visit(c, deep));
        return;
      }
    }
    ts.forEachChild(node, (c) => visit(c, deep));
  };
  visit(sf, null);
}
const uniq = [...new Map(hits.map((h) => [`${h.file}:${h.start}`, h])).values()];
if (FIX) {
  const byFile = Object.groupBy ? Object.groupBy(uniq, (h) => h.file) : uniq.reduce((a, h) => ((a[h.file] ??= []).push(h), a), {});
  for (const [rel, hs] of Object.entries(byFile)) {
    if (PROTECTED.some((re) => re.test(rel))) continue;
    let text = fs.readFileSync(path.join(root, rel), "utf8");
    for (const h of hs.filter((x) => !x.prefixed).sort((a, b) => b.start - a.start)) {
      let attr = text.slice(h.start, h.end), first = true;
      for (const t of h.off) {
        const re = new RegExp(`(^|[\\s"'\`])${t.replace(/[.[\]]/g, "\\$&")}(?=[\\s"'\`])`);
        attr = attr.replace(re, (m, pre) => (first ? (first = false, `${pre}size-4`) : pre));
      }
      attr = attr.replace(/ {2,}/g, " ").replace(/(["'`]) /g, "$1").replace(/ (["'`])/g, "$1");
      text = text.slice(0, h.start) + attr + text.slice(h.end);
    }
    fs.writeFileSync(path.join(root, rel), text);
  }
}
for (const h of uniq) console.log(`${h.file}:${h.line}\t${h.container}\t<${h.icon}> ${h.classes}${h.prefixed ? `  [prefixed: ${h.prefixed}]` : ""}`);
console.log(`\n${uniq.length} icon(s) with a non-16px size inside Button / DropdownMenuItem / SubTrigger`);
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(uniq, null, 2));
