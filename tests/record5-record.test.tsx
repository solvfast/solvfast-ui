/**
 * 0.12.0-record.5 (record stream) — the consolidated record page on the SIMULATOR (createFixtureTransport + sayrHandlers;
 * never a real site): Customize sections with order (7.1), History vs Activity (7.2), the one Sayr transition controller
 * with confirmations / required fields / conditions (7.3), the page padding (7.6), a new record under unknown rights, and
 * the Desk sidebar as an adapter of the rail's sections (B).
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, sayrHandlers, type SimSayrTransition } from "../src/frappe/testing";
import { FrappeRecordPage } from "../src/frappe";
import { SayrRecordPage, TRANSITION_METHOD } from "../src/sayr";
import { RecordPage, RecordRail, RecordRailCustomizeList, applyRecordRailOrder, recordRailStorageName, recordRailOrderStorageName, type RecordRailSectionDef } from "../src/record";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1 },
  { role: "Reader", permlevel: 0, read: 1 },
];
const META: DocTypeMeta = {
  name: "Support Case", autoname: "hash", title_field: "subject", permissions: PERMS, track_changes: 1,
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "resolution_note", fieldtype: "Small Text", label: "Resolution Note" },
    { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 },
  ],
};
const DOC = { doctype: "Support Case", name: "SC-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams", workflow_state: "New" } as FrappeDoc;

function site(transitions: SimSayrTransition[], o: { roles?: string[]; listBlocked?: boolean; failMethod?: string } = {}) {
  const t = createFixtureTransport({ meta: { "Support Case": [META] }, docs: { "Support Case": [DOC] } }, {
    permissions: { user: o.roles ? "u@x.test" : "Administrator", roles: o.roles ?? ["System Manager"] },
    handlers: {
      ...sayrHandlers({ listBlocked: o.listBlocked, doctypes: { "Support Case": { lifecycle: {
        states: [{ key: "new", en: "New", ar: "جديد", phase: "open" }, { key: "wip", en: "In Progress", ar: "قيد المعالجة", phase: "open" }, { key: "done", en: "Resolved", ar: "تم الحل", phase: "closed" }],
        transitions,
      } } } }),
      ...(o.failMethod ? { [o.failMethod]: () => { throw Object.assign(new Error("boom"), { status: 500 }); } } : {}),
    },
  });
  return t;
}
function mountSayr(transport: ReturnType<typeof createFixtureTransport>, props: Partial<React.ComponentProps<typeof SayrRecordPage>> = {}, roles: string[] = ["System Manager"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} session={{ user: roles.includes("System Manager") ? "Administrator" : "u@x.test", roles }}>
          <SayrRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} {...props} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
const card = (id: string) => document.querySelector(`[data-rail-card="${id}"]`) as HTMLElement | null;
const lifecycleReady = () => waitFor(() => { if (!card("lifecycle")?.querySelector("[data-lifecycle-rail]")) throw new Error("no lifecycle yet"); });
const nextButton = (label: RegExp) => waitFor(() => within(card("lifecycle")!).getByRole("button", { name: label }));
/** Wait for an element (waitFor retries only on a throw). */
const el = (selector: string) => waitFor(() => { const e = document.querySelector(selector) as HTMLElement | null; if (!e) throw new Error(`no ${selector}`); return e; });
const transitions = (t: ReturnType<typeof createFixtureTransport>) => t.store.calls.filter((c) => c.method === TRANSITION_METHOD);

// ---- 7.1 Customize sections: show / hide AND order -------------------------------------------------------------------------
describe("R5.customize — Customize sections: show / hide and order, saved, the existing storage format", () => {
  const SECTIONS: RecordRailSectionDef[] = ["a", "b", "c"].map((id) => ({ id, label: id.toUpperCase(), render: () => <div data-rail-card={id}>{id}</div> }));
  it("R5.customize.order applyRecordRailOrder: the saved order first; a section not saved keeps its place after its predecessor", () => {
    expect(applyRecordRailOrder(["a", "b", "c"], undefined)).toEqual(["a", "b", "c"]);
    expect(applyRecordRailOrder(["a", "b", "c"], ["c", "a"])).toEqual(["c", "a", "b"]);
    expect(applyRecordRailOrder(["a", "b", "c", "d"], ["c", "x", "a", "b"])).toEqual(["c", "d", "a", "b"]); // d follows c, its predecessor
    expect(applyRecordRailOrder(["n", "a", "b"], ["b", "a"])).toEqual(["n", "b", "a"]);
  });
  it("R5.customize.list Move up / Move down (accessible names) and drag-and-drop reorder; show / hide unchanged", () => {
    let order: string[] = [];
    let toggled = "";
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><RecordRailCustomizeList heading="Visible sections" options={SECTIONS.map((s) => ({ id: s.id, label: String(s.label) }))}
      visible={new Set(["a", "b", "c"])} onToggle={(id) => { toggled = id; }} onReorder={(ids) => { order = ids; }} /></ThemeProvider>);
    expect((screen.getByRole("button", { name: "Move A up" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Move C down" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Move A down" }));
    expect(order).toEqual(["b", "a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: "Move C up" }));
    expect(order).toEqual(["a", "c", "b"]);
    const row = (id: string) => document.querySelector(`[data-rail-option="${id}"]`) as HTMLElement;
    fireEvent.dragStart(row("c"));
    fireEvent.dragOver(row("a"));
    fireEvent.drop(row("a"));
    expect(order).toEqual(["c", "a", "b"]);
    fireEvent.click(document.querySelector("[data-rail-toggle='b']")!);
    expect(toggled).toBe("b");
  });
  it("R5.customize.storage the hidden list keeps its format (a JSON array under sf-record-rail:<key>); the order is kept beside it; a record.4 store reads as before", () => {
    const key = recordRailStorageName("Deal");
    window.localStorage.setItem(key, JSON.stringify(["b"])); // written by record.4
    const ui = () => render(<ThemeProvider defaultLanguage="en" storageKeys={null}><RecordRail sections={SECTIONS} storageKey="Deal" /></ThemeProvider>);
    const first = ui();
    const ids = () => [...document.querySelectorAll("[data-rail-card]")].map((e) => e.getAttribute("data-rail-card"));
    expect(ids()).toEqual(["a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: /Customize sections/ }));
    // the list holds the hidden B too (it can be shown again): C moves above B, then above A
    fireEvent.click(screen.getByRole("button", { name: "Move C up" }));
    fireEvent.click(screen.getByRole("button", { name: "Move C up" }));
    expect(ids()).toEqual(["c", "a"]);
    expect(JSON.parse(window.localStorage.getItem(key)!)).toEqual(["b"]);
    expect(JSON.parse(window.localStorage.getItem(recordRailOrderStorageName(key))!).slice(0, 3)).toEqual(["c", "a", "b"]);
    first.unmount();
    ui();
    expect(ids()).toEqual(["c", "a"]);
  });
  it("R5.customize.menu FrappeRecordPage: ⋯ Customize sections opens ONE dialog with show / hide and order; the rail follows; desktop and phone use the same dialog", async () => {
    const t = site([{ key: "start", from: "new", to: "wip", en: "Start Work" }]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(card("attachments")).toBeTruthy());
    expect(document.querySelector("[data-rail-customize-button]")).toBeNull(); // no standalone button (record.4)
    const order = () => [...document.querySelectorAll("[data-record-rail] [data-rail-card]")].map((e) => e.getAttribute("data-rail-card")).filter((id) => id !== "lifecycle");
    const more = screen.getAllByRole("button").find((b) => /More|Menu|⋯/i.test(b.getAttribute("aria-label") ?? ""))!;
    fireEvent.keyDown(more, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Customize sections/ }));
    const dialog = await el("[data-rail-customize-dialog]");
    const listed = [...dialog.querySelectorAll("[data-rail-option]")].map((e) => e.getAttribute("data-rail-option")!);
    expect(listed.slice(0, 2)).toEqual(order().slice(0, 2)); // the dialog lists the rail's order
    const second = listed[1]!;
    fireEvent.click(within(dialog).getAllByRole("button", { name: /^Move .* up$/ }).find((b) => b.getAttribute("data-rail-move-up") === second)!);
    await waitFor(() => expect(order()[0]).toBe(second));
    fireEvent.click(dialog.querySelector(`[data-rail-toggle="${second}"]`)!);
    await waitFor(() => expect(card(second)).toBeNull());
    expect(JSON.parse(window.localStorage.getItem("sf-record-rail:Support Case")!)).toEqual([second]);
  });
});

// ---- 7.2 History vs Activity ------------------------------------------------------------------------------------------------
describe("R5.tabs — History and Activity have distinct responsibilities", () => {
  it("R5.tabs.history History: the record's story — comments with the comment box, changes, filters; no e-mails. Activity: the e-mails only — no comments, no comment box", async () => {
    const t = site([]);
    t.store.comments.set("C-1", { doctype: "Comment", name: "C-1", comment_type: "Comment", reference_doctype: "Support Case", reference_name: "SC-1", content: "<p>Internal note</p>", owner: "Administrator", creation: T, modified: T } as FrappeDoc);
    const comms = t.store.docs.get("Communication") ?? t.store.docs.set("Communication", new Map()).get("Communication")!;
    comms.set("COM-1", { doctype: "Communication", name: "COM-1", communication_type: "Communication", communication_medium: "Email", sent_or_received: "Received", reference_doctype: "Support Case", reference_name: "SC-1", subject: "Customer mail", content: "<p>Hello from the customer</p>", sender: "c@x.test", creation: T, modified: T, owner: "Administrator" } as FrappeDoc);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /History/ }));
    const history = await el("[data-record-history]");
    await waitFor(() => expect(within(history).getByText(/Internal note/)).toBeTruthy());
    expect(within(history).queryByText(/Hello from the customer/)).toBeNull();
    expect(history.querySelector("[contenteditable=true], textarea")).toBeTruthy(); // the comment box
    expect(within(history).getByRole("button", { name: /Changes/ })).toBeTruthy(); // the filter
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Activity/ }));
    const activity = await el("[data-record-activity]");
    await waitFor(() => expect(within(activity).getAllByText(/Hello from the customer|Customer mail/).length).toBeGreaterThan(0));
    expect(within(activity).queryByText(/Internal note/)).toBeNull();
    expect(activity.querySelector("[contenteditable=true], textarea")).toBeNull();
  });
  it("R5.tabs.labels ar: About · History · Activity read النبذة / السجل / النشاط (History no longer 'سجل النشاط')", async () => {
    const { recordPageAr } = await import("../src/theme/messages-ws/recordPage");
    expect(recordPageAr.rpHistory).toBe("السجل");
    expect(recordPageAr.rpActivity).toBe("النشاط");
    expect(recordPageAr.rpHistory).not.toBe(recordPageAr.rpActivity);
  });
});

// ---- 7.3 the one Sayr transition controller ---------------------------------------------------------------------------------
describe("R5.lc — useSayrLifecycle: the complete transition contract (toolbar and rail)", () => {
  it("R5.lc.confirm a transition that asks first: no request until Continue; Cancel sends nothing; then the record and both surfaces show the new state", async () => {
    const t = site([{ key: "start", from: "new", to: "wip", en: "Start Work", confirm: "Start work on this case?" }]);
    mountSayr(t);
    await lifecycleReady();
    fireEvent.click(await nextButton(/Start Work/));
    const dialog = await el("[data-lifecycle-move-dialog='start']");
    expect(within(dialog).getByText("Start work on this case?")).toBeTruthy();
    expect(transitions(t)).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.querySelector("[data-lifecycle-move-dialog]")).toBeNull());
    expect(transitions(t)).toHaveLength(0);
    // from the toolbar's Actions: the same controller, the same question
    const toolbar = document.querySelector("[data-record-toolbar]") as HTMLElement;
    fireEvent.keyDown(within(toolbar).getByRole("button", { name: /Actions/ }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Start Work/ }));
    const again = await el("[data-lifecycle-move-dialog='start']");
    fireEvent.click(again.querySelector("[data-lifecycle-move-confirm]")!);
    await waitFor(() => expect(transitions(t)).toHaveLength(1));
    await waitFor(() => expect(t.store.docs.get("Support Case")!.get("SC-1")!.workflow_state).toBe("In Progress"));
    await waitFor(() => expect(within(document.querySelector("[data-record-header]") as HTMLElement).getByText("In Progress")).toBeTruthy());
    await waitFor(() => expect(card("lifecycle")!.textContent).toMatch(/Moved to In Progress/));
  });
  it("R5.lc.fields required fields: asked with DS fields, validated (empty → message, no request), saved with set_value, THEN the move runs", async () => {
    const t = site([{ key: "resolve", from: "new", to: "done", en: "Resolve", requiredFields: [{ field: "resolution_note", label: "Resolution Note" }] }]);
    mountSayr(t);
    await lifecycleReady();
    fireEvent.click(await nextButton(/Resolve/));
    const dialog = await el("[data-lifecycle-move-dialog='resolve']");
    const field = within(dialog).getByLabelText(/Resolution Note/);
    fireEvent.click(dialog.querySelector("[data-lifecycle-move-confirm]")!);
    await waitFor(() => expect(within(dialog).getByText("Resolution Note is required")).toBeTruthy());
    expect(transitions(t)).toHaveLength(0);
    expect(t.store.calls.filter((c) => c.method === "frappe.client.set_value")).toHaveLength(0);
    fireEvent.change(field, { target: { value: "Replaced the roller" } });
    fireEvent.blur(field);
    fireEvent.click(dialog.querySelector("[data-lifecycle-move-confirm]")!);
    await waitFor(() => expect(transitions(t)).toHaveLength(1));
    const order = t.store.calls.map((c) => c.method).filter((m) => m === "frappe.client.set_value" || m === TRANSITION_METHOD);
    expect(order).toEqual(["frappe.client.set_value", TRANSITION_METHOD]);
    const saved = t.store.docs.get("Support Case")!.get("SC-1")!;
    expect(saved.resolution_note).toBe("Replaced the roller");
    expect(saved.workflow_state).toBe("Resolved");
  });
  it("R5.lc.blocked a transition whose condition is not met shows disabled with the reason; nothing is sent", async () => {
    const t = site([{ key: "start", from: "new", to: "wip", en: "Start Work", condition: (d) => !!d.resolution_note, conditionText: "Resolution Note is set" }], { listBlocked: true });
    mountSayr(t);
    await lifecycleReady();
    // shown, not a button (a disabled way forward is plain text), with the reason
    const row = await el("[data-rail-card='lifecycle'] [data-next='row']");
    expect(row.textContent).toMatch(/Start Work/);
    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(row.getAttribute("title")).toMatch(/condition.*Resolution Note is set/);
    expect(within(card("lifecycle")!).queryByRole("button", { name: /Start Work/ })).toBeNull();
    fireEvent.click(within(row).getByText(/Start Work/));
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(transitions(t)).toHaveLength(0);
  });
  it("R5.lc.error a server failure is said, never reported as a success; the state does not change", async () => {
    const t = site([{ key: "start", from: "new", to: "wip", en: "Start Work" }], { failMethod: TRANSITION_METHOD });
    mountSayr(t);
    await lifecycleReady();
    fireEvent.click(await nextButton(/Start Work/));
    await waitFor(() => expect(card("lifecycle")!.querySelector("[role=alert]")).toBeTruthy());
    expect(card("lifecycle")!.textContent).not.toMatch(/Moved to/);
    expect(t.store.docs.get("Support Case")!.get("SC-1")!.workflow_state).toBe("New");
  });
  it("R5.lc.sim the simulator refuses a move with an empty required field or an unmet condition (server side of the contract)", async () => {
    const t = site([{ key: "resolve", from: "new", to: "done", en: "Resolve", requiredFields: ["resolution_note"] }]);
    await expect(t(TRANSITION_METHOD, { doctype: "Support Case", name: "SC-1", transition_key: "resolve" })).rejects.toBeTruthy();
    expect(t.store.docs.get("Support Case")!.get("SC-1")!.workflow_state).toBe("New");
  });
  it("R5.lc.unknown unknown roles: no Actions, no transition offered (fail closed)", async () => {
    const t = site([{ key: "start", from: "new", to: "wip", en: "Start Work", confirm: true }]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "someone@x.test" }}>
            <SayrRecordPage doctype="Support Case" name="SC-1" />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await lifecycleReady();
    expect(within(card("lifecycle")!).queryByRole("button", { name: /Start Work/ })).toBeNull();
    expect(within(document.querySelector("[data-record-toolbar]") as HTMLElement).queryByRole("button", { name: /Actions/ })).toBeNull();
  });
});

// ---- 7.6 padding ------------------------------------------------------------------------------------------------------------
describe("R5.pad — the record page's padding is decided once (RecordPage `padding`)", () => {
  it("R5.pad.1 RecordPage pads by default and is flush with padding={false} (no class override needed)", () => {
    const a = render(<ThemeProvider defaultLanguage="en" storageKeys={null}><RecordPage>x</RecordPage></ThemeProvider>);
    expect((a.container.querySelector("[data-record-page]") as HTMLElement).className).toMatch(/var\(--sf-page-px/);
    a.unmount();
    const b = render(<ThemeProvider defaultLanguage="en" storageKeys={null}><RecordPage padding={false}>x</RecordPage></ThemeProvider>);
    const root = b.container.querySelector("[data-record-page]") as HTMLElement;
    expect(root.className).not.toMatch(/--sf-page-p/);
    expect(root.getAttribute("data-record-padding")).toBe("none");
  });
  it("R5.pad.2 SayrRecordPage pagePadding maps to it; the loading state is drawn inside the one padded frame", async () => {
    const t = site([]);
    mountSayr(t, { pagePadding: false });
    const root = await el("[data-record-page]");
    expect(root.getAttribute("data-record-padding")).toBe("none");
    expect(root.className).not.toMatch(/md:p-0/);
    cleanup();
    mountSayr(site([]));
    const padded = await el("[data-record-page]");
    expect(padded.className).toMatch(/var\(--sf-page-px/);
    expect(padded.querySelectorAll("[data-record-page]")).toHaveLength(0);
  });
  it("R5.pad.3 a 403 on the record is drawn inside the page (one padding), not as a second padded frame", async () => {
    const t = site([], { roles: ["Nobody"] });
    mountSayr(t, {}, ["Nobody"]);
    const root = await el("[data-record-page]");
    await waitFor(() => expect(root.querySelector("[role=alert], [data-frappe-error]")).toBeTruthy());
    expect(root.querySelectorAll("[data-record-page]")).toHaveLength(0);
  });
  it("R5.pad.4 a 403 / not-found record shows ONLY the state: no rail, no rail cards, no record_page error line (Sayr and Frappe bindings)", async () => {
    const t = site([], { roles: ["Nobody"] });
    mountSayr(t, {}, ["Nobody"]);
    const root = await el("[data-record-page]");
    await waitFor(() => expect(root.querySelector("[role=alert], [data-frappe-error]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector("[data-record-rail], [data-rail-card], [data-rail-loading]")).toBeNull();
    expect(document.body.textContent).not.toMatch(/No lifecycle on this type/);
    cleanup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: site([]) })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Support Case" name="SC-404" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    const root2 = await el("[data-record-page]");
    await waitFor(() => expect(root2.querySelector("[role=alert], [data-frappe-error], [data-not-found]") ?? root2.textContent?.match(/not found|Not found/)).toBeTruthy());
    await new Promise((r) => setTimeout(r, 100));
    expect(document.querySelector("[data-record-rail], [data-rail-card], [data-rail-loading]")).toBeNull();
  });
  it("R5.pad.6 RecordPage `state` (every binding's 403 / not-found): only Back, the header and the state — no rail, no aside, no tabs, no actions", async () => {
    const rail = { sections: [{ id: "a", label: "A", render: () => <div data-rail-card="a">a</div> }] };
    const { container } = render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <RecordPage back={{ label: "Back", onClick: () => {} }} header={<h1>Deal</h1>} actions={<button>Act</button>} rail={rail} aside={<p>aside</p>}
          tabs={{ value: "x", onValueChange: () => {}, tabs: [{ value: "x", label: "X" }, { value: "y", label: "Y" }] }}
          state={<div role="alert">Not permitted</div>}>
          <p>record body</p>
        </RecordPage>
      </ThemeProvider>,
    );
    expect(container.querySelector("[data-record-state]")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Not permitted");
    expect(screen.getByText("Deal")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Back/ })).toBeTruthy();
    for (const gone of ["record body", "aside", "a"]) expect(screen.queryByText(gone)).toBeNull();
    expect(screen.queryByRole("button", { name: "Act" })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(container.querySelector("[data-record-rail]")).toBeNull();
  });
  it("R5.pad.5 a copy still in the query cache does not survive a 403: the page shows only the refusal (the showcase's Rights: Denied after Known)", async () => {
    let deny = false;
    const base = site([]);
    const transport = (async (m: string, a: Record<string, unknown>) => {
      if (deny && (m === "frappe.desk.form.load.getdoc" || m.includes("record_page"))) throw Object.assign(new Error("No permission for Support Case"), { status: 403, exc_type: "PermissionError" });
      return base(m, a);
    }) as unknown as typeof base;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (k: string) => (
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport })} queryClient={qc} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <SayrRecordPage key={k} doctype="Support Case" name="SC-1" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
    const r = render(ui("a"));
    await el("[data-rail-card='lifecycle']");
    deny = true;
    r.rerender(ui("b"));
    await act(async () => { await qc.invalidateQueries(); });
    await waitFor(() => expect(document.querySelector("[data-record-page] [role=alert], [data-record-page] [data-frappe-error]")).toBeTruthy());
    await waitFor(() => expect(document.querySelector("[data-record-rail], [data-rail-card]")).toBeNull());
    expect(document.body.textContent).not.toMatch(/No lifecycle on this type/);
  });
});

// ---- the DS gap from the demo app: a new record under unknown rights fails closed ----------------------------------------
describe("R5.new — a NEW record while the rights are unknown fails closed", () => {
  const mountNew = (session: { user: string; roles?: string[] }) => {
    const t = createFixtureTransport({ meta: { "Support Case": [META] }, docs: { "Support Case": [] } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={session}>
            <FrappeRecordPage doctype="Support Case" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    return t;
  };
  it("R5.new.unknown unknown roles: no Save, no editable field, no insert possible", async () => {
    const t = mountNew({ user: "someone@x.test" });
    // the page says why (no blank read-only form, no "Not Saved"), inside the one padded frame
    const note = await el("[data-record-page] [data-record-create-blocked='unknown']");
    expect(note.textContent).toMatch(/rights are not known/);
    expect(document.querySelector("[data-form-fields]")).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
    expect(document.querySelector("[data-form-fields] input:not([disabled]):not([readonly]), [data-form-fields] textarea:not([disabled]):not([readonly])")).toBeNull();
    expect(t.store.calls.filter((c) => c.method === "frappe.client.insert" || c.method === "frappe.desk.form.save.savedocs")).toHaveLength(0);
  });
  it("R5.new.denied known rights without create: the page says so; no form", async () => {
    const t = createFixtureTransport({ meta: { "Support Case": [META] }, docs: { "Support Case": [] } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "r@x.test", roles: ["Reader"] }}>
            <FrappeRecordPage doctype="Support Case" onBack={() => {}} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await el("[data-record-create-blocked='denied']");
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
  });
  it("R5.new.known known create right: Save offered and the fields editable (unchanged)", async () => {
    mountNew({ user: "Administrator", roles: ["System Manager"] });
    await waitFor(() => expect(screen.getByRole("button", { name: /^Save/ })).toBeTruthy());
    expect(document.querySelector("[data-form-fields] input:not([disabled]):not([readonly])")).toBeTruthy();
  });
});

