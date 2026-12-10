/** GAP-09 (0.11.0-rc.1, opt-in): bulk `exclude`, per-action `rights`, `labels`, synchronous `chunk`ing with named
 *  failures, print completion through a realtime hub, and server saved filters keyed by DocType (+ legacy local ones).
 *  SIMULATED (fake client / fixture). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { buildFrappeListMeta } from "../src/frappe/meta";
import { bulkDeleteChunked, bulkSubmitCancelOrUpdateChunked, printTaskSubscriberOf, useFrappeBulkActions, type FrappeBulkOptions } from "../src/frappe";
import { createManualRealtime } from "../src/frappe/services/realtime";
import { createFrappeSavedFilters } from "../src/frappe/list/storage";
import { createFrappeClient, type FrappeClient } from "../src/frappe/client";
import type { DocMeta } from "../src/frappe/client";
import type { ListActionKind } from "../src/frappe/list/bulk";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

afterEach(() => { cleanup(); localStorage.clear(); });
const t = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const META = { name: "Ticket", fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] } as unknown as DocMeta;

function Kinds({ options, out }: { options: FrappeBulkOptions; out: (k: ListActionKind[], label: (k: ListActionKind) => string) => void }) {
  const r = useFrappeBulkActions({ client: createFrappeClient({ transport: async () => ({}) }), meta: buildFrappeListMeta(META, t), doctype: "Ticket", keys: ["T-1"], clear: () => {}, options });
  out(r.kinds, r.labelOf);
  return null;
}
const kindsOf = (options: FrappeBulkOptions) => {
  let kinds: ListActionKind[] = []; let label: (k: ListActionKind) => string = String;
  render(<ThemeProvider storageKeys={null}><QueryClientProvider client={new QueryClient()}><Kinds options={options} out={(k, l) => { kinds = k; label = l; }} /></QueryClientProvider></ThemeProvider>);
  cleanup();
  return { kinds, label };
};
// 0.11.0 final acceptance: the assignment / tag group needs write — "READER" here is a writer who may print but not delete
const READER = { read: true, write: true, print: true };
const WRITER = { read: true, write: true, print: true, delete: true };

describe("GAP-09 bulk options", () => {
  it("B9.1 default unchanged; exclude removes; rights add a right (Apply Assignment Rule only with write); labels replace", () => {
    // record.3: Assign To / Clear Assignment need READ (Frappe's assign_to rule); Apply Assignment Rule / Add Tags keep write
    expect(kindsOf({ permissions: { read: true, print: true } }).kinds).toEqual(["assign", "clear_assignment", "print"]);
    expect(kindsOf({ permissions: { read: true, print: true }, rights: { assign: "write", clear_assignment: "write" } }).kinds).toEqual(["print"]);
    expect(kindsOf({ permissions: READER }).kinds).toEqual(["edit", "assign", "clear_assignment", "assignment_rule", "add_tags", "print"]);
    expect(kindsOf({ permissions: READER, exclude: ["add_tags", "print"] }).kinds).toEqual(["edit", "assign", "clear_assignment", "assignment_rule"]);
    expect(kindsOf({ permissions: READER, rights: { assignment_rule: "delete" } }).kinds).not.toContain("assignment_rule");
    expect(kindsOf({ permissions: WRITER, rights: { assignment_rule: "write" } }).kinds).toContain("assignment_rule");
    expect(kindsOf({ permissions: READER, only: ["assign", "add_tags"], exclude: ["add_tags"] }).kinds).toEqual(["assign"]);
    const { label } = kindsOf({ permissions: READER, labels: { clear_assignment: "إلغاء الإسناد" } });
    expect(label("clear_assignment")).toBe("إلغاء الإسناد");
    expect(label("assign")).toBe(t("listBulkAssign"));
  });

  it("B9.2 chunked delete: batches of ≤ 10, each read back; the names still there are the failures (checked, never queued)", async () => {
    const left = new Set(["T-3", "T-14"]);
    const calls: string[][] = [];
    const client = {
      call: vi.fn(async (_m: string, a: Record<string, unknown>) => { calls.push(JSON.parse(String(a.items))); return {}; }),
      getList: vi.fn(async (_d: string, a: { filters: [string, string, string[]][] }) => a.filters[0]![2].filter((n) => left.has(n)).map((name) => ({ name }))),
    } as unknown as FrappeClient;
    const names = Array.from({ length: 23 }, (_, i) => `T-${i + 1}`);
    const out = await bulkDeleteChunked(client, "Ticket", names);
    expect(calls.map((c) => c.length)).toEqual([10, 10, 3]);
    expect(out).toEqual({ failed: ["T-3", "T-14"], queued: false, checked: true });
    expect((await bulkDeleteChunked(client, "Ticket", names.slice(0, 4), 50)).failed).toEqual(["T-3"]); // capped at 10
  });

  it("B9.3 chunked submit / update: batches of ≤ 19 (inline on the server), failed names merged", async () => {
    const sizes: number[] = [];
    const client = { call: vi.fn(async (_m: string, a: Record<string, unknown>) => { const d = JSON.parse(String(a.docnames)) as string[]; sizes.push(d.length); return { message: d.filter((n) => n.endsWith("7")) }; }) } as unknown as FrappeClient;
    const out = await bulkSubmitCancelOrUpdateChunked(client, "Ticket", Array.from({ length: 40 }, (_, i) => `T-${i + 1}`), "update", { status: "Closed" });
    expect(sizes).toEqual([19, 19, 2]);
    expect(out).toEqual({ failed: ["T-7", "T-17", "T-27", "T-37"], queued: false });
  });

  it("B9.4 printTaskSubscriberOf: a hub with named events joins the task and relays task_complete:<id>; none without one", () => {
    expect(printTaskSubscriberOf(undefined)).toBeUndefined();
    const hub = createManualRealtime();
    const done = vi.fn();
    const off = printTaskSubscriberOf(hub)!("task-9", done);
    expect(hub.socket.emitted).toContainEqual(["task_subscribe", "task-9"]);
    hub.emit("task_complete:task-9", { file_url: "/files/x.pdf" });
    expect(done).toHaveBeenCalledWith({ file_url: "/files/x.pdf" });
    off();
    expect(hub.socket.emitted.at(-1)).toEqual(["task_unsubscribe", "task-9"]);
  });
});

describe("GAP-09 server saved filters", () => {
  const fake = () => {
    const rows: Array<Record<string, unknown>> = [];
    const client = {
      getList: vi.fn(async (_d: string, a: { filters: [string, string, string][] }) => rows.filter((r) => r.reference_doctype === a.filters[0]![2])),
      call: vi.fn(async (m: string, a: Record<string, unknown>) => { if (m === "frappe.client.insert") { const d = JSON.parse(String(a.doc)); rows.push({ name: `LF-${rows.length + 1}`, ...d }); } return {}; }),
    } as unknown as FrappeClient;
    return { client, rows };
  };
  const meta = buildFrappeListMeta(META, t);

  it("B9.5 `doctype` keys List Filter by the DocType whatever the view key; default keeps the view key (0.10.0)", async () => {
    const { client, rows } = fake();
    const s = createFrappeSavedFilters(client, { user: "u@x", meta, doctype: "Ticket" });
    await s.save("studio-tickets-page", "Mine", { conjunction: "and", conditions: [] });
    expect(rows[0]!.reference_doctype).toBe("Ticket");
    expect((await s.list("another-view")).map((f) => f.label)).toEqual(["Mine"]);
    const old = createFrappeSavedFilters(client, { user: "u@x", meta });
    await old.save("Ticket", "Two", { conjunction: "and", conditions: [] });
    expect(rows[1]!.reference_doctype).toBe("Ticket");
  });

  it("B9.6 legacyLocal lists this browser's earlier filters (not duplicated by name); removing one deletes it locally only", async () => {
    const { client } = fake();
    localStorage.setItem("sf:list:Ticket:saved", JSON.stringify([{ id: "f1", label: "Old local", query: { conjunction: "and", conditions: [] } }, { id: "f2", label: "Mine", query: { conjunction: "and", conditions: [] } }]));
    const s = createFrappeSavedFilters(client, { user: "u@x", meta, doctype: "Ticket", legacyLocal: true });
    await s.save("Ticket", "Mine", { conjunction: "and", conditions: [] });
    const listed = await s.list("Ticket");
    expect(listed.map((f) => f.label)).toEqual(["Mine", "Old local"]);
    const after = await s.remove("Ticket", "legacy:f1");
    expect(after.map((f) => f.label)).toEqual(["Mine"]);
    expect(client.call).not.toHaveBeenCalledWith("frappe.client.delete", expect.anything());
  });
});
