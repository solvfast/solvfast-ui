// R3 (RESPLIST) — DSGAPS requests R-L1 (async bulk.prepare), R-L2 (create.canCreate), R-L3 (provider traceback roles +
// DocType names). SIMULATED: the playground mock.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, useFrappeSettings, type FrappeTransport } from "../src/frappe";
import type { FrappeBulkOptions as FrappeListBulk } from "../src/frappe/list/FrappeBulkActions";
import { TODO_META, createMockFrappe } from "../playground/src/demo/mock-frappe";

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const PERMS = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }, { role: "Reader", permlevel: 0, read: 1 }];

function mountList(roles: string[], props: Record<string, unknown>, deniedControls?: "disable" | "hide") {
  const mock = createMockFrappe();
  const transport: FrappeTransport = async (m, a) => {
    if (m === "frappe.desk.form.load.getdoctype") return { docs: [{ ...TODO_META, permissions: PERMS }], user_settings: "{}" } as never;
    if (m === "frappe.desk.reportview.delete_items") { mock.calls.push({ method: m, args: a } as never); return { message: null } as never; }
    return mock.transport(m, a);
  };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={createFrappeClient({ transport })} session={{ user: "u@x.com", roles }} deniedControls={deniedControls}><FrappeListView doctype="ToDo" storage={null} {...props} /></FrappeProvider>
  </QueryClientProvider></ThemeProvider>);
  return mock;
}
const rows = () => [...document.querySelectorAll("tbody tr")].filter((tr) => tr.querySelectorAll("td").length > 1 && !tr.hasAttribute("aria-hidden"));

describe("R-L2 create.canCreate replaces the DocType's create right", () => {
  it("a Reader gets Add disabled by default (dev.15) and none with deniedControls=\"hide\"; canCreate: true offers it; canCreate: false refuses it for a System Manager", async () => {
    const added = () => screen.queryByTestId("sf-list-add") as HTMLButtonElement | null;
    mountList(["Reader"], { create: { onCreate: () => {} } });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await waitFor(() => expect(added()?.disabled).toBe(true));
    expect(added()!.closest("[data-denied]")).not.toBeNull();
    cleanup();
    mountList(["Reader"], { create: { onCreate: () => {} } }, "hide");
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(added()).toBeNull();
    cleanup();
    mountList(["Reader"], { create: { onCreate: () => {}, canCreate: true } });
    expect(await screen.findByTestId("sf-list-add")).toBeTruthy();
    expect(added()!.disabled).toBe(false);
    cleanup();
    mountList(["System Manager"], { create: { onCreate: () => {}, canCreate: false } });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    await waitFor(() => expect(added()?.disabled).toBe(true));
    cleanup();
    mountList(["System Manager"], { create: { onCreate: () => {}, canCreate: false } }, "hide");
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    expect(added()).toBeNull();
  });
});

describe("R-L1 async bulk.prepare", () => {
  const select = (...i: number[]) => { for (const n of i) fireEvent.click(screen.getAllByRole("checkbox")[n]); };
  const runAction = async (name: string) => { fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" }); fireEvent.click(await screen.findByRole("menuitem", { name })); };
  it("awaited before the confirmation; a refused name is left out of the count and never sent", async () => {
    let refuse = "";
    const prepare = vi.fn(async (_k: string, names: string[]) => { refuse = names[0]!; return { [names[0]!]: "Locked by its lifecycle" }; });
    const mock = mountList(["System Manager"], { bulk: { prepare } as FrappeListBulk });
    await waitFor(() => expect(rows().length).toBeGreaterThan(1));
    select(1, 2);
    await runAction("Delete");
    const dlg = await screen.findByRole("alertdialog");
    expect(prepare).toHaveBeenCalledWith("delete", expect.any(Array));
    expect(dlg.textContent).toMatch(/\b1\b/);
    fireEvent.click(within(dlg).getAllByRole("button").at(-1)!);
    await waitFor(() => expect(mock.calls.some((c) => c.method === "frappe.desk.reportview.delete_items")).toBe(true));
    const sent = mock.calls.find((c) => c.method === "frappe.desk.reportview.delete_items")!.args as Record<string, unknown>;
    expect(String(sent.items)).not.toContain(refuse);
    expect(await screen.findByText(/Locked by its lifecycle/)).toBeTruthy();
  });
  it("a rejection fails closed: no confirmation opens and nothing is sent", async () => {
    const onError = vi.fn();
    const mock = mountList(["System Manager"], { bulk: { prepare: () => Promise.reject(new Error("Guard unavailable")), onError } as FrappeListBulk });
    await waitFor(() => expect(rows().length).toBeGreaterThan(1));
    select(1);
    await runAction("Delete");
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onError).toHaveBeenCalled();
    expect(mock.calls.some((c) => c.method === "frappe.desk.reportview.delete_items")).toBe(false);
  });
});

describe("R-L3 provider: traceback roles and DocType names", () => {
  const Probe = () => <span data-testid="tb">{String(!!useFrappeSettings().canSeeTraceback)}</span>;
  const tb = (canSeeTraceback: unknown, roles: string[]) => {
    render(<FrappeProvider client={createFrappeClient({ transport: async () => ({}) })} session={{ user: "u@x.com", roles }} canSeeTraceback={canSeeTraceback as never}><Probe /></FrappeProvider>);
    const v = screen.getByTestId("tb").textContent; cleanup(); return v;
  };
  it("{ roles } is tracebackRoleCheck(roles); \"system-manager\" is tracebackRoleCheck()", () => {
    expect(tb({ roles: ["Sayr Platform Administrator"] }, ["Sayr Platform Administrator"])).toBe("true");
    expect(tb({ roles: ["Sayr Platform Administrator"] }, ["Sales User"])).toBe("false");
    expect(tb("system-manager", ["System Manager"])).toBe("true");
    expect(tb("system-manager", ["Sales User"])).toBe("false");
  });
  it("doctypeLabels renders FrappeDoctypeNames around the app (children still render)", () => {
    render(<FrappeProvider client={createFrappeClient({ transport: async () => ({}) })} doctypeLabels={{ "Sayr Ticket": "Ticket" }}><span>child</span></FrappeProvider>);
    expect(screen.getByText("child")).toBeTruthy();
  });
});
