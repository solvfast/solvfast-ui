/**
 * 0.11.0 reconciliation (rc.5 line + the dev.7 … dev.14 line): the places where both lines did the same thing keep ONE
 * mechanism — one progress dialog per event, one "already shown" rule for refused actions, one breadcrumb component,
 * one realtime relay — and the phone shell stays one line with the assistant clear of it.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell, ThemeProvider, useShellCrumb, type NavItem } from "../src";
import { FrappeProvider, FrappeProgressDialog, createRefusalDialogs, useFrappeMessages, toFrappeError } from "../src/frappe";
import { createFrappeClient } from "../src/frappe/client";
import { createManualRealtime, createSocketRealtime } from "../src/frappe/services";
import { FrappeForm } from "../src/frappe/form";
import { createFixtureTransport } from "../src/frappe/testing";
import type { DocTypeMeta } from "../src/frappe/contract";
import type { FrappeTransport } from "../src/frappe/client";
import todoEn from "./fixtures/real-15.110/todo.en.json";

function viewport(width: number) {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? width >= Number(m[2]) : false;
    return { media: q, matches: m ? (m[1] ? !hit : hit) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
}
const real = window.matchMedia;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); window.matchMedia = real; delete (globalThis as { __sf_boot?: unknown }).__sf_boot; });

const client = () => createFrappeClient({ transport: async () => ({}) });
const wrap = (ui: React.ReactNode, props: Partial<React.ComponentProps<typeof FrappeProvider>> = {}) => (
  <ThemeProvider storageKeys={null} defaultLanguage="en">
    <QueryClientProvider client={new QueryClient()}>
      <FrappeProvider client={client()} {...props}>{ui}</FrappeProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

describe("realtime: one relay", () => {
  it("the hub's `on` and the contract's `subscribeEvent` share one socket listener per event", () => {
    const handlers = new Map<string, Set<(...a: unknown[]) => void>>();
    const socket = {
      emit: () => {}, on: (e: string, l: (...a: unknown[]) => void) => { (handlers.get(e) ?? handlers.set(e, new Set()).get(e)!).add(l); },
      off: (e: string, l: (...a: unknown[]) => void) => { handlers.get(e)?.delete(l); },
    };
    const hub = createSocketRealtime(socket);
    const got: unknown[] = [];
    const a = hub.on("progress", (d) => got.push(["on", d]));
    const b = hub.subscribeEvent!("progress", (d) => got.push(["sub", d]));
    expect(handlers.get("progress")!.size).toBe(1);
    handlers.get("progress")!.forEach((l) => l({ percent: 5 }));
    expect(got).toEqual([["on", { percent: 5 }], ["sub", { percent: 5 }]]);
    a(); expect(handlers.get("progress")!.size).toBe(1);
    b(); expect(handlers.get("progress")!.size).toBe(0);
  });
});

describe("progress: one dialog per event", () => {
  it("the provider's site-wide dialog alone, then the app's FrappeProgressDialog alone while mounted", async () => {
    const hub = createManualRealtime();
    function Page({ own }: { own: boolean }) { return own ? <FrappeProgressDialog /> : null; }
    const view = render(wrap(<Page own={false} />, { realtime: hub }));
    await act(async () => { hub.emit("progress", { progress: [1, 4], title: "Importing" }); });
    expect(document.querySelectorAll("[data-progress-dialog]").length).toBe(1);
    view.rerender(wrap(<Page own />, { realtime: hub }));
    await act(async () => { hub.emit("progress", { progress: [2, 4], title: "Importing" }); });
    await waitFor(() => expect(document.querySelectorAll("[data-progress-dialog]").length).toBe(1));
    expect(screen.getAllByRole("dialog").length).toBe(1);
    expect(document.querySelector("[data-progress-percent]")!.getAttribute("data-progress-percent")).toBe("50");
  });
});

describe("refused actions: one decision path", () => {
  it("an error shown by createRefusalDialogs is not shown again (nor closed) by showError, and the other way round", async () => {
    const refusals = createRefusalDialogs();
    let api: ReturnType<typeof useFrappeMessages> | null = null;
    function Probe() { api = useFrappeMessages(); return <refusals.RefusalBridge />; }
    render(wrap(<Probe />));
    const e1 = toFrappeError(417, { exc_type: "ValidationError", _server_messages: JSON.stringify([JSON.stringify({ message: "Due date is before today", title: "Not allowed" })]) });
    act(() => { expect(refusals.refusalDialog(e1)).toBe(true); });
    expect((await screen.findByRole("dialog")).textContent).toContain("Due date is before today");
    act(() => api!.showError!(e1));
    expect(screen.getByRole("dialog").textContent).toContain("Due date is before today");

    const e2 = toFrappeError(403, { exc_type: "PermissionError", _server_messages: JSON.stringify([JSON.stringify({ message: "No permission for SRF Note" })]) });
    act(() => api!.showError!(e2));
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toContain("Not permitted"));
    expect(refusals.shownInDialog(e2)).toBe(true);
  });

  it("showError: a bare 403 in Arabic reads the Arabic title and fallback sentence (as createRefusalDialogs)", async () => {
    let api: ReturnType<typeof useFrappeMessages> | null = null;
    function Probe() { api = useFrappeMessages(); return null; }
    render(
      <ThemeProvider storageKeys={null} defaultLanguage="ar">
        <QueryClientProvider client={new QueryClient()}><FrappeProvider client={client()}><Probe /></FrappeProvider></QueryClientProvider>
      </ThemeProvider>,
    );
    const e = toFrappeError(403, {});
    Object.assign(e, { message: "" });
    act(() => api!.showError!(e));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("غير مسموح لك بهذا الإجراء.");
  });

  it("showError uses the provider's business DocType names", async () => {
    let api: ReturnType<typeof useFrappeMessages> | null = null;
    function Probe() { api = useFrappeMessages(); return null; }
    render(wrap(<Probe />, { doctypeLabels: { "SRF Note": "Note" } }));
    const e = toFrappeError(417, { exc_type: "LinkExistsError", _server_messages: JSON.stringify([JSON.stringify({ message: "Cannot delete because SRF Note N-1 is linked" })]) });
    act(() => api!.showError!(e));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Cannot delete because Note N-1 is linked");
    expect(dialog.textContent).not.toContain("SRF Note");
  });
});

describe("a refused save: one decision (Lead/APPREC regression on 5efdd51)", () => {
  function mountForm(fail: () => never) {
    const base = createFixtureTransport({
      meta: { ToDo: (todoEn as { docs: unknown[] }).docs as DocTypeMeta[] },
      docs: { ToDo: [{ doctype: "ToDo", name: "TD-1", description: "Call Ann", status: "Open", priority: "High", modified: "2026-11-01 10:00:00.000000", owner: "Administrator" }] },
    });
    const transport: FrappeTransport = async (m, a) => (m === "frappe.desk.form.save.savedocs" ? fail() : base(m, a));
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FrappeProvider client={createFrappeClient({ transport })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
  }
  async function saveEdited() {
    const ed = await screen.findByRole("textbox", { name: /Description/ });
    ed.innerHTML = "<p>Edited</p>"; fireEvent.input(ed); fireEvent.blur(ed);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  }

  it("a 500 on save stays the form's own error state — no message dialog", async () => {
    mountForm(() => { throw toFrappeError(500, { exc_type: "ZeroDivisionError", _server_messages: JSON.stringify([JSON.stringify({ message: "boom" })]) }); });
    await saveEdited();
    await waitFor(() => expect(document.querySelector("[data-frappe-error], [role=alert]")).not.toBeNull());
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a network failure on save stays inline too", async () => {
    mountForm(() => { throw toFrappeError(0, {}); });
    await saveEdited();
    await waitFor(() => expect(document.querySelector("[data-frappe-error], [role=alert]")).not.toBeNull());
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a validation refusal opens the dialog", async () => {
    mountForm(() => { throw toFrappeError(417, { exc_type: "ValidationError", _server_messages: JSON.stringify([JSON.stringify({ message: "Due date is before today", raise_exception: 1 })]) }); });
    await saveEdited();
    expect((await screen.findByRole("dialog")).textContent).toContain("Due date is before today");
  });

  it("a permission refusal opens the dialog titled Not permitted", async () => {
    mountForm(() => { throw toFrappeError(403, { exc_type: "PermissionError", _server_messages: JSON.stringify([JSON.stringify({ message: "No permission for ToDo" })]) }); });
    await saveEdited();
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Not permitted");
  });
});

const ITEMS: NavItem[] = [
  { id: "sales", href: "/app/sales", label: "Sales", children: [{ id: "leads", href: "/app/sales/leads", label: "Leads" }] },
];
function Record() { useShellCrumb("Acme Corp"); return <p>record</p>; }

describe("shell: one breadcrumb component; phones keep one line", () => {
  it("desktop: AppShell breadcrumbs is the Breadcrumbs component (trailing), the record's title in the <h1>", async () => {
    viewport(1280);
    const nav = vi.fn();
    const view = render(<ThemeProvider storageKeys={null}><AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath="/app/sales/leads/L-1" onNavigate={nav} breadcrumbs assistant={false} documentTitle={false} collapsedStorageKey={null}><Record /></AppShell></ThemeProvider>);
    await waitFor(() => expect(view.container.querySelector("h1")?.textContent).toBe("Acme Corp"));
    const trail = view.container.querySelector("[data-shell-breadcrumbs]")!;
    expect(trail.hasAttribute("data-breadcrumbs")).toBe(true);
    expect(trail.querySelector("[data-breadcrumb-current]")).toBeNull();
    expect(trail.querySelectorAll("li[role=presentation]").length).toBe(2);
  });

  it("phone: no trail, one line; the trail's last step is Back's target", async () => {
    viewport(390);
    const nav = vi.fn();
    const view = render(<ThemeProvider storageKeys={null}><AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath="/app/sales/leads/L-1" onNavigate={nav} breadcrumbs assistant={false} documentTitle={false} collapsedStorageKey={null}><Record /></AppShell></ThemeProvider>);
    await waitFor(() => expect(view.container.querySelector("h1")?.textContent).toBe("Acme Corp"));
    expect(view.container.querySelector("[data-shell-breadcrumbs]")).toBeNull();
    expect(view.container.querySelectorAll("[data-sf-header=shell] h1").length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(nav).toHaveBeenCalledWith("/app/sales/leads", ITEMS[0].children![0]);
  });

  it("phone: back={false} keeps Back hidden even with a trail", async () => {
    viewport(390);
    const view = render(<ThemeProvider storageKeys={null}><AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath="/app/sales/leads/L-1" onNavigate={() => {}} breadcrumbs back={false} assistant={false} documentTitle={false} collapsedStorageKey={null}><Record /></AppShell></ThemeProvider>);
    await waitFor(() => expect(view.container.querySelector("h1")?.textContent).toBe("Acme Corp"));
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("assistant launcher on a phone: fixed, a ≥ 44 px target (size-12), above the mobile bar and the safe area", () => {
    viewport(390);
    (globalThis as { __sf_boot?: unknown }).__sf_boot = { assistant: { url: "/ai/panel" } };
    render(<ThemeProvider storageKeys={null}><AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath="/app/sales" onNavigate={() => {}} documentTitle={false} collapsedStorageKey={null}>page</AppShell></ThemeProvider>);
    const btn = document.querySelector<HTMLElement>("[data-assistant-launcher]")!;
    expect(btn.className).toContain("!fixed");
    expect(btn.className).toContain("size-12");
    expect(btn.className).toContain("safe-area-inset-bottom");
    expect(btn.getAttribute("style")).toContain("safe-area-inset-right");
  });
});
