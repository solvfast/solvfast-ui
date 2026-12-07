// Touch-target sweep of icon-only controls (0.12 icon standard, P0 §5/§6) over a built Showcase.
//   node e2e/icon-standard/touch-sweep.mjs --base http://127.0.0.1:5190/cur/ [--widths 390,768] [--langs en,ar]
//        [--themes light] [--only id,id] [--out results.json] [--jobs 3] [--grid 7]
// Context: hasTouch + isMobile (a coarse pointer). For every visible icon-only control of the target (a button / link /
// [role=button] whose only content is an svg, or anything with .sf-icon-button):
//   - measure: visible box, glyph size, the hook, the ::after hit area;
//   - HIT: scroll it to the centre, sample a grid×grid lattice over its hit box (max(box, 44) × max(box, 44), centred) and
//     require every in-viewport point to resolve (elementFromPoint) to the control or a descendant;
//   - OVERLAP: no lattice point may lie inside ANOTHER target's visible box (button, link, input, tab, menu item,
//     checkbox …) — such a point is either blocked by it or steals its taps. Not "another target": an ancestor of the
//     control (a clickable row / card) and a box that wholly contains the control (a field with an in-field adornment:
//     the adornment's hit area inside its own field is by design).
// Exit 1 on any HIT / OVERLAP failure.
import fs from "node:fs";
import { arg, launch, openTarget, pool } from "./common.mjs";

const BASE = arg("base");
const WIDTHS = arg("widths", "390,768").split(",").map(Number);
const LANGS = arg("langs", "en,ar").split(","), THEMES = arg("themes", "light").split(",");
const GRID = Number(arg("grid", "7"));
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
export const TARGETS = [
  { id: "app-shell-demo", route: "#/demo/app-shell" },
  { id: "ref-list" }, { id: "list-view" }, { id: "frappe-list-view" }, { id: "p35-list" },
  { id: "record-page-crm" }, { id: "ref-record" }, { id: "desk-form" }, { id: "ref-sayr" }, { id: "ref-form" }, { id: "frappe-forms" },
  { id: "page-header" }, { id: "responsive-headers" }, { id: "shell-parts" }, { id: "button" }, { id: "pagination" },
  { id: "fields" }, { id: "core-fields" }, { id: "record-p35" }, { id: "type-config" }, { id: "frappe-record-actions" },
  { id: "dialog", key: "dialog:open", open: "[aria-haspopup=dialog]" },
  { id: "sheet", key: "sheet:open", open: "button[aria-haspopup=dialog]" },
  { id: "dropdown-menu", key: "dropdown-menu:open", open: "button[aria-haspopup=menu]" },
  { id: "record-page-crm", key: "record-page-crm:menu", open: "button[aria-haspopup=menu]" },
  { id: "ref-sayr", key: "ref-sayr:details", open: "[data-record-aside-open]", phoneOnly: true },
];

async function sweep(page, scope, overlay, grid) {
  return page.evaluate(({ scope, overlay, grid }) => {
    const vw = innerWidth, vh = innerHeight;
    let root;
    if (overlay) root = [...document.querySelectorAll("[role=dialog],[role=menu],[role=alertdialog]")].filter((e) => e.getBoundingClientRect().width > 0).pop();
    else root = scope ? document.getElementById(`${scope}-content`) || document.getElementById(scope) : document.body;
    if (!root) return { missing: true };
    const TARGET = "button, a[href], [role=button], [role=tab], [role=combobox], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=checkbox], [role=switch], [role=radio], [role=link], summary, input:not([type=hidden]), select, textarea";
    const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && !e.closest("[aria-hidden=true], [inert]") && cs.pointerEvents !== "none"; };
    const textOf = (e) => { let t = ""; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.parentElement.closest(".sr-only")) t += n.textContent; } return t.trim(); };
    const all = [...document.querySelectorAll(TARGET)].filter(visible);
    const icons = [...root.querySelectorAll(`button, a[href], [role=button], .sf-icon-button`)].filter((e) => visible(e) && (e.classList.contains("sf-icon-button") || (e.querySelector("svg") && !textOf(e) && !e.querySelector("img, input, [role=img]"))));
    const name = (e) => (e ? `${e.tagName.toLowerCase()}${e.getAttribute("aria-label") ? `[${e.getAttribute("aria-label").slice(0, 30)}]` : ""}${e.className && typeof e.className === "string" ? "." + e.className.split(/\s+/).filter((c) => /^(sf-|lucide-)/.test(c)).slice(0, 2).join(".") : ""}${textOf(e) ? `"${textOf(e).slice(0, 20)}"` : ""}` : "null");
    const outsideRadius = (el, r, x, y) => {
      const cs = getComputedStyle(el);
      const rad = (v) => Math.min(parseFloat(v) || 0, r.width / 2, r.height / 2);
      const corners = [[r.left, r.top, rad(cs.borderTopLeftRadius), 1, 1], [r.right, r.top, rad(cs.borderTopRightRadius), -1, 1], [r.left, r.bottom, rad(cs.borderBottomLeftRadius), 1, -1], [r.right, r.bottom, rad(cs.borderBottomRightRadius), -1, -1]];
      for (const [cx0, cy0, R, sx, sy] of corners) {
        if (!R) continue;
        const ox = cx0 + sx * R, oy = cy0 + sy * R; // the corner arc's centre
        if ((x - ox) * sx < 0 && (y - oy) * sy < 0 && Math.hypot(x - ox, y - oy) > R - 0.5) return true;
      }
      return false;
    };
    const out = [];
    for (const b of icons) {
      b.scrollIntoView({ block: "center", inline: "center" });
      const r = b.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
      const svg = b.querySelector("svg"); const g = svg ? svg.getBoundingClientRect() : null;
      const after = getComputedStyle(b, "::after");
      const afterBox = after.content && after.content !== "none" && after.position === "absolute" ? { w: parseFloat(after.width), h: parseFloat(after.height) } : null;
      const hw = Math.max(r.width, 44), hh = Math.max(r.height, 44), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hit = { left: cx - hw / 2, top: cy - hh / 2, w: hw, h: hh };
      // other targets near the hit box (not ancestors / descendants, not a box that contains the control)
      const others = all.filter((t) => t !== b && !t.contains(b) && !b.contains(t)).map((t) => ({ t, r: t.getBoundingClientRect() }))
        .filter(({ r: q }) => q.right > hit.left && q.left < hit.left + hw && q.bottom > hit.top && q.top < hit.top + hh)
        .filter(({ r: q }) => !(q.left <= r.left + 0.5 && q.right >= r.right - 0.5 && q.top <= r.top + 0.5 && q.bottom >= r.bottom - 0.5));
      const fails = [];
      let n = 0, inVp = 0, corners = 0;
      for (let i = 0; i < grid; i++) for (let j = 0; j < grid; j++) {
        const x = hit.left + 1 + (hw - 2) * (i / (grid - 1)), y = hit.top + 1 + (hh - 2) * (j / (grid - 1)); // 1 px inset: sub-pixel layout at an exact 44 px pitch
        n++;
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue; // a viewport-edge clamp is allowed
        inVp++;
        const at = document.elementFromPoint(x, y);
        const own = at && (at === b || b.contains(at));
        const inside = others.find(({ r: q }) => x >= q.left && x <= q.right && y >= q.top && y <= q.bottom);
        // a rounded control whose own box is its hit area (no ::after): Chromium honours border-radius in hit testing, so
        // a lattice point in a rounded-off corner misses it — reported as CORNER (not a failure) when nothing else is there
        if (!own && !inside && !afterBox && outsideRadius(b, r, x, y)) { corners++; continue; }
        if (!own) fails.push({ kind: "HIT", x: Math.round(x - cx), y: Math.round(y - cy), by: name(at), other: inside ? name(inside.t) : "" });
        else if (inside) fails.push({ kind: "OVERLAP", x: Math.round(x - cx), y: Math.round(y - cy), by: name(inside.t), other: "" });
      }
      // a neighbour's centre-to-centre pitch (same row / column) for the report
      out.push({
        name: name(b), hook: b.classList.contains("sf-icon-button"), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
        glyph: g ? `${Math.round(g.width * 10) / 10}×${Math.round(g.height * 10) / 10}` : "", after: afterBox, hitW: hw, hitH: hh, points: n, inViewport: inVp,
        corners, fails: fails.length, failKinds: [...new Set(fails.map((f) => `${f.kind} by ${f.by}${f.other ? ` (inside ${f.other})` : ""}`))].slice(0, 4),
      });
    }
    scrollTo(0, 0);
    return { controls: out };
  }, { scope, overlay, grid });
}

const browser = await launch();
const rows = [];
const jobs = [];
for (const t of TARGETS) {
  const key = t.key ?? t.id;
  if (ONLY && !ONLY.has(t.id) && !ONLY.has(key)) continue;
  for (const width of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) {
    if (t.phoneOnly && width >= 768) continue;
    jobs.push(async () => {
      let res;
      try {
        const { ctx, page } = await openTarget(browser, BASE, t, { width, height: width < 768 ? 844 : 1024, touch: true, lang, theme });
        try {
          const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
          res = await sweep(page, t.route ? null : t.id, !!t.open, GRID);
          res.coarse = coarse;
        } finally { await ctx.close(); }
      } catch (e) { res = { error: String(e).slice(0, 200) }; }
      const c = res.controls ?? [];
      const bad = c.filter((x) => x.fails);
      rows.push({ key, width, lang, theme, ...res });
      console.log(`${res.error || res.missing || bad.length ? "✖" : "✔"} ${key} ${width} ${lang} ${theme}: ${c.length} icon-only controls, ${c.filter((x) => x.hook).length} hooked, visible ${[...new Set(c.map((x) => `${x.w}×${x.h}`))].slice(0, 6).join(" ")}${res.error ? ` ERROR ${res.error}` : ""}${res.missing ? " MISSING" : ""}${bad.length ? "\n    " + bad.slice(0, 8).map((x) => `${x.name} ${x.w}×${x.h} ${x.fails}/${x.inViewport} pts: ${x.failKinds.join("; ")}`).join("\n    ") + (bad.length > 8 ? `\n    … +${bad.length - 8}` : "") : ""}`);
    });
  }
}
await pool(jobs, Number(arg("jobs", "3")));
await browser.close();
const fails = rows.filter((r) => r.error || r.missing || (r.controls ?? []).some((x) => x.fails));
if (arg("out", "")) fs.writeFileSync(arg("out"), JSON.stringify({ base: BASE, grid: GRID, runs: rows.length, failingRuns: fails.length, rows }, null, 2));
console.log(`\n${rows.length} runs, ${fails.length} with failures`);
process.exit(fails.length ? 1 : 0);
