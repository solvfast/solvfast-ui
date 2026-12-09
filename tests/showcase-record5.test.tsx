/**
 * record.5 (§5) — the consolidated Showcase:
 *  - SHOWCASE.map: docs/record5/showcase-map.tsv covers every baseline address (docs/record5/showcase-baseline-addresses.txt,
 *    harvested from the live DOM at 11ae735) and every compat entry, and each row's new_route#anchor is where the
 *    address resolves now (the static half of the coverage check; e2e/deeplinks.mjs on the TSV is the browser half);
 *  - SHOWCASE.record: the Record Page's new configurations drive real inputs (Rights: Denied → the simulated server
 *    refuses the read; DocType not submittable → no Submit; Lifecycle off → no Lifecycle card or Actions), the former
 *    #record-page-crm parts are in the Generic binding, and a compat preset selects the configuration;
 *  - SHOWCASE.scenarios: a former list / form page address opens its scenario inside the canonical page.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { PROFILE_STORAGE_KEY } from "../playground/src/demo/permission-profiles";
import { RefRecordPage } from "../showcase/src/pages/reference/record";
import { SR, frappeRecordSite, sayrRecordSite, REPAIR } from "../showcase/src/pages/reference/record/sites";
import { RECORD_CONFIG_KEY, readRecordConfig } from "../showcase/src/pages/reference/record/config";
import { Scenarios } from "../showcase/src/demos/canonical";
import { LIST_SCENARIOS } from "../showcase/src/pages/reference/scenarios";
import { COMPAT } from "../showcase/src/doc/compat";
import { aliasOf, resolveAddress } from "../showcase/src/App";
import { PAGES } from "../showcase/src/routes";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); location.hash = ""; });

const ROOT = path.resolve(__dirname, "..");
// 0.12.0 final: the map is docs/final/showcase-map.tsv (record.5's 191 rows + the record.5 pages / anchors harvested from
// the record.5 build, two more columns: interactive, test); the record.5 file stays as the historical input
const TSV = fs.readFileSync(path.join(ROOT, "docs/final/showcase-map.tsv"), "utf8").trim().split("\n");
const ROWS = TSV.slice(1).map((l) => l.split("\t"));
const BASELINE = ["docs/record5/showcase-baseline-addresses.txt", "docs/final/evidence/showcase/addresses-before-record5.txt"]
  .flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n")).map((s) => s.trim()).filter(Boolean);
const typedOf = (old: string) => (old.startsWith("#") ? old.slice(1) : old.includes("#") ? old.split("#")[1] : old);
const ids = PAGES.map((p) => p.id);

describe("SHOWCASE.map the showcase map covers every former address with a live destination", () => {
  it("SHOWCASE.map.1 record.5's six columns + interactive + test (0.12.0 final), the header of the brief, every verdict from the brief's list", () => {
    expect(TSV[0].split("\t")).toEqual(["old_route#anchor", "what_it_demonstrates", "component(s)", "scenarios_unique_to_it", "verdict", "new_route#anchor", "interactive", "test"]);
    for (const r of ROWS) {
      expect(r, r[0]).toHaveLength(8);
      expect(r[6], r[0]).toMatch(/^(yes|no)$/);
      expect(r[7], r[0]).toContain("e2e/deeplinks.mjs");
      expect(r[4], r[0]).toMatch(/^(canonical|merge-into:[a-z0-9-]+|distinct-capability|component-doc)$/);
    }
  });

  it("SHOWCASE.map.2 every baseline address (11ae735, live DOM) and every compat entry has a row", () => {
    const typed = new Set(ROWS.map((r) => typedOf(r[0])));
    for (const a of BASELINE) expect(typed.has(a), a).toBe(true);
    for (const k of Object.keys(COMPAT)) expect(typed.has(k), k).toBe(true);
  });

  it("SHOWCASE.map.3 each row's new_route#anchor is where the address resolves now (a live page, its anchor)", () => {
    for (const [old, , , , verdict, dest] of ROWS) {
      const a = typedOf(old);
      if (/^(perm-|demo-|vp\d)/.test(a)) {
        if (a.startsWith("perm-")) expect(aliasOf(a), a).toBe("ref-permissions");
        else if (a.startsWith("demo-")) expect(aliasOf(a), a).toMatch(/^demo\//);
        else {
          const page = /^viewport\/([a-z0-9-]+)\?w=\d+$/.exec(dest)?.[1];
          expect(page && ids.includes(page), `${a} → ${dest}`).toBe(true);
        }
        continue;
      }
      const m = /^([a-z0-9-]+)(?:#([a-z0-9-]+))?(?: \(binding=([a-z]+)\))?$/.exec(dest);
      expect(m, `${old} destination ${dest}`).toBeTruthy();
      const [, page, anchor] = m!;
      expect(ids, `${old} → ${page}`).toContain(page);
      const to = resolveAddress(a);
      expect(to?.[0], `${old} resolves`).toBe(page);
      if (anchor && anchor !== page) expect(to?.[1] ?? anchor, `${old} anchor`).toBe(anchor);
      if (verdict.startsWith("merge-into:")) expect(verdict.slice("merge-into:".length), old).toBe(page);
      localStorage.clear();
    }
  });
});

const renderRecord = (cfg: Record<string, unknown>, profile = "full") => {
  localStorage.setItem(PROFILE_STORAGE_KEY, profile);
  localStorage.setItem(RECORD_CONFIG_KEY, JSON.stringify(cfg));
  if (cfg.binding) localStorage.setItem("sfui-showcase-record-variant", String(cfg.binding));
  return render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><RefRecordPage /></ThemeProvider>);
};

describe("SHOWCASE.record the Record Page's record.5 configurations drive real inputs", { timeout: 30_000 }, () => {
  it("SHOWCASE.record.1 Rights: Denied — the simulated server refuses the read (403) for Frappe and Sayr", async () => {
    const f = frappeRecordSite({ profile: "full", state: "normal", denied: true });
    await expect(f.transport("frappe.desk.form.load.getdoc", { doctype: SR, name: "SR-0001" })).rejects.toBeTruthy();
    const ok = frappeRecordSite({ profile: "full", state: "normal" });
    await expect(ok.transport("frappe.desk.form.load.getdoc", { doctype: SR, name: "SR-0001" })).resolves.toBeTruthy();
    const s = sayrRecordSite({ profile: "full", state: "normal", sla: "at-risk", lifecycle: "In Progress", denied: true });
    await expect(s.transport("frappe.desk.form.load.getdoc", { doctype: REPAIR, name: "RT-0001" })).rejects.toBeTruthy();
  });

  it("SHOWCASE.record.2 DocType not submittable — the server meta says so and the page offers no Submit", async () => {
    const site = frappeRecordSite({ profile: "full", state: "normal", submittable: false });
    const r = (await site.transport("frappe.desk.form.load.getdoctype", { doctype: SR })) as { docs: { name: string; is_submittable?: number }[] };
    expect(r.docs.find((d) => d.name === SR)?.is_submittable).toBe(0);
    renderRecord({ binding: "frappe", rights: "known", submittable: "no", frappeRecord: "SR-0002" });
    const b = await screen.findByTestId("record-binding");
    expect(b.getAttribute("data-submittable")).toBe("no");
    expect(b.getAttribute("data-record-choice")).toBe("SR-0001"); // a non-submittable DocType has no submitted record
    await waitFor(() => expect(within(b).getAllByText("Chiller not cooling on floor 3").length).toBeGreaterThan(0), { timeout: 20_000 });
    expect(within(b).queryAllByRole("button", { name: "Submit" })).toHaveLength(0);
    const cap = document.querySelector('[data-capability="Submit / Cancel / Amend"]');
    expect(cap?.getAttribute("data-available")).toBe("no");
  });

  it("SHOWCASE.record.3 Generic: Lifecycle off → no Lifecycle card, no Actions; on → both (former #record-page-crm parts present)", async () => {
    renderRecord({ binding: "generic", rights: "known", genLifecycle: "off", stage: "negotiation" });
    let w = await screen.findByTestId("ref-record-generic", undefined, { timeout: 10_000 });
    await waitFor(() => expect(within(screen.getByTestId("ref-record-generic")).getAllByText("Annual Corporate Travel Contract").length).toBeGreaterThan(0), { timeout: 10_000 });
    w = screen.getByTestId("ref-record-generic");
    expect(w.getAttribute("data-lifecycle")).toBe("off");
    expect(w.querySelector('[data-rail-card="lifecycle"]')).toBeNull();
    expect(within(w).queryAllByRole("button", { name: /^Actions/ })).toHaveLength(0);
    // the former #record-page-crm parts: split quick action, More menu, info tiles, interactions, rail articles
    expect(within(w).getAllByRole("button", { name: /More/ }).length).toBeGreaterThan(0);
    expect(screen.getByTestId("generic-info-tiles")).toBeTruthy();
    expect(within(w).getAllByText("Call from Abdullah").length).toBeGreaterThan(0);
    expect(within(w).getAllByText("When will my refund reach my card").length).toBeGreaterThan(0);
    cleanup(); localStorage.clear();
    renderRecord({ binding: "generic", rights: "known", genLifecycle: "on", stage: "negotiation" });
    await waitFor(() => expect(screen.getByTestId("ref-record-generic").querySelector('[data-rail-card="lifecycle"]')).toBeTruthy(), { timeout: 10_000 });
    expect(within(screen.getByTestId("ref-record-generic")).getAllByRole("button", { name: /^Actions/ }).length).toBeGreaterThan(0);
  });

  it("SHOWCASE.record.4 Generic: Rights Denied → the access-denied state, nothing of the record, no Save", async () => {
    renderRecord({ binding: "generic", rights: "denied" });
    const d = await screen.findByTestId("record-denied", undefined, { timeout: 10_000 });
    expect(d).toBeTruthy();
    expect(screen.queryAllByText("Annual Corporate Travel Contract")).toHaveLength(0);
    expect(within(screen.getByTestId("ref-record-generic")).queryAllByRole("button", { name: "Save" })).toHaveLength(0);
  });

  it("SHOWCASE.record.5 a former address presets the configuration (#ref-sayr-create → Sayr, Record: New)", async () => {
    expect(aliasOf("ref-sayr-create")).toBe("ref-record-page");
    const cfg = readRecordConfig();
    expect(cfg.binding).toBe("sayr");
    expect(cfg.sayrRecord).toBe("new");
    renderRecord(cfg as unknown as Record<string, unknown>);
    const b = await screen.findByTestId("record-binding");
    expect(b.getAttribute("data-binding")).toBe("sayr");
    expect(b.getAttribute("data-record-choice")).toBe("new");
  });
});

describe("SHOWCASE.scenarios a former list / form page is a scenario of its canonical page", () => {
  it("SHOWCASE.scenarios.1 #p36b-bulk resolves to the List View, stores the scenario, and the picker opens it", async () => {
    expect(resolveAddress("p36b-bulk")).toEqual(["ref-list", "p36b-bulk"]);
    expect(sessionStorage.getItem("sfui-showcase-scenario:ref-list")).toBe("p36b-bulk");
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><Scenarios host="ref-list" items={LIST_SCENARIOS} /></ThemeProvider>);
    const picker = screen.getByTestId("scenario-picker");
    expect(picker.getAttribute("data-scenario-current")).toBe("p36b-bulk");
    expect(document.getElementById("p36b-bulk")).toBeTruthy();
    expect(document.querySelector("#p36b-bulk > div#p36b-bulk-content")).toBeTruthy();
    await act(async () => { (within(picker).getByRole("button", { pressed: true }) as HTMLButtonElement).click(); });
    expect(screen.getByTestId("scenario-picker").getAttribute("data-scenario-current")).toBe("");
    expect(document.getElementById("p36b-bulk")).toBeNull();
  });
});

describe("SHOWCASE.dedup the inventory's showcase groups (docs/record5/dedup-inventory.tsv in rc5-main)", () => {
  it("SHOWCASE.dedup.1 the generic LifecycleRail / LifecycleActions / ActionBar demo is in #record-p35 (not the Frappe Workflow page); its refusal still shows", async () => {
    const { GenericLifecycleSection } = await import("../showcase/src/pages/lifecycle-generic");
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><GenericLifecycleSection /></ThemeProvider>);
    expect(screen.getByText(/ActionBar alone/)).toBeTruthy();
    const src = fs.readFileSync(path.join(ROOT, "showcase/src/pages/p35-core.tsx"), "utf8");
    expect(src).toContain("<GenericLifecycleSection />");
    expect(fs.readFileSync(path.join(ROOT, "showcase/src/pages/frappe/index.tsx"), "utf8")).not.toContain("function GenericLifecycleDemo");
    fireEvent.click(screen.getAllByRole("button", { name: /Mark lost/ })[0]);
    expect(await screen.findByText(/cannot be lost/, undefined, { timeout: 5000 })).toBeTruthy();
  });

  it("SHOWCASE.dedup.2 one sidebar entry: #p36b-social is a part of #frappe-form-sidebar; one permission scenario page holds the saved-document demo", () => {
    expect(PAGES.some((p) => p.id === "p36b-social")).toBe(false);
    // 0.12.0 final (§5): not even that one — no separate legacy sidebar entry; both are parts of #desk-form
    // (tests/showcase-final.test.tsx::SHOWCASE.final.sidebar.2 proves they are still interactive there)
    expect(PAGES.some((p) => p.id === "frappe-form-sidebar")).toBe(false);
    expect(resolveAddress("p36b-social")).toEqual(["desk-form", "p36b-social"]);
    expect(resolveAddress("frappe-form-sidebar")).toEqual(["desk-form", "frappe-form-sidebar"]);
    const frappe = fs.readFileSync(path.join(ROOT, "showcase/src/pages/frappe/index.tsx"), "utf8");
    const perms = frappe.slice(frappe.indexOf("export function FrappePermissionsPage"));
    const forms = frappe.slice(frappe.indexOf("export function FrappeFormsPage"), frappe.indexOf("export function FrappeRecordPage"));
    expect(perms).toContain('id="frappe-permissions-form"');
    expect(perms).toContain("<ScenarioFormDemo />");
    expect(forms).not.toContain("<ScenarioFormDemo />");
    expect(resolveAddress("frappe-permissions-form")).toEqual(["frappe-permissions", "frappe-permissions-form"]);
  });

  it("SHOWCASE.dedup.3 the responsive list's record Back is the DS BackButton (data-header-back) with the e2e hooks kept", async () => {
    window.history.replaceState(null, "", "/?rl=todo/TD-0001#responsive-list");
    const { ResponsiveListPage } = await import("../showcase/src/pages/responsive-list");
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><ResponsiveListPage /></ThemeProvider>);
    const back = await screen.findByTestId("rl-back", undefined, { timeout: 10_000 });
    expect(back.getAttribute("data-can-go-back")).not.toBeNull();
    expect(back.querySelector("button[data-header-back]")?.getAttribute("aria-label")).toBe("Back");
    window.history.replaceState(null, "", "/");
  }, 20_000);
});
