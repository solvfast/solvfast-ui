/**
 * P35 integration — FrappeForm with its default "⋯" menu (FrappeRecordMenu in FrappeFormView's `menu` slot) and its
 * Connections tab (FrappeConnections in `extraTabs`), on the SIMULATED backend (`createFixtureTransport`). Every server
 * answer comes from the in-memory simulator; permission decisions are its approximation. Nothing here ran against a
 * real Frappe site. Test names carry the Form audit row ids (docs/audit/p35/A-form.md).
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider, type FrappeProviderProps } from "../src/frappe/FrappeProvider";
import { readFrappeBoot } from "../src/frappe/services/boot";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import { FrappeForm, type FrappeFormProps } from "../src/frappe/form";
import { FrappeRecordPage } from "../src/frappe";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(cleanup);

const ALL = { read: 1, write: 1, create: 1, delete: 1, select: 1, report: 1, export: 1, import: 1, print: 1, email: 1, share: 1 } as const;
const SM: DocPerm = { role: "System Manager", permlevel: 0, ...ALL };
const DEAL: DocTypeMeta = {
  name: "Deal", autoname: "hash", title_field: "title", allow_rename: 1,
  permissions: [SM, { role: "Viewer", permlevel: 0, read: 1, select: 1 }],
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "email_id", fieldtype: "Data", options: "Email", label: "Email" },
  ],
  __dashboard: { fieldname: "deal", transactions: [{ label: "Activity", items: ["Deal Note"] }], non_standard_fieldnames: {}, internal_links: {} },
} as DocTypeMeta;
const DEAL_NOTE: DocTypeMeta = { name: "Deal Note", autoname: "hash", permissions: [SM], fields: [{ fieldname: "deal", fieldtype: "Link", options: "Deal", label: "Deal" }] };
const MEMO: DocTypeMeta = { name: "Memo", autoname: "hash", permissions: [SM], fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] };
const VISIT: DocTypeMeta = { name: "Visit", autoname: "hash", permissions: [SM], fields: [{ fieldname: "memo", fieldtype: "Link", options: "Memo", label: "Memo" }, { fieldname: "note", fieldtype: "Data", label: "Note" }] };
const T = "2026-11-02 09:00:00.000000";

function site(permissions: SimulatedPermissions = { user: "sara@x.org", roles: ["System Manager"] }) {
  return createFixtureTransport({
    meta: { Deal: [DEAL], "Deal Note": [DEAL_NOTE], Memo: [MEMO], Visit: [VISIT] },
    docs: {
      Deal: [{ doctype: "Deal", name: "D-1", title: "Big order", email_id: "client@x.org", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[],
      "Deal Note": [{ doctype: "Deal Note", name: "N-1", deal: "D-1" }, { doctype: "Deal Note", name: "N-2", deal: "D-1" }] as FrappeDoc[],
      Memo: [{ doctype: "Memo", name: "M-1", subject: "Hello", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[],
    },
  }, { permissions });
}
const calls = (t: FixtureTransport, method: string) => t.store.calls.filter((c) => c.method === method);

// 0.11.0 (fail closed): Connections need the host's `canRead` — these tests act as a host that may read every DocType,
// unless the test passes its own `canRead` / `false`
const withRead = (c: FrappeFormProps["connections"]): FrappeFormProps["connections"] =>
  c === false ? false : { canRead: () => true, ...(typeof c === "object" ? c : {}) };
function mount(t: FixtureTransport, props: Partial<FrappeFormProps> & { doctype?: string; name?: string } = {}, provider: Partial<FrappeProviderProps> = {}) {
  const client = createFrappeClient({ transport: t, files: t.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={client} queryClient={qc} session={t.store.session} serverMessages={false} {...provider}>
        <ThemeProvider><FrappeForm doctype="Deal" name="D-1" {...props} connections={withRead(props.connections)} /></ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
}
const menuButton = () => screen.findByRole("button", { name: "Menu" });
async function openMenu() {
  fireEvent.keyDown(await menuButton(), { key: "Enter" });
  return screen.findByRole("menu");
}
const pick = async (name: RegExp | string) => fireEvent.click(within(await openMenu()).getByRole("menuitem", { name }));
const labels = (menu: HTMLElement) => within(menu).getAllByRole("menuitem").map((m) => m.querySelector("span")!.textContent);
const titleInput = () => screen.findByLabelText("Title") as Promise<HTMLInputElement>;

describe("P35 integration — FrappeForm menu + connections (SIMULATED)", () => {
  it("FV.K3 FV.M1 the ⋯ menu and the Connections tab are on by default; menu={false} / connections={false} remove them; no dashboard → no tab", async () => {
    const t = site();
    const a = mount(t);
    await titleInput();
    expect(await menuButton()).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Connections" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Details" })).toBeTruthy();
    a.unmount();
    const b = mount(t, { menu: false, connections: false });
    await titleInput();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    b.unmount();
    mount(t, { doctype: "Memo", name: "M-1" });
    await screen.findByLabelText("Subject");
    expect(await menuButton()).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Connections" })).toBeNull();
  });

  it("FV.K3 FV.K16 a System Manager gets Desk's menu in the form, with no extra request for docinfo", async () => {
    const t = site();
    mount(t);
    await titleInput();
    const before = calls(t, "frappe.desk.form.load.getdoc").length + calls(t, "frappe.desk.form.load.get_docinfo").length;
    const menu = await openMenu();
    expect(labels(menu)).toEqual(["Print", "Email", "Links", "Duplicate", "Copy to Clipboard", "Rename", "Reload", "Delete", "Remind Me", "Undo", "Redo", "Customize", "New Deal"]);
    expect(calls(t, "frappe.desk.form.load.getdoc").length + calls(t, "frappe.desk.form.load.get_docinfo").length).toBe(before);
  });

  it("FV.K6r a host that ROUTES to the copy (menu.onOpened → its name, as documented) shows the copy, not an empty form (0.12.0-rc.1)", async () => {
    const t = site();
    const client = createFrappeClient({ transport: t, files: t.files });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function RoutingHost() {
      const [name, setName] = React.useState("D-1");
      return <FrappeForm doctype="Deal" name={name} menu={{ onOpened: (d) => setName(String(d.name)) }} connections={false} />;
    }
    render(<QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={t.store.session} serverMessages={false}>
      <ThemeProvider><RoutingHost /></ThemeProvider></FrappeProvider></QueryClientProvider>);
    await titleInput();
    await pick(/Duplicate/);
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("New Deal"));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect((await titleInput()).value).toBe("Big order");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("client@x.org");
  });

  it("FV.K6k acceptance D3: a host that REMOUNTS its record page per route (keyed by name) still shows the copy; saving it inserts the copy; a later new route is blank", async () => {
    const t = site();
    const client = createFrappeClient({ transport: t, files: t.files });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let go: (n: string) => void = () => {};
    let copyName = "";
    function KeyedHost() {
      const [name, setName] = React.useState("D-1");
      go = setName;
      // the Appliance app's router: `<RecordRoute key={doctype:name} …>` — every route is a fresh FrappeRecordPage
      return <FrappeRecordPage key={name} doctype="Deal" name={name} onBack={() => {}} viewFirst={false} connections={false}
        menu={{ onOpened: (d) => { copyName = String(d.name); setName(copyName); } }} onSaved={(d) => { if (d.name !== name) setName(String(d.name)); }} />;
    }
    render(<QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={t.store.session} serverMessages={false}>
      <ThemeProvider><KeyedHost /></ThemeProvider></FrappeProvider></QueryClientProvider>);
    await titleInput();
    await pick(/Duplicate/);
    await waitFor(() => expect(document.querySelector("[data-record-header]")?.textContent).toMatch(/New Deal/));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect((await titleInput()).value).toBe("Big order");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("client@x.org");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(t.store.docs.get("Deal")!.size).toBe(2));
    const created = [...t.store.docs.get("Deal")!.values()].find((d) => d.name !== "D-1")!;
    expect(created).toMatchObject({ title: "Big order", email_id: "client@x.org" });
    // the copy is not kept once saved: its own route, opened again, starts from the defaults
    expect(copyName).toMatch(/^new-deal-/);
    act(() => go(copyName));
    await waitFor(() => expect(document.querySelector("[data-record-header]")?.textContent).toMatch(/New Deal/));
    expect((await titleInput()).value).toBe("");
  });

  it("FV.K6 Duplicate opens the copy in the form (no request); saving it inserts a new Deal and keeps D-1", async () => {
    const t = site();
    const onOpened = vi.fn();
    mount(t, { menu: { onOpened } });
    await titleInput();
    const before = t.store.calls.length;
    await pick(/Duplicate/);
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("New Deal"));
    expect((await titleInput()).value).toBe("Big order");
    expect(onOpened).toHaveBeenCalledWith(expect.objectContaining({ doctype: "Deal", __islocal: 1, title: "Big order" }), "duplicate");
    expect(t.store.calls.slice(before).filter((c) => c.method !== "frappe.desk.form.load.getdoctype")).toEqual([]);
    // the copy's Connections tab asks to save first
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Connections" }), { button: 0 });
    expect(await screen.findByText("Save the document to see its connections.")).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Details" }), { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(t.store.docs.get("Deal")!.size).toBe(2));
    const created = [...t.store.docs.get("Deal")!.values()].find((d) => d.name !== "D-1")!;
    expect(created).toMatchObject({ title: "Big order", email_id: "client@x.org" });
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Big order"));
    expect(t.store.docs.get("Deal")!.get("D-1")).toBeDefined();
  });

  it("FV.K10 Reload re-reads the document from the server (getdoc) and shows the server's value", async () => {
    const t = site();
    mount(t);
    await titleInput();
    t.store.docs.get("Deal")!.get("D-1")!.title = "Changed on the server";
    t.store.docs.get("Deal")!.get("D-1")!.modified = "2026-11-03 10:00:00.000000";
    const n = calls(t, "frappe.desk.form.load.getdoc").length;
    await pick("Reload");
    await waitFor(() => expect(calls(t, "frappe.desk.form.load.getdoc").length).toBe(n + 1));
    await waitFor(async () => expect((await titleInput()).value).toBe("Changed on the server"));
  });

  it("FV.K14 Undo / Redo in the menu follow the form's history (controller undo / redo)", async () => {
    const t = site();
    mount(t);
    const input = await titleInput();
    let menu = await openMenu();
    expect(within(menu).getByRole("menuitem", { name: /Undo/ }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(menu, { key: "Escape" });
    fireEvent.change(input, { target: { value: "Bigger order" } });
    fireEvent.blur(input);
    await waitFor(() => expect(screen.getByText("Not Saved")).toBeTruthy());
    menu = await openMenu();
    expect(within(menu).getByRole("menuitem", { name: /Undo/ }).getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Undo/ }));
    await waitFor(async () => expect((await titleInput()).value).toBe("Big order"));
    menu = await openMenu();
    expect(within(menu).getByRole("menuitem", { name: /Redo/ }).getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Redo/ }));
    await waitFor(async () => expect((await titleInput()).value).toBe("Bigger order"));
  });

  it("FV.K4 Print opens FrappeFormPrint for the form's document (get_html_and_style preview)", async () => {
    const t = site();
    mount(t);
    await titleInput();
    await pick(/^Print/); // Run 1 C-81: the item now carries its Ctrl+P hint (name "Print Ctrl+P")
    const dlg = await screen.findByRole("dialog");
    await waitFor(() => expect(calls(t, "frappe.www.printview.get_html_and_style").length).toBeGreaterThan(0));
    expect(JSON.parse(String(calls(t, "frappe.www.printview.get_html_and_style")[0].args.doc))).toMatchObject({ doctype: "Deal", name: "D-1", title: "Big order" });
    expect(dlg.querySelector("iframe")).toBeTruthy();
  });

  it("FV.K5 Email opens FrappeEmailComposer prefilled from the document; sending records a Communication", async () => {
    const t = site();
    mount(t);
    await titleInput();
    await pick(/Email/);
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("client@x.org")).toBeTruthy();
    fireEvent.click(within(dlg).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(calls(t, "frappe.core.doctype.communication.email.make").length).toBe(1));
    expect([...(t.store.docs.get("Communication")?.values() ?? [])][0]).toMatchObject({ reference_doctype: "Deal", reference_name: "D-1" });
  });

  it("FV.K12 FV.M3 Links switches to the Connections tab, which counts the linked Deal Notes (get_open_count)", async () => {
    const t = site();
    const onOpenList = vi.fn();
    mount(t, { connections: { onOpenList } });
    await titleInput();
    await pick("Links");
    const panel = await waitFor(() => { const p = document.querySelector("[data-extra-tab-panel='connections']"); expect(p).toBeTruthy(); return p as HTMLElement; });
    await waitFor(() => expect(calls(t, "frappe.desk.notifications.get_open_count").length).toBe(1));
    fireEvent.click(await within(panel).findByRole("button", { name: /Deal Note/ }));
    expect(onOpenList).toHaveBeenCalledWith("Deal Note", { deal: "D-1" });
  });

  it("R3C.1 rc.3 D-A3 connections.hideWhenEmpty: the tab only once real counts show linked records; none → no tab; canRead hiding every group → no tab", async () => {
    const t = site();
    mount(t, { connections: { hideWhenEmpty: true } });
    await titleInput();
    await waitFor(() => expect(calls(t, "frappe.desk.notifications.get_open_count").length).toBe(1));
    expect(await screen.findByRole("tab", { name: /Connections/ })).toBeTruthy();
    cleanup();
    const t2 = site();
    t2.store.docs.get("Deal Note")!.clear();
    mount(t2, { connections: { hideWhenEmpty: true } });
    await titleInput();
    await waitFor(() => expect(calls(t2, "frappe.desk.notifications.get_open_count").length).toBe(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByRole("tab", { name: /Connections/ })).toBeNull();
    cleanup();
    const t3 = site();
    mount(t3, { connections: { canRead: () => false } });
    await titleInput();
    expect(screen.queryByRole("tab", { name: /Connections/ })).toBeNull();
    expect(calls(t3, "frappe.desk.notifications.get_open_count")).toHaveLength(0);
  });

  it("FV.K15 New opens a new Deal in the form; a host onNew replaces it", async () => {
    const t = site();
    const a = mount(t);
    await titleInput();
    await pick(/New Deal/);
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("New Deal"));
    expect((await titleInput()).value).toBe("");
    a.unmount();
    const onNew = vi.fn();
    mount(t, { menu: { onNew } });
    await titleInput();
    await pick(/New Deal/);
    expect(onNew).toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Big order");
  });

  it("FV.K16 options pass through: exclude drops entries, extra adds the host's own; a node replaces the menu", async () => {
    const t = site();
    const run = vi.fn();
    const a = mount(t, { menu: { exclude: ["print", "email", "customize"], extra: [{ id: "x", label: "Send to ERP", onSelect: run }] } });
    await titleInput();
    const menu = await openMenu();
    expect(labels(menu)).not.toContain("Print");
    expect(labels(menu)).not.toContain("Customize");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Send to ERP" }));
    expect(run).toHaveBeenCalled();
    a.unmount();
    mount(t, { menu: <button type="button">Own menu</button> });
    await titleInput();
    expect(screen.getByRole("button", { name: "Own menu" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
  });

  it("FV.K16 permission negative: a Viewer (read only) gets no Print, Email, Customize or New; Duplicate, Rename, Delete disabled with the reason", async () => {
    const t = site({ user: "viv@x.org", roles: ["Viewer"] });
    mount(t);
    await titleInput();
    const menu = await openMenu();
    const l = labels(menu);
    for (const x of ["Print", "Email", "Customize", "New Deal"]) expect(l).not.toContain(x);
    const off = within(menu).getAllByRole("menuitem").filter((m) => m.hasAttribute("data-denied")).map((m) => m.querySelector("span")!.textContent);
    expect(off).toEqual(expect.arrayContaining(["Duplicate", "Rename", "Delete"]));
    expect(l).toEqual(expect.arrayContaining(["Links", "Copy to Clipboard", "Reload"]));
  });
});

describe("P35 integration — FrappeProvider user defaults reach new documents (SIMULATED)", () => {
  const boot = readFrappeBoot({ user: "sara@x.org", roles: ["System Manager"], defaults: { Memo: "M-1" } })!;
  const memo = () => screen.findByRole("combobox", { name: /Memo/ }) as Promise<HTMLInputElement>;
  it("FV.E2 FV.D8 boot user defaults pre-fill a new document's Link without newDocDefaults; userDefaults={false} opts out", async () => {
    const t = site();
    const a = mount(t, { doctype: "Visit", name: undefined }, { boot, session: t.store.session });
    await waitFor(async () => expect((await memo()).value).toBe("M-1"));
    a.unmount();
    const b = mount(t, { doctype: "Visit", name: undefined }, { boot, session: t.store.session, userDefaults: false });
    await memo();
    await new Promise((r) => setTimeout(r, 50));
    expect((await memo()).value).toBe("");
    b.unmount();
    // the form's own newDocDefaults.userDefaults still win
    mount(t, { doctype: "Visit", name: undefined, newDocDefaults: { userDefaults: {} } }, { userDefaults: { Memo: "M-1" } });
    await memo();
    await new Promise((r) => setTimeout(r, 50));
    expect((await memo()).value).toBe("");
  });
});

// Run 1 · C-81…C-84: FrappeForm binds the menu's shortcuts (Desk form.js:166-171, 1286-1295; toolbar.js:412-471);
// C-67: the title opens the title / rename dialog (update_document_title). SIMULATED.
describe("Run 1 C-81…C-84 form shortcuts and C-67 title dialog (SIMULATED)", () => {
  const key = (k: string, o: KeyboardEventInit = {}) => fireEvent.keyDown(document.body, { key: k, ...o });
  it("Ctrl+P opens Print, Ctrl+E the e-mail composer, Shift+D a duplicate, Shift+Ctrl+D asks before deleting", async () => {
    const t = site();
    mount(t);
    await titleInput();
    key("p", { ctrlKey: true });
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await waitFor(() => expect(calls(t, "frappe.www.printview.get_html_and_style").length).toBeGreaterThan(0));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    key("e", { ctrlKey: true });
    expect((await screen.findByRole("dialog")).textContent).toMatch(/New Email[\s\S]*D-1/);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    key("D", { shiftKey: true, ctrlKey: true });
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm.textContent).toContain("D-1");
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls(t, "frappe.client.delete")).toHaveLength(1));
  });
  it("Shift+D opens the copy in the form (a new, unsaved document)", async () => {
    const t = site();
    mount(t);
    await titleInput();
    key("D", { shiftKey: true });
    await waitFor(() => expect(screen.getAllByText(/New Deal|Not Saved/).length).toBeGreaterThan(0));
  });
  it("0.12.0-rc.1: Shift+R opens Remind Me and Ctrl+B opens a new document — the hints the menu shows are bound; a reader gets no Ctrl+B", async () => {
    const t = site();
    const a = mount(t);
    await titleInput();
    key("R", { shiftKey: true });
    expect((await screen.findByRole("dialog")).textContent).toMatch(/Remind/i);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    key("b", { ctrlKey: true });
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("New Deal"));
    a.unmount(); cleanup();
    const r = site({ user: "v@x.org", roles: ["Viewer"] });
    mount(r);
    await screen.findAllByText("Big order");
    key("b", { ctrlKey: true });
    await new Promise((res) => setTimeout(res, 50));
    expect(screen.queryByText("New Deal")).toBeNull();
  });
  it("NEGATIVE: not inside a text field; not with hotkeys={false}; a reader gets no Delete / Duplicate", async () => {
    const t = site();
    const a = mount(t);
    const box = await titleInput();
    fireEvent.keyDown(box, { key: "p", ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    a.unmount();
    mount(t, { hotkeys: false });
    await titleInput();
    key("p", { ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
    const r = site({ user: "v@x.org", roles: ["Viewer"] });
    mount(r);
    await screen.findAllByText("Big order");
    key("D", { shiftKey: true, ctrlKey: true });
    key("D", { shiftKey: true });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(calls(r, "frappe.client.delete")).toHaveLength(0);
  });
  it("C-67 the title opens the dialog: a new title and a new name go to update_document_title; onRenamed gets the name", async () => {
    const t = site();
    const renamed: string[] = [];
    mount(t, { onRenamed: (n) => renamed.push(n) });
    await titleInput();
    fireEvent.click(document.querySelector("[data-title-edit]")!);
    const dlg = await screen.findByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Title"), { target: { value: "Bigger order" } });
    fireEvent.change(within(dlg).getByLabelText("New Name"), { target: { value: "D-9" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Rename" }));
    await waitFor(() => expect(calls(t, "frappe.model.rename_doc.update_document_title")).toHaveLength(1));
    expect(calls(t, "frappe.model.rename_doc.update_document_title")[0]!.args).toMatchObject({ doctype: "Deal", docname: "D-1", name: "D-9", title: "Bigger order" });
    await waitFor(() => expect(renamed).toEqual(["D-9"]));
    expect(t.store.docs.get("Deal")?.get("D-9")?.title).toBe("Bigger order");
  });
  it("NEGATIVE: a reader gets a plain title (no dialog)", async () => {
    const r = site({ user: "v@x.org", roles: ["Viewer"] });
    mount(r);
    await screen.findAllByText("Big order");
    expect(document.querySelector("[data-title-edit]")).toBeNull();
  });
});
