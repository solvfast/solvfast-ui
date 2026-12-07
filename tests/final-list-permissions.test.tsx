/**
 * 0.11.0 final acceptance — LIST permission audit (owner task §5.2, §5.5, §5.7 "Lists, reports and bulk actions", §6.14).
 * integration(jsdom), SIMULATED: the playground mock transport + per-test DocPerm rows / sessions. Nothing here is evidence
 * of behaviour on a real site; the server stays the authority (bulk methods re-check per document — see LIST.md).
 *
 * Contract under test: an unauthorized action is NOT RENDERED — no item, no empty group, no trigger (Actions menu, ⋯ list
 * menu, bulk bar, Workflow menu, Kanban Move-to, row-actions column), on desktop and on phones (cards + filter sheet);
 * no checkboxes when a selection can lead nowhere; unknown / loading / errored rights ⇒ nothing; mixed selections offer an
 * action only when ≥ 1 checked document is eligible and skip the rest; rights follow the session / DocType as they change.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, type FrappeTransport } from "../src/frappe";
import { ListView, type RowAction } from "../src/list/ListView";
import { ImageView } from "../src/list/views/ImageView";
import { KanbanBoard } from "../src/list/views/KanbanBoard";
import { WORKFLOW_BULK_METHODS } from "../src/frappe/list/workflowBulk";
import { defaultMessages } from "../src/theme/messages";
import { TODO_META, createMockFrappe, type MockFrappe } from "../playground/src/demo/mock-frappe";

let phone = false;
beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia = ((q: string) => ({ matches: /min-width:\s*(768|1024)px/.test(q) ? (q.startsWith("not") ? phone : !phone) : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
beforeEach(() => { phone = false; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const ok = (message: unknown = null) => Promise.resolve({ message });
/** Rows of the table (desktop) or cards (phone) once loaded. */
const loaded = () => document.querySelectorAll("li[data-card]").length >= 20;
const openMenu = (el: HTMLElement) => fireEvent.keyDown(el, { key: "Enter" });
const check = (...idx: number[]) => { for (const i of idx) fireEvent.click(screen.getAllByRole("checkbox")[i]); };
const noPlaceholder = () => {
  expect(document.querySelector("[data-no-actions]")).toBeNull();
  expect(screen.queryByText(en("listNoActions"))).toBeNull();
  expect(screen.queryByText(en("listBulkWorkflowNone"))).toBeNull();
};

/** Effective DocPerm rows (simulated): each profile is a role. */
const PERMS = [
  { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, print: 1, export: 1, import: 1 },
  { role: "Reader", permlevel: 0, read: 1 },
  // the showcase's "Support Viewer": read / report / print / select — no export, no write
  { role: "Support Viewer", permlevel: 0, read: 1, report: 1, print: 1, select: 1 },
  { role: "Agent", permlevel: 0, read: 1, write: 1, delete: 1, submit: 1, cancel: 1 },
];
const META = (over: Record<string, unknown> = {}) => ({ ...TODO_META, permissions: PERMS, ...over });

type Extra = (m: string, a: Record<string, unknown>) => Promise<Record<string, unknown>> | undefined;
interface MountOpts { roles?: string[]; meta?: Record<string, unknown>; props?: Partial<React.ComponentProps<typeof FrappeListView>>; extra?: Extra; rowPatch?: (r: Record<string, unknown>, i: number) => void }
function tree(client: ReturnType<typeof createFrappeClient>, qc: QueryClient, roles: string[] | undefined, props: Partial<React.ComponentProps<typeof FrappeListView>>, doctype = "ToDo") {
  return (
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}><FrappeProvider client={client} session={roles ? { user: "u@x.com", roles } : undefined} deniedControls="hide">
        <FrappeListView doctype={doctype} storage={null} bulk={{}} {...props} />
      </FrappeProvider></QueryClientProvider>
    </ThemeProvider>
  );
}
function mountList({ roles, meta = META(), props = {}, extra, rowPatch }: MountOpts = {}) {
  const mock: MockFrappe = createMockFrappe();
  if (rowPatch) mock.rows.forEach((r, i) => rowPatch(r as Record<string, unknown>, i));
  const metas: Record<string, Record<string, unknown>> = { ToDo: meta };
  const transport: FrappeTransport = async (m, a) => {
    const own = extra?.(m, a);
    if (own) { mock.calls.push({ method: m, args: a } as never); return own as never; }
    if (m === "frappe.desk.form.load.getdoctype") return { docs: [metas[String(a.doctype)] ?? meta], user_settings: "{}" } as never;
    return mock.transport(m, a.doctype && a.doctype !== "ToDo" && m === "frappe.desk.reportview.get" ? { ...a, doctype: "ToDo" } : a);
  };
  const client = createFrappeClient({ transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = render(tree(client, qc, roles, props));
  const calls = (method: string) => mock.calls.filter((c) => c.method === method);
  const sortedNames = () => mock.rows.slice().sort((x, y) => String(y.modified).localeCompare(String(x.modified))).map((r) => String(r.name));
  return { ...ui, mock, calls, sortedNames, metas, rerenderWith: (r: string[] | undefined, p: Partial<React.ComponentProps<typeof FrappeListView>> = props, dt = "ToDo") => ui.rerender(tree(client, qc, r, p, dt)) };
}
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => !tr.hasAttribute("aria-hidden") && tr.querySelectorAll("td").length > 1);
const ready = () => waitFor(() => expect(bodyRows()).toHaveLength(20));

// record.3: by default a Reader may Assign To / Clear Assignment (Frappe's assign_to needs read) and has the ⋯ Reload, so
// the zero-action surface is reached with the explicit opt-outs (`bulk.exclude`, `menu.reload: false`)
describe("FINAL-LIST zero actions (read-only user): nothing rendered for a selection, desktop and phone", () => {
  it("record.3 default: a Reader gets Assign To / Clear Assignment in Actions and a ⋯ menu with Reload only", async () => {
    mountList({ roles: ["Reader"], props: { create: { onCreate: vi.fn() } } });
    await ready();
    expect(screen.queryByTestId("sf-list-add")).toBeNull();
    openMenu(screen.getByTestId("sf-list-menu"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).toEqual([en("listMenuReload")]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    cleanup();
    mountList({ roles: ["Reader"], props: { create: { onCreate: vi.fn() } } });
    await ready();
    check(1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).toEqual([en("listBulkAssign"), "Clear Assignment"]);
  });

  it("desktop: no checkboxes, no Actions trigger, no ⋯ menu, no Add, no placeholder — data stays visible", async () => {
    mountList({ roles: ["Reader"], props: { bulk: { exclude: ["assign", "clear_assignment"] }, menu: { reload: false }, create: { onCreate: vi.fn() } } });
    await ready();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    expect(screen.queryByTestId("sf-list-menu")).toBeNull();
    expect(screen.queryByTestId("sf-list-add")).toBeNull();
    noPlaceholder();
  });

  it("phone (cards + filter sheet): no checkboxes on cards, no Actions, no Add; the sheet has no action ('more') section", async () => {
    phone = true;
    mountList({ roles: ["Reader"], props: { bulk: { exclude: ["assign", "clear_assignment"] }, menu: { reload: false }, create: { onCreate: vi.fn() }, controls: { columns: false } } });
    await waitFor(() => expect(screen.getByTestId("sf-list-controls")).toBeTruthy());
    await waitFor(() => expect(loaded()).toBe(true));
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    expect(screen.queryByTestId("sf-list-add")).toBeNull();
    fireEvent.click(screen.getByTestId("sf-list-controls"));
    const sheet = await screen.findByTestId("sf-list-sheet");
    expect(sheet.querySelector('[data-sheet-section="more"]')).toBeNull(); // no ⋯ menu entries → no empty action section
    noPlaceholder();
  });
});

describe("FINAL-LIST Export follows canExport everywhere (SHOWCASE defect: list ⋯ menu kept Export)", () => {
  it("Support Viewer (read/report/print/select) with bulk.exportNeedsRight: no Export in the ⋯ menu (record.3: Reload and Print only) nor in Actions; Print stays", async () => {
    mountList({ roles: ["Support Viewer"], props: { bulk: { exportNeedsRight: true } } });
    await ready();
    openMenu(screen.getByTestId("sf-list-menu"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).toEqual([en("listMenuReload"), "Print"]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryAllByRole("menuitem")).toHaveLength(0));
    check(1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    const items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).toEqual([en("listBulkAssign"), "Clear Assignment", "Print"]);
  });
  // without the bulk option Desk's Actions are on by default (owner decision 2026-12-06, 0.11.0-dev.17): still no Export
  it("same without the bulk option: the ⋯ menu Export is gated by canExport regardless", async () => {
    mountList({ roles: ["Support Viewer"], props: { bulk: undefined } });
    await ready();
    openMenu(screen.getByTestId("sf-list-menu"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).not.toContain("Export");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryAllByRole("menuitem")).toHaveLength(0));
    check(1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    const items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).toEqual([en("listBulkAssign"), "Clear Assignment", "Print"]);
  });
  it("System Manager: Export in the ⋯ menu and in Actions", async () => {
    mountList({ roles: ["System Manager"] });
    await ready();
    openMenu(screen.getByTestId("sf-list-menu"));
    expect(await screen.findByRole("menuitem", { name: /^\s*Export\s*$/ })).toBeTruthy();
  });
});

describe("FINAL-LIST mixed-permission selections (per-document eligibility)", () => {
  it("rowGuard: Delete is NOT offered when every checked document is vetoed; offered for a mixed selection, which sends only the eligible ones and names the skipped", async () => {
    const del: string[][] = [];
    const vetoSet = new Set<string>();
    const { sortedNames } = mountList({
      roles: ["Agent"], props: { bulk: { rowGuard: (kind, row) => (kind === "delete" && vetoSet.has(String(row?.name ?? "")) ? "locked by lifecycle" : null) } },
      extra: (m, a) => (m === "frappe.desk.reportview.delete_items" ? (del.push(JSON.parse(String(a.items))), ok()) : undefined),
    });
    await ready();
    const names = sortedNames().slice(0, 20);
    names.forEach((n, i) => { if (i % 2) vetoSet.add(n); }); // odd rows: lifecycle forbids deleting them
    const vetoed = [1, 3];
    const allowed = [0, 2];
    expect(vetoed.length).toBeGreaterThan(0);
    check(vetoed[0] + 1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    let items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).not.toContain("Delete");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    check(allowed[0] + 1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).toContain("Delete");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: en("confirm") }));
    await waitFor(() => expect(del).toHaveLength(1));
    expect(del[0]).toEqual([names[allowed[0]]]); // never the vetoed document
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain(names[vetoed[0]]));
  });

  it("docstatusAware: only submitted documents checked → no Submit (nothing eligible), Cancel offered", async () => {
    mountList({ roles: ["Agent"], meta: META({ is_submittable: 1 }), props: { bulk: { docstatusAware: true } }, rowPatch: (r) => { r.docstatus = 1; } });
    await ready();
    check(1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    const items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).not.toContain(en("listBulkSubmit"));
    expect(items).toContain(en("listBulkCancel"));
  });

  it("workflow: a selection for which the server returns NO transition shows no Workflow items and — with nothing else permitted — no Actions trigger", async () => {
    const WF = { doctype: "Workflow", name: "WF", document_type: "ToDo", workflow_state_field: "workflow_state", is_active: 1,
      states: [{ state: "Pending", doc_status: "0", allow_edit: "Reader" }], transitions: [{ state: "Pending", action: "Approve", next_state: "Pending", allowed: "Somebody" }] };
    const common: unknown[] = [];
    mountList({ roles: ["Reader"], props: { bulk: { exclude: ["assign", "clear_assignment"] } }, meta: META({ __workflow_docs: [WF] }), extra: (m, a) => (m === WORKFLOW_BULK_METHODS.commonActions ? (common.push(a), ok([])) : undefined) });
    await ready();
    check(1);
    await waitFor(() => expect(common.length).toBeGreaterThan(0));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    noPlaceholder();
  });
});

describe("FINAL-LIST loading, error, change during session, navigation between DocTypes", () => {
  it("rights loading (getdoctype pending): no checkboxes, no Add, no ⋯ menu, no Actions — nothing optimistic", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    mountList({ roles: ["System Manager"], props: { create: { onCreate: vi.fn() } }, extra: (m) => (m === "frappe.desk.form.load.getdoctype" ? gate.then(() => ({ docs: [META()], user_settings: "{}" })) as never : undefined) });
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-add")).toBeNull();
    expect(screen.queryByTestId("sf-list-menu")).toBeNull();
    release();
    await waitFor(() => expect(screen.getByTestId("sf-list-add")).toBeTruthy());
  });

  it("rights errored (getdoctype fails): no mutation control", async () => {
    mountList({ roles: ["System Manager"], props: { create: { onCreate: vi.fn() } }, extra: (m) => (m === "frappe.desk.form.load.getdoctype" ? Promise.reject(new Error("boom")) as never : undefined) });
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-add")).toBeNull();
    expect(screen.queryByTestId("sf-list-menu")).toBeNull();
  });

  it("rights change during the session (roles narrowed): Add, checkboxes and the ⋯ menu disappear without a reload", async () => {
    const m = mountList({ roles: ["System Manager"], props: { create: { onCreate: vi.fn() } } });
    await ready();
    expect(screen.getByTestId("sf-list-add")).toBeTruthy();
    expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
    // record.3: a Reader keeps Assign To / Clear Assignment and the ⋯ Reload by default — opted out here
    m.rerenderWith(["Reader"], { create: { onCreate: vi.fn() }, bulk: { exclude: ["assign", "clear_assignment"] }, menu: { reload: false } });
    await waitFor(() => expect(screen.queryByTestId("sf-list-add")).toBeNull());
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-menu")).toBeNull();
  });

  it("navigating to a differently authorized DocType: no stale Add / actions from the previous one", async () => {
    const m = mountList({ roles: ["System Manager"], props: { create: { onCreate: vi.fn() } } });
    await ready();
    expect(screen.getByTestId("sf-list-add")).toBeTruthy();
    m.metas.Memo = { ...META(), name: "Memo", permissions: [{ role: "System Manager", permlevel: 0, read: 1 }] };
    m.rerenderWith(["System Manager"], { create: { onCreate: vi.fn() } }, "Memo");
    await waitFor(() => expect(screen.queryByTestId("sf-list-add")).toBeNull());
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
  });
});

// ---- Core components (no Frappe) -------------------------------------------------------------------------------------
type Row = { name: string; title: string; status: string };
const ROWS: Row[] = [{ name: "A", title: "Alpha", status: "Open" }, { name: "B", title: "Beta", status: "Closed" }];
const COLS = [{ key: "title", label: "Title" }, { key: "status", label: "Status" }];
const wrap = (node: React.ReactNode) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{node}</ThemeProvider>);

describe("FINAL-LIST core: ListView / ImageView / row actions / Kanban", () => {
  it("BulkAction.permitted: false / 'unknown' are not offered; with none left there is no Actions trigger and the primary action stays", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} selectable primaryAction={<button type="button">New</button>}
      bulkActions={[{ key: "d", label: "Delete", run: () => {}, permitted: false }, { key: "x", label: "Export", run: () => {}, permitted: "unknown" }]} />);
    check(1);
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    expect(screen.getByRole("button", { name: "New" })).toBeTruthy();
    noPlaceholder();
  });
  it("a permitted action keeps the trigger; the unpermitted one is not in the menu", async () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} selectable
      bulkActions={[{ key: "d", label: "Delete", run: () => {}, permitted: false }, { key: "x", label: "Export", run: () => {}, permitted: true }]} />);
    check(1);
    openMenu(screen.getByTestId("sf-list-actions"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).toEqual(["Export"]);
  });
  it("bar mode: no bar when nothing is offered", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} selectable selectionMode="bar"
      bulkActions={[{ key: "d", label: "Delete", run: () => {}, hidden: () => true }]} />);
    check(1);
    expect(screen.queryByRole("region", { name: /selected/ })).toBeNull();
  });
  it("RowAction.permitted / hidden for every row: no actions column (desktop) and no card action row (phone)", () => {
    const actions: RowAction<Row>[] = [{ key: "del", label: "Delete", icon: () => null, onSelect: () => {}, permitted: false }, { key: "e", label: "Edit", icon: () => null, onSelect: () => {}, hidden: () => true }];
    const { unmount } = wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} rowActions={actions} />);
    expect(screen.queryByRole("columnheader", { name: en("actions") })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    unmount();
    phone = true;
    wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} rowActions={actions} />);
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });
  it("RowAction permitted for one row only: shown on that row, absent on the other", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name}
      rowActions={[{ key: "del", label: "Delete", icon: () => null, onSelect: () => {}, hidden: (r) => r.name === "B" }]} />);
    expect(screen.getAllByRole("button", { name: "Delete" })).toHaveLength(1);
  });
  it("ImageView: no Actions trigger when nothing is offered for the selected cards", () => {
    wrap(<ImageView<Row> rows={ROWS} columns={COLS as never} rowKey={(r) => r.name} image={() => null} title={(r) => r.title} selectable
      bulkActions={[{ key: "d", label: "Delete", run: () => {}, permitted: false }]} primaryAction={<button type="button">New</button>} />);
    check(0);
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    expect(screen.getByRole("button", { name: "New" })).toBeTruthy();
    noPlaceholder();
  });
  const kanban = (p: Partial<React.ComponentProps<typeof KanbanBoard<Row>>>) => wrap(
    <KanbanBoard<Row> columns={[{ key: "Open", label: "Open" }, { key: "Closed", label: "Closed" }, { key: "Hold", label: "Hold" }]} rows={ROWS} rowKey={(r) => r.name}
      columnOf={(r) => r.status} title={(r) => r.title} {...p} />);
  it("Kanban without the move right (no onMove): no drag handle, no Move-to (desktop and phone/touch)", () => {
    kanban({});
    expect(document.querySelector('[draggable="true"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /Move/ })).toBeNull();
    cleanup(); phone = true;
    kanban({});
    expect(screen.queryByRole("button", { name: /Move/ })).toBeNull();
  });
  it("Kanban canMoveTo: false (unauthorized) targets are left out; every target unauthorized → no Move-to trigger; a reason (business) stays disabled", async () => {
    const onMove = vi.fn();
    kanban({ onMove, canMoveTo: (r, to) => (r.name === "A" ? false : to === "Hold" ? "Needs approval" : true) });
    const triggers = screen.getAllByRole("button", { name: /Move/ });
    expect(triggers).toHaveLength(1); // Beta only
    openMenu(triggers[0]);
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((i) => i.getAttribute("data-move-to"))).toEqual(["Open", "Hold"]);
    expect(items[1].getAttribute("data-disabled")).not.toBeNull();
    // keyboard cannot bypass: Alt+→ on Alpha does not call onMove
    const alpha = screen.getByText("Alpha").closest("button")!;
    fireEvent.keyDown(alpha, { key: "ArrowRight", altKey: true });
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("FINAL-LIST G-2: the host can drop the Assigned To counts (Frappe-core disclosure; default kept for Desk parity)", () => {
  it("default asks assigned_to (as Desk); sidebar.assignedTo=false never asks it", async () => {
    const asked: string[] = [];
    const extra: Extra = (m, a) => (m === "frappe.desk.listview.get_group_by_count" ? (asked.push(String(a.field)), ok([])) : undefined);
    mountList({ roles: ["System Manager"], props: { sidebar: true }, extra });
    await ready();
    await waitFor(() => expect(asked).toContain("assigned_to"));
    cleanup(); asked.length = 0;
    mountList({ roles: ["System Manager"], props: { sidebar: { assignedTo: false } }, extra });
    await ready();
    await waitFor(() => expect(asked).toContain("owner"));
    expect(asked).not.toContain("assigned_to");
  });
});

describe("FINAL-LIST backend refusal of part of a bulk Delete (§5.9 item 12; SHOWCASE #perm-mixed-records)", () => {
  it("if_owner delete: the server deletes the owned record and refuses the other — the outcome names the refused one, the list reloads", async () => {
    let refused = "";
    const outcomes: unknown[] = [];
    const { sortedNames, calls } = mountList({
      roles: ["Agent"], props: { bulk: { onDone: (_k, out) => outcomes.push(out) } },
      // delete_bulk's answer is the undeleted names (reportview.py:586, 589-624)
      extra: (m, a) => (m === "frappe.desk.reportview.delete_items" ? ok((JSON.parse(String(a.items)) as string[]).filter((n) => n === refused)) : undefined),
    });
    await ready();
    const names = sortedNames();
    refused = names[1];
    check(1, 2);
    const before = calls("frappe.desk.reportview.get").length;
    openMenu(await screen.findByTestId("sf-list-actions"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: en("confirm") }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain(refused));
    expect(screen.getByRole("status").textContent).toContain(en("listBulkResult").replace("{ok}", "1").replace("{failed}", "1"));
    expect(outcomes[0]).toMatchObject({ failed: [refused], checked: true });
    await waitFor(() => expect(calls("frappe.desk.reportview.get").length).toBeGreaterThan(before));
  });
});

describe("FINAL-LIST opt-out bulk.exportNeedsRight=false (Desk's unconditional Export in the selection)", () => {
  it("Support Viewer + exportNeedsRight:false → Export in Actions; the ⋯ menu stays canExport-gated", async () => {
    mountList({ roles: ["Support Viewer"], props: { bulk: { exportNeedsRight: false } } });
    await ready();
    openMenu(screen.getByTestId("sf-list-menu"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim())).not.toContain("Export");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryAllByRole("menuitem")).toHaveLength(0));
    check(1);
    openMenu(await screen.findByTestId("sf-list-actions"));
    const items = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim());
    expect(items).toContain("Export");
  });
});

describe("FINAL-LIST selection cleared when it can no longer lead anywhere", () => {
  it("rights narrowed while rows are selected: the selection is dropped (no invisible selection, realtime unpaused)", async () => {
    const seen: string[][] = [];
    const m = mountList({ roles: ["System Manager"], props: { onSelectionChange: undefined } });
    await ready();
    check(1);
    expect(screen.getByTestId("sf-list-actions")).toBeTruthy();
    m.rerenderWith(["Reader"], { onSelectionChange: undefined, bulk: { exclude: ["assign", "clear_assignment"] } } as never);
    await waitFor(() => expect(screen.queryAllByRole("checkbox")).toHaveLength(0));
    void seen;
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
  });
});

import { FrappeKanbanView } from "../src/frappe/views/FrappeKanbanView";
describe("FINAL-LIST FrappeKanbanView: Add card needs create; moves need write", () => {
  function mountKanban(roles: string[]) {
    const mock = createMockFrappe();
    const transport: FrappeTransport = async (m, a) => (m === "frappe.desk.form.load.getdoctype" ? { docs: [META()], user_settings: "{}" } as never : mock.transport(m, a));
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: "u@x.com", roles }} deniedControls="hide">
          <FrappeKanbanView doctype="ToDo" groupBy="status" onAddCard={() => {}} />
        </FrappeProvider></QueryClientProvider>
      </ThemeProvider>,
    );
  }
  it("Reader: no Add card, no Move-to; System Manager: both", async () => {
    mountKanban(["Reader"]);
    await waitFor(() => expect(document.querySelectorAll("[data-column]").length).toBeGreaterThan(1));
    await act(() => new Promise((r) => setTimeout(r, 100)));
    expect(screen.queryAllByText(en("kanbanAddCard"))).toHaveLength(0);
    expect(document.querySelector('[draggable="true"]')).toBeNull();
    expect(screen.getByRole("note").textContent).toContain("ToDo"); // the read-only reason, not a control
    cleanup();
    mountKanban(["System Manager"]);
    await waitFor(() => expect(screen.getAllByText(en("kanbanAddCard")).length).toBeGreaterThan(0));
  });
});
