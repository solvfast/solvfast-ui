/**
 * FrappeListView 0.4.0 (A2) — simulated & tested: rows through `reportview.get` (decoder), indicator, capped count,
 * tie-break, List View Settings, child-table filters. Simulated site only (playground mock + small custom transports);
 * nothing here is evidence of parity with a real Frappe site.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { FrappeListView, FrappeProvider, buildFrappeListMeta, buildListRequest, createFrappeClient, queryToFrappe, type DocMeta, type FrappeTransport } from "../src/frappe";
import { decodeReportview } from "../src/frappe/list/reportview";
import { getIndicator, guessColour, type IndicatorConfig } from "../src/frappe/list/indicator";
import { applyColumnSettings } from "../src/frappe/list/settings";
import { defaultMessages } from "../src/theme/messages";
import { TODO_META, createMockFrappe, todoRows, type MockFrappe } from "../playground/src/demo/mock-frappe";

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 }); // the machine may be heavily loaded: wait for the state, not a fixed 1 s
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => !tr.hasAttribute("aria-hidden") && tr.querySelectorAll("td").length > 1);
const pause = () => act(() => new Promise((r) => setTimeout(r, 450)));

function mount(transport: FrappeTransport, props: Partial<React.ComponentProps<typeof FrappeListView>> = {}, doctype = "ToDo", session?: { user: string; roles?: string[] }) {
  const client = createFrappeClient({ transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}><FrappeProvider client={client} session={session}><FrappeListView doctype={doctype} storage={null} {...props} /></FrappeProvider></QueryClientProvider>
    </ThemeProvider>,
  );
}
const calls = (m: MockFrappe, method: string) => m.calls.filter((c) => c.method === method);

describe("decodeReportview", () => {
  it("expands {keys, values, user_info}; an empty list (no rows) decodes to nothing", () => {
    expect(decodeReportview({ message: { keys: ["name", "x"], values: [["a", 1], ["b"]], user_info: { u: { fullname: "U" } } } })).toEqual({
      rows: [{ name: "a", x: 1 }, { name: "b", x: null }], userInfo: { u: { fullname: "U" } },
    });
    expect(decodeReportview({ message: [] })).toEqual({ rows: [], userInfo: {} });
    expect(decodeReportview({})).toEqual({ rows: [], userInfo: {} });
  });
});

describe("rows through reportview.get", () => {
  const withMeta = () => {
    const rows = todoRows().slice(0, 5).map((r, i) => ({
      ...r, _assign: i === 0 ? JSON.stringify(["sara@example.com", "omar@example.com"]) : null,
      _comments: i === 0 ? JSON.stringify([{}, {}]) : null, _liked_by: i === 1 ? JSON.stringify(["sara@example.com"]) : null,
    }));
    return createMockFrappe({ rows });
  };

  it("row metadata columns are offered, hidden by default (0.3.x look), and not requested from get_list", async () => {
    const mock = withMeta();
    mount(mock.transport, { columnLimit: false }); // uncapped set; Desk's width cap is tested in list-query
    await waitFor(() => expect(bodyRows()).toHaveLength(5));
    expect(calls(mock, "frappe.client.get_list")).toHaveLength(0);
    expect([...document.querySelectorAll("thead th:not([data-list-end]):not([data-list-select])")].map((h) => h.textContent?.trim())).toEqual(["Description", "Status", "Priority", "Due Date", "Reference Type"]) // Desk: the subject (title field) always comes first;
  });

  it("rowMeta: assignees (avatars with the response's user_info), comment count from with_comment_count, likes", async () => {
    const mock = withMeta();
    mount(mock.transport, { rowMeta: true });
    await waitFor(() => expect(bodyRows()).toHaveLength(5));
    const heads = [...document.querySelectorAll("thead th:not([data-list-end]):not([data-list-select])")].map((h) => h.textContent?.trim());
    expect(heads).toEqual(expect.arrayContaining([en("listAssigned"), en("listComments"), en("listLikes")]));
    // full names from user_info, one per avatar
    const first = bodyRows().find((r) => [...r.querySelectorAll("[data-assignee]")].map((a) => a.getAttribute("aria-label")).join() === "sara,omar")!;
    expect(first).toBeTruthy();
    expect(first.textContent).toContain("S"); // initials of sara
    expect(first.textContent).toContain("2"); // 2 comments
    expect(bodyRows().some((r) => r.querySelector('[title="sara@example.com"]'))).toBe(true); // liked by
    expect(calls(mock, "frappe.desk.reportview.get").at(-1)!.args).toMatchObject({ with_comment_count: 1 });
  });

  it("rowMeta object: a column set true is shown by default, the others stay offered and hidden (0.7.0-dev.17)", async () => {
    const mock = withMeta();
    mount(mock.transport, { rowMeta: { assignees: true }, columnLimit: false });
    await waitFor(() => expect(bodyRows()).toHaveLength(5));
    const heads = [...document.querySelectorAll("thead th:not([data-list-end]):not([data-list-select])")].map((h) => h.textContent?.trim());
    expect(heads).toContain(en("listAssigned"));
    expect(heads).not.toContain(en("listComments"));
    expect(heads).not.toContain(en("listLikes"));
    expect(bodyRows().some((r) => [...r.querySelectorAll("[data-assignee]")].map((a) => a.getAttribute("aria-label")).join() === "sara,omar")).toBe(true);
  });

  it("List View Settings: disable_comment_count → with_comment_count 0 and no comments column; disable_count → no count call", async () => {
    const mock = createMockFrappe({ listSettings: { disable_comment_count: 1, disable_count: 1 } });
    mount(mock.transport, { rowMeta: true });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(calls(mock, "frappe.desk.reportview.get").at(-1)!.args).toMatchObject({ with_comment_count: 0 });
    expect([...document.querySelectorAll("thead th:not([data-list-end]):not([data-list-select])")].map((h) => h.textContent?.trim())).not.toContain(en("listComments"));
    expect(calls(mock, "frappe.desk.reportview.get_count")).toHaveLength(0);
    expect(screen.queryByText(/Total:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next page" })); // page count unknown: next is offered while pages are full
    await waitFor(() => expect(calls(mock, "frappe.desk.reportview.get").at(-1)!.args.start).toBe(20));
  });

  it("count is capped at 1001 and shown as “1,000+”; clicking it counts exactly (no limit)", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => ({ ...todoRows()[i % 45], name: `r${i}` }));
    const mock = createMockFrappe({ rows });
    mount(mock.transport);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    await screen.findByText("Total: 1,000+");
    expect(calls(mock, "frappe.desk.reportview.get_count").at(-1)!.args.limit).toBe(1001);
    expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of 1,000+");
    fireEvent.click(screen.getAllByTitle(en("listCountExact"))[0]);
    await screen.findByText("Total: 1200");
    expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of 1,200");
    expect(calls(mock, "frappe.desk.reportview.get_count").at(-1)!.args.limit).toBeUndefined();
  });
});

describe("exact count keeps the page", () => {
  it("on page 2, clicking “1,000+” recounts without leaving the page", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => ({ ...todoRows()[i % 45], name: `r${i}` }));
    const mock = createMockFrappe({ rows });
    mount(mock.transport);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    await screen.findByText("Total: 1,000+");
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(calls(mock, "frappe.desk.reportview.get").at(-1)!.args.start).toBe(20));
    const n = calls(mock, "frappe.desk.reportview.get").length;
    fireEvent.click(screen.getAllByTitle(en("listCountExact"))[0]);
    await screen.findByText("Total: 1200");
    await pause();
    expect(calls(mock, "frappe.desk.reportview.get").slice(n).every((c) => c.args.start === 20)).toBe(true);
    expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of 1,200");
  });
});

describe("name tie-break in order_by (Desk SortSelector)", () => {
  const meta = buildFrappeListMeta(TODO_META as DocMeta, en);
  const cols = meta.columns;
  const state = { search: "", query: { conjunction: "and" as const, conditions: [] }, sort: { key: null, dir: "desc" as const }, page: 0, pageSize: 20, groupBy: "none", visible: ["status"] };
  const order = (sort: { key: string | null; dir: "asc" | "desc" }, m = meta) => buildListRequest({ meta: m, columns: cols as never, state: { ...state, sort } }).order_by;
  it("adds `name` after any field except name / creation / modified", () => {
    expect(order({ key: "priority", dir: "asc" })).toBe("priority asc, name asc");
    expect(order({ key: "status", dir: "desc" })).toBe("status desc, name desc");
    expect(order({ key: "creation", dir: "asc" })).toBe("creation asc");
    expect(order({ key: null, dir: "desc" })).toBe("modified desc");
    expect(order({ key: null, dir: "desc" }, { ...meta, defaultOrderBy: "idx asc" })).toBe("idx asc, name asc");
  });
});

describe("indicator (frappe.get_indicator precedence)", () => {
  const cfg = (o: Partial<IndicatorConfig> = {}): IndicatorConfig => ({
    isSubmittable: false, hasField: () => false, words: { draft: "Draft", cancelled: "Cancelled", submitted: "Submitted", enabled: "Enabled", disabled: "Disabled" }, ...o,
  });
  const ind = (row: Record<string, unknown>, o?: Partial<IndicatorConfig>) => getIndicator(row, cfg(o));

  it("workflow state wins, coloured by the Workflow State style; override_status and avoid_status_override hand over", () => {
    const workflow = { stateField: "workflow_state", styles: { Approved: "Success", Rejected: "Danger", Odd: undefined } };
    expect(ind({ workflow_state: "Approved", docstatus: 1 }, { isSubmittable: true, workflow })).toMatchObject({ label: "Approved", color: "green", tone: "success", filter: ["workflow_state", "Approved"] });
    expect(ind({ workflow_state: "Odd" }, { workflow })).toMatchObject({ color: "gray", tone: "muted" });
    expect(ind({ workflow_state: "Approved", docstatus: 1 }, { isSubmittable: true, workflow: { ...workflow, overrideStatus: true } })?.label).toBe("Submitted");
    expect(ind({ workflow_state: "Approved", docstatus: 0 }, { isSubmittable: true, workflow: { ...workflow, avoidStatusOverride: ["Approved"] } })?.label).toBe("Draft");
  });
  it("submittable: Draft and Cancelled are red, Submitted blue; each carries its docstatus filter", () => {
    expect(ind({ docstatus: 0 }, { isSubmittable: true })).toMatchObject({ label: "Draft", color: "red", filter: ["docstatus", 0] });
    expect(ind({ docstatus: 2 }, { isSubmittable: true })).toMatchObject({ label: "Cancelled", color: "red", filter: ["docstatus", 2] });
    expect(ind({ docstatus: 1 }, { isSubmittable: true })).toMatchObject({ label: "Submitted", color: "blue", tone: "info" });
    expect(ind({ docstatus: 0 }, { isSubmittable: true, hasIndicatorForDraft: true })).toBeNull();
  });
  it("meta.states entry, then app hook, then Submitted, then the status value with guess_colour", () => {
    const states = [{ title: "Blocked", color: "Orange" }];
    expect(ind({ status: "Blocked" }, { states })).toMatchObject({ color: "orange", tone: "warning" });
    expect(ind({ status: "x" }, { getIndicator: () => ({ label: "Hook", color: "purple" }) })).toMatchObject({ label: "Hook", tone: "brand" });
    expect(ind({ status: "Completed" })).toMatchObject({ color: "green", filter: ["status", "Completed"] });
    expect(ind({ status: "Open" })?.color).toBe("red");
    expect(ind({ status: "Whatever" })?.color).toBe("gray");
  });
  it("guess_colour is a case-sensitive substring match", () => {
    expect([guessColour("Pending Review"), guessColour("Not Approved"), guessColour("Submitted"), guessColour("open")]).toEqual(["orange", "orange", "blue", "gray"]);
  });
  it("enabled / disabled fields", () => {
    expect(ind({ enabled: 1 }, { hasField: (f) => f === "enabled" })).toMatchObject({ label: "Enabled", color: "blue" });
    expect(ind({ disabled: 1 }, { hasField: (f) => f === "disabled" })).toMatchObject({ label: "Disabled", color: "gray" });
  });
});

describe("indicator column in the list", () => {
  const SALES = {
    name: "Sales Order", title_field: "title", is_submittable: 1,
    fields: [
      { fieldname: "title", label: "Title", fieldtype: "Data", in_list_view: 1 },
      { fieldname: "customer", label: "Customer", fieldtype: "Data", in_list_view: 1 },
    ],
  };
  function site() {
    const calls: { method: string; args: Record<string, unknown> }[] = [];
    const data = [["SO-1", "A", 0], ["SO-2", "B", 1], ["SO-3", "C", 2]];
    const transport: FrappeTransport = async (method, args) => {
      calls.push({ method, args });
      if (method === "frappe.desk.form.load.getdoctype") return { docs: [SALES], user_settings: "{}" };
      if (method === "frappe.desk.listview.get_list_settings") return { message: null };
      if (method === "frappe.desk.reportview.get") {
        const fields = JSON.parse(String(args.fields)) as string[];
        const filters = JSON.parse(String(args.filters)) as unknown[][];
        const ds = filters.find((f) => f[0] === "docstatus");
        const rows = data.filter((d) => !ds || String(d[2]) === String(ds[2]));
        const val = (d: (string | number)[], f: string) => ({ name: d[0], title: d[1], customer: d[1], docstatus: d[2] } as Record<string, unknown>)[f] ?? null;
        return { message: rows.length ? { keys: fields, values: rows.map((d) => fields.map((f) => val(d, f))), user_info: {} } : [] };
      }
      if (method === "frappe.desk.reportview.get_count") return { message: 3 };
      throw new Error(`unexpected ${method}`);
    };
    return { transport, calls };
  }

  it("shows Draft / Submitted / Cancelled pills; clicking one filters by docstatus", async () => {
    const s = site();
    mount(s.transport, { rowMeta: true }, "Sales Order");
    await waitFor(() => expect(bodyRows()).toHaveLength(3));
    expect(bodyRows().map((r) => r.textContent)).toEqual([expect.stringContaining("Draft"), expect.stringContaining("Submitted"), expect.stringContaining("Cancelled")]);
    expect(JSON.parse(String(s.calls.filter((c) => c.method === "frappe.desk.reportview.get").at(-1)!.args.fields))).toContain("docstatus");
    fireEvent.click(screen.getAllByRole("button", { name: "Submitted" })[0]);
    await pause();
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(JSON.parse(String(s.calls.filter((c) => c.method === "frappe.desk.reportview.get").at(-1)!.args.filters))).toEqual([["docstatus", "=", 1]]);
  });
});

describe("List View Settings → columns", () => {
  const cols = ["title", "customer", "status", "total"].map((k) => ({ key: k, label: k, type: "text" as const, hidden: k === "total" }));
  it("`fields` reorders (title first), `total_fields` caps; the rest stays offered, hidden; status_field is the indicator", () => {
    const ind = { key: "__indicator", label: "Status", hidden: true };
    const out = applyColumnSettings([...cols, ind] as never, { fields: JSON.stringify([{ fieldname: "total" }, { fieldname: "status_field" }, { fieldname: "customer" }]), total_fields: 3 }, "title");
    expect(out.filter((c) => !c.hidden).map((c) => c.key)).toEqual(["title", "total", "__indicator"]);
    expect(out.find((c) => c.key === "customer")?.hidden).toBe(true);
  });
  it("no settings, or empty ones, leave the columns as they are", () => {
    expect(applyColumnSettings(cols as never, null, "title")).toBe(cols);
    expect(applyColumnSettings(cols as never, { disable_count: 1 }, "title")).toBe(cols);
  });
});

describe("child-table filters and docstatus / owner / modified_by filter fields", () => {
  const ORDER = {
    name: "Order", title_field: "title", is_submittable: 1,
    fields: [{ fieldname: "title", label: "Title", fieldtype: "Data", in_list_view: 1 }, { fieldname: "items", label: "Items", fieldtype: "Table", options: "Order Item" }],
  } as unknown as DocMeta;
  const ITEM = { name: "Order Item", fields: [{ fieldname: "item_code", label: "Item Code", fieldtype: "Data" }, { fieldname: "qty", label: "Quantity", fieldtype: "Float" }] } as DocMeta;
  const meta = buildFrappeListMeta(ORDER, en, { "Order Item": ITEM });

  it("offers owner, modified_by, docstatus (submittable) and the child table's fields, labelled with the table", () => {
    const names = meta.filterFields.map((f) => f.name);
    expect(names).toEqual(expect.arrayContaining(["owner", "modified_by", "docstatus", "Order Item.item_code", "Order Item.qty"]));
    expect(meta.filterFields.find((f) => f.name === "Order Item.qty")!.label).toBe("Quantity (Items)");
    expect(meta.filterFields.find((f) => f.name === "docstatus")!.options!.map((o) => o.label)).toEqual(["Draft", "Submitted", "Cancelled"]);
    expect(buildFrappeListMeta({ ...ORDER, is_submittable: 0 } as DocMeta, en).filterFields.map((f) => f.name)).not.toContain("docstatus");
  });
  it("a child condition becomes [child doctype, field, op, value]; the request joins: quoted fields, group_by, distinct count", () => {
    const query = { conjunction: "and" as const, conditions: [{ id: "1", field: "Order Item.qty", operator: "gt" as const, value: "5" }, { id: "2", field: "docstatus", operator: "equals" as const, value: "1" }] };
    expect(queryToFrappe(query, meta.known, meta.fieldtypes, { childOf: meta.childOf }).filters).toEqual([["Order Item", "qty", ">", 5], ["docstatus", "=", 1]]);
    const state = { search: "", query, sort: { key: "title", dir: "asc" as const }, page: 0, pageSize: 20, groupBy: "none", visible: ["title"] };
    const r = buildListRequest({ meta, columns: meta.columns as never, state });
    expect(r).toMatchObject({ joinsChild: true, group_by: "`tabOrder`.`name`", fields: ["`tabOrder`.`name`", "`tabOrder`.`title`"], order_by: "`tabOrder`.`title` asc, `tabOrder`.`name` asc" });
    const plain = buildListRequest({ meta, columns: meta.columns as never, state: { ...state, query: { conjunction: "and", conditions: [] } } });
    expect(plain).toMatchObject({ joinsChild: false, fields: ["name", "title"] });
  });
});

// ---- server-backed storage (List Filter, user_settings) ---------------------------------------------------------------
import { createFrappeSavedFilters, createFrappeUserSettings } from "../src/frappe/list/storage";
import { queryToTuples, tuplesToQuery } from "../src/frappe/list/tuples";

describe("filter tuples ↔ FilterQuery", () => {
  const meta = buildFrappeListMeta(TODO_META as DocMeta, en);
  const q = (conditions: { field: string; operator: string; value: string }[], conjunction: "and" | "or" = "and") =>
    ({ conjunction, conditions: conditions.map((c, i) => ({ id: `${i}`, ...c })) }) as never;
  it("stores Desk's 4-tuples and reads them back", () => {
    const query = q([{ field: "status", operator: "equals", value: "Open" }, { field: "description", operator: "like", value: "visa" }, { field: "date", operator: "between", value: "2026-01-01,2026-02-01" }, { field: "allocated_to", operator: "is_not_set", value: "" }]);
    const tuples = queryToTuples(query, meta);
    expect(tuples).toEqual([["ToDo", "status", "=", "Open"], ["ToDo", "description", "like", "%visa%"], ["ToDo", "date", "between", ["2026-01-01", "2026-02-01"]], ["ToDo", "allocated_to", "is", "not set"]]);
    expect(tuplesToQuery(tuples, meta).conditions.map(({ field, operator, value }) => ({ field, operator, value }))).toEqual([
      { field: "status", operator: "equals", value: "Open" }, { field: "description", operator: "like", value: "visa" },
      { field: "date", operator: "between", value: "2026-01-01,2026-02-01" }, { field: "allocated_to", operator: "is_not_set", value: "" },
    ]);
  });
  it("drops tuples on unknown fields; accepts 3-tuples; refuses an OR query", () => {
    expect(tuplesToQuery([["ToDo", "gone", "=", "x"], ["status", "=", "Open"], "junk"], meta).conditions).toHaveLength(1);
    expect(() => queryToTuples(q([{ field: "status", operator: "equals", value: "Open" }, { field: "status", operator: "equals", value: "Closed" }], "or"), meta)).toThrow(/OR/);
  });
});

describe("server-backed storage adapters", () => {
  const meta = buildFrappeListMeta(TODO_META as DocMeta, en);
  function site(initial: Record<string, unknown>[] = []) {
    const rows = [...initial]; const log: { method: string; args: Record<string, unknown> }[] = [];
    const transport: FrappeTransport = async (method, args) => {
      log.push({ method, args });
      if (method === "frappe.client.get_list") return { message: rows.filter((r) => r.reference_doctype === JSON.parse(String(args.filters))[0][2]) };
      if (method === "frappe.client.insert") { const d = JSON.parse(String(args.doc)); rows.push({ ...d, name: `LF-${rows.length + 1}` }); return { message: d }; }
      if (method === "frappe.client.delete") { rows.splice(rows.findIndex((r) => r.name === args.name), 1); return { message: "ok" }; }
      return { message: null };
    };
    return { client: createFrappeClient({ transport }), log, rows };
  }
  const query = { conjunction: "and" as const, conditions: [{ id: "1", field: "status", operator: "equals" as const, value: "Open" }] };

  it("saved filters: List Filter rows — listed for me + global, inserted with 4-tuples, deleted", async () => {
    const s = site([{ name: "LF-0", reference_doctype: "ToDo", filter_name: "Mine", for_user: "me@x.com", filters: '[["ToDo","status","=","Closed"]]' }]);
    const store = createFrappeSavedFilters(s.client, { user: "me@x.com", meta });
    const first = await store.list("ToDo");
    expect(first).toMatchObject([{ id: "LF-0", label: "Mine" }]);
    expect(first[0].query.conditions[0]).toMatchObject({ field: "status", value: "Closed" });
    expect(s.log[0].args).toMatchObject({ doctype: "List Filter", order_by: "filter_name asc" });
    expect(JSON.parse(String(s.log[0].args.or_filters))).toEqual([["for_user", "=", "me@x.com"], ["for_user", "=", ""]]);
    const after = await store.save("ToDo", "Open ones", query);
    expect(JSON.parse(String(s.log.find((c) => c.method === "frappe.client.insert")!.args.doc))).toEqual({
      doctype: "List Filter", reference_doctype: "ToDo", filter_name: "Open ones", for_user: "me@x.com", filters: '[["ToDo","status","=","Open"]]',
    });
    expect(after.map((f) => f.label)).toEqual(["Mine", "Open ones"]);
    await expect(store.save("ToDo", "Open ones", query)).rejects.toThrow(/already exists/);
    expect((await store.remove("ToDo", "LF-0")).map((f) => f.label)).toEqual(["Open ones"]);
    expect(s.log.some((c) => c.method === "frappe.client.delete" && c.args.name === "LF-0" && c.args.doctype === "List Filter")).toBe(true);
    const global = createFrappeSavedFilters(s.client, { user: "me@x.com", meta, global: true });
    await global.save("ToDo", "For all", query);
    expect(s.rows.at(-1)!.for_user).toBe("");
  });

  it("user settings: load from getdoctype's user_settings; save keeps Desk's keys, batches, skips unchanged", async () => {
    vi.useFakeTimers();
    const s = site();
    const initial = { last_view: "List", List: { sort_by: "date", sort_order: "asc", filters: [["ToDo", "status", "=", "Open"]], other: 1 }, group_by_fields: ["owner"] };
    const store = createFrappeUserSettings(s.client, { doctype: "ToDo", initial, meta, delayMs: 100 });
    expect(store.load("ToDo")).toMatchObject({ sort: { key: "date", dir: "asc" } });
    expect(store.load("ToDo").query!.conditions[0]).toMatchObject({ field: "status", value: "Open" });
    store.save("ToDo", { visible: ["status"], sort: { key: "priority", dir: "desc" } });
    store.save("ToDo", { visible: ["status", "date"], sort: { key: "priority", dir: "desc" }, query });
    expect(s.log).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(150);
    const calls = s.log.filter((c) => c.method === "frappe.model.utils.user_settings.save");
    expect(calls).toHaveLength(1);
    expect(calls[0].args.doctype).toBe("ToDo");
    expect(JSON.parse(String(calls[0].args.user_settings))).toMatchObject({
      last_view: "List", group_by_fields: ["owner"],
      List: { sort_by: "priority", sort_order: "desc", other: 1, filters: [["ToDo", "status", "=", "Open"]], sf_ui: { visible: ["status", "date"] } },
    });
    store.save("ToDo", { visible: ["status", "date"], sort: { key: "priority", dir: "desc" }, query });
    await vi.advanceTimersByTimeAsync(150);
    expect(s.log.filter((c) => c.method === "frappe.model.utils.user_settings.save")).toHaveLength(1); // unchanged → no call
    vi.useRealTimers();
  });

  it("FrappeListView serverStorage: restores the saved filters from user_settings and lists List Filter rows", async () => {
    const mock = createMockFrappe();
    const base = mock.transport;
    const log: string[] = [];
    const transport: FrappeTransport = async (method, args) => {
      log.push(method);
      if (method === "frappe.desk.form.load.getdoctype") return { docs: [TODO_META], user_settings: JSON.stringify({ List: { filters: [["ToDo", "status", "=", "Closed"]] } }) };
      if (method === "frappe.client.get_list" && args.doctype === "List Filter") return { message: [{ name: "LF-1", filter_name: "Urgent", for_user: "", filters: '[["ToDo","priority","=","High"]]' }] };
      return base(method, args);
    };
    mount(transport, { serverStorage: { user: "me@x.com" }, storage: undefined });
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(0));
    const lastRows = () => mock.calls.filter((c) => c.method === "frappe.desk.reportview.get").at(-1)!.args;
    expect(JSON.parse(JSON.stringify(lastRows().filters))).toEqual([["status", "=", "Closed"]]);
    expect(log).toContain("frappe.client.get_list");
    fireEvent.click(screen.getByRole("button", { name: /Saved/i }));
    expect(await screen.findByText("Urgent")).toBeTruthy();
  });
});

// ---- bulk actions and realtime ----------------------------------------------------------------------------------------
import { bulkAssign, bulkDelete, bulkMenu, bulkSubmitCancelOrUpdate, listActionsMenu } from "../src/frappe/list/bulk";
import type { RealtimeEvent, RealtimePort } from "../src/frappe/contract";

describe("bulk menu (Desk's guards + permissions)", () => {
  const base = { isSubmittable: true, hasWorkflow: false, allowEdit: false, hasEditableFields: true };
  const all = { read: true, write: true, delete: true, submit: true, cancel: true };
  const readGroup = ["assign", "clear_assignment", "assignment_rule", "add_tags"] as const;
  it("offers each action only with its right, in Desk's order (list_view.js:2088-2128); nothing without permissions (0.11.0 final: Export needs its right, the assignment / tag group needs write)", () => {
    expect(listActionsMenu({ ...base, permissions: all })).toEqual(["edit", ...readGroup, "submit", "cancel", "delete"]);
    expect(listActionsMenu({ ...base, permissions: { ...all, print: true, export: true }, exportable: true })).toEqual(["edit", "export", ...readGroup, "print", "submit", "cancel", "delete"]);
    expect(listActionsMenu({ ...base, permissions: { ...all, print: true }, exportable: true })).not.toContain("export");
    // record.3: read alone → Assign To / Clear Assignment (Frappe's assign_to needs read only)
    expect(listActionsMenu({ ...base, permissions: { read: true } })).toEqual(["assign", "clear_assignment"]);
    expect(listActionsMenu({ ...base, permissions: undefined })).toEqual([]);
    expect(listActionsMenu({ ...base, permissions: undefined, exportable: true })).toEqual([]);
    expect(listActionsMenu({ ...base, permissions: undefined, exportable: true, exportNeedsRight: false })).toEqual(["export"]); // Desk's unconditional entry, opt-out
    expect(listActionsMenu({ ...base, permissions: { delete: true } })).toEqual(["delete"]);
    expect(listActionsMenu({ ...base, permissions: (p) => p === "submit" })).toEqual(["submit"]);
    expect(listActionsMenu({ ...base, permissions: { print: true } })).toEqual(["print"]); // can_print = perm[0].print (model.js:452-455)
    expect(listActionsMenu({ ...base, isSubmittable: false, permissions: all })).toEqual(["edit", ...readGroup, "delete"]);
    // bulkMenu: the five 0.4.0-dev.26 kinds only, now in Desk's relative order (assign before submit / cancel)
    expect(bulkMenu({ ...base, permissions: { ...all, print: true }, exportable: true })).toEqual(["edit", "assign", "submit", "cancel", "delete"]);
    expect(bulkMenu({ ...base, permissions: undefined })).toEqual([]);
  });
  it("a Workflow hides edit / delete / submit / cancel unless allow_edit (edit and delete only)", () => {
    // …and appends the workflow's actions last (list_view.js:163-168); without rights nothing (rule 9)
    expect(listActionsMenu({ ...base, hasWorkflow: true, permissions: all })).toEqual([...readGroup, "workflow"]);
    expect(listActionsMenu({ ...base, hasWorkflow: true, allowEdit: true, permissions: all })).toEqual(["edit", ...readGroup, "delete", "workflow"]);
    expect(listActionsMenu({ ...base, hasWorkflow: true, permissions: undefined })).toEqual([]);
    expect(bulkMenu({ ...base, hasWorkflow: true, permissions: all })).toEqual(["assign"]);
    expect(bulkMenu({ ...base, hasEditableFields: false, permissions: all })).not.toContain("edit");
  });
});

describe("bulk server contracts", () => {
  const rec = (message?: unknown) => {
    const calls: { method: string; args: Record<string, unknown> }[] = [];
    return { calls, client: createFrappeClient({ transport: async (method, args) => { calls.push({ method, args }); return { message }; } }) };
  };
  it("delete_items: items JSON; more than 10 are queued; inline the server's undeleted names are the failed ones (checked)", async () => {
    expect(await bulkDelete(rec([]).client, "ToDo", ["a", "b"])).toEqual({ failed: [], queued: false, checked: true });
    expect(await bulkDelete(rec(["b"]).client, "ToDo", ["a", "b"])).toEqual({ failed: ["b"], queued: false, checked: true }); // mixed rights: b refused
    const r = rec();
    await bulkDelete(r.client, "ToDo", ["a", "b"]); // no list in the answer → read back (getList) instead
    expect(r.calls[0]).toEqual({ method: "frappe.desk.reportview.delete_items", args: { doctype: "ToDo", items: '["a","b"]' } });
    expect((await bulkDelete(r.client, "ToDo", Array.from({ length: 11 }, (_, i) => `n${i}`))).queued).toBe(true);
  });
  it("submit_cancel_or_update_docs: the answer is the failed list; no answer = queued", async () => {
    expect(await bulkSubmitCancelOrUpdate(rec(["b"]).client, "X", ["a", "b"], "submit")).toEqual({ failed: ["b"], queued: false });
    expect(await bulkSubmitCancelOrUpdate(rec([]).client, "X", ["a"], "cancel")).toEqual({ failed: [], queued: false });
    expect((await bulkSubmitCancelOrUpdate(rec(undefined).client, "X", ["a"], "submit")).queued).toBe(true);
    const r = rec([]);
    await bulkSubmitCancelOrUpdate(r.client, "X", ["a"], "update", { status: null });
    expect(r.calls[0]).toEqual({ method: "frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs", args: { doctype: "X", docnames: '["a"]', action: "update", data: '{"status":null}' } });
  });
  it("assign_to.add_multiple as the list's dialog calls it", async () => {
    const r = rec();
    await bulkAssign(r.client, "ToDo", ["a", "b"], ["u@x.com"], { description: "d" });
    expect(r.calls[0]).toEqual({ method: "frappe.desk.form.assign_to.add_multiple", args: { doctype: "ToDo", name: '["a","b"]', assign_to: '["u@x.com"]', bulk_assign: true, re_assign: true, description: "d" } });
  });
});

describe("bulk bar in the list", () => {
  it("delete: confirms, calls delete_items for the selected rows, clears the selection and reloads; hidden without the right", async () => {
    const mock = createMockFrappe();
    const del: string[][] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.reportview.delete_items") { del.push(JSON.parse(String(args.items))); return { message: [] }; }
      return mock.transport(method, args);
    };
    // record.3: read alone now permits Assign To / Clear Assignment (Frappe's rule), so "no right at all" is `{}` here
    const { unmount } = mount(transport, { selectionMode: "bar", bulk: { permissions: {} } });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    // 0.11.0 final: no right permits no bulk action → no checkboxes at all (and so no delete button)
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: en("listBulkDelete") })).toBeNull();
    unmount();

    mount(transport, { selectionMode: "bar", bulk: { permissions: { delete: true } } });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    const before = mock.calls.filter((c) => c.method === "frappe.desk.reportview.get").length;
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    fireEvent.click(screen.getAllByRole("checkbox")[2]);
    fireEvent.click(await screen.findByRole("button", { name: en("listBulkDelete") }));
    expect(await screen.findByText("Delete 2 items permanently?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: en("confirm") }));
    await waitFor(() => expect(del).toHaveLength(1));
    expect(del[0]).toHaveLength(2);
    await waitFor(() => expect(mock.calls.filter((c) => c.method === "frappe.desk.reportview.get").length).toBeGreaterThan(before));
    // 0.11.0 final: an inline delete_items answers the undeleted names (reportview.py:586, 589-624) — a real count
    expect(await screen.findByText(en("listBulkResult").replace("{ok}", "2").replace("{failed}", "0"))).toBeTruthy();
  });

  it("assign: AssignPicker over the user search, then add_multiple", async () => {
    const mock = createMockFrappe();
    const seen: Record<string, unknown>[] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.form.assign_to.add_multiple") { seen.push(args); return { message: null }; }
      return mock.transport(method, args);
    };
    mount(transport, { selectionMode: "bar", bulk: { permissions: { read: true, write: true }, only: ["assign"] } }); // 0.11.0 final: Assign To needs write (server: read, assign_to.py:67-68)
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    fireEvent.click(await screen.findByRole("button", { name: en("listBulkAssign") }));
    // the package's AssignPicker; its user search is the Desk link search
    fireEvent.click(await screen.findByRole("option", { name: /omar@example.com/ }));
    fireEvent.click(screen.getByRole("button", { name: defaultMessages.en.recAssignConfirm }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({ doctype: "ToDo", assign_to: '["omar@example.com"]', bulk_assign: true });
  });
});

describe("realtime refresh", () => {
  function port() {
    const handlers = new Set<(e: RealtimeEvent) => void>();
    const p: RealtimePort = { subscribeDoc: () => () => {}, subscribeDoctype: (_d, h) => { handlers.add(h); return () => handlers.delete(h); } };
    return { p, emit: (e: RealtimeEvent) => handlers.forEach((h) => h(e)), count: () => handlers.size };
  }
  const rowCalls = (m: MockFrappe) => m.calls.filter((c) => c.method === "frappe.desk.reportview.get").length;
  const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

  it("debounces list_update into one reload; no prompt; ignores other events and other DocTypes", async () => {
    const mock = createMockFrappe(); const rt = port();
    mount(mock.transport, { realtime: rt.p, realtimeDebounceMs: 150 });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    const before = rowCalls(mock);
    rt.emit({ event: "doc_update", doctype: "ToDo" }); rt.emit({ event: "list_update", doctype: "Other" });
    await wait(300);
    expect(rowCalls(mock)).toBe(before);
    for (let i = 0; i < 4; i++) { rt.emit({ event: "list_update", doctype: "ToDo", name: `n${i}` }); await wait(40); }
    expect(rowCalls(mock)).toBe(before); // still inside the quiet period
    await waitFor(() => expect(rowCalls(mock)).toBe(before + 1));
    await wait(300);
    expect(rowCalls(mock)).toBe(before + 1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is suppressed while rows are selected, resumes after the selection is cleared, and unsubscribes on unmount", async () => {
    const mock = createMockFrappe(); const rt = port();
    // 0.11.0 final: selection needs a purpose (an action or the host's onSelectionChange)
    const { unmount } = mount(mock.transport, { realtime: rt.p, realtimeDebounceMs: 100, selectable: true, onSelectionChange: () => {} });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    const before = rowCalls(mock);
    rt.emit({ event: "list_update", doctype: "ToDo" });
    await wait(300);
    expect(rowCalls(mock)).toBe(before);
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    rt.emit({ event: "list_update", doctype: "ToDo" });
    await waitFor(() => expect(rowCalls(mock)).toBe(before + 1));
    expect(rt.count()).toBe(1);
    unmount();
    expect(rt.count()).toBe(0);
  });

  it("List View Settings disable_auto_refresh turns it off", async () => {
    const mock = createMockFrappe({ listSettings: { disable_auto_refresh: 1 } }); const rt = port();
    mount(mock.transport, { realtime: rt.p, realtimeDebounceMs: 50 });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    await waitFor(() => expect(rt.count()).toBe(0));
  });
});

// ---- usePermissions gates and formatValue cells -----------------------------------------------------------------------
describe("permissions from usePermissions; cells from formatValue", () => {
  const META = { ...TODO_META, permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, delete: 1 }, { role: "Guest", permlevel: 0, read: 1 }] };
  function mountWith(roles: string[], props: Partial<React.ComponentProps<typeof FrappeListView>>, formatContext?: React.ComponentProps<typeof FrappeProvider>["formatContext"]) {
    const mock = createMockFrappe();
    const transport: FrappeTransport = async (m, a) => (m === "frappe.desk.form.load.getdoctype" ? { docs: [META], user_settings: "{}" } : mock.transport(m, a));
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: "u@x.com", roles }} formatContext={formatContext}><FrappeListView doctype="ToDo" storage={null} {...props} /></FrappeProvider></QueryClientProvider>
      </ThemeProvider>,
    );
  }

  it("bulk actions follow the DocType's role rights; the `permissions` prop overrides", async () => {
    const { unmount } = mountWith(["Guest"], { selectionMode: "bar", bulk: {} });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    // record.3: a role that may only read gets Assign To / Clear Assignment (Frappe's assign_to needs read) — never Delete
    if (screen.queryAllByRole("checkbox").length) fireEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(screen.queryByRole("button", { name: en("listBulkDelete") })).toBeNull();
    unmount();
    const second = mountWith(["System Manager"], { selectionMode: "bar", bulk: {} });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(await screen.findByRole("button", { name: en("listBulkDelete") })).toBeTruthy();
    second.unmount();
    mountWith(["System Manager"], { selectionMode: "bar", bulk: { permissions: { read: true } } });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(screen.queryByRole("button", { name: en("listBulkDelete") })).toBeNull();
  });

  it("numbers, currency and dates use the site's formats (formatValue)", async () => {
    const DEAL = { name: "Deal", title_field: "title", fields: [
      { fieldname: "title", label: "Title", fieldtype: "Data", in_list_view: 1 },
      { fieldname: "value", label: "Value", fieldtype: "Currency", options: "currency", in_list_view: 1 },
      { fieldname: "currency", label: "Currency", fieldtype: "Link", options: "Currency" },
      { fieldname: "due", label: "Due", fieldtype: "Date", in_list_view: 1 },
    ] };
    const seen: string[][] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.form.load.getdoctype") return { docs: [DEAL], user_settings: "{}" };
      if (method === "frappe.desk.listview.get_list_settings") return { message: null };
      if (method === "frappe.desk.reportview.get") { const f = JSON.parse(String(args.fields)) as string[]; seen.push(f); return { message: { keys: f, values: [f.map((k) => ({ name: "D1", title: "T", value: 1234567.5, currency: "SAR", due: "2026-10-15" } as Record<string, unknown>)[k] ?? null)], user_info: {} } }; }
      if (method === "frappe.desk.reportview.get_count") return { message: 1 };
      throw new Error(method);
    };
    const client = createFrappeClient({ transport });
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FrappeProvider client={client} formatContext={{ numberFormat: "#.###,##", dateFormat: "dd-mm-yyyy" }}><FrappeListView doctype="Deal" storage={null} /></FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    const text = bodyRows()[0].textContent ?? "";
    expect(text).toContain("1.234.567,50");
    expect(text).toContain("15-10-2026");
    expect(seen.at(-1)).toContain("currency"); // the currency companion field is requested
  });
});

describe("User links show full names; number and date cells never wrap", () => {
  it("allocated_to: full name from the User lookup, id as title and fallback; assignee column from user_info", async () => {
    const mock = createMockFrappe();
    const transport: FrappeTransport = async (m, a) => {
      if (m === "frappe.client.get_list" && a.doctype === "User") {
        return { message: [{ name: "sara@example.com", full_name: "Sara Ali" }, { name: "omar@example.com", full_name: "Omar Hassan" }] };
      }
      return mock.transport(m, a);
    };
    mount(transport, { columns: [{ key: "allocated_to", label: "Assignee", type: "link", fieldtype: "Link" }] });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    await waitFor(() => expect(document.body.textContent).toContain("Sara Ali"));
    expect(document.body.textContent).toContain("Omar Hassan");
    expect(document.body.textContent).toContain("khaled@example.com"); // not returned by the lookup → the id
    expect(document.querySelector('[title="sara@example.com"]')?.textContent).toBe("Sara Ali");
  });
  it("date / number cells are nowrap", async () => {
    const mock = createMockFrappe();
    mount(mock.transport, { columnLimit: false }); // uncapped set; Desk's width cap is tested in list-query
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    const dateCell = [...document.querySelectorAll("tbody td:not([data-like-cell]) span[dir=ltr]")][0];
    expect(dateCell?.className).toContain("whitespace-nowrap");
  });
});

describe("Desk's list conventions: subject first, empty states, selection bar placement, opaque popover", () => {
  it("without curated columns the title field (else the ID) is the first, visible column", async () => {
    const mock = createMockFrappe();
    mount(mock.transport);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect([...document.querySelectorAll("thead th:not([data-list-end]):not([data-list-select])")].map((h) => h.textContent?.trim()).slice(0, 2)).toEqual(["Description", "Status"]);
  });
  it("empty: 'you haven't created a …' + the create action; with filters: 'no … found' + Clear filters", async () => {
    const mock = createMockFrappe({ rows: [] });
    const onCreate = vi.fn();
    // P35: the create action needs the create right (the Administrator has every right, permissions.py:506-507)
    mount(mock.transport, { onCreate }, "ToDo", { user: "Administrator" });
    expect(await screen.findByText("You haven't created a ToDo yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create your first ToDo" }));
    expect(onCreate).toHaveBeenCalled();
    cleanup();
    const full = createMockFrappe();
    mount(full.transport);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.change(screen.getByPlaceholderText("Search…"), { target: { value: "zzzzzz-nothing" } });
    expect(await screen.findByText("No ToDo found with matching filters")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
  });
  it("the selection bar comes before the table, so selecting never scrolls it away", async () => {
    const mock = createMockFrappe();
    mount(mock.transport, { selectionMode: "bar", bulk: { permissions: { delete: true } } });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    const bar = await screen.findByRole("region", { name: /1/ });
    const table = document.querySelector("table")!;
    expect(bar.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("Desk's header count and row activity (list_view.js:658-684, 946-998)", () => {
  const stamp = (ms: number) => { const d = new Date(ms); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.000000`; };

  it("the rows never wait for the count: a placeholder in the header and footer until it answers, then “20 of 45”", async () => {
    const mock = createMockFrappe();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    mount(async (method, args) => { if (method === "frappe.desk.reportview.get_count") await gate; return mock.transport(method, args); });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(document.querySelector("[data-list-count]")?.getAttribute("data-list-count")).toBe("counting");
    expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of ");
    expect(screen.getByText(`Total: ${en("listCounting")}`)).toBeTruthy();
    release();
    await waitFor(() => expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of 45"));
    expect(screen.getByText("Total: 45")).toBeTruthy();
  });

  it("a count that fails leaves the rows on screen, without a total", async () => {
    const mock = createMockFrappe();
    mount(async (method, args) => { if (method === "frappe.desk.reportview.get_count") throw new Error("timeout"); return mock.transport(method, args); });
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    await pause();
    expect(bodyRows()).toHaveLength(20);
    expect(document.querySelector("[data-list-count]")).toBeNull();
  });

  it("each row shows its last modified (short form) and comment count before the heart", async () => {
    const now = Date.now();
    const rows = [
      { ...todoRows()[0], name: "a", modified: stamp(now - 15 * 86_400_000), _comments: JSON.stringify([{ name: "c1" }, { name: "c2" }]) },
      { ...todoRows()[1], name: "b", modified: stamp(now - 5 * 60_000), _comments: null },
    ];
    mount(createMockFrappe({ rows }).transport, {}, "ToDo", { user: "sara@example.com" });
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    const activity = [...document.querySelectorAll("[data-row-activity]")];
    expect(activity.map((a) => a.querySelector("[data-modified]")?.textContent)).toEqual(["5 m", "2 w"]); // modified desc
    expect(activity.map((a) => a.querySelector("[data-comment-count]")?.textContent)).toEqual(["0", "2"]);
    expect(activity[0].closest("td")?.querySelector("[aria-pressed]")).toBeTruthy(); // the heart shares the cell
  });

  it("comment counts follow List View Settings (disable_comment_count)", async () => {
    mount(createMockFrappe({ listSettings: { disable_comment_count: 1 } }).transport);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(document.querySelector("[data-row-activity] [data-modified]")).toBeTruthy();
    expect(document.querySelector("[data-comment-count]")).toBeNull();
  });
});

describe("row checkboxes on every list (Desk), 0.11.0-dev.17", () => {
  // rights known (0.11.0 fails closed: unknown rights → no checkboxes)
  it("on by default with Desk's actions; bulk={false} turns them off", async () => {
    const sm = { user: "a@x.com", roles: ["System Manager"] };
    const first = mount(createMockFrappe().transport, {}, "ToDo", sm);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(bodyRows()[0].querySelector('[role="checkbox"]')).toBeTruthy();
    expect(document.querySelector("thead [data-list-select]")).toBeTruthy();
    first.unmount();
    mount(createMockFrappe().transport, { bulk: false }, "ToDo", sm);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(bodyRows()[0].querySelector('[role="checkbox"]')).toBeNull();
  });
});
