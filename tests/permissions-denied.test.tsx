/**
 * 0.11.0-dev.15 — owner decision 2026-12-06: a control the user is KNOWN not to be allowed to use stays visible,
 * disabled, with the reason (`Denied`); unknown rights refuse nothing. ListView's source-agnostic `permissions`, and
 * `useCan(doctype)` for an app's own buttons. (FrappeListView / FrappeFormView behaviour: list-io, frappe-list-p35,
 * frappe-list-integration, sim-permissions, parity/permissions-p27.)
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button, Denied, ListView, ThemeProvider, type ColumnDef } from "../src";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { useCan } from "../src/frappe";
import { createFixtureTransport } from "../src/frappe/testing";
import type { DocTypeMeta } from "../src/frappe/contract";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(cleanup);
const wrap = (ui: React.ReactElement) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>);

describe("Denied", () => {
  it("no reason: the child as it is (enabled, clickable)", () => {
    const click = vi.fn();
    wrap(<Denied reason={undefined}><Button onClick={click}>New</Button></Denied>);
    const b = screen.getByRole("button", { name: "New" }) as HTMLButtonElement;
    expect(b.disabled).toBe(false);
    fireEvent.click(b);
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-denied]")).toBeNull();
  });
  it("a reason: the child disabled, its click dropped; the wrapper carries the reason (title) and is focusable", () => {
    const click = vi.fn();
    wrap(<Denied reason="No right"><Button onClick={click}>New</Button></Denied>);
    const b = screen.getByRole("button", { name: "New" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(b);
    expect(click).not.toHaveBeenCalled();
    const w = b.closest("[data-denied]") as HTMLElement;
    expect(w.getAttribute("title")).toBe("No right");
    expect(w.tabIndex).toBe(0);
  });
});

type Row = { id: string; name: string };
const cols: ColumnDef<Row>[] = [{ key: "name", label: "Name" }];

describe("ListView permissions (source-agnostic)", () => {
  it("create: false → primaryAction shown disabled with the default reason; omitted → usable", () => {
    const click = vi.fn();
    const { unmount } = wrap(<ListView<Row> rows={[{ id: "1", name: "A" }]} columns={cols} rowKey={(r) => r.id} storage={null}
      primaryAction={<Button onClick={click}>New call</Button>} permissions={{ create: false }} />);
    const b = screen.getByRole("button", { name: "New call" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.closest("[data-denied]")?.getAttribute("title")).toBe("You don't have permission to create");
    fireEvent.click(b);
    expect(click).not.toHaveBeenCalled();
    unmount();
    wrap(<ListView<Row> rows={[{ id: "1", name: "A" }]} columns={cols} rowKey={(r) => r.id} storage={null}
      primaryAction={<Button onClick={click}>New call</Button>} />);
    fireEvent.click(screen.getByRole("button", { name: "New call" }));
    expect(click).toHaveBeenCalledTimes(1);
  });
  it("create: false → the empty-state action is disabled too, with the app's own reason", () => {
    const click = vi.fn();
    wrap(<ListView<Row> rows={[]} columns={cols} rowKey={(r) => r.id} storage={null} emptyAction={{ label: "Create first", onClick: click }}
      permissions={{ create: false, createDeniedReason: "Only supervisors create queues" }} />);
    const b = screen.getByRole("button", { name: "Create first" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.closest("[data-denied]")?.getAttribute("title")).toBe("Only supervisors create queues");
  });
});

function Probe({ doctype }: { doctype: string }) {
  const c = useCan(doctype);
  return <span data-testid="can" data-known={String(c.known)} data-create={String(c.can("create"))} data-export={String(c.can("export"))}
    data-denied={c.denied("create", "no") ?? ""} />;
}
const MEMO = {
  name: "Memo", module: "Desk", istable: 0, issingle: 0, is_submittable: 0, autoname: "hash", title_field: "title",
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
  permissions: [
    { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, export: 1 },
    { role: "Reader", permlevel: 0, read: 1 },
  ],
} as unknown as DocTypeMeta;
function mountCan(session: { user: string; roles?: string[] }) {
  const client = createFrappeClient({ transport: createFixtureTransport({ meta: { Memo: [MEMO] }, docs: { Memo: [] }, user: session.user } as never) });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return wrap(<QueryClientProvider client={qc}><FrappeProvider client={client} session={session}><Probe doctype="Memo" /></FrappeProvider></QueryClientProvider>);
}

describe("useCan(doctype)", () => {
  it("System Manager: known, may create and export, nothing denied", async () => {
    mountCan({ user: "u@x.com", roles: ["System Manager"] });
    await waitFor(() => expect(screen.getByTestId("can").getAttribute("data-known")).toBe("true"));
    const el = screen.getByTestId("can");
    expect([el.getAttribute("data-create"), el.getAttribute("data-export"), el.getAttribute("data-denied")]).toEqual(["true", "true", ""]);
  });
  it("a read-only role: known, create refused → denied() gives the reason", async () => {
    mountCan({ user: "r@x.com", roles: ["Reader"] });
    await waitFor(() => expect(screen.getByTestId("can").getAttribute("data-known")).toBe("true"));
    const el = screen.getByTestId("can");
    expect([el.getAttribute("data-create"), el.getAttribute("data-denied")]).toEqual(["false", "no"]);
  });
  it("roles unknown: not known, nothing denied (the server decides)", async () => {
    mountCan({ user: "r@x.com" });
    await new Promise((r) => setTimeout(r, 50));
    const el = screen.getByTestId("can");
    expect([el.getAttribute("data-known"), el.getAttribute("data-denied")]).toEqual(["false", ""]);
  });
});
