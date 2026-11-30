// Responsive audit (R3 RESPLAYOUT Step 0 / regression): loads Showcase sections and playground views at phone, tablet and
// desktop widths, EN/AR, light/dark, and records per target: document overflow, elements beyond the viewport (not clipped by
// a scrolling ancestor), interactive elements under 44×44 on a coarse pointer, and — for overlay targets — the opened
// overlay's box against the viewport. Writes JSON + screenshots.
//   node e2e/responsive-audit.mjs --base http://127.0.0.1:4853/showcase/ --pg http://127.0.0.1:4853/playground/ \
//        --out <dir> [--widths 360,390,768,1280] [--langs en,ar] [--themes light,dark] [--only id,id] [--shots 390,768,1280]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:4853/showcase/");
const PG = arg("pg", "");
const OUT = arg("out", "evidence-responsive");
const WIDTHS = arg("widths", "360,375,390,414,430,768,1280").split(",").map(Number);
const LANGS = arg("langs", "en,ar").split(",");
const THEMES = arg("themes", "light").split(",");
const SHOTS = new Set(arg("shots", "390,768,1280").split(",").map(Number));
const ONLY = arg("only", "") ? new Set(arg("only").split(",")) : null;
fs.mkdirSync(OUT, { recursive: true });

/** kind: section (showcase #id) · route (showcase full-screen hash) · pg (playground ?view=) ; open: click selector to open an overlay */
export const TARGETS = [
  { id: "app-shell-demo", kind: "route", hash: "#/demo/app-shell", area: "navigation + global header" },
  { id: "page-header", kind: "section", area: "page and record headers" },
  { id: "record-page-crm", kind: "section", area: "form view + record page" },
  { id: "record-page-dental", kind: "section", area: "form view + record page" },
  { id: "frappe-forms", kind: "section", area: "form view + record page" },
  { id: "frappe-form-sidebar", kind: "section", area: "record sidebars/timeline" },
  { id: "frappe-record", kind: "section", area: "record sidebars/timeline" },
  { id: "frappe-workflow", kind: "section", area: "Sayr runtime (lifecycle)" },
  { id: "record-p35", kind: "section", area: "Sayr runtime (lifecycle/feed)" },
  { id: "dialog", kind: "section", area: "dialogs", open: "[aria-haspopup=dialog]" },
  { id: "alert-dialog", kind: "section", area: "dialogs", open: "[aria-haspopup=dialog]" },
  { id: "sheet", kind: "section", area: "sheets", open: "[aria-haspopup=dialog]" },
  { id: "popover", kind: "section", area: "popovers", open: "[aria-haspopup=dialog]" },
  { id: "dropdown-menu", kind: "section", area: "dropdowns", open: "[aria-haspopup=menu]" },
  { id: "select", kind: "section", area: "selects", open: "[role=combobox]" },
  { id: "date-time-fields", kind: "section", area: "date pickers", open: "[aria-haspopup=dialog]" },
  { id: "stat-cards", kind: "section", area: "dashboards/cards" },
  { id: "chart", kind: "section", area: "dashboards/charts" },
  { id: "type-config", kind: "section", area: "Type Configuration + Form Builder" },
  { id: "fieldtypes-layout", kind: "section", area: "Form Builder layout" },
  { id: "ref-form", kind: "section", area: "form view (SHOWCASE reference)" },
  { id: "ref-record", kind: "section", area: "record page (SHOWCASE reference)" },
  { id: "responsive-headers", kind: "section", area: "page headers (R3 page)" },
  { id: "responsive-overlays", kind: "section", area: "overlays (R3 page)", open: "[data-testid=resp-dialog-tall]" },
  { id: "responsive-dashboard", kind: "section", area: "dashboard (R3 page)" },
  { id: "pg-cards", kind: "pg", view: "cards", area: "workspace / app overview" },
  { id: "pg-shell", kind: "pg", view: "shell", area: "navigation + global header" },
  { id: "pg-frappe", kind: "pg", view: "frappe", area: "form view + record page" },
];

async function measure(page, scope, coarse) {
  return page.evaluate(({ scope, coarse }) => {
    const vw = document.documentElement.clientWidth;
    const root = scope ? (document.getElementById(scope + "-content") || document.getElementById(scope)) : document.body;
    if (!root) return { missing: true };
    /** "scroll": an auto/scroll ancestor inside the viewport holds it (legitimate); "masked": an overflow hidden/clip
     *  ancestor cuts it off (a broken layout hidden by clipping); null: it sticks out of the page. */
    const holder = (el) => {
      for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "visible") continue;
        const r = p.getBoundingClientRect();
        if (r.left < -1 || r.right > vw + 1) continue; // the ancestor itself sticks out: keep looking
        return /auto|scroll/.test(ox) ? "scroll" : "masked";
      }
      return null;
    };
    const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.display !== "none" && !el.closest(".sr-only"); };
    const label = (el) => (el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : "") + " " + (el.textContent || "").trim().slice(0, 30)).replace(/\s+/g, " ");
    const beyond = [], masked = [];
    for (const el of root.querySelectorAll("*")) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > vw + 1 || r.left < -1) {
        const h = holder(el);
        if (h === null) beyond.push({ el: label(el), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
        else if (h === "masked") masked.push({ el: label(el), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
      }
    }
    // content cut off inside an overflow-hidden box that is narrower than its content (e.g. AppShell <main>, cards)
    const clippedBoxes = [];
    for (const el of root.querySelectorAll("*")) {
      if (!visible(el)) continue;
      const s = getComputedStyle(el);
      if (/hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && !/ellipsis/.test(s.textOverflow) && !el.closest("[data-radix-scroll-area-viewport]"))
        clippedBoxes.push({ el: label(el), client: el.clientWidth, scroll: el.scrollWidth });
    }
    const small = [];
    if (coarse) {
      for (const el of root.querySelectorAll("button, a[href], [role=button], [role=tab], [role=menuitem], [role=option], [role=checkbox], [role=switch], [role=radio], [role=combobox], input:not([type=hidden]), select, textarea, summary")) {
        if (!visible(el) || /^(Show code|Hide code|عرض الشيفرة|إخفاء الشيفرة)$/.test((el.textContent || "").trim())) continue;
        const r = el.getBoundingClientRect();
        if (r.right < 0 || r.left > vw) continue;
        // a hit area drawn by ::after (checkbox, radio, switch on a coarse pointer) counts
        const a = getComputedStyle(el, "::after");
        const aw = a.content && a.content !== "none" && a.position === "absolute" ? parseFloat(a.width) || 0 : 0;
        const ah = a.content && a.content !== "none" && a.position === "absolute" ? parseFloat(a.height) || 0 : 0;
        if (Math.max(r.width, aw) < 44 || Math.max(r.height, ah) < 44) small.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height) });
      }
    }
    // headers that wrap onto a second row: a flex row whose children sit on different lines
    const wrapped = [];
    const headers = root.querySelectorAll("[data-sf-header], [data-record-actions], [data-record-page] > .justify-between, .justify-between.flex-wrap, .sf-glass-pane.h-14");
    for (const h of headers) {
      if (!visible(h)) continue;
      const kids = [...h.children].filter(visible);
      if (kids.length < 2) continue;
      const tops = kids.map((k) => k.getBoundingClientRect());
      const multi = tops.some((r) => r.top >= tops[0].bottom - 2);
      if (multi) wrapped.push({ el: label(h).slice(0, 60), h: Math.round(h.getBoundingClientRect().height) });
    }
    return { vw, doc: document.documentElement.scrollWidth, beyondCount: beyond.length, beyond: beyond.slice(0, 8), maskedCount: masked.length, masked: masked.slice(0, 6), clippedCount: clippedBoxes.length, clipped: clippedBoxes.slice(0, 6), smallCount: small.length, small: small.slice(0, 10), wrappedCount: wrapped.length, wrapped: wrapped.slice(0, 6) };
  }, { scope, coarse });
}

async function overlayBox(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const el = [...document.querySelectorAll("[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-radix-popper-content-wrapper] > *")].filter((e) => e.getBoundingClientRect().width > 0).pop();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { role: el.getAttribute("role"), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vw, vh, inside: r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1, scrollsInside: el.scrollHeight > el.clientHeight + 1 || [...el.querySelectorAll("*")].some((c) => c.scrollHeight > c.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(c).overflowY)) };
  });
}

/** playwright-core's pinned build may be absent; fall back to the newest installed chromium (or $CHROMIUM_PATH). */
function chromiumPath() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try { if (fs.existsSync(chromium.executablePath())) return undefined; } catch {}
  const dir = path.join(process.env.HOME || "", ".cache/ms-playwright");
  const c = fs.existsSync(dir) ? fs.readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split("-")[1] - +a.split("-")[1]) : [];
  for (const d of c) { const p = path.join(dir, d, "chrome-linux64/chrome"); if (fs.existsSync(p)) return p; }
  return undefined;
}
const browser = await chromium.launch({ executablePath: chromiumPath() });
const results = [];
for (const t of TARGETS) {
  if (ONLY && !ONLY.has(t.id)) continue;
  if (t.kind === "pg" && !PG) continue;
  for (const width of WIDTHS) for (const lang of LANGS) for (const theme of THEMES) {
    const coarse = width < 1024;
    const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 1000 }, hasTouch: coarse, isMobile: coarse && width < 768, reducedMotion: "reduce", deviceScaleFactor: 1 });
    await ctx.addInitScript(([l, th]) => {
      for (const k of ["sfui-showcase-lang", "app_lang", "lang"]) localStorage.setItem(k, l);
      for (const k of ["sfui-showcase-theme", "app_theme", "theme"]) localStorage.setItem(k, th);
    }, [lang, theme]);
    const page = await ctx.newPage();
    const url = t.kind === "pg" ? `${PG}?view=${t.view}` : t.kind === "route" ? `${BASE}${t.hash}` : `${BASE}#${t.id}`;
    const row = { id: t.id, area: t.area, width, lang, theme };
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(t.kind === "section" ? 1200 : 600);
      const scope = t.kind === "section" ? t.id : null;
      Object.assign(row, await measure(page, scope, coarse));
      const base = `${t.id}-${width}-${lang}-${theme}`;
      if (SHOTS.has(width)) {
        if (scope) await page.evaluate((id) => document.getElementById(id)?.scrollIntoView({ block: "start" }), scope);
        await page.screenshot({ path: path.join(OUT, `${base}.png`) });
      }
      if (t.open) {
        const trig = page.locator(`#${t.id} ${t.open}`).first();
        if (await trig.count()) {
          await trig.scrollIntoViewIfNeeded();
          await trig.click({ timeout: 5000 });
          await page.waitForTimeout(500);
          row.overlay = (await overlayBox(page)) ?? "NOT-OPENED";
          if (SHOTS.has(width)) await page.screenshot({ path: path.join(OUT, `${base}-open.png`) });
        } else row.overlay = "no-trigger";
      }
    } catch (e) { row.error = String(e).slice(0, 200); }
    results.push(row);
    const o = row.overlay && typeof row.overlay === "object" ? ` overlay ${row.overlay.inside ? "inside" : "OUTSIDE"} ${row.overlay.w}x${row.overlay.h}` : "";
    const o2 = typeof row.overlay === "string" ? ` overlay ${row.overlay}` : "";
    console.log(`${t.id} ${width} ${lang} ${theme}: doc ${row.doc}/${row.vw} beyond ${row.beyondCount ?? "-"} masked ${row.maskedCount ?? "-"} clipped ${row.clippedCount ?? "-"} wrapped ${row.wrappedCount ?? "-"} small ${row.smallCount ?? "-"}${o}${o2}${row.error ? " ERR " + row.error : ""}`);
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, `audit${arg("tag", "")}.json`), JSON.stringify(results, null, 1));
