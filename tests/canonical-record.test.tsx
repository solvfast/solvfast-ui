/**
 * RECORD — the canonical Record Page (`#ref-record`, showcase/src/pages/reference/record.tsx). The controls change the
 * simulated backend's inputs (profile → session + DocPerms + Sayr can_act / can_tick; data state → transport; scenario →
 * server data), never page JSX; under the read-only profile no mutation control is drawn; Empty and Error show the DS
 * empty and error states; each feature toggle reaches its component prop; the Recipe prints the props. SIMULATED.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { RECORD_PAGE_METHOD } from "../src/sayr";
import { PROFILE_STORAGE_KEY, PROFILES } from "../playground/src/demo/permission-profiles";
import { RefRecordPage } from "../showcase/src/pages/reference/record";
import { RefSayrPage } from "../showcase/src/pages/reference/sayr";
import { PAGES } from "../showcase/src/routes";
import {
  REPAIR, SR, VARIANT_STORAGE_KEY, emptyRecordActivity, presentFor, frappeRecordSite, sayrRecordSite, seedRecordActivity, withDataState,
} from "../showcase/src/pages/reference/record/sites";
import { ADVANCED, frappeCode, sayrCode } from "../showcase/src/pages/reference/record/recipe";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.clear(); });

const getdoc = (t: (m: string, a: Record<string, unknown>) => Promise<unknown>, doctype: string, name: string) => t("frappe.desk.form.load.getdoc", { doctype, name });
const pending = async (p: Promise<unknown>) => (await Promise.race([p.then(() => "settled", () => "settled"), new Promise((r) => setTimeout(() => r("pending"), 60))])) === "pending";

function renderPage(opts: { profile?: string; variant?: "frappe" | "sayr"; lang?: "en" | "ar" } = {}) {
  if (opts.profile) localStorage.setItem(PROFILE_STORAGE_KEY, opts.profile);
  if (opts.variant) localStorage.setItem(VARIANT_STORAGE_KEY, opts.variant);
  return render(<ThemeProvider defaultTheme="light" defaultLanguage={opts.lang ?? "en"} storageKeys={null}><RefRecordPage /></ThemeProvider>);
}
const pick = (testId: string, value: string) => fireEvent.click(within(screen.getByTestId(testId)).getByText((_, el) => el?.getAttribute("data-value") === value && el.tagName === "BUTTON"));
const pickState = (name: string) => fireEvent.click(within(screen.getByTestId("canonical-data-state")).getByRole("radio", { name }));

describe("RECORD.backend the controls change the simulated backend's inputs", () => {
  it("RECORD.backend.1 Frappe: the profile is the server session and its DocPerms; the workflow is server data", async () => {
    for (const id of ["full", "read-only", "zero-transitions"] as const) {
      const site = frappeRecordSite({ profile: id, state: "normal" });
      expect(site.transport.store.session?.user).toBe(PROFILES[id].user);
      const r = (await getdoc(site.transport, SR, "SR-0001")) as { docinfo: { permissions: Record<string, number> } };
      expect(!!r.docinfo.permissions.write, id).toBe(id !== "read-only");
    }
    expect(Object.keys(frappeRecordSite({ profile: "full", state: "normal", workflow: true }).transport.store.workflows)).toContain(SR);
    expect(Object.keys(frappeRecordSite({ profile: "full", state: "normal" }).transport.store.workflows)).not.toContain(SR);
  });

  it("RECORD.backend.2 Frappe data state: loading = the server does not answer, error = 500 / 403 on the document read, empty = no related records", async () => {
    expect(await pending(getdoc(frappeRecordSite({ profile: "full", state: "loading" }).transport, SR, "SR-0001"))).toBe(true);
    await expect(getdoc(frappeRecordSite({ profile: "full", state: "error" }).transport, SR, "SR-0001")).rejects.toMatchObject({ status: 500 });
    await expect(getdoc(frappeRecordSite({ profile: "full", state: "error", errorKind: 403 }).transport, SR, "SR-0001")).rejects.toMatchObject({ status: 403 });
    const empty = frappeRecordSite({ profile: "full", state: "empty" });
    const r = (await getdoc(empty.transport, SR, "SR-0001")) as { docs: Record<string, unknown>[]; docinfo: Record<string, unknown[]> };
    expect(r.docs[0].name).toBe("SR-0001");
    expect(r.docs[0]._assign).toBeFalsy();
    for (const k of ["attachments", "communications", "comments", "versions", "assignments"]) expect(r.docinfo[k] ?? [], k).toHaveLength(0);
    const normal = (await getdoc(frappeRecordSite({ profile: "full", state: "normal" }).transport, SR, "SR-0001")) as { docinfo: Record<string, unknown[]> };
    expect(normal.docinfo.attachments.length).toBeGreaterThan(0);
  });

  it("RECORD.backend.3 seeding goes through the server as the profile's user: a refused request is skipped, the rest land", async () => {
    const site = frappeRecordSite({ profile: "read-only", state: "normal" });
    await seedRecordActivity(site, "SR-0001");
    const r = (await getdoc(site.transport, SR, "SR-0001")) as { docinfo: { comments: { content: string }[]; versions: unknown[] } };
    expect(r.docinfo.comments.some((c) => c.content.includes("Parts ordered"))).toBe(true);
    expect(r.docinfo.versions).toHaveLength(0); // the read-only user's save was refused by the server
    const full = frappeRecordSite({ profile: "full", state: "normal" });
    await seedRecordActivity(full, "SR-0001");
    expect(((await getdoc(full.transport, SR, "SR-0001")) as { docinfo: { versions: unknown[] } }).docinfo.versions.length).toBeGreaterThan(0);
  });

  it("RECORD.backend.4 Sayr: lifecycle state, SLA clock and the profile's can_act reach the fake engine", async () => {
    const call = (s: ReturnType<typeof sayrRecordSite>) => s.transport(RECORD_PAGE_METHOD, { doctype: REPAIR, name: "RT-0001" }) as Promise<{ message: { lifecycle: { status: string; actions: unknown[] }; sla: { deployed: boolean; clock?: { resolution: { breached: boolean; met_on: string | null } } } } }>;
    const triage = await call(sayrRecordSite({ profile: "full", state: "normal", sla: "breached", lifecycle: "Triage" }));
    expect(triage.message.lifecycle.status).toBe("triage");
    expect(triage.message.lifecycle.actions.length).toBeGreaterThan(0);
    expect(triage.message.sla.clock?.resolution.breached).toBe(true);
    const met = await call(sayrRecordSite({ profile: "full", state: "normal", sla: "fulfilled", lifecycle: "In Progress" }));
    expect(met.message.sla.clock?.resolution.met_on).toBeTruthy();
    const zero = await call(sayrRecordSite({ profile: "zero-transitions", state: "normal", sla: "running", lifecycle: "In Progress" }));
    expect(zero.message.lifecycle.actions).toEqual([]);
    const ro = sayrRecordSite({ profile: "read-only", state: "normal", sla: "running", lifecycle: "In Progress" });
    expect(ro.transport.store.session?.user).toBe(PROFILES["read-only"].user);
  });

  it("RECORD.backend.5 Sayr data state: loading never answers, error fails getdoc and record_page, empty clears the related records", async () => {
    const base = { profile: "full" as const, sla: "running" as const, lifecycle: "In Progress" as const };
    expect(await pending(sayrRecordSite({ ...base, state: "loading" }).transport(RECORD_PAGE_METHOD, { doctype: REPAIR, name: "RT-0001" }))).toBe(true);
    const err = sayrRecordSite({ ...base, state: "error", errorKind: 403 });
    await expect(err.transport(RECORD_PAGE_METHOD, { doctype: REPAIR, name: "RT-0001" })).rejects.toMatchObject({ status: 403 });
    await expect(getdoc(err.transport, REPAIR, "RT-0001")).rejects.toMatchObject({ status: 403 });
    expect(err.transport.store).toBeTruthy();
    const empty = sayrRecordSite({ ...base, state: "empty" });
    const r = (await empty.transport(RECORD_PAGE_METHOD, { doctype: REPAIR, name: "RT-0001" })) as { message: { tasks: unknown[] } };
    expect(r.message.tasks).toEqual([]);
    // the wrapper is a no-op for normal / empty
    const normal = sayrRecordSite({ ...base, state: "normal" });
    expect(withDataState(normal.transport, "normal")).toBe(normal.transport);
    expect(emptyRecordActivity(normal.transport.store, REPAIR, "RT-0001").docs.get("ToDo")?.size ?? 0).toBe(0);
  });
});

describe("RECORD.page the canonical page (jsdom)", () => {
  it("RECORD.page.1 routed as Record Page in Build an Application; the Frappe variant keeps its ids and the canonical controls", async () => {
    const route = PAGES.find((p) => p.id === "ref-record");
    expect(route?.group.id).toBe("build");
    renderPage();
    expect(document.querySelector('[data-canonical-controls="ref-record"]')).toBeTruthy();
    expect(document.querySelector("[data-perm-profiles]")).toBeTruthy();
    expect(document.getElementById("ref-record-page")).toBeTruthy();
    expect(document.querySelector('[data-perm-profile="full"]')).toBeTruthy();
    const rec = await screen.findByTestId("ref-record", undefined, { timeout: 10_000 });
    expect(rec.getAttribute("data-record-variant")).toBe("frappe");
    await screen.findByTestId("ref-sidebar", undefined, { timeout: 10_000 });
    await waitFor(() => expect(screen.getByTestId("ref-activity").textContent).toContain("Parts ordered"), { timeout: 10_000 });
    expect(screen.getByTestId("record-honest-note").textContent).toContain("FrappeRecordPage"); // 0.12.0: the RP F-1 gap ("not yet unified") is closed by FrappeRecordPage; the note says so
    for (const id of ["ref-record-recipe", "ref-record-advanced", "ref-record-supplied"]) expect(document.getElementById(id), id).toBeTruthy();
    expect(document.querySelectorAll('[id$="-content"]')).toHaveLength(0);
  }, 20_000);

  it("RECORD.page.2 read-only profile: no Save / Submit / tag / attach / share / comment Edit-Delete control (the server's docinfo decides)", async () => {
    renderPage({ profile: "read-only" });
    await waitFor(() => expect(screen.getByTestId("ref-activity").textContent).toContain("Parts ordered"), { timeout: 10_000 });
    const rec = screen.getByTestId("ref-record");
    for (const name of ["Save", "Submit", "Add a tag", "Attach a file", "Share this document", "Edit", "Delete"]) {
      expect(within(rec).queryAllByRole("button", { name }), name).toHaveLength(0);
    }
    expect(document.querySelector('[data-perm-profile="read-only"]')?.getAttribute("data-perm-absent")).toContain("Save");
  }, 20_000);

  it("RECORD.page.3 full profile: the mutation controls are there (negative control for .2)", async () => {
    renderPage({ profile: "full" });
    await waitFor(() => expect(screen.getByTestId("ref-activity").textContent).toContain("Parts ordered"), { timeout: 10_000 });
    const rec = screen.getByTestId("ref-record");
    expect(within(rec).getAllByRole("button", { name: "Submit" }).length).toBeGreaterThan(0);
    expect(within(rec).getAllByRole("button", { name: "Add a tag" }).length).toBeGreaterThan(0);
  }, 20_000);

  it("RECORD.page.4 Error renders the DS error state (FrappeErrorState); 403 says not permitted; Empty renders the timeline's empty state", async () => {
    renderPage();
    await screen.findByTestId("ref-record", undefined, { timeout: 10_000 });
    pickState("Error");
    await waitFor(() => expect(document.querySelector('#ref-record-page [role="alert"][data-kind]')).toBeTruthy(), { timeout: 10_000 });
    expect(screen.queryByTestId("ref-activity")).toBeNull();
    pick("record-error-kind", "403");
    await waitFor(() => expect(document.querySelector('#ref-record-page [role="alert"][data-kind]')?.textContent).toMatch(/permission/i), { timeout: 10_000 });
    pickState("Empty");
    // the record exists (its own "created / edited" lines stay); with nothing attached, the Comments filter is the DS empty state
    const act2 = await screen.findByTestId("ref-activity", undefined, { timeout: 10_000 });
    expect(act2.textContent).not.toContain("Parts ordered");
    fireEvent.click(within(act2).getByRole("button", { name: "Comments" }));
    await waitFor(() => expect(screen.getByTestId("ref-activity").textContent).toContain("No activity yet"));
    expect(screen.getByTestId("ref-sidebar").textContent).not.toContain("quote-SR-0001.pdf");
    pickState("Loading");
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(document.querySelector('#ref-record-page [role="alert"][data-kind]')).toBeNull();
    expect(screen.queryByTestId("ref-activity")).toBeNull();
  }, 30_000);

  it("RECORD.page.5 Frappe toggles reach FrappeFormSidebar sections, FrappeTimeline showFilters, FrappeForm connections and sectionEdit / editScope", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByTestId("ref-activity").textContent).toContain("Parts ordered"), { timeout: 10_000 });
    const side = () => screen.getByTestId("ref-sidebar");
    expect(within(side()).getAllByRole("button", { name: "Add a tag" }).length).toBeGreaterThan(0);
    pick("record-sidebar-sections", "tags");
    await waitFor(() => expect(within(side()).queryAllByRole("button", { name: "Add a tag" })).toHaveLength(0));
    const filterCount = () => screen.getByTestId("ref-activity").querySelectorAll('[role="group"] button[aria-pressed]').length;
    expect(filterCount()).toBe(3);
    pick("record-timeline-filters", "off");
    await waitFor(() => expect(filterCount()).toBe(0));
    const rec = screen.getByTestId("ref-record");
    expect(within(rec).queryByRole("tab", { name: /Connections/ })).toBeNull();
    pick("record-connections", "on");
    await waitFor(() => expect(within(screen.getByTestId("ref-record")).getByRole("tab", { name: /Connections/ })).toBeTruthy(), { timeout: 10_000 });
    pick("record-edit-mode", "section");
    await waitFor(() => expect(screen.getByTestId("ref-record").querySelector("[data-section-edit]")).toBeTruthy(), { timeout: 10_000 });
    pick("record-edit-mode", "record");
    await waitFor(() => expect(screen.getByTestId("ref-record").querySelector("[data-record-edit]")).toBeTruthy(), { timeout: 10_000 });
    // the Recipe follows: sectionEdit editScope="record", connections canRead, sections without "tags", no showFilters
    const code = document.querySelector("#ref-record-supplied pre")!.textContent!;
    expect(code).toContain('sectionEdit editScope="record"');
    expect(code).toContain("canRead");
    expect(code).toContain('sections={["assign","attachments","share","stats","meta","comments"]}');
    expect(code).not.toContain("showFilters");
  }, 30_000);

  it("RECORD.page.6 Sayr variant: SayrRecordPage over the fake engine; each toggle reaches its prop", async () => {
    renderPage({ variant: "sayr" });
    const wrap = await screen.findByTestId("ref-record-sayr", undefined, { timeout: 10_000 });
    await waitFor(() => expect(wrap.querySelector('[data-rail-card="lifecycle"]')).toBeTruthy(), { timeout: 10_000 });
    await waitFor(() => expect(wrap.querySelector('[data-rail-card="tags"]')).toBeTruthy(), { timeout: 10_000 });
    expect(wrap.querySelector("[data-page-tabs]")).toBeNull();
    pick("record-page-tabs", "on");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector("[data-page-tabs]")).toBeTruthy());
    pick("record-extra-cards", "on");
    await screen.findByTestId("sayr-extra-card", undefined, { timeout: 10_000 });
    pick("record-header-slots", "on");
    await screen.findByTestId("sayr-header-line", undefined, { timeout: 10_000 });
    expect(screen.getByTestId("sayr-header-action")).toBeTruthy();
    pick("record-surface", "glass");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[data-sayr-record-page][data-surface="glass"]')).toBeTruthy());
    // oneForm: the demo type has two tabs (server meta) → the record tab bar; oneForm folds them into one form
    expect(within(screen.getByTestId("ref-record-sayr")).getAllByRole("tab", { name: "Ticket" }).length).toBeGreaterThan(0);
    pick("record-one-form", "on");
    await waitFor(() => expect(within(screen.getByTestId("ref-record-sayr")).queryAllByRole("tab", { name: "Ticket" })).toHaveLength(0));
    pick("record-rail-extras", "off");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="tags"]')).toBeNull());
    pick("record-edit-mode", "section");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector("[data-section-edit]")).toBeTruthy(), { timeout: 10_000 });
    const code = document.querySelector("#ref-record-supplied pre")!.textContent!;
    for (const prop of ["pageTabs=", "extraCards=", "headerLine=", "headerActions=", 'surface="glass"', "viewFirst", "railExtras omitted"]) expect(code, prop).toContain(prop);
  }, 30_000);

  it("RECORD.page.7 Sayr scenarios: the status picks the playbook, zero-transitions has no lifecycle action", async () => {
    renderPage({ variant: "sayr" });
    const wrap = await screen.findByTestId("ref-record-sayr", undefined, { timeout: 10_000 });
    await waitFor(() => expect(wrap.querySelector('[data-rail-card="lifecycle"]')?.textContent).toContain("Resolve"), { timeout: 10_000 });
    pick("record-lifecycle", "Triage");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="playbook"]')?.textContent).toMatch(/0 of 3/), { timeout: 10_000 });
    fireEvent.click(document.querySelector('[data-perm-profile-id="zero-transitions"]')!);
    await waitFor(() => expect(document.querySelector('[data-perm-profile="zero-transitions"]')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="lifecycle"]')).toBeTruthy(), { timeout: 10_000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="lifecycle"]')?.textContent).not.toContain("Start work");
  }, 30_000);

  it("RECORD.page.9 Sayr × read-only profile: no lifecycle action, no mutation control, playbook not tickable", async () => {
    renderPage({ variant: "sayr", profile: "read-only" });
    const wrap = await screen.findByTestId("ref-record-sayr", undefined, { timeout: 10_000 });
    await waitFor(() => expect(wrap.querySelector('[data-rail-card="lifecycle"]')?.textContent).toContain("In Progress"), { timeout: 10_000 });
    await waitFor(() => expect(wrap.querySelector('[data-rail-card="playbook"] [role="checkbox"]')).toBeTruthy(), { timeout: 10_000 });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(wrap.querySelector('[data-rail-card="lifecycle"]')?.textContent).not.toContain("Resolve");
    for (const name of ["Save", "Submit", "Delete", "Add a tag", "Attach a file", "Share this document", "Edit"]) expect(within(wrap).queryAllByRole("button", { name }), name).toHaveLength(0);
    for (const cb of wrap.querySelectorAll('[data-rail-card="playbook"] [role="checkbox"]')) expect(cb.hasAttribute("disabled") || cb.getAttribute("aria-disabled") === "true" || cb.getAttribute("data-disabled") !== null).toBe(true);
  }, 20_000);

  it("RECORD.page.10 Sayr data states: Error → the DS error state, Empty → the Tasks card's empty state, Loading → neither", async () => {
    renderPage({ variant: "sayr" });
    await screen.findByTestId("ref-record-sayr", undefined, { timeout: 10_000 });
    pickState("Error");
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[role="alert"]')).toBeTruthy(), { timeout: 10_000 });
    pickState("Empty");
    expect(screen.getByTestId("record-empty-note")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="tasks"]')?.textContent).toContain("No tasks"), { timeout: 10_000 });
    pickState("Loading");
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(screen.getByTestId("ref-record-sayr").querySelector('[role="alert"]')).toBeNull();
    expect(screen.getByTestId("ref-record-sayr").querySelector('[data-rail-card="tasks"]')?.textContent ?? "").not.toContain("No tasks");
  }, 30_000);

  it("RECORD.page.8 Arabic: the page and its controls render translated", async () => {
    renderPage({ lang: "ar" });
    await screen.findByTestId("ref-record", undefined, { timeout: 10_000 });
    expect(screen.getByTestId("record-variant").textContent).toContain("سجل فرابيه");
    expect(screen.getByTestId("record-honest-note").textContent).toContain("صفحة مركّبة"); // 0.12.0: the note now names FrappeRecordPage (RP F-1 closed)
  }, 20_000);
});

describe("RECORD.perm present names of this surface (PermissionScope present); absent never narrowed", () => {
  it("RECORD.perm.1 Frappe drops list / settings / traceback names and draft-only names off a draft; Sayr names the engine's action", () => {
    const d = { record: "SR-0001" as const, workflow: false, lifecycle: "In Progress" as const };
    expect(presentFor("frappe", "full", d)).toEqual(expect.arrayContaining(["Submit", "Delete", "Add a tag"]));
    for (const n of ["Export", "Import", "تصدير"]) expect(presentFor("frappe", "full", d)).not.toContain(n);
    expect(presentFor("frappe", "admin", d)).toContain("Customize");
    expect(presentFor("frappe", "admin", d)).not.toContain("User Permissions");
    expect(presentFor("frappe", "developer", d)).not.toContain("Show traceback");
    expect(presentFor("frappe", "full", { ...d, record: "SR-0002" })).not.toContain("Submit");
    expect(presentFor("frappe", "full", { ...d, workflow: true })).not.toContain("Submit");
    expect(presentFor("sayr", "full", d)).toEqual(["Resolve", "حل"]);
    expect(presentFor("sayr", "restricted-actions", d)).toEqual(["Ask the customer", "سؤال العميل"]);
    expect(presentFor("sayr", "zero-transitions", d)).toEqual([]);
    expect(presentFor("sayr", "full", { ...d, lifecycle: "Triage" })).toEqual([]);
  });

  it("RECORD.perm.2 the page's wrapper carries the surface's present list and the profile's full absent list", async () => {
    renderPage({ profile: "read-only" });
    await screen.findByTestId("ref-record", undefined, { timeout: 10_000 });
    const w = document.querySelector('[data-perm-profile="read-only"]')!;
    expect(w.getAttribute("data-perm-absent")).toBe(PROFILES["read-only"].absent.join("|"));
    cleanup(); localStorage.clear();
    renderPage({ profile: "full" });
    await screen.findByTestId("ref-record", undefined, { timeout: 10_000 });
    const f = document.querySelector('[data-perm-profile="full"]')!;
    expect(f.getAttribute("data-perm-present")).not.toContain("Export");
    expect(f.getAttribute("data-perm-present")).toContain("Submit");
  }, 20_000);
});

describe("RECORD.recipe recipe and advanced examples", () => {
  it("RECORD.recipe.1 the printed props follow the options", () => {
    const f = frappeCode({ record: "SR-0002", editMode: "section", sections: ["assign"], timelineFilters: true, connections: "hide-empty" }, true);
    expect(f).toContain('name="SR-0002"');
    expect(f).toContain("sectionEdit");
    expect(f).not.toContain('editScope="record"');
    expect(f).toContain("hideWhenEmpty: true");
    expect(f).toContain('sections={["assign"]}');
    expect(f).toContain("showFilters");
    expect(f).toContain("Frappe Workflow");
    const s = sayrCode({ editMode: "always", railExtras: true, pageTabs: false, extraCards: false, headerSlots: false, oneForm: true, surface: "plain" });
    expect(s).toContain("railExtras={{");
    expect(s).toContain("oneForm");
    expect(s).not.toContain("viewFirst");
  });

  it("RECORD.recipe.2 every advanced link the brief lists (plus the RP rows' other sections) resolves to a route", () => {
    const ids = ADVANCED.map((a) => a.id);
    for (const id of ["ref-sayr", "ref-sayr-create", "frappe-record", "frappe-record-actions", "frappe-form-sidebar", "p36b-social", "frappe-assign", "frappe-assign-user-group", "frappe-workflow", "record-page-crm", "type-config", "record-p35", "record-extras", "release-010", "ref-permissions", "print-p36e", "responsive-headers", "ref-coverage"]) {
      expect(ids, id).toContain(id);
      expect(PAGES.some((p) => p.id === id), `route ${id}`).toBe(true);
    }
  });
});

describe("RECORD.sayr #ref-sayr keeps working (the composition moved to a shared module)", () => {
  it("RECORD.sayr.1 #ref-sayr renders ref-sayr-record with the SayrRecordPage and ref-sayr-parts", async () => {
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><RefSayrPage /></ThemeProvider>);
    const rec = await screen.findByTestId("ref-sayr-record");
    await waitFor(() => expect(rec.querySelector('[data-rail-card="lifecycle"]')).toBeTruthy(), { timeout: 10_000 });
    await waitFor(() => expect(rec.querySelector('[data-rail-card="tags"]')).toBeTruthy(), { timeout: 10_000 });
    expect(rec.querySelector("[data-sla-at-risk]")).toBeTruthy();
    expect(document.getElementById("ref-sayr-record")).toBeTruthy();
    expect(document.getElementById("ref-sayr-parts")).toBeTruthy();
  }, 20_000);
});
