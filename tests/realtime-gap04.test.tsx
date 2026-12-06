/** GAP-04 / GAP-17 (0.11.0-rc.1, opt-in): named realtime events over an injected socket, a host-fed hub, provider-level
 *  realtime for lists and forms (D-05 newer-version banner), publish_progress dialog (D-12), Notification Log bell (D-11).
 *  SIMULATED (fake socket, fixture backend) — no socket.io session has run. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { createManualRealtime, createSocketRealtime, hasRealtimeEvents } from "../src/frappe/services/realtime";
import { FrappeForm } from "../src/frappe/form";
import { FrappeProgressDialog, NOTIFICATION_LOGS_METHOD, NOTIFICATION_MARK_ALL_READ_METHOD, NOTIFICATION_MARK_READ_METHOD, notificationHref, progressOf, useFrappeNotifications } from "../src/frappe";
import { NotificationPanel } from "../src/shell/NotificationPanel";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("realtime adapter", () => {
  it("RT.1 on(event) relays named events; one socket listener per event, removed with the last subscriber; task rooms counted", () => {
    const listeners = new Map<string, Set<(d: unknown) => void>>();
    const emits: unknown[][] = [];
    const socket = {
      emit: (...a: unknown[]) => { emits.push(a); },
      on: (e: string, l: (d: unknown) => void) => { (listeners.get(e) ?? listeners.set(e, new Set()).get(e)!).add(l); },
      off: (e: string, l: (d: unknown) => void) => { listeners.get(e)?.delete(l); },
    };
    const rt = createSocketRealtime(socket);
    expect(hasRealtimeEvents(rt)).toBe(true);
    const a = vi.fn(); const b = vi.fn();
    const offA = rt.on("progress", a); const offB = rt.on("progress", b);
    expect(listeners.get("progress")!.size).toBe(1);
    for (const l of listeners.get("progress")!) l({ percent: 10 });
    expect(a).toHaveBeenCalledWith({ percent: 10 }); expect(b).toHaveBeenCalledTimes(1);
    offA(); offB();
    expect(listeners.get("progress")!.size).toBe(0);
    const t1 = rt.subscribeTask!("task-1"); const t2 = rt.subscribeTask!("task-1");
    expect(emits.filter((e) => e[0] === "task_subscribe")).toEqual([["task_subscribe", "task-1"]]);
    t1(); expect(emits.some((e) => e[0] === "task_unsubscribe")).toBe(false);
    t2(); expect(emits.at(-1)).toEqual(["task_unsubscribe", "task-1"]);
    rt.dispose();
  });

  it("RT.2 createManualRealtime: the host emits; rooms are filtered as for a socket", () => {
    const hub = createManualRealtime();
    const doc = vi.fn(); const list = vi.fn();
    hub.subscribeDoc("ToDo", "T-1", doc);
    hub.subscribeDoctype("ToDo", list);
    expect(hub.socket.emitted).toEqual([["doc_subscribe", "ToDo", "T-1"], ["doctype_subscribe", "ToDo"]]);
    hub.emit("doc_update", { doctype: "ToDo", name: "T-2", modified: "x" });
    hub.emit("doc_update", { doctype: "ToDo", name: "T-1", modified: "x" });
    hub.emit("list_update", { doctype: "Note" });
    hub.emit("list_update", { doctype: "ToDo", name: "T-9" });
    expect(doc).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("RT.3 progressOf: percent, Desk's [n, total], clamped; none without a number", () => {
    expect(progressOf({ percent: 40, title: "Import" })).toEqual({ percent: 40, title: "Import", done: false });
    expect(progressOf({ progress: [3, 4] })?.percent).toBe(75);
    expect(progressOf({ percent: 140 })).toMatchObject({ percent: 100, done: true });
    expect(progressOf({ title: "x" })).toBeNull();
  });
});

const NOTE: DocTypeMeta = { name: "Memo", autoname: "hash", fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }], permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }] };

describe("provider realtime (opt-in)", () => {
  it("RT.4 D-05: FrappeProvider realtime reaches a FrappeForm: a newer doc_update on a dirty form shows the banner with Reload", async () => {
    const hub = createManualRealtime();
    const memo: FrappeDoc = { doctype: "Memo", name: "M-1", title: "Hello", docstatus: 0, modified: "2026-11-01 10:00:00.000000" };
    const { transport } = harness(<FrappeForm doctype="Memo" name="M-1" guardUnload={false} />, { meta: { Memo: [NOTE] }, docs: { Memo: [memo] }, realtime: hub });
    const box = await screen.findByRole("textbox", { name: "Title" });
    expect(hub.socket.emitted).toContainEqual(["doc_subscribe", "Memo", "M-1"]);
    fireEvent.focus(box); fireEvent.change(box, { target: { value: "Mine" } }); fireEvent.blur(box);
    // another user saves on the server
    const stored = transport.store.docs.get("Memo")!.get("M-1")!;
    stored.title = "Theirs"; stored.modified = "2026-11-01 11:00:00.000000";
    await act(async () => { hub.emit("doc_update", { doctype: "Memo", name: "M-1", modified: "2026-11-01 11:00:00.000000" }); });
    await waitFor(() => expect(document.querySelector("[data-newer-on-server]")).toBeTruthy());
    expect((screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value).toBe("Mine");
  });

  it("RT.5 without a port nothing subscribes (default unchanged)", async () => {
    const memo: FrappeDoc = { doctype: "Memo", name: "M-1", title: "Hello", docstatus: 0, modified: "2026-11-01 10:00:00.000000" };
    harness(<FrappeForm doctype="Memo" name="M-1" guardUnload={false} />, { meta: { Memo: [NOTE] }, docs: { Memo: [memo] } });
    await screen.findByRole("textbox", { name: "Title" });
    expect(document.querySelector("[data-newer-on-server]")).toBeNull();
  });
});

describe("D-12 progress dialog", () => {
  it("RT.6 a progress event opens the dialog with the bar; completion closes it (ar title by default)", async () => {
    const hub = createManualRealtime();
    harness(<FrappeProgressDialog clearAfterMs={10} />, { lang: "ar", realtime: hub });
    expect(document.querySelector("[data-progress-dialog]")).toBeNull();
    await act(async () => { hub.emit("progress", { progress: [1, 4] }); });
    const dlg = await screen.findByRole("dialog");
    expect(dlg.textContent).toContain("التقدّم");
    expect(dlg.querySelector("[data-progress-percent]")!.getAttribute("data-progress-percent")).toBe("25");
    await act(async () => { hub.emit("progress", { percent: 100, title: "Done" }); });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

function Bell(props: { onOpen?: (l: unknown) => void }) {
  const bell = useFrappeNotifications({ onOpen: props.onOpen });
  return <><span data-testid="unread">{bell.unread}</span><NotificationPanel {...bell.panel} /></>;
}

describe("D-11 Notification Log bell", () => {
  it("RT.7 lists Notification Logs, re-reads on `notification`, marks one / all read through Frappe's methods", async () => {
    const hub = createManualRealtime();
    let logs = [{ name: "NL-1", subject: "<b>Ann</b> assigned you T-1", document_type: "ToDo", document_name: "T-1", read: 0, creation: "2026-11-29 09:00:00" }];
    const calls: string[] = [];
    const opened = vi.fn();
    harness(<Bell onOpen={opened} />, { realtime: hub,
      handlers: {
        [NOTIFICATION_LOGS_METHOD]: () => { calls.push("get"); return { message: { notification_logs: logs, user_info: {} } }; },
        [NOTIFICATION_MARK_READ_METHOD]: (a) => { calls.push(`read:${String(a.docname)}`); return { message: null }; },
        [NOTIFICATION_MARK_ALL_READ_METHOD]: () => { calls.push("all"); return { message: null }; },
      },
    });
    await waitFor(() => expect(screen.getByTestId("unread").textContent).toBe("1"));
    logs = [{ name: "NL-2", subject: "New comment", document_type: "Memo", document_name: "M-1", read: 0, creation: "2026-11-29 10:00:00" }, ...logs];
    await act(async () => { hub.emit("notification", {}); });
    await waitFor(() => expect(screen.getByTestId("unread").textContent).toBe("2"));
    expect(calls.filter((c) => c === "get")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /notifications/i }));
    fireEvent.click(await screen.findByText("Ann assigned you T-1"));
    await waitFor(() => expect(calls).toContain("read:NL-1"));
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ name: "NL-1" }));
    expect(notificationHref(logs[1]!)).toBe("/app/todo/T-1");
  });
});
