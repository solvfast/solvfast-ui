/** GAP-10 (0.11.0-rc.1, all opt-in): A-02 live collapsible_depends_on, A-08 grid CSV Download / Upload, A-18 recipient
 *  search (`frappe.email.get_contact_list`) and e-mail preview. SIMULATED backend only. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FrappeFormView } from "../src/frappe/form";
import { gridTemplateCsv, parseGridCsv, parseGridPaste } from "../src/frappe/form/FrappeChildTable";
import { EmailComposer } from "../src/record/EmailComposer";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { contactRecipientSearch, CONTACT_LIST_METHOD } from "../src/frappe/record";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const TICKET: DocTypeMeta = {
  name: "Ticket", autoname: "hash",
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "escalated", fieldtype: "Check", label: "Escalated" },
    { fieldname: "esc_sec", fieldtype: "Section Break", label: "Escalation", collapsible: 1, collapsible_depends_on: "eval:doc.escalated" },
    { fieldname: "esc_note", fieldtype: "Data", label: "Escalation note" },
    { fieldname: "items_sec", fieldtype: "Section Break", label: "Items" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Ticket Item", allow_bulk_edit: 1 },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
};
const ITEM: DocTypeMeta = {
  name: "Ticket Item", istable: 1, editable_grid: 1,
  fields: [
    { fieldname: "item", fieldtype: "Data", label: "Item", in_list_view: 1 },
    { fieldname: "qty", fieldtype: "Int", label: "Qty", in_list_view: 1 },
    { fieldname: "due", fieldtype: "Date", label: "Due", in_list_view: 1 },
    { fieldname: "cb", fieldtype: "Column Break" },
  ],
};
const doc = (extra: Record<string, unknown> = {}): FrappeDoc => ({
  doctype: "Ticket", name: "T-1", subject: "S", escalated: 0, esc_note: "", docstatus: 0, modified: "2026-11-01 10:00:00",
  items: [{ doctype: "Ticket Item", name: "r1", idx: 1, parent: "T-1", parentfield: "items", parenttype: "Ticket", item: "Cable", qty: 2, due: "2026-12-01" }],
  ...extra,
});
const view = (props: Partial<React.ComponentProps<typeof FrappeFormView>> = {}) => (
  <FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(TICKET, { "Ticket Item": ITEM })} doc={doc()} onSave={async (d) => ({ doc: d } as never)} {...props} />
);
const meta = { Ticket: [TICKET], "Ticket Item": [ITEM] };

describe("A-02 live collapsible_depends_on (liveCollapsible)", () => {
  it("G10.1 default: the condition is read at load only — ticking Escalated leaves the section closed", () => {
    harness(view(), { meta });
    const sec = screen.getByRole("button", { name: "Escalation" });
    expect(sec.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("checkbox", { name: "Escalated" }));
    expect(sec.getAttribute("aria-expanded")).toBe("false");
  });

  it("G10.2 liveCollapsible: the section opens when the condition turns true, closes when it turns false; a manual toggle holds until then", () => {
    harness(view({ liveCollapsible: true }), { meta });
    const sec = screen.getByRole("button", { name: "Escalation" });
    const check = screen.getByRole("checkbox", { name: "Escalated" });
    fireEvent.click(check);
    expect(sec.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(sec); // the user closes it by hand
    expect(sec.getAttribute("aria-expanded")).toBe("false");
    typeIn(screen.getByRole("textbox", { name: "Subject" }), "Other"); // an unrelated change keeps the user's choice
    expect(sec.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(check); // condition false → closed (already), then true again → opens
    fireEvent.click(check);
    expect(sec.getAttribute("aria-expanded")).toBe("true");
  });
});

function typeIn(el: HTMLElement, value: string) { fireEvent.focus(el); fireEvent.change(el, { target: { value } }); fireEvent.blur(el); }

describe("A-08 grid bulk edit (gridBulkEdit + allow_bulk_edit)", () => {
  it("G10.3 default: no Download / Upload, even with allow_bulk_edit", () => {
    harness(view(), { meta });
    expect(document.querySelector("[data-grid-bulk-edit]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
  });

  it("G10.4 the template is Desk's: title, labels, fieldnames, descriptions, two notes, ------, rows; parse reads it back", () => {
    const csv = gridTemplateCsv("Bulk Edit Items", ITEM, doc().items as FrappeDoc[], { caseNote: "case", headerNote: "headers", dateHint: "yyyy-mm-dd" });
    const lines = csv.replace(/^﻿/, "").split("\r\n");
    expect(lines.slice(0, 8)).toEqual(["Bulk Edit Items", "Item,Qty,Due", "item,qty,due", ",,yyyy-mm-dd", "case", "headers", "------", "Cable,2,2026-12-01"]);
    expect(parseGridCsv(csv, ITEM)).toEqual({ columns: ["item", "qty", "due"], rows: [{ item: "Cable", qty: 2, due: "2026-12-01" }] });
    expect(parseGridCsv("a,b\r\n1,2", ITEM)).toBeNull();
  });

  it("G10.5 gridBulkEdit: Download hands over the CSV; Upload replaces the rows (Desk clears the table) and says so", async () => {
    let blob: Blob | null = null;
    const url = globalThis.URL as unknown as Record<string, unknown>;
    url.createObjectURL = vi.fn((b: Blob) => { blob = b; return "blob:x"; });
    url.revokeObjectURL = vi.fn();
    const saved = vi.fn(async (d: FrappeDoc) => ({ doc: d } as never));
    harness(view({ gridBulkEdit: true, onSave: saved }), { meta });
    expect(screen.getByText("Cable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(blob).not.toBeNull();
    expect(await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob!); })).toContain("item,qty,due");
    const input = document.querySelector("[data-grid-upload-input]") as HTMLInputElement;
    const file = new File(["Bulk Edit Items\r\nItem,Qty\r\nitem,qty\r\n\r\nnote\r\nnote\r\n------\r\nRouter,5\r\n,\r\nSwitch,1\r\n"], "items.csv", { type: "text/csv" });
    await act(async () => { fireEvent.change(input, { target: { files: [file] } }); });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Table updated: 2 rows"));
    const grid = document.querySelector("[data-grid-bulk-edit='items']")!.parentElement!;
    expect(within(grid).getByText("Router")).toBeTruthy();
    expect(within(grid).getByText("Switch")).toBeTruthy();
    expect(within(grid).queryByText("Cable")).toBeNull();
    // the uploaded rows are saved (not dropped as blank grid rows)
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const items = (saved.mock.calls[0]![0] as FrappeDoc).items as FrappeDoc[];
    expect(items.map((r) => [r.item, r.qty])).toEqual([["Router", 5], ["Switch", 1]]);
  });

  it("R3G.1 rc.3 gridParity: paste a spreadsheet block into a cell → rows filled from that column, a row added past the end; header row maps by label; saved", async () => {
    const saved = vi.fn(async (d: FrappeDoc) => ({ doc: d } as never));
    harness(view({ gridParity: true, onSave: saved }), { meta });
    const cell = () => document.querySelector("tr[data-row-key='r1'] td[data-col='item']") as HTMLElement;
    fireEvent.click(cell());
    const input = await waitFor(() => { const i = cell().querySelector("input"); if (!i) throw new Error("no editor"); return i; });
    const paste = (text: string) => {
      const ev = new Event("paste", { bubbles: true, cancelable: true }) as Event & { clipboardData: unknown };
      ev.clipboardData = { getData: () => text };
      act(() => { input.dispatchEvent(ev); });
      return ev.defaultPrevented;
    };
    expect(paste("just one value")).toBe(false); // a single cell: the browser's own paste
    expect(paste("Router\t5\nSwitch\t1\n\t\n")).toBe(true);
    await waitFor(() => expect(screen.getByText("Pasted 2 rows")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const items = (saved.mock.calls[0]![0] as FrappeDoc).items as FrappeDoc[];
    expect(items.map((r) => [r.item, r.qty])).toEqual([["Router", 5], ["Switch", 1]]);
  });

  it("R3G.2 parseGridPaste: header row by fieldname / label; dates in the user format; numbers; blank rows skipped", () => {
    const r = parseGridPaste("Qty\tDue\tnope\n3\t05-12-2026\tx\n\t\t\n", ITEM, ["item", "qty", "due"], "item", (v) => (v === "05-12-2026" ? "2026-12-05" : null));
    expect(r).toEqual({ columns: ["qty", "due"], rows: [{ qty: 3, due: "2026-12-05" }] });
    expect(parseGridPaste("a\tb", ITEM, ["item", "qty", "due"], "qty")).toEqual({ columns: ["qty", "due"], rows: [{ qty: 0, due: "b" }] });
    expect(parseGridPaste("solo", ITEM, ["item"], "item")).toBeNull();
  });

  it("R3G.3 gridParity: rows get a drag handle; drop moves the row; Alt+↓ on the handle moves it; default has no handle", () => {
    const two = doc({ items: [...(doc().items as FrappeDoc[]), { doctype: "Ticket Item", name: "r2", idx: 2, parent: "T-1", parentfield: "items", parenttype: "Ticket", item: "Hub", qty: 1 }] });
    const order = () => [...document.querySelectorAll("tr[data-row-key]")].map((tr) => tr.getAttribute("data-row-key"));
    harness(view({ doc: two }), { meta });
    expect(document.querySelector("[data-row-drag-handle]")).toBeNull();
    cleanup();
    harness(view({ doc: two, gridParity: true }), { meta });
    expect(order()).toEqual(["r1", "r2"]);
    const handle = document.querySelector("[data-row-drag-handle='0']") as HTMLElement;
    const dt = { effectAllowed: "", dropEffect: "", setData: () => {} };
    fireEvent.dragStart(handle, { dataTransfer: dt });
    const target = document.querySelector("tr[data-row-key='r2']") as HTMLElement;
    fireEvent.dragOver(target, { dataTransfer: dt });
    fireEvent.drop(target, { dataTransfer: dt });
    expect(order()).toEqual(["r2", "r1"]);
    fireEvent.keyDown(document.querySelector("[data-row-drag-handle='0']") as HTMLElement, { key: "ArrowDown", altKey: true });
    expect(order()).toEqual(["r1", "r2"]);
  });

  it("G10.5b a before_items_remove handler that keeps a row stops the upload (nothing appended)", async () => {
    harness(view({ gridBulkEdit: true, events: { before_items_remove: () => false } }), { meta });
    const input = document.querySelector("[data-grid-upload-input]") as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(["item,qty\r\n------\r\nRouter,5"], "x.csv")] } }); });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("nothing was uploaded"));
    expect(screen.getByText("Cable")).toBeTruthy();
    expect(screen.queryByText("Router")).toBeNull();
  });

  it("G10.6 a file without this table's columns is refused (ar)", async () => {
    harness(view({ gridBulkEdit: true }), { meta, lang: "ar" });
    const input = document.querySelector("[data-grid-upload-input]") as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [new File(["x,y\r\n1,2"], "bad.csv")] } }); });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("نزّل القالب أولًا"));
    expect(screen.getByRole("button", { name: "تنزيل" })).toBeTruthy();
  });
});

describe("A-18 recipients and preview", () => {
  it("G10.7 contactRecipientSearch calls frappe.email.get_contact_list and maps value / label / description", async () => {
    const call = vi.fn(async () => ({ message: [{ value: "ann@x.com", label: "ann@x.com", description: "Ann Xu" }, { value: "", label: "" }] }));
    const search = contactRecipientSearch({ call } as never, { extraFilters: [["Contact", "company_name", "=", "ACME"]] });
    expect(await search("an")).toEqual([{ value: "ann@x.com", label: "ann@x.com", description: "Ann Xu" }]);
    expect(call).toHaveBeenCalledWith(CONTACT_LIST_METHOD, { txt: "an", page_length: 20, extra_filters: JSON.stringify([["Contact", "company_name", "=", "ACME"]]) });
  });

  it("G10.8 EmailComposer preview (opt-in): recipients, subject and the sanitized message; back to editing; default has no Preview", () => {
    const send = vi.fn();
    const { unmount } = render(<ThemeProvider storageKeys={null}><EmailComposer onSend={send} /></ThemeProvider>);
    expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
    unmount();
    render(<ThemeProvider storageKeys={null}><EmailComposer onSend={send} preview initial={{ to: ["ann@x.com"], subject: "Hello", message: '<p>Hi <b>Ann</b><script>alert(1)</script><img src="x" onerror="alert(1)"></p>' }} /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    const body = document.querySelector("[data-email-preview-body]")!;
    expect(body.innerHTML).toContain("<b>Ann</b>");
    expect(body.querySelector("script")).toBeNull();
    expect(body.querySelector("img")?.getAttribute("onerror")).toBeNull();
    expect(screen.getByRole("region", { name: "E-mail preview" }).textContent).toContain("ann@x.com");
    expect(screen.getByText("Hello")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(screen.getByRole("button", { name: "Preview" })).toBeTruthy();
  });
});
