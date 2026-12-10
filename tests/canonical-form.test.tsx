/**
 * FORM — the canonical Form View page (`#ref-form`, showcase/src/pages/reference/form.tsx). The controls change the
 * SIMULATED backend's inputs (profile → server session and DocPerm rows; data state → latency / failing getdoc /
 * emptied table; save answer → failing savedocs; record state → the stored documents) or a real FrappeForm prop, and
 * the page renders the real DS states. SIMULATED backend: nothing here is evidence of a real Frappe site.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { PROFILES, storeProfile, type ProfileId } from "../playground/src/demo/permission-profiles";
import { SR } from "../playground/src/demo/reference-site";
import { RefFormPage } from "../showcase/src/pages/reference/form";
import { createFormSite, FORM_SR, MORE_TYPE_FIELDS, type FormSiteOptions } from "../showcase/src/pages/reference/form/site";
import { configCode } from "../showcase/src/pages/reference/form/recipe";
import { FORM_SCENARIOS } from "../showcase/src/pages/reference/scenarios";
import { resolveAddress } from "../showcase/src/App";
import { FORM_ADVANCED } from "../showcase/src/pages/reference/form/advanced";
import { LOADING_LATENCY } from "../showcase/src/demos/canonical";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
// storeProfile also keeps a module-level copy: reset it explicitly, not only localStorage
beforeEach(() => { storeProfile("full"); });
afterEach(() => { cleanup(); localStorage.clear(); storeProfile("full"); document.documentElement.dir = ""; });

const opts = (o: Partial<FormSiteOptions> = {}): FormSiteOptions => ({ profile: PROFILES.full, state: "normal", errorStatus: 403, saveConflict: false, record: "draft", ...o });
const getdoc = (site: ReturnType<typeof createFormSite>, name: string) => site.transport("frappe.desk.form.load.getdoc", { doctype: SR, name });

function mount(profile: ProfileId = "full") {
  storeProfile(profile);
  return render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><RefFormPage /></ThemeProvider>);
}
const form = () => screen.getByTestId("ref-form");
const waitForDoc = () => within(form()).findAllByText("Chiller not cooling on floor 3", {}, { timeout: 10_000 });
const byName = (name: RegExp | string) => within(form()).queryAllByRole("button", { name: typeof name === "string" ? new RegExp(`^${name}`) : name });
const openTab = (name: string) => { const t = within(form()).getByRole("tab", { name }); fireEvent.mouseDown(t, { button: 0 }); fireEvent.click(t); };
const radio = (group: string, name: RegExp) => within(screen.getByTestId(group)).getByRole("radio", { name });

describe("FORM.site the controls change the simulated backend's inputs", () => {
  it("FORM.site.1 profile → server session and DocPerm rows; FORM_SR = PLAYGROUND_SR + the More types tab", () => {
    const ro = createFormSite(opts({ profile: PROFILES["read-only"] }));
    expect(ro.transport.store.session?.user).toBe("lina@example.com");
    expect(ro.transport.store.session?.roles).toContain("Support Viewer");
    expect(ro.transport.store.session?.roles).not.toContain("System Manager");
    const full = createFormSite(opts());
    expect(full.transport.store.session?.user).toBe("sara@example.com");
    const types = new Set(MORE_TYPE_FIELDS.map((f) => f.fieldtype));
    for (const t of ["Password", "Read Only", "Text", "HTML Editor", "Long Int", "Button", "Image", "Fold", "Page Break"]) expect(types.has(t), t).toBe(true);
    expect(FORM_SR.fields!.slice(-MORE_TYPE_FIELDS.length)).toEqual(MORE_TYPE_FIELDS);
    expect(FORM_SR.fields!.find((f) => f.fieldname === "estimated_cost")?.permlevel).toBe(1);
  });

  it("FORM.site.2 data state: loading = one-hour latency, error = getdoc fails 403 / 500, empty = no Service Request rows", async () => {
    // loading: the transport never answers while the reader looks
    const slow = createFormSite(opts({ state: "loading" }));
    let settled = false;
    void getdoc(slow, "SR-0001").then(() => { settled = true; }, () => { settled = true; });
    await new Promise((r) => setTimeout(r, 50));
    expect(settled).toBe(false);
    expect(LOADING_LATENCY).toBe(3_600_000);
    for (const status of [403, 500] as const) {
      const err = createFormSite(opts({ state: "error", errorStatus: status }));
      await expect(getdoc(err, "SR-0001")).rejects.toMatchObject({ status });
    }
    const empty = createFormSite(opts({ state: "empty" }));
    expect(empty.transport.store.docs.get(SR)?.size).toBe(0);
    expect((await getdoc(empty, "SR-0001")).docs ?? []).toHaveLength(0);
    const normal = createFormSite(opts());
    expect(((await getdoc(normal, "SR-0001")).docs![0] as { meter_reading: number }).meter_reading).toBeGreaterThan(2 ** 32);
  });

  it("FORM.site.5 a normal save of a seeded record is accepted by the simulator (no Data length overflow from the seeded values)", async () => {
    const site = createFormSite(opts());
    const doc = (await getdoc(site, "SR-0001")).docs![0];
    const r = await site.transport("frappe.desk.form.save.savedocs", { doc: JSON.stringify({ ...(doc as Record<string, unknown>), subject: "Saved" }), action: "Save" });
    expect((r.docs![0] as { subject: string }).subject).toBe("Saved");
  });

  it("FORM.site.6 under a profile the Customer link target (Contact) is searchable; creating stays the stock 'All' (if_owner) row", async () => {
    for (const [id, create] of [["full", true], ["read-only", true]] as const) {
      const site = createFormSite(opts({ profile: PROFILES[id] }));
      const r = await site.transport("frappe.desk.search.search_link", { doctype: "Contact", txt: "Mona" });
      expect(JSON.stringify(r), id).toContain("Mona Haddad");
      const users = await site.transport("frappe.desk.search.search_link", { doctype: "User", txt: "o" });
      expect(JSON.stringify(users), id).toContain("omar@example.com");
      expect(site.transport.permissions?.hasPermission("Contact", "create"), id).toBe(create);
    }
  });

  it("FORM.site.3 save answer 417 → savedocs fails with TimestampMismatchError; the data-state handlers stay merged", async () => {
    const site = createFormSite(opts({ saveConflict: true }));
    const doc = (await getdoc(site, "SR-0001")).docs![0];
    await expect(site.transport("frappe.desk.form.save.savedocs", { doc: JSON.stringify(doc), action: "Save" })).rejects.toMatchObject({ status: 417 });
    const both = createFormSite(opts({ saveConflict: true, state: "error" }));
    await expect(getdoc(both, "SR-0001")).rejects.toMatchObject({ status: 403 });
  });

  it("FORM.site.4 record state Amended stores SR-0003-1 (amended_from SR-0003) only when picked, so Cancelled keeps Amend", async () => {
    const amended = createFormSite(opts({ record: "amended" }));
    const d = (await getdoc(amended, "SR-0003-1")).docs![0] as { amended_from: string; docstatus: number };
    expect(d.amended_from).toBe("SR-0003");
    expect(d.docstatus).toBe(0);
    const cancelled = createFormSite(opts({ record: "cancelled" }));
    expect(cancelled.transport.store.docs.get(SR)?.has("SR-0003-1")).toBe(false);
  });
});

describe("FORM.page the canonical page", { timeout: 30_000 }, () => {
  it("FORM.page.1 keeps the baseline DOM contract: ref-form-complete, ref-form, link-search-open, simulated-backend, one SR-0004 radio; one profile switch with a PermissionScope", async () => {
    const { container } = mount();
    await waitForDoc();
    expect(container.querySelector("#ref-form-complete")).not.toBeNull();
    expect(screen.getByTestId("simulated-backend")).toBeTruthy();
    expect(screen.getByTestId("link-search-open")).toBeTruthy();
    expect(screen.getAllByRole("radio", { name: /SR-0004/ })).toHaveLength(1);
    expect(container.querySelectorAll("[data-perm-profiles]")).toHaveLength(1);
    expect(container.querySelector('[data-perm-profile="full"]')?.contains(form())).toBe(true);
    expect(container.querySelectorAll('[id$="-content"]')).toHaveLength(0);
    expect(byName("Submit").length).toBeGreaterThan(0);
  });

  it("FORM.page.2 read-only profile: no Save / Submit / Add row in the form, fields read-only; the wrapper declares the profile", async () => {
    const { container } = mount("read-only");
    await waitForDoc();
    await waitFor(() => expect(container.querySelector('[data-perm-profile="read-only"]')).not.toBeNull());
    expect(byName("Save")).toHaveLength(0);
    expect(byName("Submit")).toHaveLength(0);
    expect(within(form()).queryByRole("textbox", { name: /^Subject/ })).toBeNull();
  });

  it("FORM.page.3 Empty → the DS not-found state; Error → FrappeErrorState 403, then 500 by the error answer", async () => {
    mount();
    await waitForDoc();
    fireEvent.click(radio("canonical-data-state", /^Empty$/));
    await waitFor(() => expect(form().querySelector('[role="alert"][data-kind="not_found"]')).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(radio("canonical-data-state", /^Error$/));
    await waitFor(() => expect(form().querySelector('[role="alert"][data-kind="permission"]')).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(radio("ref-form-error-status", /500/));
    await waitFor(() => expect(form().querySelector('[role="alert"][data-kind="server"]')).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(radio("canonical-data-state", /^Loading$/));
    await waitFor(() => expect(form().querySelector('[aria-busy="true"]')).not.toBeNull());
  });

  it("FORM.page.4 viewOnly reaches FrappeForm: Subject is no longer a textbox and Save is gone; the config code shows the prop", async () => {
    mount();
    await waitForDoc();
    await within(form()).findByRole("textbox", { name: /^Subject/ });
    fireEvent.click(document.querySelector('[data-prop-toggle="viewOnly"]')!);
    await waitFor(() => expect(within(form()).queryByRole("textbox", { name: /^Subject/ })).toBeNull());
    expect(byName("Save")).toHaveLength(0);
    expect(document.body.textContent).toContain("fieldTypeParity liveCollapsible viewOnly");
  });

  it("FORM.page.5 Editing By section / Whole record → sectionEdit + editScope (per-section Edit, one record Edit)", async () => {
    mount();
    await waitForDoc();
    fireEvent.click(radio("ref-form-editing", /By section/));
    await waitFor(() => expect(form().querySelector("[data-section-edit]")).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(radio("ref-form-editing", /Whole record/));
    await waitFor(() => expect(form().querySelector("[data-record-edit]")).not.toBeNull(), { timeout: 10_000 });
    expect(form().querySelector("[data-section-edit]")).toBeNull();
  });

  it("FORM.page.6 the opt-in toggles reach the component (each prop in the configuration code); fieldControls off → no registry", async () => {
    mount();
    await waitForDoc();
    // gridBulkEdit → the Parts table's CSV Download; fieldTypeParity → Password Show / Hide
    openTab("Pricing");
    await waitFor(() => expect(form().querySelector("[data-grid-download]")).not.toBeNull(), { timeout: 10_000 });
    openTab("More types");
    await waitFor(() => expect(form().querySelector('[data-field-extras="Password"]')).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(document.querySelector('[data-prop-toggle="fieldTypeParity"]')!);
    await waitFor(() => expect(form().querySelector('[data-field-extras="Password"]')).toBeNull());
    fireEvent.click(document.querySelector('[data-prop-toggle="fieldTypeParity"]')!);
    openTab("Pricing");
    fireEvent.click(document.querySelector('[data-prop-toggle="gridBulkEdit"]')!);
    await waitFor(() => expect(form().querySelector("[data-grid-download]")).toBeNull());
    fireEvent.click(document.querySelector('[data-prop-toggle="gridBulkEdit"]')!);
    for (const prop of ["gridBulkEdit", "gridParity", "fieldTypeParity", "liveCollapsible"]) {
      const t = document.querySelector(`[data-prop-toggle="${prop}"]`)!;
      expect(t.getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(t);
      expect(t.getAttribute("aria-pressed")).toBe("false");
    }
    fireEvent.click(document.querySelector('[data-prop-toggle="fieldControls"]')!);
    expect(document.body.textContent).toContain("no fieldControls: Code / JSON / Markdown are monospace textareas");
    const code = configCode({ viewOnly: false, editing: "record", gridBulkEdit: true, gridParity: false, fieldTypeParity: true, liveCollapsible: false, fieldControls: true });
    expect(code).toContain('sectionEdit editScope="record"');
    expect(code).toContain("gridBulkEdit fieldTypeParity");
    expect(code).toContain("FrappeFormServices value={{ fieldControls");
  });

  it("FORM.page.7 More types tab: Password, Long Int, Read Only (fetched), Image; the Button field runs the form event", async () => {
    mount();
    await waitForDoc();
    const tab = within(form()).getByRole("tab", { name: "More types" });
    fireEvent.mouseDown(tab, { button: 0 });
    fireEvent.click(tab);
    await within(form()).findByText("Gate access code");
    expect(form().querySelector('input[type="password"]')).not.toBeNull();
    expect(within(form()).getByText("Najd Facilities")).toBeTruthy();
    expect(form().querySelector('img[alt="Site diagram"]')).not.toBeNull();
    fireEvent.click(within(form()).getByRole("button", { name: "Run diagnostics" }));
    await screen.findByText(/Button run_diagnostics → events.run_diagnostics\(frm\) on SR-0001/);
  });

  it("FORM.page.8 the 417 save answer keeps the edits and reports the conflict (onSaveError)", async () => {
    mount();
    await waitForDoc();
    fireEvent.click(radio("ref-form-save-answer", /417/));
    await waitForDoc();
    const subject = await within(form()).findByRole("textbox", { name: /^Subject/ });
    fireEvent.change(subject, { target: { value: "Chiller not cooling — edited" } });
    fireEvent.blur(subject);
    await act(() => new Promise((r) => setTimeout(r, 400)));
    fireEvent.click(byName("Save")[0]);
    await screen.findByText(/onSaveError: Save →/, {}, { timeout: 10_000 });
    expect((within(form()).getByRole("textbox", { name: /^Subject/ }) as HTMLInputElement).value).toBe("Chiller not cooling — edited");
  });

  it("FORM.page.9 another user's change reaches a clean form through realtime; Back to the list asks only when dirty", async () => {
    mount();
    await waitForDoc();
    fireEvent.click(screen.getByTestId("ref-form-leave"));
    await screen.findByText(/Back to the list → left \(no unsaved changes\)/);
    fireEvent.click(screen.getByTestId("ref-form-other-save"));
    await screen.findByText(/realtime doc_update → SR-0001/);
    await within(form()).findAllByText("On-hold reason", {}, { timeout: 10_000 });
    const subject = await within(form()).findByRole("textbox", { name: /^Subject/ });
    fireEvent.change(subject, { target: { value: "Dirty now" } });
    fireEvent.blur(subject);
    await act(() => new Promise((r) => setTimeout(r, 400)));
    fireEvent.click(screen.getByTestId("ref-form-leave"));
    const dlg = await waitFor(() => { const d = document.querySelector("[data-unsaved-dialog]"); expect(d).not.toBeNull(); return d as HTMLElement; });
    fireEvent.click(dlg.querySelector("[data-unsaved-stay]")!);
    await screen.findByText(/Back to the list → stayed \(Keep editing\)/);
  });

  it("FORM.page.10 FrappeLocalForm: standalone fields over host rows, no server", async () => {
    mount();
    const local = await screen.findByTestId("ref-form-local");
    expect(within(local).getByText("Customer")).toBeTruthy();
    expect(screen.getByTestId("ref-form-local-values").textContent).toContain("Mona Haddad");
  });

  it("FORM.page.11 every AdvancedExamples id and every in-text link resolves to a Showcase address; the form scenarios are in-page (record.5)", () => {
    for (const it of FORM_ADVANCED) expect(resolveAddress(it.id), it.id).not.toBeNull();
    for (const id of ["release-010", "fieldtypes-inventory", "fieldtypes-inspector", "fieldtypes-links", "fieldtypes-layout", "p36b-linkinput", "print-p36e", "ref-optional-fields", "form", "core-fields", "date-time-fields"]) {
      expect(FORM_ADVANCED.some((x) => x.id === id), `brief id ${id}`).toBe(true);
    }
    // record.5: the former separate form scenario pages are "Scenarios on other data" of #ref-form
    for (const id of ["frappe-forms", "frappe-form-p35", "frappe-ftypes-p36e", "p36b-attachimage"]) {
      expect(FORM_SCENARIOS.some((x) => x.id === id), `scenario ${id}`).toBe(true);
      expect(resolveAddress(id)).toEqual(["ref-form", id]);
    }
    for (const id of ["record-page-crm", "ref-record", "ref-sayr", "search-combobox", "editor-stepper-p35"]) expect(resolveAddress(id), id).not.toBeNull();
  });
});

describe("FORM.perm no mutation control leaks in the page's extra states (fail closed)", { timeout: 30_000 }, () => {
  const pick = (group: string, name: RegExp) => fireEvent.click(radio(group, name));
  const settle = () => act(() => new Promise((r) => setTimeout(r, 300)));

  it("FORM.perm.1 read-only × New: no Save; read-only × Cancelled / Amended and restricted-actions × Cancelled: no Amend", async () => {
    // positive control: Full access is offered Amend on the cancelled record
    mount("full");
    await waitForDoc();
    pick("ref-form-record", /^Cancelled/);
    await waitFor(() => expect(byName("Amend").length).toBeGreaterThan(0), { timeout: 10_000 });
    cleanup();
    mount("read-only");
    await waitForDoc();
    pick("ref-form-record", /^New/);
    await within(form()).findAllByText(/New Service Request|Not Saved/i, {}, { timeout: 10_000 });
    await settle();
    expect(byName("Save")).toHaveLength(0);
    for (const rec of [/^Cancelled/, /^Amended/]) {
      pick("ref-form-record", rec);
      await within(form()).findAllByText(/SR-0003/, {}, { timeout: 10_000 });
      await settle();
      expect(byName("Amend"), String(rec)).toHaveLength(0);
      expect(byName("Save"), String(rec)).toHaveLength(0);
    }
    cleanup();
    mount("restricted-actions");
    await waitForDoc();
    pick("ref-form-record", /^Cancelled/);
    await within(form()).findAllByText(/SR-0003/, {}, { timeout: 10_000 });
    await settle();
    expect(byName("Amend")).toHaveLength(0);
  });

  it("FORM.perm.2 Workflow SR-0004: Approve reachable under Full access, no workflow action under No lifecycle transitions", async () => {
    const wfButtons = () => within(form()).queryAllByRole("button", { name: /Approve|Reject|^Actions/ });
    mount("full");
    await waitForDoc();
    pick("ref-form-record", /SR-0004/);
    await within(form()).findAllByText("Pending Approval", {}, { timeout: 10_000 });
    await waitFor(() => expect(wfButtons().length).toBeGreaterThan(0), { timeout: 10_000 });
    cleanup();
    mount("zero-transitions");
    await waitForDoc();
    pick("ref-form-record", /SR-0004/);
    await within(form()).findAllByText("Pending Approval", {}, { timeout: 10_000 });
    await settle();
    expect(wfButtons()).toHaveLength(0);
    expect(byName("Submit")).toHaveLength(0);
  });

  it("FORM.perm.3 read-only × By section / Whole record: no Edit; read-only × alsoSave with a changed host value: no Save", async () => {
    mount("read-only");
    await waitForDoc();
    for (const mode of [/By section/, /Whole record/]) {
      pick("ref-form-editing", mode);
      await waitForDoc();
      await settle();
      expect(form().querySelector("[data-section-edit]"), String(mode)).toBeNull();
      expect(form().querySelector("[data-record-edit]"), String(mode)).toBeNull();
      expect(within(form()).queryAllByRole("button", { name: /^(Edit|تعديل)$/ }), String(mode)).toHaveLength(0);
    }
    pick("ref-form-editing", /Desk form/);
    fireEvent.click(document.querySelector('[data-prop-toggle="alsoSave"]')!);
    fireEvent.change(screen.getByLabelText(/Host field/), { target: { value: "changed" } });
    await settle();
    expect(byName("Save")).toHaveLength(0);
  });
});

describe("FORM.toggles the remaining toggles reach the component", { timeout: 30_000 }, () => {
  it("FORM.toggles.1 gridParity → row drag handles; fieldControls → CodeEditor in Notes › Technical", async () => {
    mount();
    await waitForDoc();
    openTab("Pricing");
    await waitFor(() => expect(form().querySelector("[data-row-drag-handle]")).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(document.querySelector('[data-prop-toggle="gridParity"]')!);
    await waitFor(() => expect(form().querySelector("[data-row-drag-handle]")).toBeNull());
    openTab("Notes");
    const tech = within(form()).getByRole("button", { name: /Technical/ });
    if (tech.getAttribute("aria-expanded") === "false") fireEvent.click(tech);
    await waitFor(() => expect(form().querySelector(".cm-editor")).not.toBeNull(), { timeout: 10_000 });
    fireEvent.click(document.querySelector('[data-prop-toggle="fieldControls"]')!);
    await waitFor(() => expect(form().querySelector(".cm-editor")).toBeNull());
  });

  it("FORM.toggles.2 alsoSave: a changed host value makes the form not saved and Save runs alsoSave.save()", async () => {
    mount();
    await waitForDoc();
    fireEvent.click(document.querySelector('[data-prop-toggle="alsoSave"]')!);
    expect(document.body.textContent).toContain("alsoSave={{ dirty: hostDirty, save: saveHostValue }}");
    fireEvent.change(screen.getByLabelText(/Host field/), { target: { value: "Bring two ladders" } });
    const save = await waitFor(() => { const b = byName("Save"); expect(b.length).toBeGreaterThan(0); return b[0]; }, { timeout: 10_000 });
    fireEvent.click(save);
    await screen.findByText(/alsoSave.save\(\) → host value "Bring two ladders" stored/, {}, { timeout: 10_000 });
  });

  it("FORM.toggles.3 guardUnload: with unsaved changes beforeunload is prevented only while the toggle is on", async () => {
    mount();
    await waitForDoc();
    const subject = await within(form()).findByRole("textbox", { name: /^Subject/ });
    fireEvent.change(subject, { target: { value: "Dirty" } });
    fireEvent.blur(subject);
    await act(() => new Promise((r) => setTimeout(r, 400)));
    const fire = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    expect(fire()).toBe(false);
    fireEvent.click(document.querySelector('[data-prop-toggle="guardUnload"]')!);
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(fire()).toBe(true);
    expect(document.body.textContent).not.toContain("guardUnload={false}");
  });

  it("FORM.toggles.4 another user's change while dirty: the newer-copy notice with Reload, the edits kept", async () => {
    mount();
    await waitForDoc();
    const subject = await within(form()).findByRole("textbox", { name: /^Subject/ });
    fireEvent.change(subject, { target: { value: "Mine, unsaved" } });
    fireEvent.blur(subject);
    await act(() => new Promise((r) => setTimeout(r, 400)));
    fireEvent.click(screen.getByTestId("ref-form-other-save"));
    await screen.findAllByText(/modified after you (have )?opened it/i, {}, { timeout: 10_000 });
    expect((within(form()).getByRole("textbox", { name: /^Subject/ }) as HTMLInputElement).value).toBe("Mine, unsaved");
  });
});
