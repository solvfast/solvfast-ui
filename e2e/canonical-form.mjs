// FORM — the canonical Form View (#ref-form) on the BUILT Showcase, at 1280 and 390, in English and Arabic.
// SIMULATED backend (in-browser Frappe simulator): nothing here is evidence of a real Frappe site.
//
//   (cd showcase/dist && python3 -m http.server 4882 --bind 127.0.0.1) &
//   CHROME=~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome node e2e/canonical-form.mjs http://127.0.0.1:4882/ [out.json]
//
// Per width × language: the form loads under the Full access profile; depends_on toggles a field; the opt-in props and
// Editing reach FrappeForm (viewOnly, sectionEdit); the More types tab and its Button event; the record states
// (Workflow → Pending Approval, no Submit); the read-only profile has no Save / Submit; Empty / Error / Loading show the
// DS states; the 417 save answer keeps the edits; no horizontal overflow; 44 px control targets on the phone; no page
// errors. Exit 1 on any failure.
import fs from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://127.0.0.1:4882/";
const OUT = process.argv[3];
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const results = [];

async function open(lang, width) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 }, reducedMotion: "reduce", hasTouch: width < 768 });
  await ctx.addInitScript(([l]) => {
    if (!location.protocol.startsWith("http")) return;
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("sfui-showcase-theme", "light"); localStorage.setItem("sfui-showcase-lang", l);
      localStorage.setItem("sfui-showcase-perm-profile", "full");
      sessionStorage.setItem("seeded", "1");
    }
  }, [lang]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console ${m.text()}`); });
  return { ctx, page, errors };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function run(lang, width) {
  const ar = lang === "ar";
  const T = (en, a) => (ar ? a : en);
  const { ctx, page, errors } = await open(lang, width);
  const fails = [];
  const step = async (name, fn) => { try { await fn(); } catch (e) { fails.push(`${name}: ${String(e?.message ?? e).split("\n")[0]}`); } };
  await page.goto(`${BASE}#ref-form`);
  // App.tsx pin() re-scrolls the deep-linked section for 3.5 s unless the user wheels/touches/types; a user scrolling to
  // the form ends it, so do the same (otherwise an open Select listbox can be scrolled out of view: timing flake).
  await page.mouse.move(width / 2, 300); await page.mouse.wheel(0, 1);
  const sec = page.locator("#ref-form");
  const form = sec.getByTestId("ref-form");
  const radioIn = (testId, i) => sec.getByTestId(testId).getByRole("radio").nth(i);
  const doc = () => form.getByText("Chiller not cooling on floor 3").first().waitFor({ timeout: 20_000 });
  const profile = async (id) => { await sec.locator(`[data-perm-profiles] [data-perm-profile-id="${id}"]`).click(); await sec.locator(`[data-perm-profile="${id}"]`).waitFor({ timeout: 10_000 }); };

  await step("loads under Full access", async () => { await profile("full"); await doc(); });
  await step("simulated backend + honest note", async () => {
    if (!(await sec.getByTestId("simulated-backend").count())) throw new Error("no Simulated backend badge");
    if (!(await sec.getByTestId("ref-form-honest").count())) throw new Error("no honest note");
  });
  await step("depends_on: Escalated hides / shows the reason", async () => {
    await form.getByText("Escalation reason").first().waitFor();
    await form.getByRole("checkbox", { name: "Escalated" }).click();
    await form.getByText("Escalation reason").first().waitFor({ state: "detached", timeout: 5000 });
    await form.getByRole("checkbox", { name: "Escalated" }).click();
    await form.getByText("Escalation reason").first().waitFor({ timeout: 5000 });
  });
  await step("Save → Submit → Submitted", async () => {
    await form.getByRole("button", { name: T("Save", "حفظ"), exact: true }).first().click();
    await form.getByRole("button", { name: T("Submit", "اعتماد"), exact: true }).first().click({ timeout: 10_000 });
    await page.getByRole("alertdialog").or(page.getByRole("dialog")).getByRole("button", { name: T("Yes", "نعم"), exact: true }).click();
    await form.getByText(T("Submitted", "معتمد"), { exact: true }).first().waitFor({ timeout: 10_000 });
  });
  await step("Workflow record: Pending Approval, no Submit", async () => {
    await sec.getByRole("radio", { name: /SR-0004/ }).click();
    await form.getByText("Pending Approval").first().waitFor({ timeout: 15_000 });
    if (await form.getByRole("button", { name: T("Submit", "اعتماد"), exact: true }).count()) throw new Error("Submit on a workflow document");
    await radioIn("ref-form-record", 1).click();
    await doc();
  });
  if (width >= 768) await step("liveCollapsible: Priority Low closes Escalation only while the toggle is on", async () => {
    const esc = form.getByRole("button", { name: /Escalation/ }).first();
    const setPriority = async (v) => { await form.getByRole("combobox", { name: /^Priority/ }).first().click(); await page.getByRole("option", { name: v, exact: true }).click(); };
    if ((await esc.getAttribute("aria-expanded")) !== "true") throw new Error("Escalation not open on an Urgent record");
    await setPriority("Low");
    await form.locator('button[aria-expanded="false"]', { hasText: "Escalation" }).first().waitFor({ timeout: 5000 });
    await sec.locator('[data-prop-toggle="liveCollapsible"]').click();
    await setPriority("Urgent");
    await page.waitForTimeout(500);
    if ((await esc.getAttribute("aria-expanded")) !== "false") throw new Error("Escalation re-opened without liveCollapsible");
    await sec.locator('[data-prop-toggle="liveCollapsible"]').click();
    await radioIn("ref-form-record", 0).click();
    await radioIn("ref-form-record", 1).click();
    await doc();
  });
  await step("viewOnly reaches FrappeForm", async () => {
    await form.getByRole("textbox", { name: /^Subject/ }).first().waitFor({ timeout: 10_000 });
    await sec.locator('[data-prop-toggle="viewOnly"]').click();
    await form.getByRole("textbox", { name: /^Subject/ }).first().waitFor({ state: "detached", timeout: 10_000 });
    await sec.locator('[data-prop-toggle="viewOnly"]').click();
    await form.getByRole("textbox", { name: /^Subject/ }).first().waitFor({ timeout: 10_000 });
  });
  await step("Editing By section → per-section Edit", async () => {
    await radioIn("ref-form-editing", 1).click();
    await form.locator("[data-section-edit]").first().waitFor({ timeout: 10_000 });
    await radioIn("ref-form-editing", 2).click();
    await form.locator("[data-record-edit]").first().waitFor({ timeout: 10_000 });
    await radioIn("ref-form-editing", 0).click();
    await form.getByRole("textbox", { name: /^Subject/ }).first().waitFor({ timeout: 10_000 });
  });
  await step("More types: Password, Image, Button → events", async () => {
    await form.getByRole("tab", { name: "More types" }).click();
    await form.locator('input[type="password"]').first().waitFor({ timeout: 10_000 });
    await form.locator('img[alt="Site diagram"]').first().waitFor();
    await form.getByRole("button", { name: "Run diagnostics" }).click();
    await sec.getByText(/Button run_diagnostics → events\.run_diagnostics/).waitFor({ timeout: 5000 });
  });
  await step("417 save answer keeps the edits", async () => {
    await radioIn("ref-form-save-answer", 1).click();
    await doc();
    const subject = form.getByRole("textbox", { name: /^Subject/ }).first();
    await subject.fill("Chiller — edited (417)");
    await subject.blur();
    await form.getByRole("button", { name: T("Save", "حفظ"), exact: true }).first().click({ timeout: 10_000 });
    await sec.getByText(/onSaveError: Save →/).waitFor({ timeout: 10_000 });
    if ((await subject.inputValue()) !== "Chiller — edited (417)") throw new Error("the edit was lost");
    await page.keyboard.press("Escape");
    await radioIn("ref-form-save-answer", 0).click();
    await doc();
  });
  await step("data state: Empty → not found, Error → 403 / 500, Loading → skeleton", async () => {
    await radioIn("canonical-data-state", 2).click();
    await form.locator('[role="alert"][data-kind="not_found"]').waitFor({ timeout: 10_000 });
    await radioIn("canonical-data-state", 3).click();
    await form.locator('[role="alert"][data-kind="permission"]').waitFor({ timeout: 10_000 });
    await radioIn("ref-form-error-status", 1).click();
    await form.locator('[role="alert"][data-kind="server"]').waitFor({ timeout: 10_000 });
    await radioIn("canonical-data-state", 1).click();
    await form.locator('[aria-busy="true"]').first().waitFor({ timeout: 10_000 });
    await radioIn("canonical-data-state", 0).click();
    await doc();
  });
  await step("read-only profile: no Save / Submit, Subject read-only", async () => {
    await profile("read-only");
    await doc();
    await page.waitForTimeout(500);
    for (const n of [T("Save", "حفظ"), T("Submit", "اعتماد")]) if (await form.getByRole("button", { name: n, exact: true }).count()) throw new Error(`${n} offered to read-only`);
    if (await form.getByRole("textbox", { name: /^Subject/ }).count()) throw new Error("Subject editable");
    await profile("full");
    await doc();
  });
  await step("Advanced search sets Customer", async () => {
    await sec.getByTestId("link-search-open").click();
    await page.getByRole("dialog").getByText("Mona Haddad").first().click({ timeout: 10_000 });
    await sec.getByText(/Advanced search → customer = Mona Haddad/).waitFor({ timeout: 5000 });
  });
  await step("no horizontal overflow", async () => { const o = await overflow(page); if (o > 0) throw new Error(`${o}px`); });
  if (width < 768) {
    await step("44 px targets in the control bar and the toggles", async () => {
      const small = await page.evaluate(() => [...document.querySelectorAll('#ref-form [data-canonical-controls] button, #ref-form [data-canonical-controls] a, #ref-form [data-prop-toggle], #ref-form [data-testid="ref-form-record"] [role=radio]')]
        .map((e) => ({ t: (e.textContent ?? "").trim().slice(0, 30), h: e.getBoundingClientRect().height })).filter((x) => x.h > 0 && x.h < 44));
      if (small.length) throw new Error(small.map((s) => `${s.t}=${Math.round(s.h)}`).join(", "));
    });
  }
  const errs = errors.filter((e) => !/TimestampMismatch|417|403|500|PermissionError|not found|DoesNotExist|Internal Server Error/i.test(e));
  if (errs.length) fails.push(`page errors: ${errs.slice(0, 3).join(" | ")}`);
  await ctx.close();
  results.push({ lang, width, fails });
  console.log(`${fails.length ? "✖" : "✔"} ref-form ${width} ${lang}${fails.length ? `\n    ${fails.join("\n    ")}` : ""}`);
}

for (const width of [1280, 390]) for (const lang of ["en", "ar"]) await run(lang, width);
// 360 px: no horizontal overflow on the page and with each record state / data state (EN and AR)
for (const lang of ["en", "ar"]) {
  const { ctx, page } = await open(lang, 360);
  const fails = [];
  await page.goto(`${BASE}#ref-form`);
  const sec = page.locator("#ref-form");
  await sec.getByTestId("ref-form").getByText("Chiller not cooling on floor 3").first().waitFor({ timeout: 20_000 });
  const check = async (what) => { await page.waitForTimeout(600); const o = await overflow(page); if (o > 0) fails.push(`${what}: ${o}px overflow`); };
  await check("Draft");
  for (const i of [0, 2, 4, 5]) { await sec.getByTestId("ref-form-record").getByRole("radio").nth(i).click(); await check(`record ${i}`); }
  for (const t of ["Pricing", "More types"]) { await sec.getByTestId("ref-form").getByRole("tab", { name: t }).click().catch(() => {}); await check(`tab ${t}`); }
  for (const i of [3, 0]) { await sec.getByTestId("canonical-data-state").getByRole("radio").nth(i).click(); await check(`data ${i}`); }
  await ctx.close();
  results.push({ lang, width: 360, fails });
  console.log(`${fails.length ? "✖" : "✔"} ref-form 360 ${lang}${fails.length ? `\n    ${fails.join("\n    ")}` : ""}`);
}
await browser.close();
if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
const failed = results.filter((r) => r.fails.length).length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
