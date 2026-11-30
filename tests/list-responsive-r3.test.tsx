// R3 (RESPLIST): stacked phone cards by default, the phone filter sheet, the global saved-filter delete rule, and the
// whole list state in the URL (FrappeListView urlState) — jsdom with a stubbed matchMedia (phone < 768 px).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider, NavigationProvider, createBrowserNavigationAdapter, type ColumnDef, type SavedFilter } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, createFrappeSavedFilters, buildFrappeListMeta, type DocMeta, type FrappeTransport } from "../src/frappe";
import { defaultMessages } from "../src/theme/messages";

let phone = true;
beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  // (min-width: 768px) matches only on "desktop"
  window.matchMedia = ((q: string) => ({ matches: /min-width:\s*768px/.test(q) ? !phone : /min-width:\s*1024px/.test(q) ? !phone : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
beforeEach(() => { localStorage.clear(); phone = true; window.history.replaceState(null, "", "/"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type Row = { name: string; subject: string; status: string; owner: string; priority: string; due: string };
const ROWS: Row[] = [
  { name: "T-1", subject: "Review visa documents for the Jeddah team", status: "Open", owner: "sara", priority: "High", due: "2026-12-01" },
  { name: "T-2", subject: "Call the airline", status: "Closed", owner: "omar", priority: "Low", due: "2026-12-03" },
];
const COLS: ColumnDef<Row>[] = [
  { key: "subject", label: "Subject", type: "text" },
  { key: "status", label: "Status", type: "select", status: { tone: () => "info" }, options: [{ value: "Open", label: "Open" }, { value: "Closed", label: "Closed" }] },
  { key: "owner", label: "Owner", type: "text" },
  { key: "priority", label: "Priority", type: "select", options: [{ value: "High", label: "High" }, { value: "Low", label: "Low" }] },
  { key: "due", label: "Due", type: "date" },
  { key: "secret", label: "Hidden column", type: "text", hidden: true },
];
const str = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
const wrap = (ui: React.ReactNode) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>);

describe("stacked cards are the default on phones (owner decision R3)", () => {
  it("phone: one card per row — title, status badge, visible fields only, row actions, selection; no table", () => {
    const open = vi.fn(); const act1 = vi.fn();
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} storage={null} selectable onRowClick={open} cardFields={2}
      rowActions={[{ key: "x", label: "Archive", icon: () => null, onSelect: act1 }]} />);
    expect(document.querySelector("table")).toBeNull();
    const cards = document.querySelectorAll("[data-layout=cards] li[data-card]");
    expect(cards).toHaveLength(2);
    const c0 = cards[0] as HTMLElement;
    expect(c0.querySelector("[data-card-title]")!.textContent).toContain("Review visa documents");
    expect(c0.querySelector("[data-card-status]")!.textContent).toBe("Open");
    // cardFields=2 → owner + priority; due is beyond the limit; the hidden column is never on the card
    expect([...c0.querySelectorAll("[data-card-fields] dt")].map((d) => d.textContent)).toEqual(["Owner", "Priority"]);
    expect(c0.textContent).not.toContain("Hidden column");
    fireEvent.click(within(c0).getByRole("button", { name: "Archive" }));
    expect(act1).toHaveBeenCalledWith(ROWS[0]); expect(open).not.toHaveBeenCalled();
    fireEvent.click(c0.querySelector("[data-card-title]")!);
    expect(open).toHaveBeenCalledWith(ROWS[0]);
    fireEvent.click(within(c0).getByRole("checkbox", { name: "Select" }));
    expect(c0.getAttribute("data-selected")).toBe("true");
  });
  it("desktop: the table is unchanged; layout=\"table\" keeps the table on phones (opt-out)", () => {
    phone = false;
    const a = wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} storage={null} />);
    expect(document.querySelector("table")).not.toBeNull();
    a.unmount(); phone = true;
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} storage={null} layout="table" />);
    expect(document.querySelector("table")).not.toBeNull();
  });
});

describe("phone toolbar: one Filters button → bottom sheet with filter, saved filters, sort, more", () => {
  it("search + Filters (active count) + primary action; the sheet edits the same state (filter, sort, clear)", async () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} storage={null} viewKey="t" primaryAction={<button>New</button>} toolbarActions={<button>Export</button>} />);
    const bar = document.querySelector("[data-list-toolbar=phone]") as HTMLElement;
    expect(within(bar).getByRole("searchbox")).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "New" })).toBeTruthy();
    expect(within(bar).queryByRole("button", { name: "Export" })).toBeNull(); // secondary actions live in the sheet
    fireEvent.click(screen.getByTestId("sf-list-controls"));
    const sheet = await screen.findByTestId("sf-list-sheet");
    expect(within(sheet).getByRole("button", { name: "Export" })).toBeTruthy();
    expect(sheet.querySelector("[data-filter-builder=inline]")).not.toBeNull();
    // sort by Owner (cards have no sortable header) → omar first
    fireEvent.click(within(sheet.querySelector("[data-sort-selector=inline]") as HTMLElement).getByRole("button", { name: "Owner" }));
    await waitFor(() => expect(document.querySelector("li[data-card] [data-card-title]")!.textContent).toContain("Call the airline"));
    // add a filter row (Subject like …) → active count on the button
    fireEvent.click(within(sheet).getByRole("button", { name: /Add filter/ }));
    const valueInput = sheet.querySelector("[data-filter-row] input") as HTMLInputElement;
    fireEvent.change(valueInput, { target: { value: "visa" } });
    await waitFor(() => expect(document.querySelectorAll("li[data-card]")).toHaveLength(1));
    expect(screen.getByTestId("sf-list-controls").getAttribute("aria-label")).toBe("Filters (1)");
    fireEvent.click(within(sheet).getByTestId("sf-list-sheet-clear"));
    await waitFor(() => expect(document.querySelectorAll("li[data-card]")).toHaveLength(2));
  });
  it("phoneControls={false} keeps the desktop toolbar", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} storage={null} phoneControls={false} />);
    expect(document.querySelector("[data-list-toolbar=phone]")).toBeNull();
    expect(screen.getByRole("button", { name: /^Filter/ })).toBeTruthy();
  });
});

describe("global saved filters: removable by authorized administrators only (decision)", () => {
  const saved: SavedFilter[] = [{ id: "g", label: "Team view", query: { conjunction: "and", conditions: [] }, global: true }, { id: "p", label: "Mine", query: { conjunction: "and", conditions: [] } }];
  const store = () => ({ list: () => saved, save: () => saved, remove: () => saved });
  it("without savedFiltersGlobal the global one offers no Remove; with it both do", async () => {
    phone = false;
    const a = wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} viewKey="t" storage={{ prefs: null, saved: store() }} />);
    fireEvent.click(await screen.findByRole("button", { name: /Saved/ }));
    await screen.findByText("Team view");
    expect(screen.queryByRole("button", { name: "Remove Team view" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Mine" })).toBeTruthy();
    a.unmount();
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.name} viewKey="t" storage={{ prefs: null, saved: store() }} savedFiltersGlobal />);
    fireEvent.click(await screen.findByRole("button", { name: /Saved/ }));
    expect(await screen.findByRole("button", { name: "Remove Team view" })).toBeTruthy();
  });
  it("storage refuses to delete a global List Filter without canDeleteGlobal (no request sent)", async () => {
    const calls: string[] = [];
    const client = createFrappeClient({ transport: async (method) => { calls.push(method); return method === "frappe.client.get_list" ? { message: [{ name: "LF-1", filter_name: "Team", for_user: "", filters: "[]" }] } : { message: null }; } });
    const meta = buildFrappeListMeta({ name: "ToDo", fields: [] } as unknown as DocMeta, (k) => defaultMessages.en[k as keyof typeof defaultMessages.en]);
    const user = createFrappeSavedFilters(client, { user: "u@x", meta, doctype: "ToDo" });
    await user.list("ToDo");
    await expect(Promise.resolve().then(() => user.remove("ToDo", "LF-1"))).rejects.toThrow(/administrator/);
    expect(calls).not.toContain("frappe.client.delete");
    const admin = createFrappeSavedFilters(client, { user: "u@x", meta, doctype: "ToDo", canDeleteGlobal: () => true });
    await admin.list("ToDo");
    await admin.remove("ToDo", "LF-1");
    expect(calls).toContain("frappe.client.delete");
  });
});

describe("FrappeListView urlState: refresh restores, refinements replace, Back restores, server query from the URL", () => {
  const TODO = { name: "ToDo", title_field: "description", fields: [
    { fieldname: "description", label: "Description", fieldtype: "Data", in_list_view: 1 },
    { fieldname: "status", label: "Status", fieldtype: "Select", options: "Open\nClosed", in_list_view: 1 },
  ] } as unknown as DocMeta;
  function setup() {
    const gets: Record<string, unknown>[] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.form.load.getdoctype") return { docs: [TODO], user_settings: "{}" };
      if (method === "frappe.desk.listview.get_list_settings") return { message: null };
      if (method === "frappe.desk.reportview.get") { gets.push(args); const fields = JSON.parse(String(args.fields)) as string[]; return { message: { keys: fields, values: [fields.map((f) => (/name$/.test(f) ? "TD-1" : /description$/.test(f) ? "Visa" : /status$/.test(f) ? "Open" : null))], user_info: {} } }; }
      if (method === "frappe.desk.reportview.get_count") return { message: 45 };
      return { message: [] };
    };
    const nav = createBrowserNavigationAdapter();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const utils = render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}><NavigationProvider adapter={nav}>
      <FrappeProvider client={createFrappeClient({ transport })}><FrappeListView doctype="ToDo" urlState storage={null} like={false} /></FrappeProvider>
    </NavigationProvider></QueryClientProvider></ThemeProvider>);
    return { gets, nav, utils };
  }
  it("reads filters, search, sort and page from the URL into the SERVER request; refinements replace", async () => {
    window.history.replaceState(null, "", "/todo?status=Open&_q=visa&_sort=modified+asc&_page=2&tab=x");
    const len = window.history.length;
    const { gets } = setup();
    await waitFor(() => expect(gets.length).toBeGreaterThan(0));
    const g = gets.at(-1)!;
    expect(str(g.filters)).toContain('"status","=","Open"');
    expect(str(g.filters) + str(g.or_filters)).toContain("%visa%");
    expect(String(g.order_by)).toMatch(/modified` asc|modified asc/);
    expect(g.start).toBe(20);
    // the URL is kept as is (app param too); typing a new search replaces the entry
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "airline" } });
    await waitFor(() => expect(window.location.search).toContain("_q=airline"));
    expect(window.location.search).toContain("tab=x");
    expect(window.location.search).not.toContain("_page"); // a new search starts at page 1
    expect(window.history.length).toBe(len);
  });
  it("Back / Forward restore the list exactly (it restarts from the URL)", { timeout: 20000 }, async () => {
    window.history.replaceState(null, "", "/todo?status=Open");
    const { gets, nav } = setup();
    await waitFor(() => expect(gets.length).toBeGreaterThan(0));
    act(() => nav.navigate("/todo?status=Closed&_q=refund")); // e.g. a sidebar link: a new list
    await waitFor(() => expect(str(gets.at(-1)!.filters)).toContain('"status","=","Closed"'));
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("refund");
    await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 40)); });
    await waitFor(() => expect(str(gets.at(-1)!.filters)).toContain('"status","=","Open"'));
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
  });
});
