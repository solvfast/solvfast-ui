/**
 * Showcase smoke test (the one-page site). Every section × light/dark × English/Arabic opens from its address with no
 * page errors and no console errors; <html> carries the theme and direction; nothing scrolls sideways (desktop and
 * phone); the site's browsing works (sections collapsed by default, the section toggle, the collapsible rail, the
 * header turning into a pill, the phone menu); and the interactive examples work. Run against a built showcase:
 *   npm run showcase:build && npm run showcase:preview    # http://127.0.0.1:4850/
 *   node e2e/showcase-smoke.mjs [baseUrl] [screenshotDir]
 */
import fs from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:4850/";
const SHOTS = process.argv[3];
const PAGES = [...fs.readFileSync(new URL("../showcase/src/routes.ts", import.meta.url), "utf8")
  // every page object (one line or several, ids with digits — the P35 pages appended at the end included): an `id`
  // followed by `Component: from(` with no other `id:` in between (a group's id is followed by its first page's)
  .matchAll(/\bid: "([a-z0-9-]+)",(?:(?!\bid: ")[\s\S])*?Component: from\(/g)].map((m) => m[1]);
// responsive pages (RESPLIST / RESPLAYOUT files, wired by import.meta.glob in routes.ts): their ids come from the file names
// (responsive-layout.tsx's three sections are listed in routes.ts with their ids and found by the regex above)
PAGES.push(...fs.readdirSync(new URL("../showcase/src/pages/", import.meta.url)).map((f) => /^(responsive-[a-z0-9-]+)\.tsx$/.exec(f)?.[1]).filter((id) => id && id !== "responsive-layout" && id !== "responsive-list" && !PAGES.includes(id))); // record.5: responsive-list is a List View scenario
// Link-only pages (routes.ts `navHidden`, on the page line or on its group's line): no sidebar item, so no current nav item.
const LINK_ONLY = new Set();
{ let hidden = false;
  for (const line of fs.readFileSync(new URL("../showcase/src/routes.ts", import.meta.url), "utf8").split("\n")) {
    if (/^  \{ id: "/.test(line)) hidden = /navHidden: true/.test(line);
    const m = /^    \{ id: "([a-z0-9-]+)"/.exec(line);
    if (m && (hidden || /navHidden: true/.test(line))) LINK_ONLY.add(m[1]);
  } }
const HERO = "overview";
// ONLY=<regex> limits the per-section passes and the interactive checks to matching section ids (quick local runs);
// CHROME=<path> picks the browser binary when playwright-core's own build is not installed.
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
if (ONLY) PAGES.splice(0, PAGES.length, ...PAGES.filter((id) => ONLY.test(id)));
const wanted = (id) => !ONLY || ONLY.test(id);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// record.5: known denied → disabled with the reason (RECORD5-COMMON). A read-only role may see the DISABLED Save that
// carries its reason; it must never see an ENABLED one.
async function assertNoEnabledSave(scope, T, what) {
  const saves = scope.getByRole("button", { name: T("Save", "حفظ"), exact: true, includeHidden: true });
  const n = await saves.count();
  for (let i = 0; i < n; i++) {
    const b = saves.nth(i);
    const disabled = await b.evaluate((el) => el.disabled || el.getAttribute("aria-disabled") === "true");
    if (!disabled) throw new Error(`${what}: an enabled Save`);
    const reason = await b.evaluate((el) => el.closest("[data-denied]")?.getAttribute("data-denied") || el.getAttribute("title") || "");
    if (!reason.trim()) throw new Error(`${what}: a disabled Save without its reason`);
  }
}

const failures = [];
const fail = (where, what) => failures.push(`${where}: ${what}`);
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function open(theme, lang, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await ctx.addInitScript(([t, l]) => {
    if (!location.protocol.startsWith("http")) return; // about:blank, between fresh loads, has no storage
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("sfui-showcase-theme", t); localStorage.setItem("sfui-showcase-lang", l);
      sessionStorage.setItem("seeded", "1");
    }
  }, [theme, lang]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console ${m.text()}`); });
  return { ctx, page, errors };
}

/** A fresh load at `#id`: only that section is open. Returns the section. */
// record.5: addresses merged into another page (showcase/src/doc/compat.json) — the section is where they now land
const COMPAT = JSON.parse(fs.readFileSync(new URL("../showcase/src/doc/compat.json", import.meta.url), "utf8"));
async function go(page, id) {
  await page.goto("about:blank");
  await page.goto(`${BASE}#${id}`);
  const moved = COMPAT[id];
  if (moved) {
    const sec = page.locator(`#${moved.inner ?? moved.page}`);
    await sec.waitFor({ timeout: 15_000 });
    if (moved.record) await sec.getByTestId("record-binding").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(500);
    return sec;
  }
  const sec = page.locator(`#${id}`);
  await sec.locator(id === HERO ? "h3" : `#${id}-content h3`).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(250);
  return sec;
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// 1. Every section, four combinations.
for (const theme of ["light", "dark"]) {
  for (const lang of ["en", "ar"]) {
    const combo = `${theme}-${lang}`;
    const { ctx, page, errors } = await open(theme, lang);
    for (const id of PAGES) {
      const where = `${combo} #${id}`;
      errors.length = 0;
      try {
        const sec = await go(page, id);
        const s = await page.evaluate(() => ({
          dark: document.documentElement.classList.contains("dark"), dir: document.documentElement.dir, lang: document.documentElement.lang,
          current: document.querySelectorAll('nav a[aria-current="true"]').length,
          open: document.querySelectorAll('[id$="-content"]:not([data-compat-root])').length, // record.5: a merged part's / scenario's old root is not a section
        }));
        if (s.dark !== (theme === "dark")) fail(where, `theme ${s.dark ? "dark" : "light"}`);
        if (s.dir !== (lang === "ar" ? "rtl" : "ltr") || s.lang !== lang) fail(where, `dir ${s.dir} lang ${s.lang}`);
        const over = await overflow(page);
        if (over > 0) fail(where, `horizontal overflow ${over}px`);
        const wantCurrent = LINK_ONLY.has(id) ? 0 : 1;
        if (s.current !== wantCurrent) fail(where, `${s.current} current nav items (want ${wantCurrent})`);
        if (s.open !== (id === HERO ? 0 : 1)) fail(where, `${s.open} sections open (expected only this one)`);
        const box = await sec.boundingBox();
        const atEnd = await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2);
        if (!box || box.y < 0 || (box.y > 200 && !atEnd)) fail(where, `section not scrolled into view (top ${box && Math.round(box.y)})`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${combo}-${id}.png` });
      } catch (e) { fail(where, e.message.split("\n")[0]); }
      for (const e of errors) fail(where, e);
    }
    await ctx.close();
  }
}

// 2. Browsing and the interactive examples, in light-en and dark-ar.
for (const [theme, lang] of [["light", "en"], ["dark", "ar"]]) {
  const ar = lang === "ar";
  const T = (en, a) => (ar ? a : en);
  const { ctx, page, errors } = await open(theme, lang);
  const check = async (name, fn) => {
    if (ONLY && !ONLY.test(name.split(/[ :]/)[0])) return;
    if (process.env.VERBOSE) console.log(`check ${theme}-${lang} ${name}`);
    errors.length = 0;
    try { await fn(); } catch (e) { fail(`${theme}-${lang} ${name}`, e.message.split("\n")[0]); }
    for (const e of errors) fail(`${theme}-${lang} ${name}`, e);
  };
  const home = async () => { await page.goto("about:blank"); await page.goto(BASE); await page.locator(`#${HERO} h3`).first().waitFor(); };

  await check("collapsed by default; the toggle opens and closes", async () => {
    await home();
    if (await page.locator('[id$="-content"]').count()) throw new Error("a section is open on a plain load");
    await page.locator("#badge").getByRole("button", { name: T("Expand section", "توسيع القسم") }).click();
    await page.locator("#badge-content h3").first().waitFor();
    await page.locator("#badge").getByRole("button", { name: T("Collapse section", "طيّ القسم") }).click();
    await page.locator("#badge-content").waitFor({ state: "detached" });
  });
  await check("header turns into a pill on scroll", async () => {
    await home();
    if (await page.locator("header .rounded-full.sf-glass-pane").count()) throw new Error("pill before scrolling");
    await page.mouse.wheel(0, 600);
    await page.locator("header .rounded-full.sf-glass-pane").waitFor();
  });
  await check("rail collapses to icons and expands", async () => {
    await home();
    const aside = page.locator("aside");
    if ((await aside.boundingBox()).width < 100) await page.getByRole("button", { name: T("Expand sidebar", "توسيع الشريط الجانبي") }).click();
    await page.getByRole("button", { name: T("Collapse sidebar", "طيّ الشريط الجانبي") }).click();
    await page.waitForTimeout(300);
    if ((await aside.boundingBox()).width > 80) throw new Error("rail did not collapse");
    await page.getByRole("button", { name: T("Expand sidebar", "توسيع الشريط الجانبي") }).click();
    await page.waitForTimeout(300);
    if ((await aside.boundingBox()).width < 200) throw new Error("rail did not expand");
  });
  await check("sidebar link opens its section", async () => {
    await home();
    await page.locator("aside nav").getByRole("link", { name: T("Sheet", "اللوحة الجانبية") }).click();
    await page.locator("#sheet-content h3").first().waitFor();
    if (!page.url().endsWith("#sheet")) throw new Error(page.url());
  });
  await check("old #/page address still opens the section", async () => {
    await page.goto("about:blank"); await page.goto(`${BASE}#/calendar`);
    await page.locator("#calendar-content h3").first().waitFor();
  });

  await check("radio group", async () => {
    const sec = await go(page, "radio-group");
    await sec.getByText(T("Yearly — save 20%", "سنوي — وفّر 20%")).click();
    await sec.getByText('value: "yearly"').waitFor();
    if (!(await sec.getByRole("radio", { name: T("Lifetime (not available)", "مدى الحياة (غير متاح)") }).isDisabled())) throw new Error("disabled radio is enabled");
  });
  await check("table", async () => {
    const sec = await go(page, "table");
    const example = sec.locator("table").first();             // the second table is the props reference
    if ((await example.locator("tbody tr").count()) !== 4) throw new Error("expected 4 rows");
    await sec.locator("tfoot").getByText("1200.00").waitFor();
  });
  await check("toast", async () => {
    const sec = await go(page, "toast");
    await sec.getByRole("button", { name: T("Show a toast", "إظهار تنبيه") }).click();
    const li = page.locator('[data-sonner-toast][data-mounted="true"]');
    await li.first().waitFor();
    const pos = await page.locator("[data-sonner-toaster]").first().getAttribute("data-x-position");
    if (pos !== (ar ? "left" : "right")) throw new Error(`toast on the ${pos}`);
  });
  await check("stepper", async () => {
    const sec = await go(page, "stepper");
    const current = () => sec.locator('li[aria-current="step"]').first().innerText();
    const before = await current();
    await sec.getByRole("button", { name: T("Next", "التالي") }).click();
    if ((await current()) === before) throw new Error("Next did not move the current step");
  });
  // 0.3.0 — merged components
  await check("toggle + toggle group", async () => {
    const sec = await go(page, "toggle");
    const bold = sec.getByRole("button", { name: T("Bold", "عريض") }).first();
    await bold.click();
    if ((await bold.getAttribute("aria-pressed")) !== "true") throw new Error("toggle not pressed");
    await sec.getByRole("radio", { name: T("Center", "الوسط") }).click();
    await sec.getByText('align: "center"').waitFor();
  });
  await check("slider: arrow keys follow the reading direction", async () => {
    const sec = await go(page, "slider");
    await sec.getByRole("slider").focus();
    await page.keyboard.press(ar ? "ArrowLeft" : "ArrowRight");
    await sec.getByText("value: 51").waitFor();
  });
  await check("progress fills from the reading start", async () => {
    const sec = await go(page, "progress");
    const bar = await sec.getByRole("progressbar").boundingBox();
    const fill = await sec.getByRole("progressbar").locator("div").first().boundingBox();
    // the indicator is the full width, translated: its visible part touches the right edge iff it moved right
    const fromRight = fill.x > bar.x + 1;
    if (fromRight !== ar) throw new Error(`fill anchored ${fromRight ? "right" : "left"}`);
  });
  await check("accordion + collapsible", async () => {
    const sec = await go(page, "accordion");
    await sec.getByRole("button", { name: T("Who can see this project?", "من يمكنه رؤية هذا المشروع؟") }).click();
    await sec.getByText(T("Members of the project team and its sponsors.", "أعضاء فريق المشروع ورعاته.")).waitFor();
    await sec.getByRole("button", { name: T("Show 3 more", "عرض 3 أخرى") }).click();
    await sec.getByText("INV-006").waitFor();
  });
  await check("search combobox: loads, searches, picks", async () => {
    const sec = await go(page, "search-combobox");
    await sec.getByRole("combobox").click();
    await page.getByRole("status").waitFor();                       // loading, not "empty"
    await page.getByRole("option", { name: /solvfast\/docs/ }).waitFor();
    await page.getByPlaceholder(T("Search repositories…", "ابحث في المستودعات…")).fill("api");
    await page.waitForFunction(() => document.querySelectorAll('[role="option"]').length === 1);
    await page.getByRole("option", { name: /solvfast\/api/ }).click();
    await sec.getByText('value: "solvfast/api"').waitFor();
    if (!(await sec.getByRole("combobox").innerText()).includes("solvfast/api")) throw new Error("trigger does not show the value");
  });
  await check("rich text: toolbar works, untrusted HTML runs nothing", async () => {
    const sec = await go(page, "rich-text");
    const xss = await page.evaluate(() => window.__sfXss);
    if (xss !== undefined) throw new Error(`XSS payload ran (__sfXss=${xss})`);
    const out = await sec.getByTestId("rte-xss").innerHTML();
    if (/onerror|javascript:|<script|<img/i.test(out)) throw new Error(`unsanitized output: ${out}`);
    const box = sec.getByRole("textbox", { name: T("Description", "الوصف") });
    await box.click();
    await page.keyboard.press("Control+End");
    await sec.getByRole("button", { name: T("Bold", "عريض") }).click();
    await page.keyboard.type("Z9");
    await page.waitForFunction(() => /<b>Z9<\/b>|<strong>Z9<\/strong>/.test(document.querySelector('[data-testid="rte-html"]')?.textContent ?? ""));
  });
  await check("form: validation message, then submit", async () => {
    const sec = await go(page, "form");
    await sec.getByRole("button", { name: T("Save", "حفظ") }).click();
    await sec.getByText(T("Name is required", "الاسم مطلوب")).waitFor();
    const name = sec.getByRole("textbox", { name: T("Name", "الاسم") });
    if ((await name.getAttribute("aria-invalid")) !== "true") throw new Error("field not marked invalid");
    await name.fill("Rana");
    await sec.getByRole("button", { name: T("Save", "حفظ") }).click();
    await sec.getByText('submitted: {"name":"Rana","email":""}').waitFor();
  });
  await check("chart: bars and lines render", async () => {
    const sec = await go(page, "chart");
    await sec.locator(".recharts-surface").first().waitFor();
    if ((await sec.locator(".recharts-bar-rectangle").count()) < 12) throw new Error("bars missing");
    if ((await sec.locator(".recharts-line-curve").count()) < 2) throw new Error("lines missing");
  });
  await check("hover card", async () => {
    const sec = await go(page, "hover-card");
    await sec.getByText("@rana").hover();
    const card = page.getByText(T("Project manager · 12 open tasks", "مديرة مشاريع · 12 مهمة مفتوحة"));
    await card.waitFor();
    if (!(await card.evaluate((el) => !!el.closest(".sf-popper")))) throw new Error("no sf-popper");
  });
  await check("context menu + sub-menu", async () => {
    const sec = await go(page, "context-menu");
    await sec.getByTestId("ctx-area").click({ button: "right" });
    await page.getByRole("menu").waitFor();
    await page.getByRole("menuitem", { name: T("Move to", "نقل إلى") }).hover();
    await page.getByRole("menuitem", { name: T("Current sprint", "الدورة الحالية") }).click();
    await sec.getByText("picked: sprint").waitFor();
  });
  await check("menubar", async () => {
    const sec = await go(page, "menubar");
    await sec.getByRole("menuitem", { name: T("File", "ملف") }).click();
    await page.getByRole("menuitem", { name: T("Print", "طباعة") }).click();
    await sec.getByText("picked: print").waitFor();
  });
  await check("breadcrumb", async () => {
    const sec = await go(page, "breadcrumb");
    await sec.getByRole("navigation", { name: T("Breadcrumb", "مسار التنقل") }).waitFor();
  });
  await check("pagination", async () => {
    const sec = await go(page, "pagination");
    await sec.getByRole("link", { name: T("Next page", "الصفحة التالية") }).click();
    await sec.getByText("page: 3").waitFor();
    if ((await sec.getByRole("link", { name: "3" }).getAttribute("aria-current")) !== "page") throw new Error("aria-current did not move");
  });
  await check("navigation menu", async () => {
    const sec = await go(page, "navigation-menu");
    await sec.getByRole("button", { name: T("Projects", "المشاريع") }).click();
    const link = page.getByRole("link", { name: new RegExp(T("All projects", "كل المشاريع")) });
    await link.waitFor();
    if (!(await link.evaluate((el) => !!el.closest(".sf-popper")))) throw new Error("viewport without sf-popper");
  });
  await check("page header: back, editable title, title in the shell's top bar", async () => {
    const sec = await go(page, "page-header");
    await sec.getByRole("button", { name: T("Back", "رجوع") }).first().click();
    await sec.getByText("onBack: back").waitFor();
    await sec.getByRole("button", { name: T("Website redesign", "إعادة تصميم الموقع") }).first().click();
    const box = sec.getByRole("textbox", { name: T("Edit title", "تعديل العنوان") });
    await box.fill("Q4 launch");
    await box.press("Enter");
    await sec.getByText('title: "Q4 launch"').waitFor();
    const frame = page.frameLocator("#page-header iframe");
    await frame.getByText("PRJ-0042").waitFor({ timeout: 15_000 });
    const h1 = await frame.locator("h1").allInnerTexts();
    if (h1.length !== 1 || h1[0] !== T("Website redesign", "إعادة تصميم الموقع")) throw new Error(`frame h1s: ${JSON.stringify(h1)}`);
  });
  await check("stat cards", async () => {
    const sec = await go(page, "stat-cards");
    if ((await sec.locator(".sf-glass--lg").count()) < 4) throw new Error("StatCards missing");
    await sec.getByRole("button", { name: new RegExp(T("Field Library", "مكتبة الحقول")) }).click();
    await sec.getByText("onClick → field_library").waitFor();
  });
  await check("tabs", async () => {
    const sec = await go(page, "tabs");
    await sec.getByRole("tab", { name: T("Fields", "الحقول") }).first().click();
    await sec.getByText(T("11 fields in 3 sections.", "11 حقلاً في 3 أقسام.")).waitFor();
  });
  await check("dialog", async () => {
    const sec = await go(page, "dialog");
    await sec.getByRole("button", { name: T("Rename", "إعادة التسمية") }).click();
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  });
  await check("alert-dialog", async () => {
    const sec = await go(page, "alert-dialog");
    await sec.getByRole("button", { name: T("Delete", "حذف") }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: T("Delete", "حذف") }).click();
    await page.getByRole("alertdialog").waitFor({ state: "detached" });
    await sec.getByText(/1$/).first().waitFor();
  });
  await check("sheet opens from the reading end", async () => {
    const sec = await go(page, "sheet");
    await sec.getByRole("button", { name: T("End", "النهاية") }).click();
    await page.waitForTimeout(400);
    const b = await page.getByRole("dialog").boundingBox();
    const atRight = b.x + b.width >= 1440 - 2;
    if (atRight === ar) throw new Error(`end sheet at x=${Math.round(b.x)} (${ar ? "expected left" : "expected right"})`);
    await page.keyboard.press("Escape");
  });
  await check("popover", async () => {
    const sec = await go(page, "popover");
    await sec.getByRole("button", { name: T("Dimensions", "الأبعاد") }).click();
    await page.getByRole("dialog").getByText(T("Card size", "حجم البطاقة")).waitFor();
    await page.keyboard.press("Escape");
  });
  await check("dropdown checkbox + radio", async () => {
    const sec = await go(page, "dropdown-menu");
    await sec.getByRole("button", { name: T("More", "المزيد") }).click();
    await page.getByRole("menuitemcheckbox").click();
    await sec.getByText("compact: true").waitFor();
    await sec.getByRole("button", { name: T("More", "المزيد") }).click();
    await page.getByRole("menuitemradio", { name: T("Name", "الاسم") }).click();
    await sec.getByText("sort: name").waitFor();
  });
  await check("command palette (Ctrl+K)", async () => {
    const sec = await go(page, "command");
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").waitFor();
    await page.keyboard.type(ar ? "تقويم" : "calendar");
    await page.keyboard.press("Enter");
    await sec.getByText("picked: new-calendar").waitFor();
  });
  await check("calendar: three glass calendars", async () => {
    const sec = await go(page, "calendar");
    if ((await sec.locator(".rdp-root.sf-calendar").count()) < 3) throw new Error("calendars missing");
  });
  await check("date field picks a day", async () => {
    const sec = await go(page, "date-time-fields");
    await sec.locator("#sc-date").click();
    const grid = page.getByRole("grid");
    await grid.waitFor();
    await grid.locator("button:not([disabled])").filter({ hasText: /^(20|٢٠)$/ }).first().click();
    await sec.getByText(/date: "2026-10-20"/).waitFor();
  });
  await check("list view search + rows", async () => {
    const sec = await go(page, "list-view");
    const rows = sec.locator("tbody tr");
    await rows.first().waitFor();
    const before = await rows.count();
    await sec.getByRole("textbox").first().fill("zzzz-nothing");
    await page.waitForTimeout(400);
    const after = await rows.count();
    if (!(before > 1 && after < before)) throw new Error(`search did not narrow rows (${before} → ${after})`);
  });
  await check("list features: select all swaps Create for Desk's Actions menu (default header mode)", async () => {
    const sec = await go(page, "list-features");
    await sec.locator("tbody tr").first().waitFor();
    await sec.getByRole("button", { name: T("Create Field Preset", "إنشاء مجموعة حقول") }).waitFor();
    await sec.getByRole("checkbox").first().click();
    await sec.getByTestId("sf-list-actions").click();
    await page.getByRole("menuitem", { name: T("Export", "تصدير") }).waitFor();
    await page.keyboard.press("Escape");
    if (await sec.getByRole("button", { name: T("Create Field Preset", "إنشاء مجموعة حقول") }).count()) throw new Error("primary action shown while rows are selected");
    await sec.getByRole("checkbox").first().click();
    await sec.getByRole("button", { name: T("Create Field Preset", "إنشاء مجموعة حقول") }).waitFor();
  });
  await check("filters → frappe", async () => {
    const sec = await go(page, "filters");
    await sec.getByText("Suite 201").waitFor();
    await sec.getByRole("button", { name: /^(Filter|تصفية)/ }).click();
    if ((await page.getByRole("dialog").getByRole("combobox").count()) < 4) throw new Error("filter popover shows no conditions");
    await page.keyboard.press("Escape");
    await sec.getByText('"filters"').waitFor();
  });
  await check("frappe list (simulated) + error", async () => {
    const sec = await go(page, "frappe-list");
    await sec.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    await sec.getByText(/permission/i).first().waitFor({ timeout: 10_000 });
  });
  await check("shell parts", async () => {
    const sec = await go(page, "shell-parts");
    await sec.getByRole("button", { name: T("Open menu", "فتح القائمة") }).click();
    await page.getByRole("menu").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "detached" });
    await sec.locator("button:has(svg.lucide-bell)").click();
    await page.getByText(T("Notifications", "الإشعارات")).first().waitFor();
  });
  await check("app shell (embedded + full screen)", async () => {
    await go(page, "app-shell");
    await page.frameLocator("#app-shell iframe:not([data-demo-crumbs])").getByText("currentPath:").waitFor({ timeout: 15_000 });
    await page.goto(`${BASE}#/demo/app-shell`);
    await page.getByText("currentPath:").waitFor();
    // the shell's nav items are links since 0.8 (NavTarget); the host's onNavigate handles the click
    await page.getByRole("link", { name: T("Field Library", "مكتبة الحقول") }).or(page.getByRole("button", { name: T("Field Library", "مكتبة الحقول") })).first().click();
    await page.getByText(/currentPath: .*field_library/).waitFor();
  });
  // 0.11.0 (merged dev.7 + dev.13): AppShell breadcrumbs + AssistantLauncher — desktop trail, phone one-line bar with
  // Back to the trail's parent, the launcher a ≥ 44 px fixed target clear of the bottom bar, no overflow.
  await check("app shell: breadcrumbs + assistant (desktop, then phone)", async () => {
    await page.goto("about:blank");
    await page.goto(`${BASE}#/demo/app-shell/breadcrumbs/nested`);
    const trail = page.locator("[data-shell-breadcrumbs]");
    await trail.waitFor();
    if (!(await trail.getByRole("button", { name: T("Calendars", "التقاويم") }).isVisible())) throw new Error("no Calendars step");
    if ((await page.locator("[data-sf-header=shell] h1, h1").first().textContent())?.trim() !== T("Working Hours", "ساعات العمل")) throw new Error("title is not the page");
    await page.locator("[data-demo-open-record]").click();
    await page.getByRole("heading", { level: 1, name: T("Ramadan hours", "ساعات رمضان") }).waitFor();
    if (!(await trail.getByRole("button", { name: T("Working Hours", "ساعات العمل") }).isVisible())) throw new Error("the list is not a step on a record");
    if ((await overflow(page)) > 0) throw new Error("horizontal overflow (desktop)");
    await page.locator("[data-assistant-launcher]").click();
    const panel = page.locator("[data-assistant-panel]");
    await panel.waitFor();
    await page.frameLocator("[data-assistant-panel] iframe").locator("[data-assistant-demo]").waitFor({ timeout: 15_000 });
    await page.frameLocator("[data-assistant-panel] iframe").getByRole("button", { name: T("Close", "إغلاق") }).click();
    await panel.waitFor({ state: "hidden" });
    await page.locator("[data-assistant-launcher]").waitFor();
    // phone
    const phone = await open(theme, lang, { width: 390, height: 844 });
    try {
      const pp = phone.page;
      await pp.goto(`${BASE}#/demo/app-shell/breadcrumbs/nested`);
      await pp.locator("[data-sf-header=shell]").waitFor();
      await pp.locator("[data-demo-open-record]").click();
      await pp.getByRole("heading", { level: 1, name: T("Ramadan hours", "ساعات رمضان") }).waitFor();
      if (await pp.locator("[data-shell-breadcrumbs]").count()) throw new Error("a trail on the phone bar");
      const bar = await pp.locator("[data-sf-header=shell]").boundingBox();
      if (bar.height > 60) throw new Error(`phone bar not one line: ${Math.round(bar.height)}px`);
      const btn = await pp.locator("[data-assistant-launcher]").boundingBox();
      if (btn.width < 44 || btn.height < 44) throw new Error(`launcher ${btn.width}×${btn.height} < 44`);
      if (btn.x < 0 || btn.x + btn.width > 390 || btn.y + btn.height > 844) throw new Error("launcher outside the viewport");
      const nav = await pp.evaluate(() => { const n = [...document.querySelectorAll("nav")].find((x) => getComputedStyle(x).position === "fixed" && x.getBoundingClientRect().bottom >= innerHeight - 1 && x.getBoundingClientRect().height > 0); return n ? { y: n.getBoundingClientRect().top } : null; });
      if (!nav) throw new Error("no bottom bar on the phone");
      if (nav && btn.y + btn.height > nav.y + 0.5) throw new Error(`launcher overlaps the bottom bar (${Math.round(btn.y + btn.height)} > ${Math.round(nav.y)})`);
      if ((await overflow(pp)) > 0) throw new Error("horizontal overflow (phone)");
      await pp.getByRole("button", { name: T("Back", "رجوع") }).click();
      await pp.getByRole("heading", { level: 1, name: T("Working Hours", "ساعات العمل") }).waitFor();
      for (const e of phone.errors) throw new Error(e);
    } finally { await phone.ctx.close(); }
  });
  // Phase 26 — the Frappe layer group (simulated site). Each section: open, drive its main controls, read the outcome.
  await check("frappe gallery: cards link to sections", async () => {
    const sec = await go(page, "frappe-gallery");
    if ((await sec.getByRole("link", { name: T("Open section", "فتح القسم") }).count()) < 15) throw new Error("gallery cards missing");
    if (!(await sec.getByRole("note").first().isVisible())) throw new Error("status strip missing");
  });
  await check("frappe list view: scenarios, session, realtime event, bulk bar", async () => {
    const sec = await go(page, "frappe-list-view");
    await sec.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    // the page starts in Desk's header layout (Actions menu, the default); this check drives the opt-in selection BAR
    await sec.locator(`[aria-label="${T("Selection layout", "تخطيط التحديد")}"]`).getByRole("radio", { name: T("Bar (opt-in, not Desk)", "الشريط (اختياري، ليس ديسك)") }).click();
    await sec.getByRole("button", { name: T("Simulate server event (list_update)", "محاكاة حدث من الخادم (list_update)") }).click();
    await sec.getByText(/realtime: list_update/).waitFor();
    await page.waitForFunction(() => /Server event #1/.test(document.querySelector("#frappe-list-view-content tbody")?.textContent ?? ""), null, { timeout: 5000 });
    await sec.getByRole("checkbox").nth(1).click();
    await sec.getByRole("button", { name: T("Delete", "حذف") }).first().waitFor();          // bulk bar (System Manager)
    await sec.getByRole("radio", { name: /Sales User/ }).click();
    await sec.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    await page.waitForTimeout(500);
    // 0.11.0 final (LIST M2): row checkboxes only when some action on the selection is authorized
    if (await sec.getByRole("checkbox").count() > 1) await sec.getByRole("checkbox").nth(1).click();
    await page.waitForTimeout(300);
    if (await sec.getByRole("button", { name: T("Delete", "حذف") }).count()) throw new Error("bulk Delete offered without the right");
    const scenario = sec.locator(`[aria-label="${T("Scenario", "السيناريو")}"]`);
    await scenario.getByRole("radio", { name: T("Empty", "فارغ"), exact: true }).click();
    await sec.getByText(T("You haven't created a ToDo yet", "لم تُنشئ ToDo بعد")).first().waitFor({ timeout: 10_000 });
    await scenario.getByRole("radio", { name: /403/ }).click();
    await sec.getByText(T("Not permitted", "غير مسموح")).first().waitFor({ timeout: 10_000 });
    await scenario.getByRole("radio", { name: T("Loading", "جارٍ التحميل") }).click();
    await page.waitForTimeout(500);
    const skeletonRows = await sec.locator("tbody tr").count();
    if (!skeletonRows || (await sec.locator("tbody").innerText()).trim() !== "") throw new Error(`no loading skeleton (${skeletonRows} rows)`);
  });
  await check("frappe forms: new ToDo mandatory, Travel Request depends_on, 403, 417", async () => {
    const sec = await go(page, "frappe-forms");
    const main = sec.getByTestId("forms-main");
    const scenario = sec.locator(`[aria-label="${T("Scenario", "السيناريو")}"]`);
    await main.getByRole("button", { name: T("Save", "حفظ") }).first().waitFor({ timeout: 10_000 });
    await scenario.getByRole("radio", { name: /New ToDo|مهمة جديدة/ }).click();
    await main.getByRole("button", { name: T("Save", "حفظ") }).first().click();
    await page.getByRole("dialog").waitFor({ timeout: 5000 });                                    // Missing Fields
    await page.keyboard.press("Escape");
    await scenario.getByRole("radio", { name: /New Travel Request|طلب سفر جديد/ }).click();
    const visa = main.getByText(/^Visa country/);
    await main.getByText(/^Needs a visa/).waitFor({ timeout: 10_000 });
    if (await visa.count()) throw new Error("depends_on field visible before its condition");
    await main.getByRole("checkbox", { name: /Needs a visa/ }).click();
    await visa.first().waitFor({ timeout: 5000 });
    await scenario.getByRole("radio", { name: /403/ }).click();
    await main.getByText(T("Not permitted", "غير مسموح")).first().waitFor({ timeout: 10_000 });
    await scenario.getByRole("radio", { name: /417/ }).click();
    const first = main.getByRole("textbox", { name: /First Name/ }).first();
    await first.waitFor({ timeout: 10_000 });
    await first.fill("Sarah");
    await first.press("Tab");
    await main.getByRole("button", { name: T("Save", "حفظ") }).first().click();
    await main.getByRole("button", { name: T("Reload", "إعادة التحميل") }).first().waitFor({ timeout: 10_000 });
  });
  // Phase 27 D — the seven SIMULATED permission scenarios drive the client session and the simulator's server-side evaluation
  const permissionPicker = (demo) => demo.locator(`[aria-label="${T("Permission scenario", "سيناريو الأذونات")}"]`);
  await check("frappe permissions: saved document by scenario — read-only form, forced save 403, restricted DocType 403", async () => {
    const sec = await go(page, "frappe-permissions");
    const demo = sec.getByTestId("scenario-form-demo");
    const picker = permissionPicker(demo);
    if ((await picker.getByRole("radio").count()) !== 7) throw new Error("not seven scenarios");
    await demo.getByTestId("sim-permission-strip").waitFor();
    if (!/SIMULATED — in-browser simulator; permission decisions are the simulator's approximation of the Frappe server|محاكاة — محاكٍ داخل المتصفّح/.test(await demo.getByTestId("sim-permission-strip").innerText())) throw new Error("strip text");
    await picker.getByRole("radio", { name: T("Read-only role", "دور للقراءة فقط"), exact: true }).click();
    await demo.getByText("Riyadh offsite").first().waitFor({ timeout: 10_000 });
    await page.waitForTimeout(300);
    await assertNoEnabledSave(demo, T, "Save offered without write");
    if (await demo.getByText(/^Internal notes/).count()) throw new Error("permlevel-1 field shown to the read-only role");
    await demo.getByTestId("forced-save").click();
    await demo.getByText(/savedocs TR-0001 → 403 PermissionError/).waitFor({ timeout: 5000 });
    await picker.getByRole("radio", { name: T("Restricted fields (permlevel 1)", "حقول مقيّدة (permlevel 1)"), exact: true }).click();
    await demo.getByRole("button", { name: T("Save", "حفظ"), exact: true }).first().waitFor({ timeout: 10_000 });   // level-0 write
    if (await demo.getByText(/^Internal notes/).count()) throw new Error("permlevel-1 field shown without level-1 read");
    await picker.getByRole("radio", { name: T("Restricted DocType", "نوع مستند مقيّد"), exact: true }).click();
    await demo.getByText(T("Not permitted", "غير مسموح")).first().waitFor({ timeout: 10_000 });
  });
  await check("frappe record: status chip, timeline, add a comment", async () => {
    const sec = await go(page, "frappe-record");
    await sec.getByRole("textbox").first().waitFor({ timeout: 15_000 });
    await sec.getByText(/changed the value|غيّر/).first().waitFor({ timeout: 10_000 });          // a Version line
    await sec.getByRole("textbox").first().fill("Smoke comment Q7");
    await sec.getByRole("button", { name: T("Comment", "تعليق") }).first().click();
    await sec.getByText("Smoke comment Q7").waitFor({ timeout: 10_000 });
  });
  await check("frappe workflow: stepper, Approve through the simulator; generic lifecycle in #record-p35", async () => {
    const sec = await go(page, "frappe-workflow");
    await sec.locator('li[aria-current="step"]').first().waitFor({ timeout: 15_000 });
    await sec.getByRole("button", { name: T("Actions", "الإجراءات") }).first().click();
    await page.getByRole("menuitem", { name: "Approve" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: T("Confirm", "تأكيد") }).click();
    await sec.getByText(/onApplied: Approve → Approved/).waitFor({ timeout: 10_000 });
    // record.5 (dedup): the generic LifecycleRail / LifecycleActions demo is in the component library (#record-p35)
    const lib = await go(page, "record-p35");
    await lib.getByRole("button", { name: /Move to Proposal sent|نقل إلى أُرسل العرض/ }).click();
    await lib.getByText("onAction: proposal").waitFor();
  });
  await check("frappe assign: add through the simulator, generic picker, composer mention", async () => {
    const sec = await go(page, "frappe-assign");
    const add = sec.getByRole("button", { name: T("Add assignment", "إضافة إسناد") }).nth(1);   // FrappeAssignTo, list variant (names as text)
    await add.waitFor({ timeout: 10_000 });
    await add.click();
    const search = page.getByRole("combobox", { name: T("Search users…", "ابحث عن مستخدمين…") });
    await search.fill("omar");
    await page.getByRole("option", { name: /omar/i }).first().click();
    await page.getByRole("button", { name: T("Add", "إضافة"), exact: true }).last().click();
    await sec.getByText(/omar/i).first().waitFor({ timeout: 10_000 });
    const box = sec.getByRole("textbox").last();
    // the mention list is a Popover (fixed, portalled) anchored to the box: a real key press ends the page's 2 s section pin
    // (App.tsx `pin`, which `fill` alone doesn't stop), then type where the box is visible
    await box.press("End");
    await box.scrollIntoViewIfNeeded();
    await box.fill("Ping @sar");
    await page.getByRole("option", { name: /Sara Q/ }).first().click();
    await box.press("Control+Enter");
    await sec.getByText(/data-id="sara@example.com"/).waitFor({ timeout: 5000 });
  });
  await check("frappe permissions: seven scenarios — rights beside the simulated server's answers, filtered list, rule-9 state", async () => {
    const sec = await go(page, "frappe-permissions");
    const demo = sec.getByTestId("scenario-permissions-demo");
    const picker = permissionPicker(demo);
    if ((await picker.getByRole("radio").count()) !== 7) throw new Error("not seven scenarios");
    await demo.getByTestId("sim-permission-strip").waitFor();
    const probe = demo.getByTestId("server-probe");
    await probe.getByText(/keys: name, purpose$/).waitFor({ timeout: 10_000 });               // read-only: permlevel column dropped
    if (!(await probe.innerText()).includes("403")) throw new Error("read-only role: no 403 from the simulated server");
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="scenario-list"] tbody tr').length === 3, null, { timeout: 10_000 });
    await assertNoEnabledSave(demo.getByTestId("scenario-form"), T, "read-only role offered Save");
    await picker.getByRole("radio", { name: T("User Permissions", "أذونات المستخدم"), exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-testid="scenario-list"] tbody tr').length === 2 && /TR-0002, TR-0003/.test(document.querySelector('[data-testid="server-probe"]')?.textContent ?? ""), null, { timeout: 10_000 });
    await picker.getByRole("radio", { name: T("Restricted DocType", "نوع مستند مقيّد"), exact: true }).click();
    await demo.getByTestId("scenario-list").getByText(T("Not permitted", "غير مسموح")).first().waitFor({ timeout: 10_000 });
    await demo.getByTestId("scenario-form").getByText(T("Not permitted", "غير مسموح")).first().waitFor({ timeout: 10_000 });
    await picker.getByRole("radio", { name: T("Unknown roles", "أدوار مجهولة"), exact: true }).click();
    await demo.getByTestId("scenario-new-form").locator('[data-permissions="unknown"]').waitFor({ timeout: 10_000 });
    await picker.getByRole("radio", { name: T("Administrator", "المدير (Administrator)"), exact: true }).click();
    await page.waitForFunction(() => /keys: name, purpose, internal_notes/.test(document.querySelector('[data-testid="server-probe"]')?.textContent ?? ""), null, { timeout: 10_000 });
  });
  await check("frappe permissions: role picker drives the rights and the form", async () => {
    const sec = await go(page, "frappe-permissions");
    const sessions = sec.locator(`[aria-label="${T("Session", "الجلسة")}"]`);
    await sec.getByText("canImport(meta, roles, level0)").waitFor({ timeout: 10_000 });
    await sessions.getByRole("radio", { name: /Sales User/ }).click();
    await page.waitForTimeout(400);
    if ((await sec.getByText(T("hidden", "مخفي")).count()) < 4) throw new Error("Sales User still sees the gated entries");
    await sessions.getByRole("radio", { name: T("Roles unknown", "أدوار غير معروفة") }).click();
    await sec.locator('[data-permissions="unknown"]').waitFor({ timeout: 5000 });
    await sessions.getByRole("radio", { name: /Data Entry/ }).click();
    await page.waitForTimeout(400);
    if ((await sec.locator("text=canImport(meta, roles, level0)").locator("xpath=..").innerText()).includes(T("no", "لا"))) throw new Error("Data Entry cannot import");
  });
  await check("frappe import/export: Export with the export right, Import → FrappeDataImport on the simulated server, 403s in the dialog", async () => {
    const sec = await go(page, "frappe-import-export");
    // the Export dialog's button follows the page language (it was matched as /^Export$/ in both languages — stale)
    const EXPORT_BUTTON = new RegExp(`^${T("Export", "تصدير")}$`);
    const list = sec.getByTestId("io-list");
    await list.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    await list.getByTestId("sf-list-menu").click();
    await page.getByRole("menuitem", { name: T("Export", "تصدير"), exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: EXPORT_BUTTON }).click();
    await sec.getByText(/download frappe\.core\.doctype\.data_import\.data_import\.download_template/).first().waitFor({ timeout: 5000 });
    // Import (System Manager): FrappeDataImport — upload a DEMO CSV, the simulated server previews and imports (1 of 3 rows valid)
    await list.getByTestId("sf-list-menu").click();
    await page.getByRole("menuitem", { name: T("Import", "استيراد"), exact: true }).click();
    const dlg = page.getByRole("dialog");
    await dlg.locator('input[type="file"]').setInputFiles({ name: "demo.csv", mimeType: "text/csv", buffer: Buffer.from("Purpose,Lead traveller,Destination,Budget\nDemo: Dubai trade fair,omar@example.com,Dubai,500\n,lina@example.com,Riyadh,100\nDemo: unknown traveller,ghost@example.com,London,50\n") });
    await dlg.getByRole("button", { name: T("Upload and Preview", "رفع ومعاينة") }).click();
    await dlg.getByRole("button", { name: T("Start Import", "بدء الاستيراد") }).click({ timeout: 10_000 });
    await dlg.getByText(T("Partial Success", "نجاح جزئي")).first().waitFor({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden", timeout: 5000 });
    // a user with no role on Travel Request: the simulated server refuses the export
    await sec.getByRole("button", { name: /server refuses|الخادم يرفض/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: EXPORT_BUTTON }).click();
    await page.getByRole("dialog").getByText(/Not permitted|غير مسموح/).first().waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    // Sales User (read / report / print / email, no export): 0.11.0 final — Export follows canExport (no longer Desk's
    // "Export for everyone"), Import needs the import right: neither in the ⋯ menu nor in the selection's Actions
    await sec.locator(`[aria-label="${T("Session", "الجلسة")}"]`).getByRole("radio", { name: /Sales User/ }).click();
    await list.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    await page.waitForTimeout(400);
    const menu = list.getByTestId("sf-list-menu");
    if (await menu.count()) {
      await menu.click();
      const items = (await page.getByRole("menuitem").allInnerTexts()).map((x) => x.trim());
      if (items.some((x) => /^(Import|استيراد|Export|تصدير)$/.test(x))) throw new Error(`Import / Export offered to Sales User: ${items.join(", ")}`);
      await page.keyboard.press("Escape");
    }
    const box = list.locator("tbody tr").first().getByRole("checkbox");
    if (await box.count()) {
      await box.click();
      const actions = sec.getByRole("button", { name: T("Actions", "الإجراءات"), exact: true });
      if (await actions.count()) {
        await actions.first().click();
        if (await page.getByRole("menuitem", { name: T("Export", "تصدير"), exact: true }).count()) throw new Error("selection Export offered to Sales User");
        await page.keyboard.press("Escape");
      }
    }
  });
  await check("frappe rtl: two panes with their own dir/lang; html keeps the page's", async () => {
    const sec = await go(page, "frappe-rtl");
    await sec.locator("tbody tr").first().waitFor({ timeout: 10_000 });
    const panes = sec.locator("[data-sf-portal-host]").locator("xpath=..");
    const dirs = await panes.evaluateAll((els) => els.map((e) => `${e.getAttribute("lang")}/${e.getAttribute("dir")}`));
    if (dirs.join(",") !== "ar/rtl,en/ltr") throw new Error(`panes: ${dirs.join(",")}`);
    if ((await page.evaluate(() => document.documentElement.dir)) !== (ar ? "rtl" : "ltr")) throw new Error("html dir changed");
  });
  await check("frappe themes: one light and one dark pane; html theme unchanged", async () => {
    const sec = await go(page, "frappe-themes");
    await sec.locator("tbody tr").first().waitFor({ timeout: 15_000 });
    const panes = sec.locator("[data-sf-portal-host]").locator("xpath=..");
    const themes = await panes.evaluateAll((els) => els.map((e) => e.getAttribute("data-theme")));
    if (themes.join(",") !== "light,dark") throw new Error(`panes: ${themes.join(",")}`);
    if ((await page.evaluate(() => document.documentElement.classList.contains("dark"))) !== (theme === "dark")) throw new Error("html theme changed");
  });
  // 0.11.0 R3 — "Build an app": outcomes on the complete Form View, Record page and List View (SIMULATED backend)
  await check("ref-coverage: 89 rows; the DS-gap filter narrows them", async () => {
    const sec = await go(page, "ref-coverage");
    const rows = sec.getByTestId("coverage-rows").locator("> li");
    if ((await rows.count()) !== 89) throw new Error(`${await rows.count()} rows`);
    await sec.getByRole("radio", { name: T("DS gaps", "فجوات") }).click();
    const n = await rows.count();
    if (!(n > 0 && n < 89)) throw new Error(`gap filter: ${n} rows`);
  });
  await check("ref-form: depends_on, Submit → Submitted, workflow replaces Submit", async () => {
    const sec = await go(page, "ref-form");
    if (!(await sec.getByTestId("simulated-backend").count())) throw new Error("no Simulated backend badge");
    const form = sec.getByTestId("ref-form");
    await form.getByText("Chiller not cooling on floor 3").first().waitFor({ timeout: 15_000 });
    await form.getByText("Escalation reason").first().waitFor();
    await form.getByRole("checkbox", { name: "Escalated" }).click();
    await form.getByText("Escalation reason").first().waitFor({ state: "detached", timeout: 5000 });
    await form.getByRole("checkbox", { name: "Escalated" }).click();
    await form.getByText("Escalation reason").first().waitFor({ timeout: 5000 });
    await form.getByRole("button", { name: T("Save", "حفظ"), exact: true }).click();
    await form.getByRole("button", { name: T("Submit", "اعتماد"), exact: true }).click({ timeout: 10_000 });
    await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: T("Yes", "نعم"), exact: true }).click();
    await form.getByText(T("Submitted", "معتمد"), { exact: true }).first().waitFor({ timeout: 10_000 });
    if (await form.getByRole("button", { name: T("Submit", "اعتماد"), exact: true }).count()) throw new Error("Submit still offered after submit");
    await sec.getByRole("radio", { name: /SR-0004/ }).click();
    await form.getByText("Pending Approval").first().waitFor({ timeout: 15_000 });
    if (await form.getByRole("button", { name: T("Submit", "اعتماد"), exact: true }).count()) throw new Error("Submit shown on a workflow document");
  });
  // 0.12.0 (P2): the Desk-style composition moved from #ref-record to #desk-form (unchanged); #ref-record is the canonical
  // page with the Binding switch (e2e/record-experience/canonical-bindings.mjs)
  await check("desk-form: sidebar, seeded timeline, a new comment", async () => {
    const sec = await go(page, "desk-form");
    const rec = sec.getByTestId("ref-record");
    await rec.getByText("Parts ordered;").first().waitFor({ timeout: 15_000 });
    await rec.getByText("quote-SR-0001.pdf").first().waitFor();
    await rec.getByText("Re: Chiller not cooling on floor 3").first().waitFor();
    const act = sec.getByTestId("ref-activity");
    await act.getByRole("textbox").first().fill("Smoke test comment");
    await act.getByRole("button", { name: T("Comment", "تعليق"), exact: true }).click();
    await act.getByText("Smoke test comment").first().waitFor({ timeout: 10_000 });
  });
  await check("ref-list: 12 rows, realtime adds a row, select → Actions, a row opens the form, read-only role has no + Add", async () => {
    const sec = await go(page, "ref-list");
    const list = sec.getByTestId("ref-list");
    await list.locator("tbody tr").first().waitFor({ timeout: 15_000 });
    const before = await list.locator("tbody tr").count();
    if (before !== 12) throw new Error(`${before} rows`);
    await sec.getByRole("button", { name: /Simulate a server event|محاكاة حدث/ }).click();
    await list.getByText("Pushed by another user #1").first().waitFor({ timeout: 10_000 });
    await list.locator("tbody tr").first().getByRole("checkbox").click();
    await list.getByRole("button", { name: T("Actions", "الإجراءات"), exact: true }).first().click();
    await page.getByRole("menuitem", { name: T("Delete", "حذف"), exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await list.locator("tbody tr").filter({ hasText: "Annual HVAC maintenance" }).getByText("Annual HVAC maintenance").click();
    await page.getByRole("dialog").getByText("SR-0002").first().waitFor({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    // read-only role: no + Add, no Delete in Actions
    // canonical page: the kit's 8-profile switch (was the page's own Admin / Support Viewer picker)
    await sec.locator('[data-perm-profile-id="read-only"]').first().click();
    await list.locator("tbody tr").first().waitFor({ timeout: 15_000 });
    if (await list.getByRole("button", { name: /Add Service Request|إضافة/ }).count()) throw new Error("+ Add offered to a read-only role");
    // the profile is stored in the shared key: put it back so later sections do not run as Read-only
    await sec.locator('[data-perm-profile-id="full"]').first().click();
  });
  await check("ref-feedback: refusal dialog by kind, network → no dialog, traceback by role, session expiry", async () => {
    const sec = await go(page, "ref-feedback");
    await sec.getByTestId("refusal-buttons").getByRole("button", { name: /D-06/ }).click();
    await page.getByRole("dialog").getByText("SR-0001").first().waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 5000 });
    await sec.getByTestId("refusal-buttons").getByRole("button", { name: /Network|خطأ شبكة/ }).click();
    await sec.getByText(/network → transient → toast/).waitFor({ timeout: 5000 });
    if (await page.getByRole("dialog").count()) throw new Error("a transient error opened a dialog");
    const host = sec.getByTestId("traceback-host");
    await host.getByRole("button", { name: /traceback|تتبع الخطأ/i }).waitFor({ timeout: 5000 });
    await sec.getByRole("radio", { name: T("Support User", "مستخدم الدعم") }).click();
    await page.waitForTimeout(300);
    if (await host.getByRole("button", { name: /traceback|تتبع الخطأ/i }).count()) throw new Error("traceback offered to a non-admin");
    await sec.getByRole("button", { name: /session expired|انتهاء الجلسة/ }).click();
    await page.getByTestId("session-expired").waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
  });
  await check("ref-global: bell unread count, realtime notification, formats per site", async () => {
    const sec = await go(page, "ref-global");
    await sec.getByTestId("unread").getByText("unread: 2").waitFor({ timeout: 10_000 });
    await sec.getByRole("button", { name: /Push a notification|أرسل إشعاراً/ }).click();
    await sec.getByTestId("unread").getByText("unread: 3").waitFor({ timeout: 10_000 });
    const cell = sec.getByTestId("format-table").locator('[data-field="estimated_cost"]');
    if (!(await cell.innerText()).includes("ر.س")) throw new Error(`SAR: ${await cell.innerText()}`);
    await sec.getByRole("radio", { name: /Europe|أوروبا/ }).click();
    if (!(await cell.innerText()).includes("12.500,50")) throw new Error(`EUR: ${await cell.innerText()}`);
  });
  await check("ref-sayr: lifecycle action, At Risk → Breached, playbook tick", async () => {
    const sec = await go(page, "ref-sayr");
    const rec = sec.getByTestId("record-binding");
    await rec.locator('[data-sla-at-risk]').first().waitFor({ timeout: 15_000 });
    await rec.locator('[data-rail-card="lifecycle"]').getByText(T("Resolve", "حل"), { exact: true }).click();
    await rec.locator('[data-rail-card="lifecycle"]').getByText(T("Reopen", "إعادة فتح"), { exact: true }).waitFor({ timeout: 10_000 });
    await sec.getByTestId("record-sla").getByRole("radio", { name: /Overdue|متأخرة/ }).click();
    await rec.locator('[data-sla-status="breached"]').waitFor({ timeout: 15_000 });
    const pb = rec.locator('[data-rail-card="playbook"]');
    await pb.getByRole("checkbox").first().click();
    await pb.getByText(/1 of 4|1 من 4/).waitFor({ timeout: 5000 });
  });
  await check("ref-sayr-create: Type Finder walks the tree and picks Repair", async () => {
    const sec = await go(page, "ref-sayr-create");
    await sec.locator("[data-type-finder]").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: T("Something stopped working", "شيء توقف عن العمل") }).click();
    await dlg.getByRole("button", { name: T("Yes", "نعم"), exact: true }).click();
    await dlg.getByRole("button", { name: T("Use this type", "استخدم هذا النوع") }).click();
    await sec.getByText("Asset tag").first().waitFor({ timeout: 10_000 });
  });
  await check("ref-viewport: the switcher frames the section at 390 and 768; no switcher inside the frame", async () => {
    await go(page, "ref-list");
    await page.getByTestId("viewport-switcher").click();
    const frame = page.getByTestId("viewport-frame");
    await frame.waitFor({ timeout: 10_000 });
    const f = page.frameLocator('[data-testid="viewport-frame"]');
    await f.locator("#ref-list-content h3").first().waitFor({ timeout: 20_000 });
    if (await f.getByTestId("viewport-switcher").count()) throw new Error("switcher shown inside the frame");
    if (Math.round((await frame.boundingBox()).width) !== 390) throw new Error("frame not 390 px");
    await page.getByRole("radio", { name: "768" }).click();
    await page.waitForTimeout(300);
    if (Math.round((await page.getByTestId("viewport-frame").boundingBox()).width) !== 768) throw new Error("frame not 768 px");
    if (await overflow(page) > 0) throw new Error("the switcher page scrolls sideways");
  });
  await check("ref-form-linksearch: Advanced search sets Customer", async () => {
    const sec = await go(page, "ref-form");
    await sec.getByTestId("ref-form").getByText("Chiller not cooling on floor 3").first().waitFor({ timeout: 15_000 });
    await sec.getByTestId("link-search-open").click();
    const dlg = page.getByRole("dialog");
    await dlg.getByText("Mona Haddad").first().click({ timeout: 10_000 });
    await sec.getByText(/Advanced search → customer = Mona Haddad/).waitFor({ timeout: 5000 });
  });
  await check("desk-form-social: Followed By, Seen By, See on Website", async () => {
    const sec = await go(page, "desk-form");
    const side = sec.getByTestId("ref-sidebar");
    await side.getByTestId("see-on-website").waitFor({ timeout: 15_000 });
    await side.getByText("Omar Q").first().waitFor();
    if ((await side.getByText("Sara Q").count()) < 2) throw new Error("Followed By (Sara Q) missing");
  });
  // 0.12.0 final (§5): no separate legacy sidebar entry — the former #frappe-form-sidebar page and #p36b-social are parts
  // of #desk-form; their addresses land there and the parts stay interactive
  await check("desk-form#frappe-form-sidebar: the old address lands; the session switch reaches the simulated server", async () => {
    const sec = await go(page, "frappe-form-sidebar");
    if (!(await page.locator("#desk-form-content #frappe-form-sidebar").count())) throw new Error("not inside #desk-form");
    await sec.getByText("itinerary.pdf").first().waitFor({ timeout: 15_000 });
    const attach = sec.getByRole("button", { name: new RegExp(`^${T("Attach", "إرفاق")}`) });
    await attach.first().waitFor({ timeout: 10_000 });
    await sec.getByRole("radio", { name: T("Sales User", "مستخدم المبيعات") }).click();
    await page.waitForFunction(() => ![...document.querySelectorAll("#frappe-form-sidebar button")].some((b) => /^(Attach|إرفاق)/.test(b.textContent?.trim() ?? "") || /^(Attach|إرفاق)/.test(b.getAttribute("aria-label") ?? "")), null, { timeout: 10_000 });
    await sec.getByText("itinerary.pdf").first().waitFor({ timeout: 10_000 });
  });
  await check("desk-form#p36b-social: the old address lands; Like toggles on the simulator", async () => {
    const sec = await go(page, "p36b-social");
    if (!(await page.locator("#desk-form-content #p36b-social").count())) throw new Error("not inside #desk-form");
    const like = sec.getByRole("button", { name: T("Like", "إعجاب"), exact: true }).first();
    await like.waitFor({ timeout: 15_000 });
    const before = await like.getAttribute("aria-pressed");
    await like.click();
    await page.waitForFunction((b) => [...document.querySelectorAll("#p36b-social button[aria-pressed]")].find((x) => /^(Like|إعجاب)$/.test((x.getAttribute("aria-label") ?? x.textContent ?? "").trim()))?.getAttribute("aria-pressed") !== b, before, { timeout: 10_000 });
  });
  await check("ref-list-url: search and view go to the URL; Back restores", async () => {
    const sec = await go(page, "ref-list");
    await sec.locator("tbody tr").first().waitFor({ timeout: 15_000 });
    await sec.getByRole("searchbox").or(sec.getByPlaceholder(/Search|بحث/)).first().fill("chiller");
    await sec.getByTestId("address").getByText(/_q=chiller/).waitFor({ timeout: 5000 });
    await sec.getByRole("button", { name: /Switch view|تبديل العرض/ }).click();
    await page.locator('[role="menuitem"],[role="menuitemradio"],[role="option"]').nth(1).click();
    await sec.getByTestId("address").getByText(/_view=report/).waitFor({ timeout: 5000 });
    await sec.getByTestId("address-bar").getByRole("button").click();
    await page.waitForTimeout(500);
    if ((await sec.getByTestId("address").innerText()).includes("_view=")) throw new Error("Back did not restore the list view");
  });
  await check("ref-optional-fields: CodeEditor and GeolocationMap with a local tile", async () => {
    const sec = await go(page, "ref-optional-fields");
    await sec.getByTestId("code-editor").locator(".cm-editor").waitFor({ timeout: 15_000 });
    await sec.getByTestId("geo-map").locator(".leaflet-container").waitFor({ timeout: 15_000 });
    const tiles = await sec.locator(".leaflet-tile").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
    if (!tiles.length || tiles.some((t) => !t.startsWith("data:"))) throw new Error(`non-local tile: ${tiles.find((t) => !t.startsWith("data:"))}`);
  });
  await check("ref-sayr-parts: SLA badges, My Work countdowns, standalone checklist", async () => {
    const sec = await go(page, "sayr-parts");
    if ((await sec.getByTestId("sla-badges").locator("> *").count()) !== 5) throw new Error("SLA badges");
    await sec.getByTestId("my-work").locator("li").nth(3).waitFor();
    const pb = sec.getByTestId("playbook-standalone");
    await pb.getByRole("checkbox").nth(1).click();
    await pb.getByText(/2 of 3|2 من 3/).waitFor({ timeout: 5000 });
  });
  // ---- Permissions Playground (#ref-permissions): per SIMULATED profile, what must be absent / present — opened menus
  // included (every [aria-haspopup=menu] trigger in the demo is opened: it must hold ≥ 1 item, never an empty menu).
  const PROFILE_IDS = ["full", "read-only", "restricted-actions", "zero-transitions", "limited-fields", "mixed-records", "admin", "developer"];
  // accessible names, matched exactly: aria-label, else the text without a menu item's shortcut hint (Ctrl+P …)
  const permNames = async (root) => root.evaluate((el) => [...el.querySelectorAll("button,a,[role=menuitem],[role=tab],[role=menuitemcheckbox]")]
    .filter((x) => x.getClientRects().length).map((x) => {
      if (x.getAttribute("aria-label")) return x.getAttribute("aria-label").trim();
      const c = x.cloneNode(true);
      c.querySelectorAll(".tracking-widest, kbd, [aria-hidden=true]").forEach((k) => k.remove());
      return (c.textContent || "").trim().replace(/\s+/g, " ");
    }).filter(Boolean));
  for (const pid of PROFILE_IDS) {
    await check(`ref-permissions: profile ${pid} — absent / present, no empty menu, lifecycle, fields, navigation`, async () => {
      await page.goto("about:blank");
      await page.goto(`${BASE}#perm-${pid}`);
      const w = page.locator(`[data-perm-profile="${pid}"]`);
      await w.waitFor({ timeout: 20_000 });
      if ((await page.locator(`[data-perm-profiles] [data-perm-profile-id="${pid}"]`).getAttribute("aria-checked")) !== "true") throw new Error("profile radio not checked");
      await w.getByTestId("perm-form").getByRole("tab").first().waitFor({ timeout: 20_000 });
      await w.getByTestId("perm-sayr").locator('[data-rail-card="lifecycle"]').waitFor({ timeout: 20_000 });
      // select the first list row so the selection's Actions menu (if any) is there too
      const list = w.getByTestId("perm-list");
      await list.getByRole("checkbox").nth(1).waitFor({ timeout: 20_000 });
      await list.getByRole("checkbox").nth(1).click();
      await page.waitForTimeout(400);
      const absent = (await w.getAttribute("data-perm-absent")).split("|").filter(Boolean);
      const present = (await w.getAttribute("data-perm-present")).split("|").filter(Boolean);
      const seen = new Set(await permNames(w));
      // every form tab (the Parts table with Add Row is on Pricing, Internal notes on Notes)
      const tabs = w.getByTestId("perm-form").getByRole("tab");
      for (let i = 0; i < await tabs.count(); i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(250);
        for (const n of await permNames(w.getByTestId("perm-form"))) seen.add(n);
      }
      await tabs.first().click();
      const triggers = w.locator('button[aria-haspopup="menu"]');
      for (let i = 0; i < await triggers.count(); i++) {
        const t = triggers.nth(i);
        if (!(await t.isVisible()) || await t.isDisabled()) continue;
        await t.click();
        const menu = page.locator('[role="menu"]').last();
        await menu.waitFor({ timeout: 5000 });
        const items = await menu.locator('[role^="menuitem"]').count();
        if (!items) throw new Error(`empty menu behind "${(await t.getAttribute("aria-label")) || (await t.textContent())}"`);
        for (const n of await permNames(menu)) seen.add(n);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
      }
      const bad = absent.filter((n) => seen.has(n));
      if (bad.length) throw new Error(`rendered but unauthorized: ${bad.join(", ")}`);
      const missing = present.filter((n) => /[a-z]/i.test(n) === !ar && !seen.has(n));
      if (missing.length) throw new Error(`missing: ${missing.join(", ")}`);
      // Lifecycle Actions: transitions only where the engine lists them; read-only / zero transitions → none
      const lc = w.getByTestId("perm-sayr").locator('[data-rail-card="lifecycle"]');
      const ask = lc.getByRole("button", { name: T("Ask the customer", "سؤال العميل"), exact: true });
      if (!["read-only", "zero-transitions", "mixed-records"].includes(pid)) await ask.waitFor({ timeout: 10_000 }).catch(() => undefined);
      const transitions = await ask.count();
      if (["read-only", "zero-transitions", "mixed-records"].includes(pid) ? transitions : !transitions) throw new Error(`lifecycle transition shown: ${transitions}`);
      // playbook: tickable only with can_tick
      const ticks = w.getByTestId("perm-sayr").locator('[data-rail-card="playbook"]').getByRole("checkbox");
      if (await ticks.count()) {
        const enabled = await ticks.first().isEnabled();
        if (["read-only", "mixed-records"].includes(pid) ? enabled : !enabled) throw new Error(`playbook tickable: ${enabled}`);
      }
      // permlevel 1: Estimated cost hidden for limited-fields (and read-only), shown otherwise
      await w.getByTestId("perm-form").getByRole("tab", { name: T("Pricing", "Pricing") }).click().catch(() => undefined);
      await page.waitForTimeout(300);
      const cost = await w.getByTestId("perm-form").getByText(/^Estimated cost/).count();
      if (["limited-fields", "read-only", "zero-transitions"].includes(pid) === false && pid !== "mixed-records" && !cost) throw new Error("Estimated cost hidden");
      if (pid === "limited-fields" && cost) throw new Error("permlevel-1 Estimated cost shown");
      // traceback only for the developer
      const tb = await w.getByTestId("perm-error").getByRole("button", { name: T("Show traceback", "عرض تتبع الخطأ") }).count();
      if ((pid === "developer") !== !!tb) throw new Error(`traceback button ${tb}`);
      // the app frame: navigation by the boot (app code), Settings only for a System Manager
      await w.getByTestId("perm-app-open").click();
      const f = page.frameLocator('[data-testid="perm-app-frame"]');
      await f.locator(`[data-perm-app="${pid}"]`).waitFor({ timeout: 20_000 });
      const settings = await f.getByRole("button", { name: T("Settings", "الإعدادات") }).or(f.getByRole("link", { name: T("Settings", "الإعدادات") })).count();
      if (["admin", "developer"].includes(pid) !== !!settings) throw new Error(`Settings navigation ${settings}`);
    });
  }
  await check("ref-permissions: read-only forced save → the simulated server's 403 dialog", async () => {
    await page.goto("about:blank"); await page.goto(`${BASE}#perm-read-only`);
    const w = page.locator('[data-perm-profile="read-only"]');
    await w.getByTestId("perm-form").getByRole("tab").first().waitFor({ timeout: 20_000 });
    await w.getByTestId("perm-forced-save").click();
    await page.getByRole("alertdialog").or(page.getByRole("dialog")).first().waitFor({ timeout: 10_000 });
    await page.keyboard.press("Escape");
  });
  await check("ref-feedback-save: a server alert and the host's alert after a save", async () => {
    await page.goto("about:blank"); await page.goto(`${BASE}#ref-feedback-save`);
    const box = page.getByTestId("save-feedback");
    await box.getByRole("tab").first().waitFor({ timeout: 20_000 });
    await box.getByRole("button", { name: T("Server sends a \"Saved\" alert", "الخادم يرسل تنبيه «تم الحفظ»") }).click();
    await page.getByText("Saved — the customer was notified").first().waitFor({ timeout: 10_000 });
    const subject = box.getByRole("textbox").first();
    await subject.fill("UPS battery replacement (checked)");
    await box.getByRole("button", { name: T("Save", "حفظ"), exact: true }).first().click();
    await page.getByText(T("Saved SR-0007", "تم حفظ SR-0007")).first().waitFor({ timeout: 10_000 });
  });
  await check("ref-permissions: mixed records — bulk Delete over his own and another's: the server refuses the other", async () => {
    await page.goto("about:blank"); await page.goto(`${BASE}#perm-mixed-records`);
    const list = page.locator('[data-perm-profile="mixed-records"]').getByTestId("perm-list");
    await list.getByRole("checkbox").nth(1).waitFor({ timeout: 20_000 });
    // SR-0004 (his own) and SR-0005 (not his), by subject
    const step = async (what, fn) => { try { await fn(); } catch (e) { if (process.env.DIAG) await page.screenshot({ path: `${process.env.DIAG}/mixed-${theme}-${lang}.png`, fullPage: false }); throw new Error(`${what}: ${e.message.split("\n")[0]}`); } };
    for (const subject of ["صيانة مولد الطاقة الاحتياطي", "Fire-alarm panel shows fault 12"]) await step(`select ${subject}`, () => list.locator("tr", { hasText: subject }).getByRole("checkbox").click());
    await step("Actions", () => list.getByRole("button", { name: T("Actions", "الإجراءات"), exact: true }).first().click());
    await step("Delete item", () => page.getByRole("menuitem", { name: T("Delete", "حذف") }).click());
    const confirm = page.getByRole("alertdialog");
    await confirm.waitFor({ timeout: 5000 });
    await confirm.getByRole("button", { name: T("Confirm", "تأكيد") }).click();
    await page.getByText(/refused: SR-0005/).first().waitFor({ timeout: 15_000 });
    await list.locator("tr", { hasText: "Fire-alarm panel shows fault 12" }).first().waitFor({ timeout: 10_000 });
    if (await list.locator("tr", { hasText: "صيانة مولد الطاقة الاحتياطي" }).count()) throw new Error("his own SR-0004 was not deleted");
  });
  await check("plain-hash addresses: #vp390-<page>, inner section id, #demo-perm-app", async () => {
    await page.goto("about:blank"); await page.goto(`${BASE}#vp390-ref-permissions`);
    const frame = page.getByTestId("viewport-frame");
    await frame.waitFor({ timeout: 10_000 });
    if (Math.round((await frame.boundingBox()).width) !== 390) throw new Error("frame not 390 px");
    await page.frameLocator('[data-testid="viewport-frame"]').locator("[data-perm-profiles]").waitFor({ timeout: 20_000 });
    await page.goto("about:blank"); await page.goto(`${BASE}#ref-feedback-traceback`);
    await page.locator("#ref-feedback-traceback").waitFor({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    const y = (await page.locator("#ref-feedback-traceback").boundingBox()).y;
    if (y < -5 || y > 300) throw new Error(`inner section not scrolled to (top ${Math.round(y)})`);
    await page.goto("about:blank"); await page.goto(`${BASE}#demo-perm-app`);
    await page.locator("[data-perm-app]").waitFor({ timeout: 20_000 });
    // an inner section whose page id is not its prefix (override map)
    // record.5: an old inner address redirected with its configuration (compat.json): Sayr binding, new record
    await page.goto("about:blank"); await page.goto(`${BASE}#ref-sayr-new`);
    await page.locator('#ref-record-page [data-testid="record-binding"][data-binding="sayr"] [data-type-finder]').waitFor({ timeout: 20_000 });
    // the frame carries its profile in the address (no storage needed)
    await page.goto("about:blank"); await page.goto(`${BASE}#demo-perm-app-read-only`);
    await page.locator('[data-perm-app="read-only"]').waitFor({ timeout: 20_000 });
  });
  await check("theme + language toggles", async () => {
    await go(page, "button");
    await page.getByRole("button", { name: T("Toggle theme", "تبديل السمة") }).click();
    if ((await page.evaluate(() => document.documentElement.classList.contains("dark"))) === (theme === "dark")) throw new Error("theme did not toggle");
    await page.getByRole("button", { name: T("Switch to Arabic", "التبديل إلى الإنجليزية") }).click();
    if ((await page.evaluate(() => document.documentElement.dir)) === (ar ? "rtl" : "ltr")) throw new Error("direction did not toggle");
  });
  await ctx.close();
}

// 3. Phone width: no sideways scroll; the menu drawer opens from the start edge and opens a section.
{
  const { ctx, page, errors } = await open("light", "ar", { width: 390, height: 844 });
  for (const id of PAGES) {
    errors.length = 0;
    try {
      await go(page, id);
      const over = await overflow(page);
      if (over > 0) fail(`phone-ar #${id}`, `horizontal overflow ${over}px`);
      if (SHOTS && ["overview", "list-view", "ref-list", "date-time-fields", "ref-form", "frappe-rtl"].includes(id)) await page.screenshot({ path: `${SHOTS}/phone-ar-${id}.png` });
    } catch (e) { fail(`phone-ar #${id}`, e.message.split("\n")[0]); }
    for (const e of errors) fail(`phone-ar #${id}`, e);
  }
  try {
    await page.goto("about:blank"); await page.goto(BASE);
    await page.locator(`#${HERO} h3`).first().waitFor();
    await page.getByRole("button", { name: "القائمة" }).click();
    await page.waitForTimeout(400);
    const b = await page.getByRole("dialog").boundingBox();
    if (b.x + b.width < 390 - 2) throw new Error(`menu sheet not at the start (right) edge: x=${Math.round(b.x)}`);
    await page.getByRole("dialog").getByRole("link", { name: "التقويم" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.locator("#calendar-content h3").first().waitFor();
    if (!page.url().endsWith("#calendar")) throw new Error(page.url());
  } catch (e) { fail("phone-ar menu", e.message.split("\n")[0]); }
  await ctx.close();
}

// 4. The "Build an app" and responsive sections at phone width in the other combinations too (dark-en, light-en, dark-ar).
for (const [theme, lang] of [["dark", "en"], ["light", "en"], ["dark", "ar"]]) {
  const { ctx, page, errors } = await open(theme, lang, { width: 390, height: 844 });
  for (const id of PAGES.filter((x) => /^(ref|responsive)-/.test(x))) {
    errors.length = 0;
    try {
      await go(page, id);
      const over = await overflow(page);
      if (over > 0) fail(`phone-${theme}-${lang} #${id}`, `horizontal overflow ${over}px`);
      if (id === "ref-list") {
        const sec = page.locator("#ref-list");
        await sec.locator("[data-card]").first().waitFor({ timeout: 15_000 });
        if (await sec.getByTestId("ref-list").locator("table").count()) throw new Error("a table on a phone list");
        await sec.getByTestId("sf-list-controls").click();
        await page.getByRole("dialog").waitFor({ timeout: 5000 });
        await page.keyboard.press("Escape");
      }
    } catch (e) { fail(`phone-${theme}-${lang} #${id}`, e.message.split("\n")[0]); }
    for (const e of errors) fail(`phone-${theme}-${lang} #${id}`, e);
  }
  await ctx.close();
}

// 5. Permissions Playground on a phone: the app frame's list is cards; read-only cards carry no row actions and the
// page has no + Add; the full profile has + Add; nothing scrolls sideways.
for (const [pid, lang] of [["read-only", "en"], ["full", "ar"], ["read-only", "ar"]]) {
  const { ctx, page, errors } = await open("light", lang, { width: 390, height: 844 });
  const where = `phone-${lang} perm ${pid}`;
  try {
    await page.goto(`${BASE}#perm-${pid}`);
    await page.locator(`[data-perm-profile="${pid}"]`).waitFor({ timeout: 20_000 });
    if (await overflow(page) > 0) throw new Error("playground scrolls sideways");
    await page.goto("about:blank"); await page.goto(`${BASE}#demo-perm-app-${pid}`);
    await page.locator("[data-card]").first().waitFor({ timeout: 20_000 });
    if (await overflow(page) > 0) throw new Error("app frame scrolls sideways");
    const add = await page.getByRole("button", { name: lang === "ar" ? /إضافة/ : /^Add Service Request/ }).count();
    if ((pid === "full") !== !!add) throw new Error(`+ Add ${add}`);
    const cardActions = await page.locator("[data-card]").first().locator('button[aria-haspopup="menu"]').count();
    if (pid === "read-only" && cardActions) throw new Error("row action menu on a read-only card");
    // a record's ⋯ actions open as a sheet on a phone: Delete only for the full profile
    await page.locator("[data-card]").filter({ hasText: "Chiller not cooling" }).locator("a").first().click();
    await page.locator("[data-perm-app-record]").getByRole("tab").first().waitFor({ timeout: 20_000 });
    if (await overflow(page) > 0) throw new Error("record scrolls sideways");
    const more = page.locator("[data-perm-app-record]").getByRole("button", { name: lang === "ar" ? "القائمة" : "Menu", exact: true });
    await more.click();
    const sheet = page.locator('[role="menu"], [role="dialog"]').last();
    await sheet.waitFor({ timeout: 5000 });
    const delName = new RegExp(`^${lang === "ar" ? "حذف" : "Delete"}`);
    const del = await sheet.getByRole("menuitem", { name: delName }).or(sheet.getByRole("button", { name: delName })).count();
    if ((pid === "full") !== !!del) throw new Error(`Delete in the record's ⋯ sheet: ${del}`);
    await page.keyboard.press("Escape");
    await page.goto("about:blank"); await page.goto(`${BASE}#demo-perm-app-${pid}`);
    await page.locator("[data-card]").first().waitFor({ timeout: 20_000 });
    await page.getByTestId("sf-list-controls").click();
    await page.getByRole("dialog").waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
  } catch (e) { fail(where, e.message.split("\n")[0]); }
  for (const e of errors) fail(where, e);
  await ctx.close();
}

await browser.close();
console.log(`${PAGES.length} sections × 4 combinations + browsing + interactions + phone`);
if (failures.length) { console.log(`FAIL (${failures.length})\n` + failures.join("\n")); process.exit(1); }
console.log("PASS");
