// Desk's feedback (0.11.0-dev.11): a refused action in the message dialog (frappe.throw, LinkExistsError), the Server
// Error dialog with the traceback, the "Saved" alert, and the publish_progress dialog.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import todoEn from "./fixtures/real-15.110/todo.en.json";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, toFrappeError, FrappeError, type FrappeTransport } from "../src/frappe/client";
import { FrappeProvider, useFrappeApi } from "../src/frappe/FrappeProvider";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeForm } from "../src/frappe/form";
import { errorMessages, progressOf, useFrappeMessages } from "../src/frappe/feedback/messages";
import { createSocketRealtime } from "../src/frappe/services";
import type { DocTypeMeta, RealtimePort } from "../src/frappe/contract";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const docsOf = (b: { docs: unknown[] }) => b.docs as DocTypeMeta[];
const TRACE = JSON.stringify(["Traceback (most recent call last):\n  File \"apps/x/api.py\", line 3, in run\n    boom()\nZeroDivisionError: division by zero <b>not html</b>"]);

// Reconciled with rc.3/rc.4's owner decision D-D2: the traceback needs `developerMode` AND `canSeeTraceback`.
function mount(node: React.ReactNode, o: { wrap?: (t: FrappeTransport) => FrappeTransport; realtime?: RealtimePort; trace?: boolean } = {}) {
  const transport = createFixtureTransport({
    meta: { ToDo: docsOf(todoEn) },
    docs: { ToDo: [{ doctype: "ToDo", name: "TD-1", description: "Call Ann", status: "Open", priority: "High", modified: "2026-11-01 10:00:00.000000", owner: "Administrator" }] },
  });
  const client = createFrappeClient({ transport: o.wrap ? o.wrap(transport) : transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }} realtime={o.realtime}
          {...(o.trace ? { developerMode: true, canSeeTraceback: "system-manager" as const } : {})}>{node}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

async function saveEdited() {
  const ed = await screen.findByRole("textbox", { name: /Description/ });
  ed.innerHTML = "<p>Edited</p>"; fireEvent.input(ed); fireEvent.blur(ed);
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
}

describe("a refused action shows Desk's message dialog", () => {
  it("frappe.throw on save: the dialog with the server's title and text, no inline error box", async () => {
    const wrap = (t: FrappeTransport): FrappeTransport => async (m, a) => {
      if (m === "frappe.desk.form.save.savedocs") throw toFrappeError(417, { exc_type: "ValidationError", _server_messages: JSON.stringify([JSON.stringify({ message: "Due date is before today", title: "Not allowed", indicator: "red", raise_exception: 1 })]) });
      return t(m, a);
    };
    mount(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} />, { wrap });
    await saveEdited();
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Not allowed")).toBeTruthy();
    expect(dialog.textContent).toContain("Due date is before today");
    expect(document.querySelector("[data-frappe-error], [role=alert]")).toBeNull();
  });

  it("'modified after you opened it' keeps the inline box with Reload (no dialog)", async () => {
    const wrap = (t: FrappeTransport): FrappeTransport => async (m, a) => {
      if (m === "frappe.desk.form.save.savedocs") throw toFrappeError(417, { exc_type: "TimestampMismatchError", _server_messages: JSON.stringify([JSON.stringify({ message: "Document has been modified after you have opened it" })]) });
      return t(m, a);
    };
    mount(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} onReload={async () => null as never} />, { wrap });
    await saveEdited();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("errorMessages: LinkExistsError's text and title; Sear-style errors; nothing for an expired session or a 500 with its traceback", () => {
    const linked = toFrappeError(417, { exc_type: "LinkExistsError", _server_messages: JSON.stringify([JSON.stringify({ message: "Cannot delete or cancel because ToDo TD-1 is linked with Note N-1", title: "Error", raise_exception: 1 })]) });
    expect(errorMessages(linked)).toEqual([expect.objectContaining({ message: expect.stringContaining("Cannot delete or cancel because"), title: "Error", indicator: "red" })]);
    const sear = Object.assign(new Error("x"), { messages: ["Row 1 is wrong"], title: "Check" });
    expect(errorMessages(sear)).toEqual([{ message: "Row 1 is wrong", indicator: "red", title: "Check" }]);
    expect(errorMessages(new FrappeError("gone", 401, undefined, { kind: "session_expired" }))).toBeUndefined();
    expect(errorMessages(toFrappeError(500, { exc_type: "ZeroDivisionError", exc: TRACE }))).toBeUndefined();
  });
});

describe("Server Error dialog (developer traceback)", () => {
  function Caller() {
    const api = useFrappeApi();
    return <button onClick={() => void api.call("x.api.run", {}).catch(() => {})}>run</button>;
  }

  it("toFrappeError keeps the traceback and its possible source", () => {
    const e = toFrappeError(500, { exc_type: "ZeroDivisionError", exception: "ZeroDivisionError: division by zero", exc: TRACE, _exc_source: "x (app)" });
    expect(e.traceback).toContain("Traceback (most recent call last):");
    expect(e.excSource).toBe("x (app)");
  });

  it("a 500 with a traceback opens it as text, with the source and Copy; a 417 or a 500 without one does not", async () => {
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    let answer: Record<string, unknown> = { exc_type: "ValidationError", exc: TRACE };
    let status = 417;
    mount(<Caller />, { trace: true, wrap: () => async () => { throw toFrappeError(status, answer); } });
    fireEvent.click(screen.getByText("run"));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.querySelector("[data-server-error]")).toBeNull();
    status = 500; answer = { exc_type: "ZeroDivisionError" };
    fireEvent.click(screen.getByText("run"));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.querySelector("[data-server-error]")).toBeNull();

    answer = { exc_type: "ZeroDivisionError", exception: "ZeroDivisionError: division by zero", exc: TRACE, _exc_source: "x (app)" };
    fireEvent.click(screen.getByText("run"));
    const dialog = await waitFor(() => { const d = document.querySelector<HTMLElement>("[data-server-error]"); expect(d).not.toBeNull(); return d!; });
    expect(within(dialog).getByText("Server Error")).toBeTruthy();
    expect(dialog.textContent).toContain("ZeroDivisionError: division by zero");
    expect(dialog.textContent).toContain("Possible source of error: x (app)");
    const pre = dialog.querySelector("[data-traceback]")!;
    expect(pre.textContent).toContain("<b>not html</b>");
    expect(pre.querySelector("b")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: /Copy error/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Traceback (most recent call last):")));
  });

  it("D-D2 (merged): without the right — developerMode alone, or neither — the dialog says Server Error only: no traceback, line, source or Copy", async () => {
    const answer = { exc_type: "ZeroDivisionError", exception: "ZeroDivisionError: division by zero", exc: TRACE, _exc_source: "x (app)" };
    for (const extra of [{}, { developerMode: true }, { canSeeTraceback: true }]) {
      const client = createFrappeClient({ transport: async () => { throw toFrappeError(500, answer); } });
      const view = render(
        <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
          <QueryClientProvider client={new QueryClient()}>
            <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }} {...extra}><Caller /></FrappeProvider>
          </QueryClientProvider>
        </ThemeProvider>,
      );
      fireEvent.click(screen.getByText("run"));
      const dialog = await waitFor(() => { const d = document.querySelector<HTMLElement>("[data-server-error]"); expect(d).not.toBeNull(); return d!; });
      expect(within(dialog).getByText("Server Error")).toBeTruthy();
      expect(dialog.textContent).toContain("Something went wrong on the server");
      expect(dialog.textContent).not.toContain("ZeroDivisionError");
      expect(dialog.textContent).not.toContain("x (app)");
      expect(dialog.querySelector("[data-traceback]")).toBeNull();
      expect(within(dialog).queryByRole("button", { name: /Copy error/ })).toBeNull();
      view.unmount();
    }
  });
});

describe("Desk's alert ('Saved')", () => {
  it("a successful save shows 'Saved' in the alert region", async () => {
    mount(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} />);
    await saveEdited();
    await waitFor(() => expect([...document.querySelectorAll("[role=status]")].some((n) => n.textContent === "Saved")).toBe(true));
  });

  it("onAlert receives it instead (the app's toaster)", async () => {
    const onAlert = vi.fn();
    function Probe() { const m = useFrappeMessages(); return <button onClick={() => m.alert?.("Saved")}>go</button>; }
    const client = createFrappeClient({ transport: async () => ({}) });
    render(<ThemeProvider storageKeys={null}><FrappeProvider client={client} onAlert={onAlert}><Probe /></FrappeProvider></ThemeProvider>);
    fireEvent.click(screen.getByText("go"));
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ message: "Saved", indicator: "green", alert: true }));
  });
});

describe("publish_progress", () => {
  function port() {
    const handlers = new Map<string, Set<(d: unknown) => void>>();
    const p: RealtimePort = {
      subscribeDoc: () => () => {}, subscribeDoctype: () => () => {},
      subscribeEvent: (event, h) => { const s = handlers.get(event) ?? new Set(); s.add(h); handlers.set(event, s); return () => { s.delete(h); }; },
    };
    return { p, fire: (event: string, d: unknown) => act(() => { handlers.get(event)?.forEach((h) => h(d)); }), count: (e: string) => handlers.get(e)?.size ?? 0 };
  }

  it("progressOf: [n, total] wins over percent; nothing at 0", () => {
    expect(progressOf({ progress: [1, 4], percent: 90, title: "Import" })).toEqual({ title: "Import", percent: 25, description: undefined });
    expect(progressOf({ percent: 0 })).toBeNull();
    expect(progressOf({ percent: 130 })?.percent).toBe(100);
  });

  it("shows the dialog, follows the percent, closes at 100 and can be closed", async () => {
    const rt = port();
    mount(<div />, { realtime: rt.p });
    rt.fire("progress", { progress: [1, 4], title: "Importing", description: "Row 1 of 4" });
    const dialog = document.querySelector<HTMLElement>("[data-progress-dialog]")!;
    expect(within(dialog).getByText("Importing")).toBeTruthy();
    expect(within(dialog).getByText("Row 1 of 4")).toBeTruthy();
    expect(within(dialog).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");
    rt.fire("progress", { percent: 100, title: "Importing" });
    await waitFor(() => expect(document.querySelector("[data-progress-dialog]")).toBeNull());
    rt.fire("progress", { percent: 10 });
    const again = document.querySelector<HTMLElement>("[data-progress-dialog]")!;
    expect(within(again).getByText("Progress")).toBeTruthy();
    fireEvent.keyDown(again, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("[data-progress-dialog]")).toBeNull());
  });

  it("a nested FrappeProvider does not listen a second time", () => {
    const rt = port();
    mount(<FrappeProvider><div /></FrappeProvider>, { realtime: rt.p });
    expect(rt.count("progress")).toBe(1);
  });

  it("the socket adapter passes any event on and stops on unsubscribe", () => {
    const handlers = new Map<string, Set<(...a: unknown[]) => void>>();
    const s = {
      emit: () => {}, on: (e: string, l: (...a: unknown[]) => void) => { (handlers.get(e) ?? handlers.set(e, new Set()).get(e)!).add(l); },
      off: (e: string, l: (...a: unknown[]) => void) => { handlers.get(e)?.delete(l); },
    };
    const portS = createSocketRealtime(s);
    const got: unknown[] = [];
    const off = portS.subscribeEvent!("progress", (d) => got.push(d));
    handlers.get("progress")!.forEach((l) => l({ percent: 5 }));
    off();
    expect(handlers.get("progress")!.size).toBe(0);
    expect(got).toEqual([{ percent: 5 }]);
  });
});

describe("nested providers", () => {
  it("an inner FrappeProvider's alerts reach the outer one's onAlert", () => {
    const onAlert = vi.fn();
    function Probe() { const m = useFrappeMessages(); return <button onClick={() => m.alert?.("Saved")}>go</button>; }
    const client = createFrappeClient({ transport: async () => ({}) });
    render(<ThemeProvider storageKeys={null}><FrappeProvider client={client} onAlert={onAlert}><FrappeProvider><Probe /></FrappeProvider></FrappeProvider></ThemeProvider>);
    fireEvent.click(screen.getByText("go"));
    expect(onAlert).toHaveBeenCalledWith(expect.objectContaining({ message: "Saved" }));
    expect(document.querySelector("[role=status]")).toBeNull();
  });
});
