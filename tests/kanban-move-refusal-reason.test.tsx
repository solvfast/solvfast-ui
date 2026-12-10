/**
 * 0.12.0 final: a refused Kanban move announces the server's refusal reason (permission / validation message from
 * `_server_messages` / `_error_message`), with the generic "Could not move {title}" as the fallback (no reason, network
 * or server errors). Core KanbanBoard: a rejection's text is the reason.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { KanbanBoard, type KanbanColumn } from "../src/list/views";
import { FrappeProvider, createFrappeClient, toFrappeError } from "../src/frappe";
import { FrappeKanbanView } from "../src/frappe/views";
import { createFixtureTransport } from "../src/frappe/testing";
import { viewsDemoBackend } from "../src/frappe/testing/handlers/views";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => cleanup());

const theme = (ui: React.ReactNode) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>;
const column = (label: string) => screen.getByRole("listitem", { name: label });
const cardsIn = (label: string) => [...column(label).querySelectorAll("[data-card-key]")].map((li) => li.getAttribute("data-card-key"));
const openMenu = (el: HTMLElement) => fireEvent.keyDown(el, { key: "Enter" });
const status = () => screen.getByTestId("sf-kanban-status").textContent;
const MOVE = "frappe.desk.doctype.kanban_board.kanban_board.update_order_for_single_card";
const msgs = (...m: object[]) => JSON.stringify(m.map((x) => JSON.stringify(x)));

function mount(fail: (method: string) => unknown | undefined, props: Partial<React.ComponentProps<typeof FrappeKanbanView>> = {}, onAlert?: (m: { message: string; indicator?: string }) => void) {
  const fixture = createFixtureTransport(viewsDemoBackend());
  const transport = Object.assign((method: string, args: Record<string, unknown>) => {
    const err = fail(method);
    return err ? Promise.reject(err) : fixture(method, args);
  }, fixture);
  const client = createFrappeClient({ transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(theme(
    <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }} onAlert={onAlert as never}>
      <FrappeKanbanView doctype="Project Task" storage={null} {...props} />
    </FrappeProvider></QueryClientProvider>,
  ));
  return fixture;
}

async function moveWriteSpecToWorking() {
  await screen.findByRole("button", { name: "Write spec" });
  openMenu(within(column("Open")).getByRole("button", { name: "Move Write spec" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Working" }));
}

describe("FrappeKanbanView: a refused move announces the server's reason", () => {
  it("validation (417, _server_messages raise_exception) → that message; the card goes back", async () => {
    mount((m) => (m === MOVE ? toFrappeError(417, {
      exc_type: "ValidationError",
      _server_messages: msgs({ message: "Task <b>T-1</b> cannot start before its spec is approved", raise_exception: 1, indicator: "red" }),
    }) : undefined));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(status()).toBe("Task T-1 cannot start before its spec is approved"));
    expect(cardsIn("Open")).toContain("T-1");
    expect(cardsIn("Working")).not.toContain("T-1");
  });

  it("the reason is also SHOWN (one Desk alert), not only announced; no reason → the generic text is shown", async () => {
    const shown: { message: string; indicator?: string }[] = [];
    mount((m) => (m === MOVE ? toFrappeError(403, { exc_type: "PermissionError", _error_message: "Insufficient Permission for Project Task" }) : undefined), {}, (a) => shown.push(a));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(shown.map((a) => a.message)).toEqual(["Insufficient Permission for Project Task"]));
    expect(shown[0].indicator).toBe("red");
    cleanup();
    const shown2: { message: string }[] = [];
    mount((m) => (m === MOVE ? new TypeError("Failed to fetch") : undefined), {}, (a) => shown2.push(a));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(shown2.map((a) => a.message)).toEqual(["Could not move Write spec"]));
  });

  it("permission (403, _error_message) → the permission message", async () => {
    mount((m) => (m === MOVE ? toFrappeError(403, { exc_type: "PermissionError", _error_message: "Insufficient Permission for Project Task" }) : undefined));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(status()).toBe("Insufficient Permission for Project Task"));
  });

  it("group mode: a refused frappe.client.set_value announces its reason", async () => {
    mount((m) => (m === "frappe.client.set_value" ? toFrappeError(417, {
      exc_type: "ValidationError", _server_messages: msgs({ message: "Priority is locked once work has started" }),
    }) : undefined), { groupBy: "priority" });
    await screen.findByRole("button", { name: "Write spec" });
    fireEvent.keyDown(within(column("High")).getByRole("button", { name: "Write spec" }), { key: "ArrowLeft", altKey: true });
    await waitFor(() => expect(status()).toBe("Priority is locked once work has started"));
  });

  it("a server error (500) or a network failure → the generic text (no traceback, no 'HTTP 500')", async () => {
    mount((m) => (m === MOVE ? toFrappeError(500, { exc_type: "ZeroDivisionError", exception: "ZeroDivisionError: division by zero", exc: "[\"Traceback…\"]" }) : undefined));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(status()).toBe("Could not move Write spec"));
    cleanup();
    mount((m) => (m === MOVE ? toFrappeError(0, {}) : undefined));
    await moveWriteSpecToWorking();
    await waitFor(() => expect(status()).toBe("Could not move Write spec"));
  });
});

describe("Core KanbanBoard: the rejection's text is the reason", () => {
  type C = { id: string; t: string; col: string };
  const COLS: KanbanColumn[] = [{ key: "todo", label: "To do" }, { key: "done", label: "Done" }];
  const CARDS: C[] = [{ id: "1", t: "One", col: "todo" }];
  const board = (onMove: () => Promise<unknown>) => render(theme(
    <KanbanBoard columns={COLS} rows={CARDS} rowKey={(c) => c.id} columnOf={(c) => c.col} title={(c) => c.t} onMove={onMove} />));
  const move = () => { openMenu(within(column("To do")).getByRole("button", { name: "Move One" })); fireEvent.click(screen.getByRole("menuitem", { name: "Done" })); };

  it("an Error with a message / a string → announced", async () => {
    board(vi.fn(() => Promise.reject(new Error("Only managers can close tasks"))));
    move();
    await waitFor(() => expect(status()).toBe("Only managers can close tasks"));
    cleanup();
    board(vi.fn(() => Promise.reject("Closed tasks are frozen")));
    move();
    await waitFor(() => expect(status()).toBe("Closed tasks are frozen"));
  });
  it("no reason (undefined, empty Error) → the generic fallback", async () => {
    board(vi.fn(() => Promise.reject()));
    move();
    await waitFor(() => expect(status()).toBe("Could not move One"));
    cleanup();
    board(vi.fn(() => Promise.reject(new Error(""))));
    move();
    await waitFor(() => expect(status()).toBe("Could not move One"));
  });
});
