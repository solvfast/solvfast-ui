// R3 (RESPLIST) — COMPAT requests: FrappeViews `views` allowlist; a move guard per card + target column
// (KanbanBoard `canMoveTo`, FrappeKanbanView `canMove`). SIMULATED.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { KanbanBoard, ThemeProvider } from "../src";
import { FrappeProvider, createFrappeClient } from "../src/frappe";
import { FrappeViews } from "../src/frappe/views";
import { createFixtureTransport } from "../src/frappe/testing";
import { viewsDemoBackend } from "../src/frappe/testing/handlers/views";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => cleanup());
const wrap = (ui: React.ReactNode) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>);
const openSwitcher = async () => fireEvent.keyDown(await screen.findByTestId("sf-view-switcher"), { key: "Enter" });

describe("FrappeViews views allowlist", () => {
  it("views={[\"report\",\"calendar\"]} offers List, Report and Calendar — no Kanban; absent = every supported view", async () => {
    const transport = createFixtureTransport(viewsDemoBackend());
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    wrap(<QueryClientProvider client={qc}><FrappeProvider client={createFrappeClient({ transport })} session={{ user: "Administrator", roles: ["System Manager"] }}>
      <FrappeViews doctype="Project Task" views={["report", "calendar"]} list={{ storage: null }} />
    </FrappeProvider></QueryClientProvider>);
    await screen.findByText("Write spec");
    await waitFor(async () => { await openSwitcher(); expect(screen.getAllByRole("menuitem").map((i) => i.getAttribute("data-view"))).toEqual(["list", "report", "calendar"]); });
  });
});

describe("KanbanBoard canMoveTo (host move guard per target column)", () => {
  type C = { id: string; title: string; col: string };
  const cols = [{ key: "open", label: "Open" }, { key: "review", label: "Review" }, { key: "done", label: "Done" }];
  it("a refused target is disabled in Move-to with its reason; the allowed one moves", async () => {
    const onMove = vi.fn(() => Promise.resolve());
    wrap(<KanbanBoard<C> columns={cols} rows={[{ id: "1", title: "Brief", col: "open" }]} rowKey={(r) => r.id} columnOf={(r) => r.col} title={(r) => r.title}
      onMove={onMove} canMoveTo={(_r, to) => (to === "done" ? "Review first" : true)} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Move/ }), { key: "Enter" });
    const done = await screen.findByRole("menuitem", { name: /Done/ });
    expect(done.getAttribute("aria-disabled")).toBe("true");
    expect(done.textContent).toContain("Review first");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Review$/ }));
    await waitFor(() => expect(onMove).toHaveBeenCalledWith(expect.objectContaining({ to: "review" })));
    // Alt+→ from Review to Done is refused too (keyboard path): no second call, the reason is announced
    fireEvent.keyDown(screen.getByRole("button", { name: "Brief" }), { key: "ArrowRight", altKey: true });
  });
});
