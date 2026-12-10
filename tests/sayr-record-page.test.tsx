/**
 * SayrRecordPage (`@solvfast/ui/sayr`) on the in-package SIMULATOR: Sayr's `record_page`, `execute_transition` and the
 * playbook checklist answered by fixture handlers. SIMULATED, never a real site.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc, WorkflowInfo } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { AssignDialog } from "../src/record/AssignDialog";
import { RECORD_PAGE_METHOD, SayrNewRecordPage, SayrRecordPage, TRANSITION_METHOD, TYPE_PREVIEW_METHOD, WALK_TREE_METHOD, type RecordPageData, type RecordPageTab, type RecordRailExtraCard, type SayrRecordPageProps, type TypePreviewData } from "../src/sayr";
import type { FamilyDescriptor } from "../src/frappe";
import { User } from "lucide-react";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const ALL: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }];
const BUG: DocTypeMeta = {
  name: "Ticket Bug", autoname: "hash", title_field: "title", permissions: ALL,
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 },
    { fieldname: "details_section", fieldtype: "Section Break", label: "Details" },
    { fieldname: "summary", fieldtype: "Data", label: "Summary" },
    { fieldname: "change_tab", fieldtype: "Tab Break", label: "Booking Change Request" },
    { fieldname: "booking", fieldtype: "Data", label: "Booking Reference" },
  ],
};
const doc = { doctype: "Ticket Bug", name: "TKT-00008", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, title: "Login does nothing", summary: "Fails on Chrome", workflow_state: "New" } as FrappeDoc;

const LIFECYCLE: NonNullable<RecordPageData["lifecycle"]> = {
  lifecycle: "SEAR-LC-00001", title: "Support", status: "tst_new", phase: "open", status_label_en: "New", status_label_ar: "جديد", playbook: null,
  states: [
    { state_key: "tst_new", name_en: "New", name_ar: "جديد", phase: "open", color: "blue", is_current: true },
    { state_key: "tst_in_progress", name_en: "In Progress", name_ar: "قيد المعالجة", phase: "open", color: "orange", is_current: false },
  ],
  actions: [{ transition_key: "tst_new__tst_in_progress_1", action_en: "Start Work", action_ar: "بدء العمل", to_state: "tst_in_progress", to_phase: "open" }],
  initial_state: "tst_new",
  transitions: [
    { transition_key: "tst_new__tst_in_progress_1", from_state: "tst_new", to_state: "tst_in_progress", action_en: "Start Work", action_ar: "بدء العمل" },
    { transition_key: "tst_in_progress__tst_new_1", from_state: "tst_in_progress", to_state: "tst_new", action_en: "Reopen", action_ar: "إعادة فتح" },
  ],
};
const task = (i: number) => ({ name: `TD-${i}`, allocated_to: "omar@x.test", allocated_to_name: "Omar Ali", status: "Open", priority: "High", date: null, description: `<p>Call guest ${i}</p>` });
const PAGE = (over: Partial<RecordPageData> = {}): RecordPageData => ({
  header: { owner: "omar@x.test", owner_name: "Omar Ali", creation: T, modified_by: "Administrator", modified_by_name: "Administrator", modified: T },
  lifecycle_deployed: true,
  lifecycle: LIFECYCLE,
  sla: {
    deployed: true, policy: "SEAR-SLA-00001", policy_name: "Test Support SLA", level: "Service", calendar_name: "Egypt Business Hours", priority: "High",
    targets: { first_response: 3600, resolution: 28800 },
    clock: { status: "Running", first_response: { due: "2026-11-11 10:00:00", met_on: null, breached: false }, resolution: { due: "2026-11-11 17:00:00", met_on: null, breached: false } },
  },
  assignment: { todo_description: "Follow up within the hour" },
  tasks: [task(1)],
  ...over,
});

let lastTransport: ReturnType<typeof createFixtureTransport> | undefined; // the last site's transport (its store.calls)
function site(page: RecordPageData, calls: string[] = []) {
  const t = lastTransport = createFixtureTransport(
    { meta: { "Ticket Bug": [BUG] }, docs: { "Ticket Bug": [doc] } },
    {
      handlers: {
        [RECORD_PAGE_METHOD]: () => { calls.push(RECORD_PAGE_METHOD); return { message: page }; },
        [TRANSITION_METHOD]: (args) => { calls.push(`${TRANSITION_METHOD}:${String(args.transition_key)}`); return { message: {} }; },
      },
    },
  );
  return createFrappeClient({ transport: t });
}

/** The record.2 rail (placeholder cards, no default extras, no countdown): these tests pin that behaviour; the record.3
 *  defaults are pinned by RP.r3 below. */
// record.3's rail defaults; record.4: the standalone "Customize sections" button and no page tabs, as these tests were written
const LEGACY_RAIL = { railPlaceholders: true, railExtras: false, slaCountdown: false, customizeButton: true, pageTabs: false } as const;
function mount(page: RecordPageData, language: "en" | "ar" = "en", calls: string[] = [], extraCards?: RecordRailExtraCard[], tabs?: Partial<Omit<SayrRecordPageProps, "doctype" | "name">>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={site(page, calls)} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
        <ThemeProvider defaultLanguage={language} storageKeys={null}>
          <SayrRecordPage doctype="Ticket Bug" name="TKT-00008" typeLabel="Bug" onBack={() => {}} extraCards={extraCards} {...LEGACY_RAIL} {...tabs} />
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
}

describe("RP.header — the header card and the type's tabs", () => {
  it("RP.header.1 shows the title, the name, the status, the owner's name (not id) and when it was created", async () => {
    const { container } = mount(PAGE());
    const header = await waitFor(() => {
      const el = container.querySelector("[data-record-header]");
      if (!el) throw new Error("no header yet");
      return el as HTMLElement;
    });
    await waitFor(() => expect(within(header).getByText("Login does nothing")).toBeTruthy());
    expect(within(header).getByText("#TKT-00008")).toBeTruthy();
    expect(within(header).getByText("New")).toBeTruthy();
    // The phase in words next to the status.
    expect(header.querySelector("[data-record-phase]")?.textContent).toBe("Open");
    expect(within(header).queryByText("omar@x.test")).toBeNull();
    // Who created it shows once, in the rail's footer card, not again in the header.
    expect(within(header).queryByText("Omar Ali")).toBeNull();
    expect(within(header).queryByText(/^Created /)).toBeNull();
    await waitFor(() => expect(screen.getAllByText("Omar Ali").length).toBeGreaterThan(0));
  });

  it("RP.header.3 the record's photo (its DocType's image field) replaces the initials", async () => {
    const withPhoto = { ...BUG, image_field: "photo", fields: [...BUG.fields, { fieldname: "photo", fieldtype: "Attach Image", label: "Photo" }] } as DocTypeMeta;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const t = createFixtureTransport({ meta: { "Ticket Bug": [withPhoto] }, docs: { "Ticket Bug": [{ ...doc, photo: "/files/omar.png" } as FrappeDoc] } },
      { handlers: { [RECORD_PAGE_METHOD]: () => ({ message: PAGE() }) } });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
          <ThemeProvider defaultLanguage="en" storageKeys={null}><SayrRecordPage doctype="Ticket Bug" name="TKT-00008" /></ThemeProvider>
        </FrappeProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(container.querySelector("[data-record-photo]")?.getAttribute("src")).toBe("/files/omar.png"));
    const plain = mount(PAGE());
    await waitFor(() => expect(within(plain.container.querySelector("[data-record-header]") as HTMLElement).getByText("Login does nothing")).toBeTruthy());
    expect(plain.container.querySelector("[data-record-photo]")).toBeNull();
  });

  it("RP.header.2 the tab bar is the type DocType's own tabs, full width", async () => {
    const { container } = mount(PAGE());
    await waitFor(() => expect(screen.getByRole("tab", { name: "Booking Change Request" })).toBeTruthy());
    expect(screen.getByRole("tab", { name: "Details" })).toBeTruthy();
    expect(container.querySelector("[data-tab-bar='record']")).toBeTruthy();
  });
});

describe("RP.view — read first, each section's own Edit; the header's key line and buttons", () => {
  it("RP.view.1 viewFirst: every field reads, no Save; each section has its Edit; the key line and the app's buttons in the header", async () => {
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: true, headerLine: (d) => `Head of Sales · ${String(d.title)}`, headerActions: <button type="button">Meeting</button> });
    await waitFor(() => expect(container.querySelectorAll("[data-section-edit]").length).toBe(2));
    const header = container.querySelector("[data-record-header]") as HTMLElement;
    await waitFor(() => expect(within(header).getByText("Head of Sales · Login does nothing")).toBeTruthy());
    expect(within(header).getByRole("button", { name: "Meeting" })).toBeTruthy();
    expect(screen.queryByDisplayValue("Login does nothing")).toBeNull();
    expect(screen.queryByDisplayValue("Fails on Chrome")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(container.querySelector("[data-section-cancel]")).toBeNull();
    // The CRM reference's read view: each section a card with its title, each field a row (label, value).
    expect(container.querySelector('[data-read-row="title"]')?.textContent).toContain("Login does nothing");
    expect(container.querySelector('[data-section][aria-label="Details"] [data-read-row="summary"]')?.textContent).toContain("Fails on Chrome");
  });

  it("RP.view.2 one section at a time, Not saved in its header and ONE Save (the toolbar's, record.3 B); switching with changes asks first", async () => {
    const dirty: boolean[] = [];
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: true, onDirtyChange: (d) => dirty.push(d) });
    const edits = await waitFor(() => {
      const found = container.querySelectorAll("[data-section-edit]");
      if (found.length !== 2) throw new Error("no Edit yet");
      return [...found] as HTMLElement[];
    });
    fireEvent.click(edits[0]);
    const title = await waitFor(() => screen.getByDisplayValue("Login does nothing") as HTMLInputElement);
    expect(screen.queryByDisplayValue("Fails on Chrome")).toBeNull();
    // Opening is not a change (A-3): the page's Save shows in the toolbar (clickable), the section keeps Cancel only;
    // no Not saved, no onDirtyChange(true).
    const first = container.querySelectorAll("[data-section]")[0] as HTMLElement;
    expect(first.querySelector("[data-section-save]")).toBeNull();
    expect(container.querySelector("[data-page-save]")).not.toBeNull();
    expect(screen.queryByText("Not Saved")).toBeNull();
    expect(dirty.includes(true)).toBe(false);
    fireEvent.change(title, { target: { value: "Changed, then discarded" } });
    fireEvent.blur(title);
    expect(within(first).getByText("Not Saved")).toBeTruthy();
    // One Save (the toolbar's) and Not saved only in the section being edited.
    expect(screen.getAllByRole("button", { name: "Save" })).toHaveLength(1);
    expect(screen.getAllByText("Not Saved")).toHaveLength(1);
    // Another section while this one has changes: Save / Discard / Keep editing. Discard puts this one back and opens it.
    fireEvent.click(container.querySelector("[data-section-edit]") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-unsaved-dialog]")).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    const summary = await waitFor(() => screen.getByDisplayValue("Fails on Chrome") as HTMLInputElement);
    expect(within(container.querySelectorAll("[data-section]")[0] as HTMLElement).getByText("Login does nothing")).toBeTruthy();
    expect(screen.queryByText("Not Saved")).toBeNull();
    fireEvent.change(summary, { target: { value: "Changed, then cancelled" } });
    fireEvent.click(container.querySelector("[data-section-cancel]") as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).toBeNull());
    expect(screen.getByText("Fails on Chrome")).toBeTruthy();
    expect(screen.queryByText("Not Saved")).toBeNull();
  });

  it("RP.view.7 oneForm keeps the app's fieldFilter: the fields it leaves out stay out, the tabs' fields read in one form", async () => {
    const { container } = mount(PAGE(), "en", [], undefined, { oneForm: true, viewFirst: true, fieldFilter: (df) => df.fieldname !== "summary" });
    await waitFor(() => expect(container.querySelector('[data-read-row="booking"]')).toBeTruthy());
    expect(container.querySelector('[data-read-row="summary"]')).toBeNull();
    expect(screen.queryByRole("tab", { name: "Booking Change Request" })).toBeNull();
  });

  it("RP.view.3 viewFirst={false} keeps the page editable as before (the default is read-first since 0.12.0-record.3)", async () => {
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: false });
    await waitFor(() => expect(screen.getByDisplayValue("Login does nothing")).toBeTruthy());
    expect(container.querySelector("[data-section-edit]")).toBeNull();
  });

  it("RP.view.5 editScope=\"record\": one Edit by the record's name opens every section; Save (held until a change) and one Cancel; Cancel reads again", async () => {
    const dirty: boolean[] = [];
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: true, editScope: "record", onDirtyChange: (d) => dirty.push(d) });
    const header = await waitFor(() => {
      const found = container.querySelector("[data-record-header]");
      if (!found?.querySelector("[data-record-edit]")) throw new Error("no Edit yet");
      return found as HTMLElement;
    });
    expect(container.querySelectorAll("[data-record-edit]").length).toBe(1);
    expect(within(header).getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(container.querySelector("[data-section-edit]")).toBeNull();
    fireEvent.click(header.querySelector("[data-record-edit]") as HTMLElement);
    await waitFor(() => expect(screen.getByDisplayValue("Login does nothing")).toBeTruthy());
    expect(screen.getByDisplayValue("Fails on Chrome")).toBeTruthy();
    expect(container.querySelector("[data-section-edit]")).toBeNull();
    expect(container.querySelector("[data-section-cancel]")).toBeNull();
    expect(container.querySelector("[data-record-edit]")).toBeNull();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false); expect(screen.getByRole("button", { name: "Save" }).hasAttribute("data-primary-held")).toBe(true);
    expect(screen.queryByText("Not Saved")).toBeNull();
    const summary = screen.getByDisplayValue("Fails on Chrome");
    fireEvent.change(summary, { target: { value: "Dropped by Cancel" } });
    fireEvent.blur(summary);
    expect(screen.getByText("Not Saved")).toBeTruthy();
    expect(dirty.at(-1)).toBe(true);
    fireEvent.click(container.querySelector("[data-record-cancel-edit]") as HTMLElement);
    await waitFor(() => expect(screen.queryByDisplayValue("Dropped by Cancel")).toBeNull());
    expect(screen.getByText("Fails on Chrome")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByText("Not Saved")).toBeNull();
    expect(dirty.at(-1)).toBe(false);
    expect(container.querySelector("[data-record-cancel-edit]")).toBeNull();
    expect(container.querySelector("[data-record-header] [data-record-edit]")).toBeTruthy();
  });

  it("RP.view.6 editScope=\"record\": Save saves everything open and goes back to reading", async () => {
    const saved: string[] = [];
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: true, editScope: "record", onSaved: (d) => saved.push(String(d.summary)) });
    const edit = await waitFor(() => {
      const found = container.querySelector("[data-record-edit]");
      if (!found) throw new Error("no Edit yet");
      return found as HTMLElement;
    });
    fireEvent.click(edit);
    const summary = await waitFor(() => screen.getByDisplayValue("Fails on Chrome"));
    fireEvent.change(summary, { target: { value: "Fails on Safari too" } });
    fireEvent.blur(summary);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toEqual(["Fails on Safari too"]));
    await waitFor(() => expect(screen.queryByDisplayValue("Fails on Safari too")).toBeNull());
    expect(screen.getByText("Fails on Safari too")).toBeTruthy();
    expect(container.querySelector("[data-record-cancel-edit]")).toBeNull();
    expect(container.querySelector("[data-record-edit]")).toBeTruthy();
  });

  it("RP.view.4 the state shows once, by the title: no state tag in the toolbar", async () => {
    const { container } = mount(PAGE(), "en", [], undefined, { viewFirst: true });
    const header = await waitFor(() => {
      const found = container.querySelector("[data-record-header]");
      if (!found) throw new Error("no header yet");
      return found as HTMLElement;
    });
    await waitFor(() => expect(within(header).getByText("New")).toBeTruthy());
    expect(container.querySelector("[data-form-indicator]")).toBeNull();
  });
});

describe("RP.state — where the state shows (C4-1): by the title only with a Sayr lifecycle; a host value overrides", () => {
  const WF: WorkflowInfo = {
    name: "Bug Flow", document_type: "Ticket Bug", workflow_state_field: "workflow_state",
    states: [{ state: "New", doc_status: "0", allow_edit: "System Manager", style: "Info" }, { state: "Triaged", doc_status: "0", allow_edit: "System Manager", style: "Success" }],
    transitions: [{ state: "New", action: "Triage", next_state: "Triaged", allowed: "System Manager" }],
  };
  const WITH_STATUS: DocTypeMeta = { ...BUG, fields: [...BUG.fields, { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed" }] };
  const NO_LIFECYCLE = PAGE({ lifecycle_deployed: false, lifecycle: null });
  function mountWith(page: RecordPageData, opts: { meta?: DocTypeMeta; workflow?: boolean; doc?: FrappeDoc; props?: Partial<SayrRecordPageProps> } = {}) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const t = createFixtureTransport(
      { meta: { "Ticket Bug": [opts.meta ?? BUG] }, docs: { "Ticket Bug": [opts.doc ?? doc] }, ...(opts.workflow ? { workflows: { "Ticket Bug": WF } } : {}) },
      { handlers: { [RECORD_PAGE_METHOD]: () => ({ message: page }) } },
    );
    return render(
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
          <ThemeProvider defaultLanguage="en" storageKeys={null}><SayrRecordPage doctype="Ticket Bug" name="TKT-00008" {...LEGACY_RAIL} {...opts.props} /></ThemeProvider>
        </FrappeProvider>
      </QueryClientProvider>,
    );
  }
  // The page's data (and with it the default) has come, and the workflow's buttons had their time.
  const settled = async (container: HTMLElement) => {
    await waitFor(() => expect(container.querySelector("[data-rail-footer]")).toBeTruthy());
    await waitFor(() => expect(container.querySelector("[data-form-fields]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
  };
  const outsideHeader = (container: HTMLElement, text: string) =>
    [...container.querySelectorAll("*")].filter((el) => el.children.length === 0 && el.textContent === text && !el.closest("[data-record-header]") && !el.closest("aside"));

  it("RP.state.1 a Sayr lifecycle (with a Frappe Workflow under it): the state by the title only — no toolbar indicator, no workflow badge", async () => {
    const { container } = mountWith(PAGE(), { workflow: true });
    await settled(container);
    // The workflow bar is there (its action), only its state badge is left out.
    await waitFor(() => expect(screen.getByRole("button", { name: /^(Actions|Triage)/ })).toBeTruthy());
    expect(within(container.querySelector("[data-record-header]") as HTMLElement).getByText("New")).toBeTruthy();
    expect(container.querySelector("[data-form-indicator]")).toBeNull();
    expect(outsideHeader(container, "New")).toEqual([]);
  });

  it("RP.state.2 a Frappe Workflow without a Sayr lifecycle: its state shows in the toolbar (as in 0.9.0)", async () => {
    const { container } = mountWith(NO_LIFECYCLE, { workflow: true });
    await settled(container);
    await waitFor(() => expect(screen.getByRole("button", { name: /^(Actions|Triage)/ })).toBeTruthy());
    expect(container.querySelector("[data-record-header] [data-status]")).toBeNull();
    expect(outsideHeader(container, "New").length).toBeGreaterThan(0);
  });

  it("RP.state.3 a status field without a lifecycle or workflow: the toolbar indicator shows it", async () => {
    const { container } = mountWith(NO_LIFECYCLE, { meta: WITH_STATUS, doc: { ...doc, status: "Open" } as FrappeDoc });
    await settled(container);
    expect(container.querySelector("[data-form-indicator]")?.textContent).toBe("Open");
  });

  it("RP.state.4 the host decides: stateInHeader={false} with a lifecycle keeps the toolbar indicator; {true} without one hides it", async () => {
    const shown = mountWith(PAGE(), { meta: WITH_STATUS, doc: { ...doc, status: "Open" } as FrappeDoc, props: { stateInHeader: false } });
    await settled(shown.container);
    expect(shown.container.querySelector("[data-form-indicator]")?.textContent).toBe("Open");
    cleanup();
    const byDefault = mountWith(PAGE(), { meta: WITH_STATUS, doc: { ...doc, status: "Open" } as FrappeDoc });
    await settled(byDefault.container);
    expect(byDefault.container.querySelector("[data-form-indicator]")).toBeNull();
    cleanup();
    const hidden = mountWith(NO_LIFECYCLE, { meta: WITH_STATUS, doc: { ...doc, status: "Open" } as FrappeDoc, props: { stateInHeader: true } });
    await settled(hidden.container);
    expect(hidden.container.querySelector("[data-form-indicator]")).toBeNull();
  });
});

describe("RP.lifecycle — current status, next actions, the builder link", () => {
  it("RP.lifecycle.1 a next action runs Sayr's transition", async () => {
    const calls: string[] = [];
    mount(PAGE(), "en", calls);
    const action = await waitFor(() => screen.getByRole("button", { name: "Start Work" }));
    fireEvent.click(action);
    await waitFor(() => expect(calls).toContain(`${TRANSITION_METHOD}:tst_new__tst_in_progress_1`));
    expect(screen.getByRole("button", { name: "View full lifecycle" })).toBeTruthy();
  });

  it("RP.lifecycle.4 a move from the rail is saved at once and the host is told (its toast)", async () => {
    const calls: string[] = [];
    const told: string[] = [];
    mount(PAGE(), "en", calls, undefined, { notify: (m) => told.push(m) });
    fireEvent.click(await waitFor(() => screen.getByRole("button", { name: "Start Work" })));
    await waitFor(() => expect(told).toEqual(["Saved"]));
  });

  it("RP.lifecycle.3 View full lifecycle opens the whole diagram in a dialog, not Sayr Studio", async () => {
    const opened: unknown[] = [];
    const open = window.open;
    window.open = ((...args: unknown[]) => { opened.push(args); return null; }) as typeof window.open;
    try {
      mount(PAGE());
      fireEvent.click(await waitFor(() => screen.getByRole("button", { name: "View full lifecycle" })));
      const dialog = await waitFor(() => screen.getByRole("dialog"));
      expect(within(dialog).getByText(/lifecycle · Support$/)).toBeTruthy();
      expect(dialog.querySelector('[data-state="tst_new"] [data-kind="current"]')).toBeTruthy();
      expect(dialog.querySelector('[data-state="tst_in_progress"] [data-kind="future"]')).toBeTruthy();
      expect(within(dialog).getByText("Start Work")).toBeTruthy();
      expect(within(dialog).getByText("Reopen")).toBeTruthy();
      expect(dialog.querySelectorAll("[data-lifecycle-graph] path[marker-end]").length).toBe(2);
      expect(opened).toEqual([]);
    } finally {
      window.open = open;
    }
  });

  it("RP.lifecycle.2 no lifecycle on the type: no lifecycle, SLA or playbook card", async () => {
    const { container } = mount(PAGE({ lifecycle: null, lifecycle_deployed: false }));
    await waitFor(() => expect(container.querySelector("[data-rail-footer]")).toBeTruthy());
    expect(screen.queryByText("No lifecycle on this type")).toBeNull();
    expect(container.querySelector("#rail-lifecycle, [data-rail-card='lifecycle'], [data-rail-card='sla'], [data-rail-card='playbook']")).toBeNull();
    expect(screen.queryByText("SLA")).toBeNull();
    expect(screen.queryByText("Playbook")).toBeNull();
  });
});

describe("RP.cards — empty states, tasks, customize", () => {
  it("RP.cards.1 SLA shows the policy, its status and both due times; none deployed says so", async () => {
    const { container, unmount } = mount(PAGE());
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    expect(container.querySelector("[data-sla-status='Running']")).toBeTruthy();
    expect(screen.getByText("First response")).toBeTruthy();
    unmount();
    mount(PAGE({ sla: { deployed: false } }));
    await waitFor(() => expect(screen.getByText("No SLA deployed")).toBeTruthy());
  });

  it("RP.cards.2 tasks are listed as text; more than five scroll", async () => {
    const { container, unmount } = mount(PAGE());
    await waitFor(() => expect(screen.getByText("Call guest 1")).toBeTruthy());
    expect(container.querySelector("[data-tasks-scroll]")).toBeNull();
    unmount();
    const many = mount(PAGE({ tasks: [1, 2, 3, 4, 5, 6].map(task) }));
    await waitFor(() => expect(many.container.querySelector("[data-tasks-scroll]")).toBeTruthy());
  });

  it("RP.cards.3 Customize sections (record.4: the ⋯ menu entry, a dialog) hides a card, and the choice is kept for the DocType", async () => {
    const { container, unmount } = mount(PAGE(), "en", [], undefined, { customizeButton: false });
    await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Customize sections" })).toBeNull();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Customize sections" }));
    expect(document.querySelector("[data-rail-customize-dialog] [data-rail-toggle='lifecycle']")).toBeNull();
    fireEvent.click(await waitFor(() => document.querySelector("[data-rail-customize-dialog] [data-rail-toggle='sla']") as HTMLElement));
    await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeNull());
    expect(container.querySelector("[data-rail-card='lifecycle']")).toBeTruthy();
    unmount();
    const again = mount(PAGE());
    await waitFor(() => expect(again.container.querySelector("[data-rail-card='tasks']")).toBeTruthy());
    expect(again.container.querySelector("[data-rail-card='sla']")).toBeNull();
  });

  it("RP.cards.5 the app's own cards sit after Playbook, get the record, and hide like the others", async () => {
    const contact: RecordRailExtraCard = { id: "contact", label: "Contact", icon: User, render: (doc) => <p>Contact of {String(doc?.name ?? "")}</p> };
    const { container } = mount(PAGE(), "en", [], [contact]);
    await waitFor(() => expect(screen.getByText("Contact of TKT-00008")).toBeTruthy());
    const order = [...container.querySelectorAll("[data-rail-card]")].map((c) => c.getAttribute("data-rail-card"));
    expect(order.slice(0, 6)).toEqual(["lifecycle", "assignment", "sla", "playbook", "contact", "tasks"]);
    fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
    fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='contact']") as HTMLElement));
    await waitFor(() => expect(container.querySelector("[data-rail-card='contact']")).toBeNull());
  });

  it("RP.cards.6 an app card with a built-in card's id replaces it in its place, with its title and action", async () => {
    const notes: RecordRailExtraCard = {
      id: "notes", label: "Pinned Notes", title: "Pinned Notes (2)", icon: User,
      action: <button type="button">Add note</button>, render: (doc) => <p>Notes of {String(doc?.name ?? "")}</p>,
    };
    const { container } = mount(PAGE(), "en", [], [notes]);
    await waitFor(() => expect(screen.getByText("Notes of TKT-00008")).toBeTruthy());
    const order = [...container.querySelectorAll("[data-rail-card]")].map((c) => c.getAttribute("data-rail-card"));
    expect(order).toEqual(["lifecycle", "assignment", "sla", "playbook", "tasks", "notes", "attachments"]);
    const card = container.querySelector("[data-rail-card='notes']") as HTMLElement;
    expect(card.textContent).toContain("Pinned Notes (2)");
    expect(card.querySelector("button")?.textContent).toBe("Add note");
    fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
    await waitFor(() => expect(document.querySelectorAll("[data-rail-toggle='notes']").length).toBe(1));
  });

  it("RP.tabs.1 page tabs: About is the form, History the timeline, the app's tab its own panel; the form keeps its place", async () => {
    const activities: RecordPageTab = { id: "activities", label: "Activities", icon: User, render: (d) => <p>Activities of {String(d?.name ?? "")}</p> };
    const { container } = mount(PAGE(), "en", [], undefined, { pageTabs: [activities] });
    await waitFor(() => expect(container.querySelector("[data-page-tabs]")).toBeTruthy());
    // record.4: one bar — About · the DocType's own tabs · History · Activity · the app's
    const ids = [...container.querySelectorAll("[data-page-tab]")].map((tab) => tab.getAttribute("data-page-tab"));
    expect(ids.filter((id) => !id!.startsWith("form:"))).toEqual(["about", "history", "activity", "activities"]);
    expect(container.querySelector("[data-page-tab-panel]")).toBeNull();
    fireEvent.mouseDown(container.querySelector("[data-page-tab='activities']") as HTMLElement);
    await waitFor(() => expect(screen.getByText("Activities of TKT-00008")).toBeTruthy());
    expect(container.querySelector("[data-record-header]")).toBeTruthy();
    fireEvent.mouseDown(container.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(container.querySelector("[data-page-tab-panel] [data-timeline], [data-page-tab-panel] ol, [data-page-tab-panel] ul")).toBeTruthy());
    fireEvent.mouseDown(container.querySelector("[data-page-tab='about']") as HTMLElement);
    await waitFor(() => expect(container.querySelector("[data-page-tab-panel]")).toBeNull());
  });

  it("RP.tabs.3 an unsaved edit stays while another page tab is open, even typed just before the click", async () => {
    const activities: RecordPageTab = { id: "activities", label: "Activities", icon: User, render: () => <p>Activities panel</p> };
    const { container } = mount(PAGE(), "en", [], undefined, { pageTabs: [activities], viewFirst: false });
    const title = await waitFor(() => screen.getByDisplayValue("Login does nothing") as HTMLInputElement);
    title.focus();
    fireEvent.change(title, { target: { value: "Edited, not saved" } });
    fireEvent.mouseDown(container.querySelector("[data-page-tab='activities']") as HTMLElement);
    await waitFor(() => expect(screen.getByText("Activities panel")).toBeTruthy());
    fireEvent.mouseDown(container.querySelector("[data-page-tab='about']") as HTMLElement);
    await waitFor(() => expect(screen.getByDisplayValue("Edited, not saved")).toBeTruthy());
  });

  it("RP.tabs.2 the app opens a tab itself (controlled), and with no page tabs there is no tab bar", async () => {
    const activities: RecordPageTab = { id: "activities", label: "Activities", icon: User, render: () => <p>Opened from the rail</p> };
    mount(PAGE(), "en", [], undefined, { pageTabs: [activities], pageTab: "activities" });
    await waitFor(() => expect(screen.getByText("Opened from the rail")).toBeTruthy());
    const plain = mount(PAGE(), "en", [], undefined, { pageTabs: false });
    await waitFor(() => expect(plain.container.querySelector("[data-record-header]")).toBeTruthy());
    expect(plain.container.querySelector("[data-page-tabs]")).toBeNull();
    // record.4: by default the standard tabs show
    const std = mount(PAGE(), "en", [], undefined, { pageTabs: undefined });
    await waitFor(() => expect(std.container.querySelector("[data-page-tab='activity']")).toBeTruthy());
  });

  it("RP.cards.4 Arabic labels", async () => {
    mount(PAGE({ sla: { deployed: false } }), "ar");
    await waitFor(() => expect(screen.getByText("لا توجد اتفاقية خدمة منشورة")).toBeTruthy());
    expect(screen.getByRole("button", { name: "تخصيص الأقسام" })).toBeTruthy();
    await waitFor(() => expect(document.querySelector("[data-record-phase]")?.textContent).toBe("مفتوح"));
  });
});

describe("RP.sayrLabels — the fields Sayr adds to a lifecycle DocType, on a site without their translation", () => {
  // Sayr's deployment adds sear_lifecycle "Lifecycle" and sear_state_since "Status Since" (read-only) to every lifecycle
  // DocType; on the Sada post they sit in an unlabelled section, so its card is titled from them.
  const POST: DocTypeMeta = {
    name: "Post X", autoname: "hash", title_field: "title", permissions: ALL,
    fields: [
      { fieldname: "title", fieldtype: "Data", label: "Title" },
      { fieldname: "content_section", fieldtype: "Section Break", label: "Content" },
      { fieldname: "body", fieldtype: "Data", label: "Body" },
      { fieldname: "own_block", fieldtype: "Section Break" },
      { fieldname: "sear_lifecycle", fieldtype: "Data", label: "Lifecycle", read_only: 1 },
      { fieldname: "sear_state_since", fieldtype: "Datetime", label: "Status Since", read_only: 1 },
    ],
  };
  const pdoc = { doctype: "Post X", name: "PX-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, title: "Hajj guide", body: "Step by step", sear_lifecycle: "SEAR-LC-00002", sear_state_since: "2026-11-17 21:26:09" } as FrappeDoc;
  const mountPost = (language: "en" | "ar", translations?: Record<string, string>, meta: DocTypeMeta = POST) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tr = createFixtureTransport({ meta: { "Post X": [meta] }, docs: { "Post X": [pdoc] } }, { handlers: { [RECORD_PAGE_METHOD]: () => ({ message: PAGE() }) } });
    return render(
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: tr })} queryClient={qc} translations={translations} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
          <ThemeProvider defaultLanguage={language} storageKeys={null}>
            <SayrRecordPage doctype="Post X" name="PX-1" typeLabel="Post" onBack={() => {}} viewFirst editScope="record" />
          </ThemeProvider>
        </FrappeProvider>
      </QueryClientProvider>,
    );
  };
  const titles = (c: HTMLElement) => [...c.querySelectorAll("section[data-section]")].map((e) => e.getAttribute("aria-label"));

  it("RP.sayrLabels.1 Arabic: the two labels and the card titled from them are in Arabic; the site's own words are untouched", async () => {
    const { container } = mountPost("ar", { Content: "المحتوى" });
    await waitFor(() => expect(titles(container).length).toBe(3));
    expect(titles(container)).toEqual(["التفاصيل", "المحتوى", "دورة الحياة · الحالة منذ"]);
    expect(container.querySelector('[data-read-row="sear_lifecycle"]')?.textContent).toContain("دورة الحياة");
    expect(container.querySelector('[data-read-row="sear_state_since"]')?.textContent).toContain("الحالة منذ");
    expect(container.querySelector('[data-read-row="title"]')?.textContent).toContain("Title"); // not Sayr's: no translation, stays
  });

  it("RP.sayrLabels.2 English stays as it was; a site translation wins; a label the site renamed is never replaced", async () => {
    const en = mountPost("en");
    await waitFor(() => expect(titles(en.container).length).toBe(3));
    expect(titles(en.container)[2]).toBe("Lifecycle · Status Since");
    cleanup();
    const site = mountPost("ar", { Lifecycle: "مسار الحالات" });
    await waitFor(() => expect(titles(site.container).length).toBe(3));
    expect(titles(site.container)[2]).toBe("مسار الحالات · الحالة منذ");
    cleanup();
    const renamed = { ...POST, fields: POST.fields.map((f) => (f.fieldname === "sear_state_since" ? { ...f, label: "Moved On" } : f)) };
    const r = mountPost("ar", undefined, renamed);
    await waitFor(() => expect(titles(r.container).length).toBe(3));
    expect(titles(r.container)[2]).toBe("دورة الحياة · Moved On");
  });
});

describe("RP.surface — glass surfaces (0.10.0 opt-in; 0.12.0: the default)", () => {
  // 0.12.0 (P1 record foundation): a LISTED default change — the page is the canonical record page, glass by default.
  // Up to 0.11 the default was "plain" and the root's classes were exactly "grid grid-cols-1 items-start gap-5 lg:grid-cols-4";
  // `surface="plain"` (and `railStyle="sayr"`, the 0.11 rail kept for one release) still give no glass class.
  it("RP.surface.1 default (no surface): the canonical glass page — sf-record-page, data-surface=glass, the canonical rail", async () => {
    const { container } = mount(PAGE());
    const root = await waitFor(() => { const r = container.querySelector("[data-sayr-record-page]") as HTMLElement; expect(r).toBeTruthy(); return r; });
    expect(root.hasAttribute("data-record-page")).toBe(true);
    expect(root.classList.contains("sf-record-page")).toBe(true);
    expect(root.classList.contains("sf-sayr-record-glass")).toBe(false);
    expect(root.getAttribute("data-surface")).toBe("glass");
    expect(root.getAttribute("data-rail-style")).toBe("crm");
  });
  it("RP.surface.2 surface=\"plain\" gives no glass class; railStyle=\"sayr\" keeps the 0.11 default (plain) and its glass (sf-sayr-record-glass)", async () => {
    const plain = mount(PAGE(), "en", [], undefined, { surface: "plain" });
    const p = await waitFor(() => { const r = plain.container.querySelector("[data-sayr-record-page]") as HTMLElement; expect(r).toBeTruthy(); return r; });
    expect(plain.container.querySelector(".sf-record-page, .sf-sayr-record-glass")).toBeNull();
    expect(p.hasAttribute("data-surface")).toBe(false);
    cleanup();
    const legacy = mount(PAGE(), "en", [], undefined, { railStyle: "sayr" });
    await waitFor(() => expect(legacy.container.querySelector("[data-sayr-record-page]")).toBeTruthy());
    expect(legacy.container.querySelector(".sf-record-page, .sf-sayr-record-glass")).toBeNull();
    cleanup();
    const glass = mount(PAGE(), "en", [], undefined, { railStyle: "sayr", surface: "glass", viewFirst: true });
    const root = await waitFor(() => { const r = glass.container.querySelector("[data-sayr-record-page]") as HTMLElement; expect(r).toBeTruthy(); return r; });
    expect(root.classList.contains("sf-record-page")).toBe(true);
    expect(root.classList.contains("sf-sayr-record-glass")).toBe(true);
    expect(root.getAttribute("data-surface")).toBe("glass");
    // the cards the rules address are inside the scope: the header card and the section cards
    await waitFor(() => expect(root.querySelector("section[data-section]")).toBeTruthy());
    expect(root.querySelector("[data-record-header]")).toBeTruthy();
  });
  it("RP.surface.4 (0.12.0 final, one rail look) railStyle=\"sayr\" (deprecated) draws the canonical rail cards — no 0.11 card chrome", async () => {
    const legacy = mount(PAGE(), "en", [], undefined, { railStyle: "sayr" });
    await waitFor(() => expect(legacy.container.querySelectorAll("[data-rail-card]").length).toBeGreaterThan(2));
    expect(legacy.container.querySelector("[data-rail-look]")).toBeNull();
    const html = (c: Element) => [...c.querySelectorAll("[data-rail-card]")].map((x) => `${x.getAttribute("data-rail-card")}|${x.className}|${x.firstElementChild?.outerHTML.replace(/ (id|aria-controls|aria-labelledby)="[^"]*"/g, "")}`);
    const sayr = html(legacy.container);
    cleanup();
    const crm = mount(PAGE(), "en", [], undefined, { railStyle: "crm" });
    await waitFor(() => expect(crm.container.querySelectorAll("[data-rail-card]").length).toBe(sayr.length));
    expect(html(crm.container)).toEqual(sayr);
  });
  // 0.12.0 final (ONE record glass): `sf-sayr-record-glass` is an ALIAS of the record page's glass — the class keeps
  // producing the glass surface (an app puts it on its own root, sear_product StudioRecordPage), from the same rules.
  // Before: its own pane rules (styles/src/sf-sayr-record-page.css, scoped to the class) — the scoping this test pinned
  // still holds (nothing for a page that does not opt in): every selector naming the class is under it.
  it("RP.surface.3 glass.css: every .sf-record-page rule has its sf-sayr-record-glass twin, and the 0.10 Sayr pane rules stay (consumer compatibility)", async () => {
    const fs = await import("node:fs"); const path = await import("node:path"); const postcss = (await import("postcss")).default;
    const css = postcss.parse(fs.readFileSync(path.join(__dirname, "..", "styles", "glass.css"), "utf8"));
    const srcFile = path.join(__dirname, "..", "styles", "src", "sf-sayr-record-page.css");
    // final (lead): the pane rules are kept for apps that put the class on their own page root (sear_product) and for
    // SayrRecordPage's legacy surface="glass" — they must still be in the built glass.css, unchanged
    expect(fs.existsSync(srcFile)).toBe(true);
    const legacy: string[] = [];
    postcss.parse(fs.readFileSync(srcFile, "utf8")).walkRules((r) => { legacy.push(r.selector); });
    expect(legacy.length).toBeGreaterThanOrEqual(3);
    const built: string[] = [];
    let rules = 0;
    css.walkRules((r) => {
      built.push(r.selector);
      const page = r.selectors.filter((x) => x.startsWith(".sf-record-page "));
      if (!page.length) return;
      rules++;
      const alias = r.selectors.filter((x) => x.includes("sf-sayr-record-glass"));
      expect(alias.sort()).toEqual(page.map((x) => ".sf-sayr-record-glass" + x.slice(".sf-record-page".length)).sort());
    });
    expect(rules).toBeGreaterThanOrEqual(7);
    const norm = (x: string) => x.replace(/\s+/g, " ").trim();
    for (const sel of legacy) expect(built.map(norm), sel).toContain(norm(sel));
  });
});

describe("RP.assign — AssignDialog threePriorities", () => {
  it("RP.assign.1 offers only Low / Medium / High, Medium first, and keeps the given comment", async () => {
    render(
      <ThemeProvider storageKeys={null}>
        <AssignDialog open onOpenChange={() => {}} searchUsers={async () => []} onAssign={() => {}} details threePriorities
          defaultDetails={{ description: "Follow up within the hour" }} />
      </ThemeProvider>,
    );
    expect((screen.getByLabelText("Comment") as HTMLTextAreaElement).value).toBe("Follow up within the hour");
    const priority = screen.getByLabelText("Priority");
    expect(priority.textContent).toContain("Medium");
    fireEvent.click(priority);
    await waitFor(() => expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Low", "Medium", "High"]));
  });
});

describe("RP.notes — Pinned Notes are the record's comments", () => {
  it("RP.notes.1 an empty list says No notes yet", async () => {
    mount(PAGE());
    await waitFor(() => expect(screen.getByText("No notes yet")).toBeTruthy());
  });
});

const REGISTRY: DocTypeMeta = {
  name: "Ticket Type", autoname: "field:type_name", title_field: "type_name", permissions: ALL,
  fields: [
    { fieldname: "type_name", fieldtype: "Data", label: "Name" },
    { fieldname: "type_doctype", fieldtype: "Link", label: "Records DocType", options: "DocType" },
    { fieldname: "enabled", fieldtype: "Check", label: "Enabled" },
  ],
};
const FAMILY: FamilyDescriptor = { parent: "Ticket", registry: "Ticket Type", labelField: "type_name" };
const PREVIEW: TypePreviewData = {
  lifecycle: { lifecycle: "SEAR-LC-00001", title: "Support", states_count: 2, initial: { state_key: "tst_new", name_en: "New", name_ar: "جديد", phase: "open" },
    states: [{ state_key: "tst_new", name_en: "New", name_ar: "جديد", phase: "open" }, { state_key: "tst_done", name_en: "Done", name_ar: "تم", phase: "closed" }],
    initial_state: "tst_new",
    transitions: [{ transition_key: "tst_new__tst_done_1", from_state: "tst_new", to_state: "tst_done", action_en: "Finish", action_ar: "إنهاء" }] },
  sla: { deployed: true, policy: "SEAR-SLA-00001", policy_name: "Test Support SLA", level: "Service", calendar_name: "Egypt Business Hours",
    targets: [{ priority: "urgent", first_response: 1800, resolution: 14400 }, { priority: "high", first_response: 3600, resolution: 28800 }] },
  assignment: [{ profile: "SEAR-AP-00001", profile_name: "Test Support Assignment", strategy: "Round Robin" }],
};

function mountNew(defaultType?: string, decisionTree?: string, ends: "Bug" | "Elsewhere" = "Bug") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const t = createFixtureTransport(
    { meta: { "Ticket Type": [REGISTRY], "Ticket Bug": [BUG] },
      docs: { "Ticket Type": [{ doctype: "Ticket Type", name: "Bug", type_name: "Bug", type_doctype: "Ticket Bug", enabled: 1, owner: "Administrator", creation: T, modified: T, docstatus: 0 } as FrappeDoc] } },
    { handlers: {
      [TYPE_PREVIEW_METHOD]: () => ({ message: PREVIEW }),
      [WALK_TREE_METHOD]: (args) => {
        const answers = JSON.parse(String(args.answers ?? "[]")) as string[];
        if (!answers.length) return { message: { kind: "question", question_en: "Is something broken?", options: [{ option_id: "o_yes", label_en: "Yes" }] } };
        return { message: ends === "Bug" ? { kind: "outcome", registry_doctype: "Ticket Type", type: "Bug" }
          : { kind: "outcome", registry_doctype: "Sear Organization Unit Types", type: "Section" } };
      },
    } },
  );
  return render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
        <ThemeProvider storageKeys={null}>
          <SayrNewRecordPage family={FAMILY} defaultType={defaultType} decisionTree={decisionTree} onCreated={() => {}} onCancel={() => {}} backLabel="Tickets"
            labels={{ title: { en: "New Ticket", ar: "تذكرة جديدة" } }} />
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
}

describe("RP.new — a new record laid out like the record page", () => {
  it("RP.new.1 header card with the title, Not saved and the type picker; Back and Create on top", async () => {
    const { container } = mountNew();
    await waitFor(() => expect(container.querySelector("[data-new-record-page]")).toBeTruthy());
    const header = container.querySelector("[data-record-header]") as HTMLElement;
    expect(within(header).getByText("New Ticket")).toBeTruthy();
    expect(within(header).getByText("Not Saved")).toBeTruthy();
    await waitFor(() => expect(within(header).getByLabelText(/Type/)).toBeTruthy());
    expect(screen.getByRole("button", { name: "Tickets" })).toBeTruthy();
    expect(screen.getAllByText("Choose a type to see what it brings.").length).toBeGreaterThan(0);
  });

  it("RP.new.2 with a type: the rail previews its lifecycle, SLA targets and assignment; the rest waits for the record", async () => {
    const { container } = mountNew("Bug");
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    expect(screen.getByText("Test Support Assignment")).toBeTruthy();
    expect(container.querySelector("[data-sla-preview='SEAR-SLA-00001']")?.textContent).toContain("30 min");
    expect(screen.getByRole("button", { name: "View full lifecycle" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View full lifecycle" }));
    const diagram = await waitFor(() => screen.getByRole("dialog"));
    expect(diagram.querySelectorAll("[data-state] [data-kind='future']").length).toBe(2);
    expect(within(diagram).getByText("Finish")).toBeTruthy();
    fireEvent.keyDown(diagram, { key: "Escape" });
    expect(screen.getAllByText("Available after the record is created.").length).toBe(4);
    // Not a wizard type: one form, no tabs; the type's own fields follow the shared ones.
    await waitFor(() => expect(screen.getByText("Booking Reference")).toBeTruthy());
    expect(screen.queryByRole("tab", { name: "Booking Change Request" })).toBeNull();
  });
});

describe("RP.new.frame — 0.12.0: the new record is hosted on the canonical RecordPage", () => {
  it("RP.new.3 one page root (data-record-page + data-new-record-page), one Back, the header above the form, the rail in an aside; plain by default", async () => {
    const { container } = mountNew("Bug");
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    const root = container.querySelector("[data-new-record-page]") as HTMLElement;
    expect(root.hasAttribute("data-record-page")).toBe(true);
    expect(root.classList.contains("sf-record-page")).toBe(false);
    expect(container.querySelectorAll("[data-record-page]")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Tickets" })).toHaveLength(1);
    expect(container.querySelectorAll("[data-record-header]")).toHaveLength(1);
    expect(screen.getByText("Test Support SLA").closest("aside")).toBeTruthy();
  });
});

describe("RP.oneForm — the record page follows the type's wizard mode", () => {
  it("RP.oneForm.1 oneForm: every field in one form, no tab bar", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <FrappeProvider client={site(PAGE())} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}>
          <ThemeProvider storageKeys={null}><SayrRecordPage doctype="Ticket Bug" name="TKT-00008" oneForm /></ThemeProvider>
        </FrappeProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText("Booking Reference")).toBeTruthy());
    expect(screen.queryByRole("tab", { name: "Booking Change Request" })).toBeNull();
  });
});

describe("RP.finder — Not sure? Find the right type", () => {
  it("RP.finder.1 no decision tree, no link", async () => {
    const { container } = mountNew();
    await waitFor(() => expect(container.querySelector("[data-new-record-page]")).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText(/Type/)).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Not sure? Find the right type" })).toBeNull();
  });

  it("RP.finder.2 the walk ends on a type offered here: Use this type picks it", async () => {
    mountNew(undefined, "SEAR-DT-00001");
    fireEvent.click(await screen.findByRole("button", { name: "Not sure? Find the right type" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use this type" }));
    // The type is chosen: the rail previews what it brings.
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
  });

  it("RP.finder.3 the walk ends elsewhere: a warning, and the type stays empty; Back goes to the question", async () => {
    mountNew(undefined, "SEAR-DT-00001", "Elsewhere");
    fireEvent.click(await screen.findByRole("button", { name: "Not sure? Find the right type" }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(document.querySelector("[data-type-finder-warning]")?.textContent).toContain("Section"));
    expect(screen.queryByRole("button", { name: "Use this type" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("Is something broken?")).toBeTruthy();
    expect(screen.getAllByText("Choose a type to see what it brings.").length).toBeGreaterThan(0);
  });
});


describe("RP.store — 0.12.0: the hidden cards saved before carry over (canonical rail and railStyle=\"sayr\")", () => {
  const KEY = "sf-record-rail:Ticket Bug"; // the key 0.11 wrote (railStorageKeyOf), a JSON array of hidden ids
  const shown = (c: HTMLElement) => [...c.querySelectorAll("[data-rail-card]")].map((x) => x.getAttribute("data-rail-card"));
  for (const railStyle of ["crm", "sayr"] as const) {
    it(`RP.store.a (${railStyle}) a hidden set saved by 0.11 is honoured; Lifecycle stays (pinned)`, async () => {
      window.localStorage.setItem(KEY, JSON.stringify(["sla", "tasks"]));
      const { container } = mount(PAGE(), "en", [], undefined, { railStyle });
      await waitFor(() => expect(container.querySelector("[data-rail-card='attachments']")).toBeTruthy());
      expect(shown(container)).toEqual(["lifecycle", "assignment", "playbook", "notes", "attachments"]);
    });
    it(`RP.store.b (${railStyle}) an id of a card not shown now is kept through a toggle; a card never hidden shows`, async () => {
      window.localStorage.setItem(KEY, JSON.stringify(["contact", "sla"]));
      const { container } = mount(PAGE(), "en", [], undefined, { railStyle });
      await waitFor(() => expect(container.querySelector("[data-rail-card='tasks']")).toBeTruthy());
      fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
      fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='notes']") as HTMLElement));
      await waitFor(() => expect(container.querySelector("[data-rail-card='notes']")).toBeNull());
      expect(new Set(JSON.parse(window.localStorage.getItem(KEY)!))).toEqual(new Set(["contact", "sla", "notes"]));
      cleanup();
      // the app card appears later: still hidden (its choice kept); a new card (not in the set) is visible
      const contact: RecordRailExtraCard = { id: "contact", label: "Contact", icon: User, render: () => <p>c</p> };
      const org: RecordRailExtraCard = { id: "org", label: "Organization", icon: User, render: () => <p>Org card</p> };
      const again = mount(PAGE(), "en", [], [contact, org], { railStyle });
      await waitFor(() => expect(screen.getByText("Org card")).toBeTruthy());
      expect(again.container.querySelector("[data-rail-card='contact']")).toBeNull();
    });
    it(`RP.store.c (${railStyle}) railStorageKey is the full key (not prefixed again); the two rail styles share the choice`, async () => {
      window.localStorage.setItem("my-rail", JSON.stringify(["playbook"]));
      const { container } = mount(PAGE(), "en", [], undefined, { railStyle, railStorageKey: "my-rail" });
      await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeTruthy());
      expect(container.querySelector("[data-rail-card='playbook']")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
      fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='sla']") as HTMLElement));
      await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeNull());
      expect(window.localStorage.getItem("sf-record-rail:my-rail")).toBeNull();
      expect(window.localStorage.getItem(KEY)).toBeNull();
      cleanup();
      const other = mount(PAGE(), "en", [], undefined, { railStyle: railStyle === "crm" ? "sayr" : "crm", railStorageKey: "my-rail" });
      await waitFor(() => expect(other.container.querySelector("[data-rail-card='tasks']")).toBeTruthy());
      expect(other.container.querySelector("[data-rail-card='sla']")).toBeNull();
      expect(other.container.querySelector("[data-rail-card='playbook']")).toBeNull();
    });
  }
});

describe("RP.frame — 0.12.0: one page (the canonical frame), nothing drawn twice", () => {
  it("RP.frame.1 one header card, one Back, one Save, one ⋯ menu; the form's toolbar is in the page toolbar; the rail in an aside", async () => {
    const { container } = mount(PAGE());
    await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeTruthy());
    await waitFor(() => expect(container.querySelector("[data-form-toolbar='frame']")).toBeTruthy());
    expect(container.querySelectorAll("[data-record-header]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-record-page]")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Back/ })).toHaveLength(1);
    expect(screen.queryAllByRole("button", { name: "Save" }).length).toBeLessThanOrEqual(1);
    expect(container.querySelectorAll("[data-record-toolbar-target] [data-form-toolbar='frame']")).toHaveLength(1);
    const aside = container.querySelector("[data-rail-card='sla']")!.closest("aside") as HTMLElement;
    expect(aside.getAttribute("aria-label")).toBe("Visible sections");
    expect(aside.querySelector("[data-rail-footer]")).toBeTruthy();
  });
});

describe("RP.store.sla — a hidden SLA card stays hidden after visiting a record without a lifecycle", () => {
  for (const railStyle of ["crm", "sayr"] as const) {
    it(`RP.store.c2 (${railStyle})`, async () => {
      const KEY = "sf-record-rail:Ticket Bug";
      const first = mount(PAGE(), "en", [], undefined, { railStyle });
      await waitFor(() => expect(first.container.querySelector("[data-rail-card='sla']")).toBeTruthy());
      fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
      fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='sla']") as HTMLElement));
      await waitFor(() => expect(first.container.querySelector("[data-rail-card='sla']")).toBeNull());
      cleanup();
      // a record without a lifecycle: no Lifecycle / SLA / Playbook card; a toggle there keeps the SLA choice
      const plain = mount(PAGE({ lifecycle_deployed: false, lifecycle: null }), "en", [], undefined, { railStyle });
      await waitFor(() => expect(plain.container.querySelector("[data-rail-card='tasks']")).toBeTruthy());
      expect(plain.container.querySelector("[data-rail-card='lifecycle']")).toBeNull();
      expect(plain.container.querySelector("[data-rail-card='sla']")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
      fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='notes']") as HTMLElement));
      await waitFor(() => expect(plain.container.querySelector("[data-rail-card='notes']")).toBeNull());
      expect(new Set(JSON.parse(window.localStorage.getItem(KEY)!))).toEqual(new Set(["sla", "notes"]));
      cleanup();
      const back = mount(PAGE(), "en", [], undefined, { railStyle });
      await waitFor(() => expect(back.container.querySelector("[data-rail-card='lifecycle']")).toBeTruthy());
      expect(back.container.querySelector("[data-rail-card='playbook']")).toBeTruthy();
      expect(back.container.querySelector("[data-rail-card='sla']")).toBeNull();
    });
  }
});

describe("RP.calls — 0.12.0: the canonical frame adds no request", () => {
  it("RP.calls.1 on mount: the requests of 0.12.0-dev.2's page (measured at ea643c2) minus its duplicate getdoctype — no workflow / transition call added", async () => {
    const calls: string[] = [];
    const { container } = mount(PAGE(), "en", calls);
    await waitFor(() => expect(container.querySelector("[data-rail-card='sla']")).toBeTruthy());
    await waitFor(() => expect(container.querySelector("[data-rail-footer]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 300));
    const methods = lastTransport!.store.calls.map((c) => c.method).sort();
    // ea643c2 made five: getdoctype twice (the second was the workflow definition's own meta read), getdoc, get_docinfo
    // and record_page once each. 0.12.0-record.2: the definition reads the cached meta — one getdoctype, four requests.
    // 0.12.0-record.5: the rail is the one section provider, drawn once getdoc answered (its docinfo seeds every leaf):
    // the separate get_docinfo a leaf made while the record was still loading is gone — three requests.
    expect(methods).toEqual([
      "frappe.desk.form.load.getdoc", "frappe.desk.form.load.getdoctype",
      RECORD_PAGE_METHOD,
    ].sort());
  });
});

describe("RP.r3 — 0.12.0-record.3 defaults: complete rail, no placeholder cards", () => {
  it("RP.r3.1 no SLA deployed → no SLA card (not a placeholder); railPlaceholders keeps record.2's", async () => {
    const { container } = mount(PAGE({ sla: { deployed: false } }), "en", [], undefined, { railPlaceholders: false });
    await waitFor(() => expect(container.querySelector("[data-rail-card='tasks']")).toBeTruthy());
    expect(container.querySelector("[data-rail-card='sla']")).toBeNull();
  });
});

describe("RP.r4 — 0.12.0-record.4: toolbar Actions and unknown rights on SayrRecordPage", () => {
  const mountAs = (session: { user: string; roles?: string[] }, seedTodo = false) => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const client = site(PAGE(), []);
    if (seedTodo) lastTransport!.store.todos.set("TD-own", { doctype: "ToDo", name: "TD-own", allocated_to: session.user, reference_type: "Ticket Bug", reference_name: "TKT-00008", status: "Open", description: "Mine", owner: "Administrator", creation: "2026-11-10 09:00:00.000000", modified: "2026-11-10 09:00:00.000000" });
    return render(
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} queryClient={qc} session={session}>
          <ThemeProvider defaultLanguage="en" storageKeys={null}>
            <SayrRecordPage doctype="Ticket Bug" name="TKT-00008" typeLabel="Bug" onBack={() => {}} />
          </ThemeProvider>
        </FrappeProvider>
      </QueryClientProvider>,
    );
  };
  it("RP.r4.1 the toolbar has the lifecycle Actions (same transitions as the rail card)", async () => {
    const { container } = mountAs({ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] } as never);
    // record.5: the rail is drawn once the record is read (one section provider) — wait for the card itself
    const lc = await waitFor(() => { const el = container.querySelector("[data-rail-card='lifecycle']") as HTMLElement | null; if (!el) throw new Error("no card yet"); return el; });
    const toolbar = container.querySelector("[data-record-toolbar]") as HTMLElement;
    const trigger = await waitFor(() => within(toolbar).getByRole("button", { name: /Actions/ }));
    fireEvent.keyDown(trigger, { key: "Enter" });
    const labels = (await screen.findAllByRole("menuitem")).map((m) => m.textContent ?? "");
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) expect(lc.textContent).toContain(l);
  });
  it("RP.r4.2 unknown roles: no Actions, no transition in the card", async () => {
    const { container } = mountAs({ user: "someone@x.test" });
    await waitFor(() => expect(container.querySelector("[data-rail-card='lifecycle'] [data-lifecycle-rail]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(within(container.querySelector("[data-record-toolbar]") as HTMLElement).queryByRole("button", { name: /Actions/ })).toBeNull();
    expect(container.querySelector("[data-rail-card='lifecycle']")?.textContent).not.toContain("Start Work");
  });
  it("RP.r4.3 (E10) the assignee's own assignment: Done / Remove with known rights; none while rights are unknown", async () => {
    const known = mountAs({ user: "omar@x.test", roles: ["System Manager"] }, true);
    const card = () => known.container.querySelector("[data-rail-card='assignment']") as HTMLElement | null;
    await waitFor(() => expect(card()?.querySelector("[aria-label^='Remove']")).toBeTruthy());
    cleanup();
    const unknown = mountAs({ user: "omar@x.test" }, true);
    const card2 = () => unknown.container.querySelector("[data-rail-card='assignment']") as HTMLElement | null;
    await waitFor(() => expect(card2()?.textContent).toContain("omar"));
    await new Promise((r) => setTimeout(r, 50));
    expect(card2()!.querySelectorAll("li button").length).toBe(0);
    expect(card2()!.querySelector("[aria-label^='Remove'], [aria-label*='Done']")).toBeNull();
  });
});
