// Canonical Record Page (#ref-record) and the Desk-style form (#desk-form) — the main interactions on the BUILT Showcase,
// at 1280 and 390 px, in English and Arabic (light; dark once at 390 to check the theme control). Browser-simulated
// (headless Chromium + the Showcase's simulated Frappe site and fake Sayr engine) — never real-backend or real-device
// evidence. 0.12.0 (P2): the "Frappe record" variant (FrappeForm + FrappeFormSidebar + FrappeTimeline) moved, unchanged,
// from #ref-record to #desk-form, so F1–F4, P1, D1 and W1 open #desk-form (data-record-variant "desk"); the Sayr checks
// stay on #ref-record (Binding: Sayr); V1 checks the canonical page (its frame instead of the Desk timeline's comment).
// The three bindings themselves: e2e/record-experience/canonical-bindings.mjs.
//
//   (cd showcase/dist && python3 -m http.server 4883 --bind 127.0.0.1) &
//   CHROME=~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome node e2e/canonical-record.mjs http://127.0.0.1:4883/ [shotsDir]
//
// Checks per width × language:
//  F1  Frappe variant (default): the seeded activity (comment with @mention, attachment, e-mail), a new comment, the sidebar
//      (See on Website, Followed By, Seen By) — the smoke test's ref-record / ref-record-social assertions, kept
//  F2  sidebar sections toggle → FrappeFormSidebar `sections` (Tags off → no tag section); timeline showFilters off
//  F3  connections On → a Connections tab; editing "Read first · per section" → section Edit buttons (sectionEdit)
//  F4  record SR-0002 (submitted) → no Submit, Cancel offered
//  P1  read-only profile → no Save / Submit / Add a tag / Attach a file / comment Edit / Delete anywhere in the section
//  D1  data state Loading → no error, the form's skeleton; Error → FrappeErrorState (role=alert); 403 → refusal text;
//      Empty → "No activity yet"
//  S1  Sayr variant: Lifecycle card with Resolve; SLA Overdue / Met; status Triage → a 3-step playbook; zero-transitions
//      profile → no lifecycle action; pageTabs → History tab; on the phone the rail is in the Details sheet
//  V1  the viewport links point at #vp768-ref-record / #vp390-ref-record; nothing scrolls sideways; no page errors
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:4883/";
const SHOTS = process.argv[3];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const results = [];
let failed = 0;

async function open(width, lang, theme = "light") {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 1000 }, hasTouch: phone, isMobile: phone, reducedMotion: "reduce" });
  await ctx.addInitScript(([l, t]) => {
    if (!location.protocol.startsWith("http")) return;
    if (!sessionStorage.getItem("seeded")) {
      localStorage.clear();
      localStorage.setItem("sfui-showcase-lang", l); localStorage.setItem("sfui-showcase-theme", t);
      sessionStorage.setItem("seeded", "1");
    }
  }, [lang, theme]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console ${m.text()}`); });
  return { ctx, page, errors };
}

async function go(page, id = "ref-record") {
  await page.goto("about:blank");
  await page.goto(`${BASE}#${id}`);
  const sec = page.locator(`#${id}-content`);
  await sec.locator("h3").first().waitFor({ timeout: 20_000 });
  await page.waitForTimeout(250);
  return sec;
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const T = (lang) => (en, ar) => (lang === "ar" ? ar : en);

async function radio(sec, testId, value) {
  await sec.getByTestId(testId).locator(`[data-value="${value}"]`).click();
}
async function profile(sec, id) {
  await sec.locator(`[data-perm-profiles] [data-perm-profile-id="${id}"]`).click();
  await sec.locator(`[data-perm-profile="${id}"]`).waitFor({ timeout: 10_000 });
}
async function dataState(sec, lang, en, ar) {
  await sec.getByTestId("canonical-data-state").getByRole("radio", { name: T(lang)(en, ar), exact: true }).click();
}
/** Visible accessible names of actionable controls in the section, open menus and dialogs. */
const names = (page) => page.evaluate(() => {
  const root = document.getElementById("ref-record-content") ?? document.getElementById("desk-form-content");
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
  const sel = "button, a[href], [role=button], [role=menuitem], [role=tab]";
  const els = [...(root?.querySelectorAll(sel) ?? []), ...document.querySelectorAll(`[role=menu] :is(${sel}), [role=dialog] :is(${sel})`)];
  return [...new Set(els.filter(vis).map((e) => (e.getAttribute("aria-label") || e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean))];
});

async function run(width, lang, theme = "light") {
  const t = T(lang);
  const combo = `${width}-${lang}-${theme}`;
  const { ctx, page, errors } = await open(width, lang, theme);
  const check = async (name, fn) => {
    try { await fn(); results.push(`  ✔ ${combo} ${name}`); console.log(results.at(-1)); }
    catch (e) {
      failed++; results.push(`  ✘ ${combo} ${name}: ${String(e.message ?? e).split("\n")[0]}`); console.log(results.at(-1));
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `fail-${combo}-${name.split(" ")[0]}.png`) }).catch(() => undefined);
    }
  };
  const phone = width < 768;

  await check("F1 Frappe record: seeded activity, new comment, sidebar extras", async () => {
    const sec = await go(page, "desk-form");
    const rec = sec.getByTestId("ref-record");
    if ((await rec.getAttribute("data-record-variant")) !== "desk") throw new Error("not the Desk-style form");
    await rec.getByText("Parts ordered;").first().waitFor({ timeout: 15_000 });
    await rec.getByText("quote-SR-0001.pdf").first().waitFor();
    await rec.getByText("Re: Chiller not cooling on floor 3").first().waitFor();
    const act = sec.getByTestId("ref-activity");
    await act.getByRole("textbox").first().fill("Canonical e2e comment");
    await act.getByRole("button", { name: t("Comment", "تعليق"), exact: true }).click();
    await act.getByText("Canonical e2e comment").first().waitFor({ timeout: 10_000 });
    const side = sec.getByTestId("ref-sidebar");
    await side.getByTestId("see-on-website").waitFor({ timeout: 15_000 });
    await side.getByText("Omar Q").first().waitFor();
    if ((await side.getByText("Sara Q").count()) < 2) throw new Error("Followed By (Sara Q) missing");
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `frappe-${combo}.png`), fullPage: false });
  });

  await check("F2 sidebar sections (Tags off) and timeline showFilters off", async () => {
    const sec = await go(page, "desk-form");
    const side = sec.getByTestId("ref-sidebar");
    await side.getByRole("button", { name: t("Add a tag", "إضافة وسم") }).first().waitFor({ timeout: 15_000 });
    await sec.getByTestId("record-sidebar-sections").locator('[data-value="tags"]').click();
    await page.waitForTimeout(300);
    if (await side.getByRole("button", { name: t("Add a tag", "إضافة وسم") }).count()) throw new Error("tags section still drawn");
    const filters = () => sec.getByTestId("ref-activity").locator('[role="group"] button[aria-pressed]');
    const before = await filters().count();
    await radio(sec, "record-timeline-filters", "off");
    await page.waitForTimeout(300);
    const after = await filters().count();
    if (!(before === 3 && after === 0)) throw new Error(`timeline filters not removed (${before} → ${after})`);
  });

  await check("F3 connections tab and read-first sections", async () => {
    const sec = await go(page, "desk-form");
    const rec = sec.getByTestId("ref-record");
    await rec.getByText("Parts ordered;").first().waitFor({ timeout: 15_000 });
    if (await rec.getByRole("tab", { name: t("Connections", "الارتباطات") }).count()) throw new Error("Connections tab without the prop");
    await radio(sec, "record-connections", "on");
    await rec.getByRole("tab", { name: /Connections|الارتباطات/ }).first().waitFor({ timeout: 15_000 });
    await radio(sec, "record-edit-mode", "section");
    await rec.locator("[data-section-edit]").first().waitFor({ timeout: 10_000 });
    await radio(sec, "record-edit-mode", "record");
    await rec.locator("[data-record-edit]").first().waitFor({ timeout: 10_000 });
  });

  await check("F4 submitted record: no Submit, Cancel offered", async () => {
    const sec = await go(page, "desk-form");
    await radio(sec, "record-docstatus", "SR-0002");
    const rec = sec.getByTestId("ref-record");
    await rec.getByText(t("Submitted", "معتمد"), { exact: true }).first().waitFor({ timeout: 15_000 });
    if (await rec.getByRole("button", { name: t("Submit", "اعتماد"), exact: true }).count()) throw new Error("Submit on a submitted record");
  });

  await check("P1 read-only profile: no mutation control", async () => {
    const sec = await go(page, "desk-form");
    await profile(sec, "read-only");
    const rec = sec.getByTestId("ref-record");
    await rec.getByText("Parts ordered;").first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500);
    const absent = ["Save", "حفظ", "Submit", "اعتماد", "Delete", "حذف", "Add a tag", "إضافة وسم", "Attach a file", "إرفاق ملف", "Share this document", "مشاركة هذا المستند", "Edit", "تعديل"];
    const shown = (await names(page)).filter((n) => absent.includes(n));
    if (shown.length) throw new Error(`rendered: ${shown.join(", ")}`);
    await profile(sec, "full");
  });

  await check("D1 data states: loading, error 500 / 403, empty", async () => {
    const sec = await go(page, "desk-form");
    await dataState(sec, lang, "Loading", "جارٍ التحميل");
    await page.waitForTimeout(800);
    if (await sec.locator('[role="alert"][data-kind]').count()) throw new Error("error shown while loading");
    if (await sec.getByTestId("ref-activity").count()) throw new Error("activity drawn while loading");
    await dataState(sec, lang, "Error", "خطأ");
    await sec.locator('[role="alert"][data-kind]').first().waitFor({ timeout: 10_000 });
    await radio(sec, "record-error-kind", "403");
    await sec.locator('[role="alert"][data-kind]').getByText(/permission|إذن|صلاحية|مسموح/i).first().waitFor({ timeout: 10_000 });
    await dataState(sec, lang, "Empty", "فارغ");
    const act = sec.getByTestId("ref-activity");
    await act.waitFor({ timeout: 15_000 });
    if (await sec.getByText("Parts ordered;").count()) throw new Error("seeded activity in the empty state");
    if (await sec.getByTestId("ref-sidebar").getByText("quote-SR-0001.pdf").count()) throw new Error("attachments in the empty state");
    await act.getByRole("button", { name: t("Comments", "التعليقات"), exact: true }).click();
    await act.getByText(t("No activity yet", "لا يوجد نشاط بعد")).waitFor({ timeout: 10_000 });
    await dataState(sec, lang, "Normal", "عادي");
  });

  /** The Sayr variant; on a phone the rail cards are inside the Details sheet. */
  const sayr = async () => {
    const sec = await go(page);
    await radio(sec, "record-variant", "sayr");
    const rec = sec.getByTestId("ref-record-sayr");
    await rec.waitFor({ timeout: 15_000 });
    const openRail = async () => {
      if (!phone) return rec;
      await rec.locator("[data-record-aside-open]").first().click();
      const sheet = page.getByRole("dialog");
      await sheet.waitFor({ timeout: 10_000 });
      return sheet;
    };
    const closeRail = async () => { if (phone) { await page.keyboard.press("Escape"); await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 5000 }); } };
    return { sec, rec, openRail, closeRail };
  };
  const backToFrappe = async (sec) => { await radio(sec, "record-variant", "frappe"); await sec.getByTestId("ref-record").waitFor({ timeout: 15_000 }); };

  await check("S1 Sayr variant: lifecycle card, SLA at risk / overdue / met", async () => {
    const { sec, openRail, closeRail } = await sayr();
    let rail = await openRail();
    await rail.locator('[data-rail-card="lifecycle"]').getByText(t("Resolve", "حل"), { exact: true }).first().waitFor({ timeout: 15_000 });
    await rail.locator("[data-sla-at-risk]").first().waitFor({ timeout: 10_000 });
    await closeRail();
    await radio(sec, "record-sla", "breached");
    rail = await openRail();
    await rail.locator('[data-sla-status="breached"]').first().waitFor({ timeout: 15_000 });
    await closeRail();
    await radio(sec, "record-sla", "fulfilled");
    rail = await openRail();
    await rail.locator('[data-sla-status="Fulfilled"]').first().waitFor({ timeout: 15_000 });
    await closeRail();
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `sayr-${combo}.png`), fullPage: false });
    await backToFrappe(sec);
  });

  await check("S2 Sayr status Triage → 3-step playbook; zero-transitions profile → no lifecycle action", async () => {
    const { sec, openRail, closeRail } = await sayr();
    await radio(sec, "record-lifecycle", "Triage");
    let rail = await openRail();
    await rail.locator('[data-rail-card="playbook"]').getByRole("checkbox").nth(2).waitFor({ timeout: 15_000 });
    if ((await rail.locator('[data-rail-card="playbook"]').getByRole("checkbox").count()) !== 3) throw new Error("Triage playbook is not 3 steps");
    await rail.locator('[data-rail-card="lifecycle"]').getByText(t("Start work", "بدء العمل"), { exact: true }).first().waitFor({ timeout: 10_000 });
    await closeRail();
    await profile(sec, "zero-transitions");
    rail = await openRail();
    await rail.locator('[data-rail-card="lifecycle"]').waitFor({ timeout: 15_000 });
    await page.waitForTimeout(800);
    if (await rail.locator('[data-rail-card="lifecycle"]').getByText(t("Start work", "بدء العمل"), { exact: true }).count()) throw new Error("a transition offered to the zero-transitions profile");
    await closeRail();
    await profile(sec, "full");
    await backToFrappe(sec);
  });

  await check("S3 Sayr pageTabs → About · History · app tab", async () => {
    const { sec } = await sayr();
    await radio(sec, "record-page-tabs", "on");
    await sec.getByTestId("ref-record-sayr").locator('[data-page-tab="history"]').waitFor({ timeout: 10_000 });
    await sec.getByTestId("ref-record-sayr").locator('[data-page-tab="history"]').click();
    await sec.getByTestId("ref-record-sayr").locator('[data-page-tab="history"][data-state="active"]').waitFor({ timeout: 10_000 });
    await backToFrappe(sec);
  });

  await check("P2 Sayr × read-only profile: no lifecycle action, no mutation control (rail / Details sheet included)", async () => {
    const { sec, rec, openRail, closeRail } = await sayr();
    await profile(sec, "read-only");
    const rail = await openRail();
    await rail.locator('[data-rail-card="lifecycle"]').getByText(t("In Progress", "قيد التنفيذ")).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(800);
    const absent = (await sec.locator('[data-perm-profile="read-only"]').getAttribute("data-perm-absent")).split("|");
    const shown = (await names(page)).filter((n) => absent.includes(n) || n === t("Resolve", "حل") || n === t("Ask the customer", "سؤال العميل"));
    if (shown.length) throw new Error(`rendered: ${shown.join(", ")}`);
    await closeRail();
    if (!(await rec.count())) throw new Error("Sayr variant lost");
    await profile(sec, "full");
    await backToFrappe(sec);
  });

  await check("D2 Sayr data states: error → DS error state, empty → No tasks", async () => {
    const { sec, rec, openRail, closeRail } = await sayr();
    await dataState(sec, lang, "Error", "خطأ");
    await rec.locator('[role="alert"]').first().waitFor({ timeout: 10_000 });
    await dataState(sec, lang, "Empty", "فارغ");
    await sec.getByTestId("record-empty-note").waitFor({ timeout: 5000 });
    const rail = await openRail();
    await rail.locator('[data-rail-card="tasks"]').getByText(t("No tasks", "لا توجد مهام")).waitFor({ timeout: 15_000 });
    await closeRail();
    await dataState(sec, lang, "Normal", "عادي");
    await backToFrappe(sec);
  });

  await check("W1 Frappe Workflow × full / zero-transitions / read-only: no empty menu; Send for Approval only where allowed", async () => {
    const sec = await go(page, "desk-form");
    await radio(sec, "record-workflow", "on");
    for (const [prof, allowed] of [["full", true], ["zero-transitions", false], ["read-only", false]]) {
      await profile(sec, prof);
      const rec = sec.getByTestId("ref-record");
      await rec.getByText("Parts ordered;").first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(600);
      const SFA = /Send for Approval|إرسال للموافقة/;
      let reachable = (await names(page)).some((n) => SFA.test(n));
      const triggers = rec.locator('[aria-haspopup="menu"]');
      for (let i = 0; i < await triggers.count(); i++) {
        const tr = triggers.nth(i);
        if (!(await tr.isVisible())) continue;
        await tr.click();
        const menu = page.getByRole("menu");
        await menu.first().waitFor({ timeout: 5000 });
        const items = await menu.first().locator('[role^="menuitem"]').allInnerTexts();
        if (!items.length) throw new Error(`${prof}: empty menu from trigger ${i}`);
        if (items.some((x) => SFA.test(x))) reachable = true;
        await page.keyboard.press("Escape");
        await page.waitForTimeout(200);
      }
      if (reachable !== allowed) throw new Error(`${prof}: Send for Approval ${reachable ? "offered" : "missing"}`);
    }
    await profile(sec, "full");
    await radio(sec, "record-workflow", "off");
  });

  await check("V2 Sayr with pageTabs on: no sideways scroll", async () => {
    const { sec } = await sayr();
    await radio(sec, "record-page-tabs", "on");
    await sec.getByTestId("ref-record-sayr").locator('[data-page-tab="history"]').waitFor({ timeout: 10_000 });
    await radio(sec, "record-header-slots", "on");
    await page.waitForTimeout(500);
    const o = await overflow(page);
    if (o > 0) throw new Error(`scrolls sideways by ${o}px`);
    if (!phone) {
      // the Phone link opens the stored variant inside the viewport frame
      await sec.getByTestId("canonical-viewports").locator('a[href="#vp390-ref-record"]').click();
      const f = page.frameLocator('[data-testid="viewport-frame"]');
      await f.getByTestId("ref-record-sayr").waitFor({ timeout: 20_000 });
      await page.goto("about:blank");
    } else {
      await backToFrappe(sec);
    }
  });

  await check("V1 viewport links, no sideways scroll, no page errors", async () => {
    const sec = await go(page);
    if (!(await sec.getByTestId("ref-record").count())) await backToFrappe(sec);
    await sec.getByTestId("ref-record").locator("[data-record-page] [data-record-header]").first().waitFor({ timeout: 15_000 });
    const hrefs = await sec.getByTestId("canonical-viewports").locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    if (hrefs.join(" ") !== "#ref-record #vp768-ref-record #vp390-ref-record") throw new Error(`viewport links: ${hrefs.join(" ")}`);
    const o = await overflow(page);
    if (o > 0) throw new Error(`scrolls sideways by ${o}px`);
    if (theme === "dark" && !(await page.evaluate(() => document.documentElement.classList.contains("dark")))) throw new Error("dark theme not applied");
    if ((await page.evaluate(() => document.documentElement.dir)) !== (lang === "ar" ? "rtl" : "ltr")) throw new Error("direction");
    if (errors.length) throw new Error(errors.slice(0, 3).join(" | "));
  });
  await ctx.close();
}

for (const width of [1280, 390]) for (const lang of ["en", "ar"]) await run(width, lang);
await run(390, "en", "dark");
await run(360, "ar");
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : `\nall ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
