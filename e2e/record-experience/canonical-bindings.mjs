// The canonical Record Page (#ref-record) in its three bindings — Generic (RecordPage + RecordRail), Frappe
// (FrappeRecordPage) and Sayr (SayrRecordPage) — on the BUILT Showcase, at 1440 (fine pointer), 390 and 360 (touch; 360 light only), in
// English and Arabic, light and dark. Browser-simulated (headless Chromium + the Showcase's simulated Frappe site and fake
// Sayr engine; the Generic binding has illustrative data) — never real-backend or real-device evidence.
//
//   (cd showcase/dist && python3 -m http.server 5193 --bind 127.0.0.1) &   # stop it by its PID afterwards
//   CHROME=~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome node e2e/record-experience/canonical-bindings.mjs http://127.0.0.1:5193/ [shotsDir]
//
// Per binding × width × language × theme:
//  B1  one frame: exactly one [data-record-page], one header card, one Back, at most one Save (exactly one in Generic on
//      desktop), exactly one ⋯ (record menu); the theme and direction applied
//  B2  rail sections render: inline on 1440 (≥ 2 cards, Lifecycle among them); on 390 NOT inline — the Details button
//      opens a sheet (dialog) with the cards
//  B3  no horizontal overflow: the page, and the phone toolbar row (its actions never scroll sideways; ⋯ on screen)
//  B4  touch (390): every visible icon-only control in the toolbar and header is drawn < 44 px and its whole 44 × 44 hit
//      area is reachable: elementFromPoint at a 7 × 7 lattice over the max(box, 44) square (edges inset 1 px) resolves to
//      the control or a descendant (not clipped by an overflow container, not covered by a neighbour); no page errors
// Once per binding × width (English, light):
//  P1  profiles: read-only → no mutation control (the profile's absent names; no Save, no lifecycle Actions; on touch the
//      B4 lattice on the then icon-only toolbar);
//      restricted-actions → only the restricted transition; unknown rights → nothing that changes the record
//      (Generic saved; Frappe new record; Sayr new record: no Create)
//  P2  (touch, ar) the read-only profile's icon-only toolbar passes the B4 lattice in RTL
//  H1  (Frappe, Sayr; 1440 en) History tab: the comment box is enabled for full and read-only (add_comment needs read);
//      Frappe with unknown rights on a workflow record (rule 9): no box
//  E2  (Frappe, Sayr; touch) read first on the phone: a card's Edit opens it; typing keeps the page and the card's
//      Cancel / Save on screen
//  V1  (Frappe, Sayr) read first by default (D5; FrappeRecordPage's default since 0.12.0-record.2, the Showcase's Editing
//      default): every section card shows values with its Edit, no editable field at rest
//  F1  (Frappe, 390 / 360, en + ar; Editing "Always editable" = viewFirst={false}) workflow record after an edit: Back · Details · Save · ⋯ fit the row (no sideways
//      scroll) and their hit areas pass the B4 lattice
//  G1  (Generic, 390 / 360, en + ar) the same after an edit of a card
//  W1  (Frappe, 1440, en) Frappe Workflow: the Lifecycle card, Send for Approval → Pending Approval; Approved (end of the
//      lifecycle) offers no Actions
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:5193/";
const SHOTS = process.argv[3] ?? new URL("./shots/", import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const results = [];
let failed = 0;

async function open({ width, lang, theme, binding, profile = "full" }) {
  const touch = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: touch ? 844 : 1000 }, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, t, b, p]) => {
    if (!location.protocol.startsWith("http") || window.self !== window.top) return;
    if (!sessionStorage.getItem("seeded")) {
      localStorage.clear();
      localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", t);
      localStorage.setItem("sfui-showcase-record-variant", b); localStorage.setItem("sfui-showcase-perm-profile", p);
      sessionStorage.setItem("seeded", "1");
    }
  }, [lang, theme, binding, profile]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console ${m.text()}`); });
  await page.goto(`${BASE}#ref-record`);
  const sec = page.locator("#ref-record-content");
  await sec.locator("h3").first().waitFor({ timeout: 20_000 });
  return { ctx, page, sec, errors, touch };
}

const T = (lang) => (en, ar) => (lang === "ar" ? ar : en);
const radio = (sec, testId, value) => sec.getByTestId(testId).locator(`[data-value="${value}"]`).click();
async function profile(sec, id) {
  await sec.locator(`[data-perm-profiles] [data-perm-profile-id="${id}"]`).click();
  await sec.locator(`[data-perm-profile="${id}"]`).waitFor({ timeout: 10_000 });
}

/** The binding is on screen and ready (its header and its first real content). */
async function ready(page, sec, binding) {
  const root = sec.getByTestId("record-binding");
  await root.locator(`[data-record-page]`).first().waitFor({ timeout: 20_000 });
  await root.locator("[data-record-header]").first().waitFor({ timeout: 20_000 });
  if (binding === "frappe") await root.locator("[data-form-fields]").first().waitFor({ timeout: 20_000 });
  if (binding === "sayr") await root.locator("[data-form-fields], [data-record-aside-open], [data-rail-card]").first().waitFor({ timeout: 20_000 });
  await page.waitForTimeout(900);
  return root;
}

/** Counts in the binding's frame (visible elements only). */
const frameCounts = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="record-binding"]');
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
  const frames = [...root.querySelectorAll("[data-record-page]")];
  const frame = frames[0];
  const toolbar = frame?.querySelector(":scope > div");
  const buttons = [...(frame?.querySelectorAll("button") ?? [])].filter(vis);
  const name = (b) => (b.getAttribute("aria-label") || b.textContent || "").replace(/\s+/g, " ").trim();
  const tbButtons = [...(toolbar?.querySelectorAll("button") ?? [])].filter(vis);
  return {
    frames: frames.length,
    headers: [...root.querySelectorAll("[data-record-header]")].filter(vis).length,
    back: tbButtons.length ? (tbButtons[0].hasAttribute("data-header-back") || /back|tickets|deals|requests|العودة|التذاكر|طلبات/i.test(name(tbButtons[0])) ? 1 : 0) : 0,
    backAll: buttons.filter((b) => b.hasAttribute("data-header-back") || /^(Back to |العودة)/.test(name(b)) || ["Service Requests", "طلبات الخدمة", "Tickets", "التذاكر"].includes(name(b))).length,
    save: buttons.filter((b) => ["Save", "حفظ"].includes(name(b))).length,
    menu: buttons.filter((b) => ["Menu", "القائمة", "More actions", "إجراءات أخرى"].includes(b.getAttribute("aria-label") ?? "")).length,
    toolbarNames: tbButtons.map(name),
  };
});

const overflow = (page) => page.evaluate(() => {
  const doc = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const acts = document.querySelector('[data-testid="record-binding"] [data-record-page] [data-record-toolbar-actions]');
  const row = acts ? acts.scrollWidth - acts.clientWidth : 0;
  const offscreen = [...document.querySelectorAll('[data-testid="record-binding"] [data-record-page] > div:first-child button')]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).length;
  return { doc, row, offscreen };
});

/** Touch: icon-only controls of the toolbar and header — drawn < 44 px, the whole 44 × 44 hit area reachable (B4). */
async function touchTargets(page) {
  return page.evaluate(async () => {
    const frame = document.querySelector('[data-testid="record-binding"] [data-record-page]');
    const scope = [frame.querySelector(":scope > div"), ...frame.querySelectorAll("[data-record-header]")].filter(Boolean);
    const icons = scope.flatMap((s) => [...s.querySelectorAll("button, a[href]")]).filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !(b.textContent || "").trim() && b.querySelector("svg");
    });
    const bad = [];
    for (const b of icons) {
      b.scrollIntoView({ block: "center", inline: "center" });
      await new Promise((r) => requestAnimationFrame(() => r()));
      const r = b.getBoundingClientRect();
      const label = b.getAttribute("aria-label") || b.getAttribute("title") || "?";
      if (r.width >= 44 && r.height >= 44) bad.push(`${label}: drawn ${Math.round(r.width)}×${Math.round(r.height)} (visible chrome must stay < 44)`);
      // The honest tap test (DS-1): a 7 × 7 lattice over the control's max(box, 44) × max(box, 44) hit square, edges inset
      // 1 px, centred on the control. Every in-viewport point must resolve (elementFromPoint) to the control or one of its
      // descendants — a hit area clipped by an overflow container, or covered by a neighbour's, fails here.
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hw = Math.max(r.width, 44) / 2 - 1, hh = Math.max(r.height, 44) / 2 - 1;
      const misses = [];
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
        const dx = -hw + (2 * hw * i) / 6, dy = -hh + (2 * hh * j) / 6;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !(hit === b || b.contains(hit))) misses.push(`(${Math.round(dx)},${Math.round(dy)}) → ${hit?.tagName ?? "nothing"}${hit?.getAttribute?.("aria-label") ? ` "${hit.getAttribute("aria-label")}"` : ""}`);
      }
      if (misses.length) bad.push(`${label}: ${misses.length}/49 hit-box points miss, e.g. ${misses.slice(0, 2).join(", ")}`);
    }
    return { count: icons.length, bad };
  });
}

/** Visible accessible names in the binding (frame, open menus and dialogs). */
const names = (page) => page.evaluate(() => {
  const root = document.querySelector('[data-testid="record-binding"]');
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
  const sel = "button, a[href], [role=button], [role=menuitem], [role=tab]";
  const els = [...(root?.querySelectorAll(sel) ?? []), ...document.querySelectorAll(`[role=menu] :is(${sel}), [role=dialog] :is(${sel})`)];
  return [...new Set(els.filter(vis).map((e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean))];
});

const ACTIONS = /^(Actions|الإجراءات)/;

async function run({ binding, width, lang, theme }) {
  const t = T(lang);
  const combo = `${binding}-${width}-${lang}-${theme}`;
  const { ctx, page, sec, errors, touch } = await open({ width, lang, theme, binding });
  const check = async (name, fn) => {
    try { await fn(); results.push(`  ✔ ${combo} ${name}`); console.log(results.at(-1)); }
    catch (e) {
      failed++; results.push(`  ✘ ${combo} ${name}: ${String(e.message ?? e).split("\n")[0]}`); console.log(results.at(-1));
      await page.screenshot({ path: path.join(SHOTS, `fail-${combo}-${name.split(" ")[0]}.png`) }).catch(() => undefined);
    }
  };

  await check("B1 one frame: one header, one Back, Save, one ⋯", async () => {
    const root = await ready(page, sec, binding);
    if ((await sec.getByTestId("record-binding").getAttribute("data-binding")) !== binding) throw new Error("binding not applied");
    const c = await frameCounts(page);
    if (c.frames !== 1) throw new Error(`${c.frames} record frames`);
    if (c.headers !== 1) throw new Error(`${c.headers} header cards`);
    if (c.back !== 1 || c.backAll !== 1) throw new Error(`Back: first toolbar control ${c.back ? "is" : "is not"} Back; ${c.backAll} Back controls`);
    // Save: at most one; Generic shows it at rest on desktop (on phones only with unsaved edits). Frappe / Sayr read first
    // (the Showcase's Editing default, FrappeRecordPage's default since 0.12.0-record.2): each card saves itself, the
    // toolbar has a Save only when the record has something to save
    if (c.save > 1 || (binding === "generic" && !touch && c.save !== 1)) throw new Error(`${c.save} Save buttons`);
    if (c.menu !== 1) throw new Error(`${c.menu} ⋯ menus (toolbar: ${c.toolbarNames.join(" | ")})`);
    if ((await page.evaluate(() => document.documentElement.classList.contains("dark"))) !== (theme === "dark")) throw new Error("theme not applied");
    if ((await page.evaluate(() => document.documentElement.dir)) !== (lang === "ar" ? "rtl" : "ltr")) throw new Error("direction");
    await root.locator("[data-record-page]").first().screenshot({ path: path.join(SHOTS, `${combo}.png`) });
  });

  await check("B2 rail sections: inline on desktop, Details sheet on the phone", async () => {
    const root = sec.getByTestId("record-binding");
    if (!touch) {
      const cards = root.locator("[data-record-rail] [data-rail-card]");
      await cards.first().waitFor({ timeout: 15_000 });
      if ((await cards.count()) < 2) throw new Error(`${await cards.count()} rail cards`);
      // Lifecycle: Generic and Sayr always; Frappe only for a DocType with a Workflow (off by default here)
      if (binding !== "frappe" && !(await root.locator('[data-record-rail] [data-rail-card="lifecycle"]').count())) throw new Error("no Lifecycle card");
      if (await root.locator("[data-record-aside-open]").count()) throw new Error("a Details button on desktop");
    } else {
      if (await root.locator("[data-record-page] [data-record-rail]").filter({ visible: true }).count()) throw new Error("rail inline on the phone");
      await root.locator("[data-record-aside-open]").first().click();
      const sheet = page.getByRole("dialog");
      await sheet.waitFor({ timeout: 10_000 });
      await sheet.locator("[data-rail-card]").first().waitFor({ timeout: 15_000 });
      const n = await sheet.locator("[data-rail-card]").count();
      if (n < 2) throw new Error(`${n} cards in the Details sheet`);
      await page.screenshot({ path: path.join(SHOTS, `${combo}-details-sheet.png`) });
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden", timeout: 5000 });
    }
  });

  await check("B3 no horizontal overflow (page, toolbar row)", async () => {
    const o = await overflow(page);
    if (o.doc > 0) throw new Error(`page scrolls sideways by ${o.doc}px`);
    if (o.row > 0) throw new Error(`toolbar row scrolls sideways by ${o.row}px`);
    if (o.offscreen) throw new Error(`${o.offscreen} toolbar controls off screen`);
  });

  if (binding !== "generic") {
    await check("V1 read first by default (D5): cards show values with an Edit each, no editable field at rest", async () => {
      const root = await ready(page, sec, binding);
      await root.locator("[data-section-edit]").first().waitFor({ timeout: 15_000 });
      const open = await root.locator("[data-form-fields] input:not([readonly]):not([type=checkbox]):not([type=hidden]), [data-form-fields] textarea:not([readonly])").filter({ visible: true }).count();
      if (open) throw new Error(`${open} editable fields at rest`);
      if (!(await root.locator("[data-read-row]").count())) throw new Error("no read rows");
    });
  }

  if (touch) {
    await check("B4 touch: icon-only controls drawn < 44, hit areas ≥ 44", async () => {
      const r = await touchTargets(page);
      if (!r.count) throw new Error("no icon-only control found in the toolbar");
      if (r.bad.length) throw new Error(r.bad.slice(0, 3).join("; "));
    });
  }

  if (lang === "en" && theme === "light") {
    await check("P1 profiles: read-only, restricted, unknown rights", async () => {
      // read-only: no mutation control, no lifecycle Actions
      await profile(sec, "read-only");
      await ready(page, sec, binding);
      await page.waitForTimeout(600);
      let absent = (await sec.locator('[data-perm-profile="read-only"]').getAttribute("data-perm-absent")).split("|");
      absent = [...absent, "Resolve", "Ask the customer", "Mark as won", "Start negotiation", "Back to qualification", "Log Call"];
      let shown = (await names(page)).filter((n) => absent.includes(n) || ACTIONS.test(n) || n === "Menu" && binding === "generic");
      if (shown.length) throw new Error(`read-only renders: ${shown.join(", ")}`);
      // DS-1: a toolbar with only icon-only controls (no Save, no Actions) must not clip their hit areas
      if (touch) { const tt = await touchTargets(page); if (tt.bad.length) throw new Error(`read-only hit areas: ${tt.bad.slice(0, 3).join("; ")}`); }
      // restricted actions: only the restricted transition
      await profile(sec, "restricted-actions");
      await ready(page, sec, binding);
      await page.waitForTimeout(600);
      if (binding === "generic") {
        const trig = sec.getByTestId("record-binding").getByRole("button", { name: ACTIONS }).first();
        await trig.click();
        const items = await page.getByRole("menu").first().locator('[role^="menuitem"]').allInnerTexts();
        await page.keyboard.press("Escape");
        if (items.some((x) => /Mark as won/.test(x)) || !items.some((x) => /Back to qualification/.test(x))) throw new Error(`restricted transitions: ${items.join(", ")}`);
      } else if (binding === "frappe") {
        shown = (await names(page)).filter((n) => ["Submit", "Delete"].includes(n));
        if (shown.length) throw new Error(`restricted renders: ${shown.join(", ")}`);
      } else {
        if (touch) { await sec.getByTestId("record-binding").locator("[data-record-aside-open]").first().click(); await page.getByRole("dialog").waitFor(); }
        const lc = (touch ? page.getByRole("dialog") : sec.getByTestId("record-binding")).locator('[data-rail-card="lifecycle"]');
        await lc.getByText("Ask the customer", { exact: true }).first().waitFor({ timeout: 15_000 });
        if (await lc.getByText("Resolve", { exact: true }).count()) throw new Error("restricted profile offered Resolve");
        if (touch) { await page.keyboard.press("Escape"); await page.getByRole("dialog").waitFor({ state: "hidden" }); }
      }
      // unknown rights → none
      await profile(sec, "full");
      await radio(sec, "record-rights", "unknown");
      if (binding === "frappe") await radio(sec, "record-docstatus", "new");
      if (binding === "sayr") await radio(sec, "record-state", "new");
      await sec.getByTestId("record-binding").locator("[data-record-page]").first().waitFor({ timeout: 20_000 });
      await page.waitForTimeout(2500);
      const n = await names(page);
      const mut = n.filter((x) => ["Save", "Submit", "Delete", "Duplicate", "Add a tag", "Attach a file", "Share this document", "Edit", "Create Ticket", "Mark as won", "Start negotiation", "Back to qualification", "Resolve", "Ask the customer", "Log Call"].includes(x) || ACTIONS.test(x) || (binding === "generic" && x === "Menu"));
      if (mut.length) throw new Error(`unknown rights render: ${mut.join(", ")}`);
      if (touch) { const tt = await touchTargets(page); if (tt.bad.length) throw new Error(`unknown-rights hit areas: ${tt.bad.slice(0, 3).join("; ")}`); }
      if (binding !== "sayr" && !(await sec.getByTestId("record-binding").locator("[data-permissions='unknown']").count())) throw new Error("no read-only notice for unknown rights");
      await page.screenshot({ path: path.join(SHOTS, `${binding}-${width}-unknown-rights.png`) });
      await radio(sec, "record-rights", "known");
      if (binding === "frappe") await radio(sec, "record-docstatus", "SR-0001");
      if (binding === "sayr") await radio(sec, "record-state", "saved");
    });
  }

  if (touch && lang === "ar" && theme === "light") {
    await check("P2 read-only toolbar (icon-only) hit areas in Arabic (RTL)", async () => {
      await profile(sec, "read-only");
      await ready(page, sec, binding);
      await page.waitForTimeout(600);
      const tt = await touchTargets(page);
      await profile(sec, "full");
      if (!tt.count) throw new Error("no icon-only control found");
      if (tt.bad.length) throw new Error(tt.bad.slice(0, 3).join("; "));
    });
  }

  if (binding !== "generic" && !touch && lang === "en" && theme === "light") {
    await check("H1 History comment box follows the rights (add_comment needs read): full / read-only enabled; unknown on a workflow record: none", async () => {
      const history = async () => {
        const root = await ready(page, sec, binding);
        await root.locator("[data-page-tab='history']").first().click();
        await root.locator("[data-page-tab-panel]").first().waitFor({ timeout: 15_000 });
        await page.waitForTimeout(1200);
        return root.locator("[data-page-tab-panel] [data-sf-comment-box]");
      };
      // Sayr: About · History are page tabs only with the host's pageTabs (unchanged since ea643c2)
      if (binding === "sayr") await radio(sec, "record-page-tabs", "on");
      for (const id of ["full", "read-only"]) {
        await profile(sec, id);
        const box = await history();
        if ((await box.count()) !== 1) throw new Error(`${id}: ${await box.count()} comment boxes`);
        if (await box.locator("textarea").first().isDisabled()) throw new Error(`${id}: the box is disabled`);
      }
      await profile(sec, "full");
      if (binding === "frappe") {
        // no roles in the session + a Frappe Workflow: the rights are unknown (rule 9) → no box (fail closed)
        await radio(sec, "record-workflow", "on");
        await radio(sec, "record-rights", "unknown");
        const box = await history();
        const n = await box.count();
        await page.screenshot({ path: path.join(SHOTS, `${binding}-${width}-history-unknown.png`) });
        await radio(sec, "record-rights", "known");
        await radio(sec, "record-workflow", "off");
        if (n) throw new Error(`unknown rights: ${n} comment box(es)`);
      }
      const root = await ready(page, sec, binding);
      await root.locator("[data-page-tab='about']").first().click();
      if (binding === "sayr") await radio(sec, "record-page-tabs", "off");
    });
  }

  if (binding !== "generic" && touch && theme === "light") {
    await check("E2 read first on the phone: a card's Edit opens it, typing keeps the page and the card's Cancel / Save on screen", async () => {
      const root = await ready(page, sec, binding);
      const edit = root.locator("[data-section-edit]:not([disabled])").filter({ visible: true }).first();
      await edit.scrollIntoViewIfNeeded();
      await edit.click();
      const save = root.locator("[data-section-save]").filter({ visible: true }).first();
      await save.waitFor({ timeout: 10_000 });
      const input = root.locator("[data-form-fields] input[type=text]:not([readonly]), [data-form-fields] textarea:not([readonly])").filter({ visible: true }).first();
      await input.scrollIntoViewIfNeeded();
      await input.fill(`read-first ${lang}`);
      await page.waitForTimeout(400);
      await save.scrollIntoViewIfNeeded();
      const o = await overflow(page);
      const off = await page.evaluate(() => [...document.querySelectorAll("[data-section-save], [data-section-cancel]")].filter((b) => {
        const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5);
      }).length);
      await page.screenshot({ path: path.join(SHOTS, `${binding}-${width}-${lang}-read-first-edit.png`) });
      await root.locator("[data-section-cancel]").filter({ visible: true }).first().click();
      if (o.doc > 0) throw new Error(`page scrolls sideways by ${o.doc}px`);
      if (off) throw new Error(`${off} card Save / Cancel off screen`);
    });
  }

  if (binding === "generic" && touch && theme === "light") {
    await check("G1 generic after an edit: Back · Details · Save · ⋯ fit the row", async () => {
      const root = await ready(page, sec, binding);
      await root.getByRole("button", { name: t("Edit", "تعديل") }).first().click();
      const input = root.locator("#generic-value");
      await input.waitFor({ timeout: 10_000 });
      await input.fill("13000000");
      await root.getByRole("button", { name: t("Save", "حفظ"), exact: true }).first().waitFor({ timeout: 10_000 });
      await page.waitForTimeout(400);
      const o = await overflow(page);
      const c = await frameCounts(page);
      await root.locator("[data-record-page] > div").first().screenshot({ path: path.join(SHOTS, `generic-${width}-${lang}-dirty-toolbar.png`) });
      if (o.row > 0 || o.offscreen || o.doc > 0) throw new Error(`row overflow ${o.row}px, ${o.offscreen} off screen (${c.toolbarNames.join(" | ")})`);
      if (c.save !== 1 || c.menu !== 1) throw new Error(`toolbar: ${c.toolbarNames.join(" | ")}`);
      const tt = await touchTargets(page);
      if (tt.bad.length) throw new Error(`crowded row hit areas: ${tt.bad.slice(0, 3).join("; ")}`);
    });
  }

  if (binding === "frappe" && !touch && lang === "en" && theme === "light") {
    await check("W1 Frappe Workflow: Lifecycle card, Send for Approval → Pending Approval; Approved = end of lifecycle", async () => {
      await radio(sec, "record-workflow", "on");
      const root = await ready(page, sec, binding);
      await root.locator('[data-record-rail] [data-rail-card="lifecycle"]').waitFor({ timeout: 15_000 });
      await root.getByRole("button", { name: ACTIONS }).first().click();
      await page.getByRole("menuitem", { name: /Send for Approval/ }).click();
      const confirm = page.getByRole("alertdialog");
      if (await confirm.count()) await confirm.getByRole("button").last().click();
      await root.locator("[data-record-header]").getByText("Pending Approval").first().waitFor({ timeout: 15_000 });
      await root.locator("[data-record-page]").first().screenshot({ path: path.join(SHOTS, "frappe-1440-workflow-pending.png") });
      await radio(sec, "record-workflow-state", "Approved");
      const r2 = await ready(page, sec, binding);
      await r2.locator("[data-record-header]").getByText("Approved").first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(600);
      if (await r2.getByRole("button", { name: ACTIONS }).count()) throw new Error("Actions offered at the end of the lifecycle");
      await radio(sec, "record-workflow", "off");
    });
  }

  if (binding === "frappe" && touch && theme === "light") {
    await check("F1 workflow record after an edit: Back · Details · Save · ⋯ fit the row", async () => {
      // the opt-out (viewFirst={false}): every edit goes to the toolbar's Save — the most crowded phone row
      await radio(sec, "record-edit-mode", "always");
      await radio(sec, "record-workflow", "on");
      const root = await ready(page, sec, binding);
      await root.getByRole("button", { name: ACTIONS }).first().waitFor({ timeout: 15_000 });
      const input = root.locator("[data-form-fields] input[type=text]:not([readonly]), [data-form-fields] textarea").first();
      await input.scrollIntoViewIfNeeded();
      await input.fill(`edited ${lang}`);
      await input.blur();
      await root.getByRole("button", { name: t("Save", "حفظ"), exact: true }).first().waitFor({ timeout: 10_000 });
      await page.waitForTimeout(500);
      const o = await overflow(page);
      const c = await frameCounts(page);
      await root.locator("[data-record-page] > div").first().screenshot({ path: path.join(SHOTS, `frappe-${width}-${lang}-workflow-dirty-toolbar.png`) });
      if (o.row > 0 || o.offscreen || o.doc > 0) throw new Error(`row overflow ${o.row}px, ${o.offscreen} off screen, page ${o.doc}px (${c.toolbarNames.join(" | ")})`);
      if (c.menu !== 1 || c.save !== 1) throw new Error(`toolbar: ${c.toolbarNames.join(" | ")}`);
      const tt = await touchTargets(page);
      if (tt.bad.length) throw new Error(`crowded row hit areas: ${tt.bad.slice(0, 3).join("; ")}`);
    });
  }

  await check("E1 no page errors", async () => { if (errors.length) throw new Error(errors.slice(0, 3).join(" | ")); });
  await ctx.close();
}

for (const binding of ["generic", "frappe", "sayr"]) for (const width of [1440, 390, 360]) for (const lang of ["en", "ar"]) for (const theme of ["light", "dark"]) {
  if (width === 360 && theme === "dark") continue; // 360: the narrowest phone, light only (DS-1 hit areas, rows that fit)
  await run({ binding, width, lang, theme });
}
await browser.close();
fs.writeFileSync(path.join(SHOTS, "..", "canonical-bindings-results.txt"), results.join("\n") + `\n\n${failed ? `${failed} check(s) failed` : `all ${results.length} checks passed`}\n`);
console.log(failed ? `\n${failed} check(s) failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
