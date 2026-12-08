/**
 * 0.12.0-record.4 list items: bulk Submit / Cancel (menu rule + simulator docstatus moves), semantic Select colours,
 * list print scope.
 */
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { ListPrintDialog } from "../src/list/io/ListPrintDialog";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeListView } from "../src/frappe/FrappeListView";
import { listActionsMenu } from "../src/frappe/list/bulk";
import { SelectCell, selectColour } from "../src/frappe/list/cells";
import { createFixtureTransport } from "../src/frappe/testing";
import type { FixtureBackend } from "../src/frappe/contract";

afterEach(cleanup);

const PERM = (role: string, extra: Record<string, number> = {}) => ({ role, permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, ...extra });

describe("record.4 — bulk Submit / Cancel follow Desk (list_view.js:2108-2120)", () => {
  const base = { hasWorkflow: false, allowEdit: false, hasEditableFields: true };
  const all = { read: true, write: true, delete: true, print: true, submit: true, cancel: true };
  it("a submittable DocType with submit / cancel rights offers both, in Desk's order", () => {
    const k = listActionsMenu({ ...base, isSubmittable: true, permissions: all });
    expect(k).toEqual(expect.arrayContaining(["submit", "cancel"]));
    expect(k.indexOf("print")).toBeLessThan(k.indexOf("submit"));
    expect(k.indexOf("cancel")).toBeLessThan(k.indexOf("delete"));
  });
  it("a non-submittable DocType offers neither (Frappe's own rule; the inferred cause of the reported demo)", () => {
    const k = listActionsMenu({ ...base, isSubmittable: false, permissions: all });
    expect(k).not.toContain("submit");
    expect(k).not.toContain("cancel");
  });
  it("each right gates its own action", () => {
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, submit: false } })).toEqual(expect.not.arrayContaining(["submit"]));
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, submit: false } })).toContain("cancel");
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, cancel: false } })).toEqual(expect.not.arrayContaining(["cancel"]));
  });
  it("an active Frappe Workflow replaces them with the workflow's actions (Desk); a Sayr lifecycle is not a Workflow", () => {
    const k = listActionsMenu({ ...base, isSubmittable: true, hasWorkflow: true, permissions: all });
    expect(k).not.toContain("submit");
    expect(k).toContain("workflow");
  });
});

describe("record.4 — the simulator moves docstatus 0 → 1 → 2 with server-side checks", () => {
  const meta = {
    "Demo Order": [{
      name: "Demo Order", autoname: "hash", is_submittable: 1,
      fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }],
      permissions: [PERM("Order Manager", { submit: 1, cancel: 1 }), PERM("Order User")],
    }],
  } as unknown as FixtureBackend["meta"];
  const docs = { "Demo Order": [
    { doctype: "Demo Order", name: "O-1", title: "One", docstatus: 0, modified: "2026-11-01 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-2", title: "Two", docstatus: 0, modified: "2026-11-01 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-3", title: "Three", docstatus: 1, modified: "2026-11-01 10:00:00.000000" },
  ] } as unknown as FixtureBackend["docs"];
  const BULK = "frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs";
  const ds = async (t: ReturnType<typeof createFixtureTransport>, name: string) =>
    Number(((await t("frappe.client.get", { doctype: "Demo Order", name })).message as { docstatus: number }).docstatus);

  it("with the rights: drafts submit, submitted cancel; illegal moves are reported failed, never applied", async () => {
    const t = createFixtureTransport({ meta, docs }, { permissions: { user: "m@x", roles: ["Order Manager"] } });
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1", "O-3"]), action: "submit" })).message).toEqual(["O-3"]);
    expect(await ds(t, "O-1")).toBe(1);
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1", "O-2"]), action: "cancel" })).message).toEqual(["O-2"]);
    expect(await ds(t, "O-1")).toBe(2);
    expect(await ds(t, "O-2")).toBe(0);
    // a cancelled document cannot be submitted again
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1"]), action: "submit" })).message).toEqual(["O-1"]);
    expect(await ds(t, "O-1")).toBe(2);
  });

  it("without the submit / cancel right the server refuses each document (nothing moves)", async () => {
    const t = createFixtureTransport({ meta, docs }, { permissions: { user: "u@x", roles: ["Order User"] } });
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1"]), action: "submit" })).message).toEqual(["O-1"]);
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-3"]), action: "cancel" })).message).toEqual(["O-3"]);
    expect(await ds(t, "O-1")).toBe(0);
    expect(await ds(t, "O-3")).toBe(1);
  });
});

describe("record.4 — Select / status / priority cells keep Desk's semantic colour (list_view.js:866-872)", () => {
  it("guess_colour drives the pill; a DocType State row wins for `status`", () => {
    expect(selectColour("Open")).toBe("red");
    expect(selectColour("Medium")).toBe("orange");
    expect(selectColour("High")).toBe("red");
    expect(selectColour("Completed")).toBe("green");
    expect(selectColour("Low")).toBe("gray");
    expect(selectColour("Open", "status", [{ title: "Open", color: "Blue" }])).toBe("blue");
    expect(selectColour("Open", "kind", [{ title: "Open", color: "Blue" }])).toBe("red");
  });
  it("renders a coloured, one-line truncated pill with the translated label", () => {
    const { container } = render(<SelectCell value="Pending" label="معلّق" fieldname="status" />);
    const pill = container.querySelector("[data-select-tone]")!;
    expect(pill.getAttribute("data-select-tone")).toBe("warning");
    expect(pill.querySelector(".truncate")!.textContent).toBe("معلّق");
    expect(render(<SelectCell value="Low" />).container.querySelector("[data-select-tone]")!.getAttribute("data-select-tone")).toBe("muted");
    expect(render(<SelectCell value="" />).container.textContent).toBe("—");
  });
});

const theme = (node: React.ReactNode) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{node}</ThemeProvider>;
const frameDoc = () => document.querySelector("iframe")?.getAttribute("srcdoc") ?? "";

describe("record.4 — list print scope (Current page / Selected / All matching, capped and said)", () => {
  const cols = [{ key: "name", label: "ID" }];
  it("without `scope` the dialog prints the given rows as before (no choice shown)", () => {
    render(theme(<ListPrintDialog open onOpenChange={() => {}} title="T" columns={cols} rows={[{ name: "A" }]} />));
    expect(screen.queryByTestId("sf-list-print-scope")).toBeNull();
    expect(frameDoc()).toContain("A");
  });
  it("All matching loads cap + 1, prints the first `cap`, and says so in the dialog and on the printout", async () => {
    const asked: number[] = [];
    const load = async (limit: number) => { asked.push(limit); return [{ name: "R1" }, { name: "R2" }, { name: "R3" }]; };
    render(theme(<ListPrintDialog open onOpenChange={() => {}} title="T" columns={cols} rows={[{ name: "R1" }]} scope={{ all: { count: 3, load }, cap: 2, initial: "all" }} />));
    await waitFor(() => expect(screen.getByTestId("sf-list-print-capped").textContent).toContain("3 records match: only the first 2 will print"));
    expect(asked).toEqual([3]);
    await waitFor(() => expect(frameDoc()).toContain("R2"));
    expect(frameDoc()).not.toContain("R3");
    expect(frameDoc()).toContain("First 2 of 3 matching records");
  });
  it("a refused load shows its error and offers no Print", async () => {
    render(theme(<ListPrintDialog open onOpenChange={() => {}} title="T" columns={cols} rows={[]} scope={{ all: { load: async () => { throw new Error("Not permitted"); } }, initial: "all" }} />));
    await screen.findByText("Not permitted");
    expect(screen.queryByRole("button", { name: "Print" })).toBeNull();
  });
});

describe("record.4 — FrappeListView ⋯ Print reads all matching records through reportview with the list's filters and sort", () => {
  const noteMeta = () => ({ Note2: [{ name: "Note2", autoname: "hash", fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }, { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed", in_list_view: 1 }],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, export: 1, report: 1 }] }] } as unknown as FixtureBackend["meta"]);
  const noteDocs = () => ({ Note2: ["N-1", "N-2", "N-3"].map((name, i) => ({ doctype: "Note2", name, title: `Title ${i + 1}`, status: i ? "Closed" : "Open", modified: `2026-11-0${i + 1} 10:00:00.000000` })) } as unknown as FixtureBackend["docs"]);
  const gets = (t: ReturnType<typeof createFixtureTransport>) => t.store.calls.filter((c) => c.method === "frappe.desk.reportview.get");
  const mount = (transport: ReturnType<typeof createFixtureTransport>, props: Record<string, unknown> = {}) => {
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(theme(<QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }}>
      <FrappeListView doctype="Note2" storage={null} like={false} columnLimit={false} pageSize={2} {...props} />
    </FrappeProvider></QueryClientProvider>));
  };
  it("page of 2 out of 3: 'All matching records' fetches the third with the same request, limit cap + 1", async () => {
    const transport = createFixtureTransport({ meta: noteMeta(), docs: noteDocs() });
    mount(transport);
    await waitFor(() => expect(document.querySelectorAll("tbody tr").length).toBe(2));
    // semantic colour on the Select cell (Open → red, Closed → green)
    expect([...document.querySelectorAll("[data-select-colour]")].map((e) => e.getAttribute("data-select-colour")).sort()).toEqual(expect.arrayContaining(["green"]));
    fireEvent.keyDown(screen.getByTestId("sf-list-menu"), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Print/ }));
    await screen.findByTestId("sf-list-print-scope");
    const before = transport.store.calls.filter((c) => c.method === "frappe.desk.reportview.get").length;
    fireEvent.click(document.querySelector('[data-scope="all"]')!);
    await waitFor(() => expect(frameDoc()).toContain("Title 1"));
    expect(frameDoc()).toContain("Title 3");
    const gets = transport.store.calls.filter((c) => c.method === "frappe.desk.reportview.get").slice(before);
    expect(gets.some((c) => Number((c.args as Record<string, unknown>).page_length ?? (c.args as Record<string, unknown>).limit_page_length) === 501)).toBe(true);
    expect(frameDoc()).toContain("All matching records: 3");
    fireEvent.click(document.querySelector('[data-scope="page"]')!);
    await waitFor(() => expect(frameDoc()).toContain("Current page: 2 records"));
  });

  it("baseFilters reach the print request; Selected records reads the checked names in the list's sort", async () => {
    const transport = createFixtureTransport({ meta: noteMeta(), docs: noteDocs() });
    mount(transport, { baseFilters: [["Note2", "status", "=", "Closed"]], pageSize: 1 });
    await waitFor(() => expect(document.querySelectorAll("tbody tr").length).toBe(1));
    const before = gets(transport).length;
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    const menu = screen.queryByTestId("sf-list-menu");
    expect(menu).not.toBeNull();
    fireEvent.keyDown(menu!, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Print/ }));
    await screen.findByTestId("sf-list-print-scope");
    // with a selection the dialog opens on Selected records
    await waitFor(() => expect(frameDoc()).toContain("Selected records: 1"));
    const sel = gets(transport).slice(before).map((c) => String((c.args as Record<string, unknown>).filters)).find((f) => f.includes('"in"'));
    expect(sel).toContain("N-3");
    fireEvent.click(document.querySelector('[data-scope="all"]')!);
    await waitFor(() => expect(frameDoc()).toContain("All matching records: 2"));
    const last = gets(transport).at(-1)!.args as Record<string, unknown>;
    expect(String(last.filters)).toContain("Closed");
    expect(frameDoc()).not.toContain("Title 1");
  });
});

describe("record.4 — a curated status column keeps its own colour and the translated value", () => {
  it("ColumnDef.status tone + Arabic translation of the Select value", async () => {
    const meta = { Note3: [{ name: "Note3", autoname: "hash", fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }, { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed", in_list_view: 1 }],
      permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, report: 1 }] }] } as unknown as FixtureBackend["meta"];
    const docs = { Note3: [{ doctype: "Note3", name: "X-1", title: "One", status: "Closed", modified: "2026-11-01 10:00:00.000000" }] } as unknown as FixtureBackend["docs"];
    const client = createFrappeClient({ transport: createFixtureTransport({ meta, docs }) });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="ar" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }} translations={{ Closed: "مغلق" }}>
        <FrappeListView doctype="Note3" storage={null} like={false} columnLimit={false} columns={[{ key: "title", label: "Title" }, { key: "status", label: "Status", status: { tone: () => "info" } }]} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    await waitFor(() => expect(document.querySelector('[data-tone="info"]')?.textContent).toContain("مغلق"));
  });
});
