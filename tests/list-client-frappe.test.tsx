import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider, type ColumnDef } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, useFrappeClientList, type FrappeTransport } from "../src/frappe";
import { TODO_META, createMockFrappe, todoRows } from "../playground/src/demo/mock-frappe";
import { defaultMessages } from "../src/theme/messages";

const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

type Row = { name: string; description: string };
const COLUMNS: ColumnDef<Row>[] = [{ key: "description", label: "Description", type: "text" }];
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => !tr.hasAttribute("aria-hidden") && tr.querySelectorAll("td").length > 1);
const SESSION = { user: "sara@example.com", roles: ["System Manager"] };

function wrap(transport: FrappeTransport, node: React.ReactNode) {
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <FrappeProvider client={createFrappeClient({ transport })} session={SESSION}>{node}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

function ClientList({ rows, bulk }: { rows: Row[]; bulk?: false }) {
  const rowKey = React.useCallback((r: Row) => r.name, []);
  const parts = useFrappeClientList<Row>({ doctype: "ToDo", rows, rowKey, bulk });
  return <><ListView<Row> rows={rows} rowKey={rowKey} columns={COLUMNS} searchFields={["description"]} {...parts.listProps} />{parts.dialogs}</>;
}

describe("ListView count (client mode)", () => {
  it("shows “shown of matching” and follows the search", async () => {
    const rows: Row[] = Array.from({ length: 25 }, (_, i) => ({ name: `r${i}`, description: i < 3 ? `alpha ${i}` : `beta ${i}` }));
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><ListView<Row> rows={rows} rowKey={(r) => r.name} columns={COLUMNS} searchFields={["description"]} count /></ThemeProvider>);
    await waitFor(() => expect(document.querySelector("[data-list-count]")?.textContent).toBe("20 of 25"));
    fireEvent.change(screen.getByPlaceholderText(/Search/), { target: { value: "alpha" } });
    await waitFor(() => expect(document.querySelector("[data-list-count]")?.textContent).toBe("3 of 3"));
  });
});

describe("useFrappeClientList: Desk's row furniture on an app's own rows", () => {
  it("one reportview.get for the names on the list; row time, comment count, heart, checkboxes and the count", async () => {
    const mock = createMockFrappe();
    const rows: Row[] = todoRows().slice(0, 5).map((r) => ({ name: String(r.name), description: String(r.description) }));
    wrap(mock.transport, <ClientList rows={rows} />);
    await waitFor(() => expect(document.querySelectorAll("[data-row-activity] [data-comment-count]")).toHaveLength(5));
    const gets = mock.calls.filter((c) => c.method === "frappe.desk.reportview.get");
    expect(gets).toHaveLength(1);
    const f = gets[0].args.filters;
    expect(typeof f === "string" ? JSON.parse(f) : f).toEqual([["name", "in", rows.map((r) => r.name)]]);
    expect(document.querySelector("[data-list-count]")?.textContent).toBe("5 of 5");
    expect(bodyRows()[0].querySelector('[role="checkbox"]')).toBeTruthy();
    const heart = within(bodyRows()[0]).getByRole("button", { pressed: false });
    fireEvent.click(heart);
    await waitFor(() => expect(mock.calls.some((c) => c.method === "frappe.desk.like.toggle_like" && c.args.add === "Yes")).toBe(true));
  });

  it("bulk={false}: no checkboxes", async () => {
    const rows: Row[] = todoRows().slice(0, 2).map((r) => ({ name: String(r.name), description: String(r.description) }));
    wrap(createMockFrappe().transport, <ClientList rows={rows} bulk={false} />);
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    expect(bodyRows()[0].querySelector('[role="checkbox"]')).toBeNull();
  });
});

describe("FrappeListView: a list with its own Actions keeps only those", () => {
  const PERMS = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, export: 1 }];
  const transport = (): FrappeTransport => {
    const mock = createMockFrappe();
    return async (m, a) => (m === "frappe.desk.form.load.getdoctype" ? { docs: [{ ...TODO_META, permissions: PERMS }], user_settings: "{}" } : mock.transport(m, a)) as never;
  };
  const openActions = async () => {
    await waitFor(() => expect(bodyRows().length).toBeGreaterThan(0));
    fireEvent.click(within(bodyRows()[0]).getByRole("checkbox"));
    fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" });
    await screen.findAllByRole("menuitem");
  };

  it("control: without its own Actions, Desk's Delete is offered", async () => {
    wrap(transport(), <FrappeListView doctype="ToDo" storage={null} />);
    await openActions();
    expect(screen.getByRole("menuitem", { name: en("listBulkDelete") })).toBeTruthy();
  });

  // record.3: an app's own Actions are ADDED next to Desk's (no longer instead of them); `bulk={false}` keeps only its own
  it("with its own bulkActions: those AND Desk's (record.3); bulk={false}: only those", async () => {
    const { unmount } = wrap(transport(), <FrappeListView doctype="ToDo" storage={null} selectable bulkActions={[{ key: "mine", label: "Mine", run: () => {} }]} />);
    await openActions();
    expect(screen.getByRole("menuitem", { name: "Mine" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: en("listBulkDelete") })).toBeTruthy();
    unmount();
    wrap(transport(), <FrappeListView doctype="ToDo" storage={null} selectable bulk={false} bulkActions={[{ key: "mine", label: "Mine", run: () => {} }]} />);
    await openActions();
    expect(screen.getByRole("menuitem", { name: "Mine" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: en("listBulkDelete") })).toBeNull();
  });
});
