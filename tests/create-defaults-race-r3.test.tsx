// R3 (RESPLIST) — B-48 race found by the rc.4 gate: "Add" is enabled as soon as the meta (rights) is known, but the new
// document's defaults were read from the ROW REQUEST, which exists only after List View Settings answered and the list
// reported its state. Clicking Add in that window started the document WITHOUT the filters the user sees (status Open
// instead of Closed). Deterministic: List View Settings never answer here, so the row request is never built.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, type FrappeTransport } from "../src/frappe";
import { TODO_META, createMockFrappe } from "../playground/src/demo/mock-frappe";

beforeAll(() => { globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
afterEach(() => cleanup());
const PERMS = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }];

function mount(props: Record<string, unknown>, holdSettings: boolean) {
  const mock = createMockFrappe();
  const transport: FrappeTransport = async (m, a) => {
    if (m === "frappe.desk.form.load.getdoctype") return { docs: [{ ...TODO_META, permissions: PERMS, quick_entry: 0 }], user_settings: "{}" } as never;
    if (m === "frappe.desk.listview.get_list_settings" && holdSettings) return new Promise<never>(() => {});
    return mock.transport(m, a) as never;
  };
  render(<ThemeProvider defaultLanguage="en" storageKeys={null}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <FrappeProvider client={createFrappeClient({ transport })} session={{ user: "u@x.com", roles: ["System Manager"] }}><FrappeListView doctype="ToDo" storage={null} metaCache={false} {...props} /></FrappeProvider>
  </QueryClientProvider></ThemeProvider>);
}

describe("B-48 the new document starts with the filters the user sees, whenever Add is clicked", () => {
  it.each([["before the row request exists (settings unanswered)", true], ["after the rows loaded", false]])("%s", async (_label, hold) => {
    const opened: Record<string, unknown>[] = [];
    mount({ initialQuery: { conjunction: "and", conditions: [{ id: "c1", field: "status", operator: "equals", value: "Closed" }] },
      baseFilters: [["ToDo", "allocated_to", "=", "sara@example.com"]],
      create: { onOpenFullForm: (d: Record<string, unknown>) => opened.push(d), defaults: { routeOptions: { priority: "High" } } } }, hold);
    fireEvent.click(await screen.findByTestId("sf-list-add"));
    await waitFor(() => expect(opened).toHaveLength(1));
    expect(opened[0]).toMatchObject({ status: "Closed", priority: "High", allocated_to: "sara@example.com" });
  });
});
