// Rendered glyph sizes: every visible <svg> of every Showcase section (routes.ts) in two builds, compared in DOM order.
//   node e2e/icon-standard/glyph-sizes.mjs --a http://127.0.0.1:5190/base/ --b http://127.0.0.1:5190/cur/ \
//        [--width 1440] [--touch] [--langs en] [--themes light] [--only id,id] [--out file.json] [--jobs 3]
// Exit 1 when any glyph's rendered size differs. A glyph is matched by its index in the section and its lucide class.
import fs from "node:fs";
import path from "node:path";
import { arg, launch, openTarget, pool } from "./common.mjs";

const A = arg("a"), B = arg("b");
const WIDTH = Number(arg("width", "1440"));
const TOUCH = process.argv.includes("--touch");
const HEIGHT = WIDTH < 768 ? 844 : WIDTH === 768 ? 1024 : 900;
const LANGS = arg("langs", "en").split(","), THEMES = arg("themes", "light").split(",");
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
const here = path.dirname(new URL(import.meta.url).pathname);
const routes = fs.readFileSync(path.join(here, "../../showcase/src/routes.ts"), "utf8");
const targets = [{ id: "app-shell-demo", route: "#/demo/app-shell" }];
for (const line of routes.split("\n")) for (const m of line.matchAll(/\bid: "([a-z0-9-]+)"/g)) {
  if (/\bicon:/.test(line.slice(m.index)) && /pages: \[/.test(line)) continue;
  if (!targets.some((t) => t.id === m[1])) targets.push({ id: m[1] });
}
const sel = targets.filter((t) => !ONLY || ONLY.has(t.id));

async function glyphs(browser, base, t, lang, theme) {
  const { ctx, page } = await openTarget(browser, base, t, { width: WIDTH, height: HEIGHT, touch: TOUCH, lang, theme });
  try {
    return await page.evaluate((id) => {
      const root = id ? document.getElementById(`${id}-content`) || document.getElementById(id) : document.body;
      if (!root) return null;
      return [...root.querySelectorAll("svg")].filter((s) => !s.closest("svg svg") && s.getBoundingClientRect().width > 0).map((s) => {
        const r = s.getBoundingClientRect();
        const lucide = [...s.classList].find((c) => /^lucide-/.test(c) && c !== "lucide-icon") || "";
        const ctrl = s.closest("button,a,[role=menuitem],[role=button]");
        return { k: lucide, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, cls: s.getAttribute("class") || "", ctrl: ctrl ? (ctrl.getAttribute("aria-label") || ctrl.textContent || "").trim().slice(0, 40) : "" };
      });
    }, t.route ? null : t.id);
  } finally { await ctx.close(); }
}

const browser = await launch();
const out = [];
let diffs = 0;
const jobs = [];
for (const t of sel) for (const lang of LANGS) for (const theme of THEMES) jobs.push(async () => {
  const [ga, gb] = [await glyphs(browser, A, t, lang, theme).catch((e) => String(e)), await glyphs(browser, B, t, lang, theme).catch((e) => String(e))];
  const row = { id: t.id, lang, theme, a: Array.isArray(ga) ? ga.length : ga, b: Array.isArray(gb) ? gb.length : gb, diffs: [] };
  if (Array.isArray(ga) && Array.isArray(gb)) {
    const n = Math.max(ga.length, gb.length);
    for (let i = 0; i < n; i++) {
      const x = ga[i], y = gb[i];
      if (!x || !y || x.k !== y.k) { row.diffs.push({ i, a: x, b: y, why: "order" }); continue; }
      if (x.w !== y.w || x.h !== y.h) row.diffs.push({ i, a: x, b: y, why: "size" });
    }
  }
  diffs += row.diffs.length;
  out.push(row);
  console.log(`${row.diffs.length ? "✖" : "✔"} ${t.id} ${lang} ${theme} glyphs ${row.a}/${row.b}${row.diffs.length ? "\n    " + row.diffs.slice(0, 5).map((d) => `#${d.i} ${d.why} ${d.a?.k} ${d.a?.w}×${d.a?.h} → ${d.b?.k} ${d.b?.w}×${d.b?.h} [${d.b?.cls}] in "${d.b?.ctrl}"`).join("\n    ") : ""}`);
});
await pool(jobs, Number(arg("jobs", "3")));
await browser.close();
if (arg("out", "")) fs.writeFileSync(arg("out"), JSON.stringify({ width: WIDTH, touch: TOUCH, sections: out.length, glyphs: out.reduce((n, r) => n + (typeof r.b === "number" ? r.b : 0), 0), diffs, rows: out }, null, 2));
console.log(`\n${out.length} section runs, ${diffs} glyph size difference(s)`);
process.exit(diffs ? 1 : 0);
