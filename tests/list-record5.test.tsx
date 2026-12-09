/**
 * 0.12.0-record.5 list stream: §7.4 bulk PDF end to end on the simulator (DS dialog → simulator → a saved %PDF Blob,
 * sync and background), §7.5 Link status colours, the select-only "not permitted" state, §8 bulk Submit / Cancel
 * execution.
 */
import fs from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeListView } from "../src/frappe/FrappeListView";
import { createFixtureTransport, KANBAN_BOARD_FIXTURE_META, withSimulatedSidebar, withSubmitRules } from "../src/frappe/testing";
import { ARABIC_MARKER, buildSimulatedPdf, latinText, NON_LATIN_MARKER, pdfText } from "../src/frappe/testing/simPdf";
import type { FixtureBackend } from "../src/frappe/contract";

// whole-list UI flows (several renders of a 3–4 row list per step): a budget for a loaded machine, as other list suites use
vi.setConfig({ testTimeout: 30000 });
afterEach(() => { cleanup(); vi.restoreAllMocks(); delete (globalThis.URL as unknown as { createObjectURL?: unknown }).createObjectURL; });

const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const ar = (k: keyof typeof defaultMessages.ar) => defaultMessages.ar[k];
type T = ReturnType<typeof createFixtureTransport>;

const bytesOf = (b: Blob): Promise<Uint8Array> => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
  r.onerror = () => reject(r.error);
  r.readAsArrayBuffer(b);
});
const latin1 = (u: Uint8Array) => Array.from(u, (c) => String.fromCharCode(c)).join("");

/** Structural PDF checks a reader makes: header, EOF, startxref → "xref", every in-use xref entry → "<n> 0 obj", the
 *  page tree's /Count = the number of Page objects. Returns the page count. */
function checkPdf(u: Uint8Array): number {
  const s = latin1(u);
  expect(s.startsWith("%PDF-1.")).toBe(true);
  expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
  const startxref = Number(/startxref\n(\d+)\n%%EOF\s*$/.exec(s)![1]);
  expect(s.slice(startxref, startxref + 4)).toBe("xref");
  const head = /^xref\n0 (\d+)\n/.exec(s.slice(startxref))!;
  const size = Number(head[1]);
  const entries = s.slice(startxref + head[0].length, startxref + head[0].length + size * 20);
  for (let n = 1; n < size; n++) {
    const e = entries.slice(n * 20, n * 20 + 20);
    expect(e).toMatch(/^\d{10} 00000 n \n$/);
    const off = Number(e.slice(0, 10));
    expect(s.slice(off, off + `${n} 0 obj`.length)).toBe(`${n} 0 obj`);
  }
  expect(Number(/\/Size (\d+)/.exec(s)![1])).toBe(size);
  const pages = (s.match(/\/Type \/Page /g) ?? []).length;
  expect(Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(s)![1])).toBe(pages);
  // every content stream's /Length is its byte length
  for (const m of s.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const start = m.index! + m[0].length;
    expect(s.slice(start + Number(m[1]), start + Number(m[1]) + "\nendstream".length)).toBe("\nendstream");
  }
  return pages;
}
/** Optional: SIM_PDF_OUT=<dir> writes the produced PDFs there for an external reader (pypdf / qpdf). */
const keep = (name: string, u: Uint8Array) => { const d = process.env.SIM_PDF_OUT; if (d) fs.writeFileSync(`${d}/${name}`, u); };

// ---- §7.4 ---------------------------------------------------------------------------------------------------------
const ORDER_META = () => ({
  "Demo Order": [{
    name: "Demo Order", autoname: "hash", is_submittable: 1, default_print_format: "Order Sheet",
    __print_formats: [{ name: "Order Sheet" }, { name: "Plain" }],
    fields: [
      { fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 },
      { fieldname: "status", fieldtype: "Select", label: "Status", options: "Draft\nOpen\nCompleted", in_list_view: 1 },
      { fieldname: "secret_note", fieldtype: "Data", label: "Internal", print_hide: 1 },
    ],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, submit: 1, cancel: 1, report: 1, export: 1 }],
  }],
  "Letter Head": [{ name: "Letter Head", autoname: "field:letter_head_name", fields: [{ fieldname: "letter_head_name", fieldtype: "Data", label: "Name" }, { fieldname: "is_default", fieldtype: "Check", label: "Default" }, { fieldname: "disabled", fieldtype: "Check", label: "Disabled" }],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1 }] }],
} as unknown as FixtureBackend["meta"]);
const ORDER_DOCS = () => ({
  "Demo Order": [
    { doctype: "Demo Order", name: "O-1", title: "Riyadh offsite", status: "Draft", docstatus: 0, modified: "2026-11-03 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-2", title: "Jeddah visit", status: "Open", docstatus: 1, modified: "2026-11-02 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-3", title: "Dammam fair", status: "Completed", docstatus: 1, modified: "2026-11-01 10:00:00.000000" },
  ],
  "Letter Head": [{ doctype: "Letter Head", name: "Main LH", letter_head_name: "Main LH", is_default: 1, disabled: 0 }],
} as unknown as FixtureBackend["docs"]);

function mountSim(transport: T, lang: "en" | "ar" = "en", props: Record<string, unknown> = {}, session: { user: string; roles?: string[] } = { user: "Administrator", roles: ["System Manager"] }) {
  const client = createFrappeClient({ transport, files: transport.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={client} session={session} realtime={transport.realtime}>
      <FrappeListView doctype={String(props.doctype ?? "Demo Order")} storage={null} like={false} columnLimit={false} {...props} />
    </FrappeProvider></QueryClientProvider></ThemeProvider>);
}
const rows = () => [...document.querySelectorAll("tbody tr")];
const rowOf = (name: string) => rows().find((r) => r.textContent?.includes(name))!;
const runAction = async (name: string) => { fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" }); fireEvent.click(await screen.findByRole("menuitem", { name })); };
const checkRow = (name: string) => fireEvent.click(within(rowOf(name) as HTMLElement).getByRole("checkbox"));

describe("record.5 §7.4 — simulated PDF builder", () => {
  it("one page per document, the SIMULATED banner on each, escapes and ASCII fallback; a byte-exact xref", async () => {
    const u = buildSimulatedPdf({ title: "T (1)", pages: [{ heading: "A (x) \\ y", lines: ["l1"] }, { heading: "طلب B", lines: [] }] });
    expect(checkPdf(u)).toBe(2);
    const s = latin1(u);
    expect((s.match(/SIMULATED PDF - in-browser Frappe simulator/g) ?? []).length).toBe(2);
    expect(s).toContain("(A \\(x\\) \\\\ y) Tj");
    expect(s).toContain(`(${ARABIC_MARKER} B) Tj`);
    expect(pdfText("a(b)c\\")).toBe("a\\(b\\)c\\\\");
    expect(checkPdf(buildSimulatedPdf({ title: "none", pages: [] }))).toBe(1);
  });
  it("non-Latin runs become a clear marker (no embedded font); Latin-1 is kept as WinAnsi octal escapes; long lines wrap; long documents continue on more pages", () => {
    expect(latinText("Customer: شركة الأفق للتجارة (KSA)")).toBe(`Customer: ${ARABIC_MARKER} (KSA)`);
    expect(latinText("名前 Tokyo")).toBe(`${NON_LATIN_MARKER} Tokyo`);
    expect(pdfText("Café")).toBe("Caf\\351");
    const lines = Array.from({ length: 80 }, (_, i) => `Line ${i + 1}: ${"x".repeat(i === 0 ? 300 : 5)}`);
    const u = buildSimulatedPdf({ title: "long", pages: [{ heading: "Doc", lines }] });
    const pages = checkPdf(u);
    expect(pages).toBeGreaterThan(1);
    const s = latin1(u);
    expect(s).toContain("(Doc \\(continued\\)) Tj");
    expect(s).toContain("(Line 80: xxxxx) Tj");
    expect((s.match(/SIMULATED PDF - in-browser Frappe simulator/g) ?? []).length).toBe(pages);
  });
});

describe("record.5 §7.4 — bulk PDF end to end: FrappePrintDialog → simulator → a saved %PDF Blob", () => {
  it("sync (download_multi_pdf): the chosen format, letterhead and page size reach the server; the saved Blob is a PDF with one page per printable document", async () => {
    const transport = createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() });
    const saved: Blob[] = [];
    Object.assign(globalThis.URL, { createObjectURL: (b: Blob) => { saved.push(b); return "blob:saved"; }, revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    mountSim(transport);
    await waitFor(() => expect(rows()).toHaveLength(3));
    checkRow("Jeddah visit"); checkRow("Dammam fair");
    await runAction(en("listBulkPrint"));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: en("listPrintLetterhead") }).textContent).toContain("Main LH"));
    expect(within(dialog).getByRole("combobox", { name: en("listPrintFormat") }).textContent).toContain("Order Sheet");
    // the preview keeps working (get_html_and_style of the first document)
    await waitFor(() => expect(transport.store.calls.some((c) => c.method === "frappe.www.printview.get_html_and_style")).toBe(true));
    fireEvent.click(within(dialog).getByRole("button", { name: en("listBulkPrint") }));
    await waitFor(() => expect(saved).toHaveLength(1));
    const call = transport.store.calls.find((c) => c.method === "frappe.utils.print_format.download_multi_pdf")!;
    expect(call.args).toMatchObject({ doctype: "Demo Order", format: "Order Sheet", letterhead: "Main LH", no_letterhead: "0", options: '{"page-size":"A4"}' });
    expect(JSON.parse(String(call.args.name)).sort()).toEqual(["O-2", "O-3"]);
    const u = await bytesOf(saved[0]);
    expect(latin1(u.slice(0, 5))).toBe("%PDF-");
    expect(saved[0].type).toBe("application/pdf");
    expect(checkPdf(u)).toBe(2);
    const s = latin1(u);
    expect(s).toContain("(Demo Order O-2) Tj"); expect(s).toContain("(Demo Order O-3) Tj");
    expect(s).toContain("Print Format: Order Sheet | Letter Head: Main LH | Page: A4");
    // record.5 follow-up: the documents' printable VALUES, in field order; print_hide left out
    expect(s).toContain("(Title: Jeddah visit) Tj");
    expect(s).toContain("(Status: Open) Tj");
    expect(s).toContain("(Title: Dammam fair) Tj");
    expect(s.indexOf("(Title: Jeddah visit) Tj")).toBeLessThan(s.indexOf("(Status: Open) Tj"));
    expect(s).not.toContain("Internal"); // print_hide
    expect(s).toContain("/MediaBox [0 0 595.28 841.89]");
    keep("sync.pdf", u);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("sync: the server leaves out what it may not print (a draft under Print Settings that forbid drafts), silently; page size Custom → MediaBox in points", async () => {
    const transport = createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() }, { printSettings: { allow_print_for_draft: 0 } });
    const file = await transport.files.download("frappe.utils.print_format.download_multi_pdf", { doctype: "Demo Order", name: JSON.stringify(["O-1", "O-2"]), format: "Plain", no_letterhead: "1", letterhead: "No Letterhead", options: JSON.stringify({ "page-height": 100, "page-width": 50 }) });
    expect(file.filename).toBe("Demo-Order.pdf"); // print_format.py:161-163
    const u = await bytesOf(file.blob);
    expect(checkPdf(u)).toBeGreaterThanOrEqual(1); // a 50 × 100 mm page: the values continue on more pages
    expect(latin1(u)).toContain("(Title: Jeddah visit) Tj"); // O-2 (the heading is shortened on so narrow a page)
    expect(latin1(u)).not.toContain("O-1");
    expect(latin1(u)).toContain("/MediaBox [0 0 141.73 283.46]");
    keep("custom.pdf", u);
  });

  it("background (download_multi_pdf_async), Arabic UI: task_complete arrives on the simulator's realtime, the dialog offers Download PDF, and its file_url serves the PDF (a private File is recorded)", async () => {
    const transport = createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() });
    mountSim(transport, "ar");
    await waitFor(() => expect(rows()).toHaveLength(3));
    await waitFor(() => expect(rowOf("Dammam fair")).toBeTruthy());
    checkRow("Riyadh offsite"); checkRow("Jeddah visit"); checkRow("Dammam fair");
    await runAction(ar("listBulkPrint"));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: ar("listPrintLetterhead") }).textContent).toContain("Main LH"));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: ar("listPrintBackground") }));
    fireEvent.click(within(dialog).getByRole("button", { name: ar("listBulkPrint") }));
    const link = await within(dialog).findByRole("link", { name: ar("listPrintDownload") });
    expect(within(dialog).getByText(ar("listPrintReady"))).toBeTruthy();
    const href = link.getAttribute("href")!;
    expect(href).toMatch(/^\/private\/files\/Demo Order_sim-.+\.pdf\?fid=/); // File.unique_url
    const file = transport.fileAt(href)!;
    const u = await bytesOf(file.blob);
    expect(latin1(u.slice(0, 5))).toBe("%PDF-");
    expect(checkPdf(u)).toBe(3);
    const fileRow = [...(transport.store.docs.get("File")?.values() ?? [])].find((f) => href.startsWith(String(f.file_url)))!;
    expect(fileRow).toMatchObject({ is_private: 1 });
    keep("async.pdf", u);
  });

  it("background in a browser (object URLs): file_url is an object URL of the same PDF; a late subscriber still gets task_complete", async () => {
    const made: Blob[] = [];
    Object.assign(globalThis.URL, { createObjectURL: (b: Blob) => { made.push(b); return `blob:sim/${made.length}`; }, revokeObjectURL: () => {} });
    const transport = createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() });
    const task = (await transport("frappe.utils.print_format.download_multi_pdf_async", { doctype: "Demo Order", name: JSON.stringify(["O-2"]), format: "Plain", no_letterhead: "1", letterhead: "No Letterhead", options: '{"page-size":"Letter"}' })) as { message: { task_id: string } };
    await new Promise((r) => setTimeout(r, 60)); // the job finished before anyone listened
    const got = await new Promise<{ file_url: string }>((resolve) => transport.realtime.on(`task_complete:${task.message.task_id}`, (d) => resolve(d as { file_url: string })));
    expect(got.file_url).toBe("blob:sim/1");
    const u = await bytesOf(transport.fileAt(got.file_url)!.blob);
    expect(checkPdf(u)).toBe(1);
    expect(latin1(u)).toContain("/MediaBox [0 0 612 792]");
  });
});

// ---- §8 bulk Submit / Cancel EXECUTION -----------------------------------------------------------------------------
describe("record.5 §8 — bulk Submit / Cancel execution in FrappeListView on the simulator (server-side permission checks)", () => {
  const BULK = "frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs";
  const P = (role: string, extra: Record<string, number> = {}) => ({ role, permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, report: 1, ...extra });
  const meta = (submittable = 1) => ({
    "Bulk Order": [{
      name: "Bulk Order", autoname: "hash", is_submittable: submittable,
      fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }],
      permissions: [P("Order Manager", { submit: 1, cancel: 1 }), P("Order User"), P("Order Clerk"), { role: "Order Clerk", permlevel: 0, if_owner: 1, read: 1, submit: 1 }],
    }],
  } as unknown as FixtureBackend["meta"]);
  const docs = () => ({ "Bulk Order": [
    { doctype: "Bulk Order", name: "B-1", title: "Alpha", docstatus: 0, owner: "clerk@x", modified: "2026-11-05 10:00:00.000000" },
    { doctype: "Bulk Order", name: "B-2", title: "Bravo", docstatus: 0, owner: "someone@x", modified: "2026-11-04 10:00:00.000000" },
    { doctype: "Bulk Order", name: "B-3", title: "Charlie", docstatus: 1, owner: "someone@x", modified: "2026-11-03 10:00:00.000000" },
    { doctype: "Bulk Order", name: "B-4", title: "Delta", docstatus: 1, owner: "someone@x", modified: "2026-11-02 10:00:00.000000" },
  ] } as unknown as FixtureBackend["docs"]);
  const site = (user: string, roles: string[], submittable = 1, clientRoles: "known" | "unknown" = "known") =>
    createFixtureTransport({ meta: meta(submittable), docs: docs() }, { permissions: { user, roles, clientRoles } });
  const mount = (t: T) => mountSim(t, "en", { doctype: "Bulk Order" }, t.store.session ?? { user: t.store.user });
  const docstatusOf = (t: T, name: string) => Number(t.store.docs.get("Bulk Order")!.get(name)!.docstatus);
  const pill = (title: string) => rowOf(title)?.querySelector("[data-docstatus]")?.getAttribute("data-docstatus");
  const status = () => screen.queryAllByRole("status").map((e) => e.textContent ?? "").join(" | ");
  const menuLabels = async () => { fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" }); const l = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim()); fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }); return l; };
  const confirm = async (text: string) => { const d = await screen.findByRole("alertdialog"); expect(within(d).getByText(text)).toBeTruthy(); fireEvent.click(within(d).getByRole("button", { name: en("confirm") })); };
  const ready = async () => { await waitFor(() => expect(rows()).toHaveLength(4)); await waitFor(() => expect(pill("Alpha")).toBe("0")); };

  it("drafts → Submit: confirm, one request with the drafts, both rows turn submitted (data-docstatus 1), selection cleared", async () => {
    const t = site("m@x", ["Order Manager"]);
    mount(t); await ready();
    checkRow("Alpha"); checkRow("Bravo");
    await runAction(en("listBulkSubmit"));
    await confirm(en("listBulkSubmitConfirm").replace("{n}", "2"));
    await waitFor(() => expect(t.store.calls.filter((c) => c.method === BULK)).toHaveLength(1));
    expect(t.store.calls.find((c) => c.method === BULK)!.args).toMatchObject({ doctype: "Bulk Order", action: "submit" });
    expect(JSON.parse(String(t.store.calls.find((c) => c.method === BULK)!.args.docnames)).sort()).toEqual(["B-1", "B-2"]);
    await waitFor(() => { expect(pill("Alpha")).toBe("1"); expect(pill("Bravo")).toBe("1"); });
    expect(docstatusOf(t, "B-1")).toBe(1); expect(docstatusOf(t, "B-2")).toBe(1);
    expect(status()).toContain(en("listBulkResult").replace("{ok}", "2").replace("{failed}", "0"));
    await waitFor(() => expect(screen.queryByTestId("sf-list-actions")).toBeNull());
  });

  it("submitted → \"Cancel documents\": both rows turn cancelled (data-docstatus 2)", async () => {
    const t = site("m@x", ["Order Manager"]);
    mount(t); await ready();
    checkRow("Charlie"); checkRow("Delta");
    await runAction(en("listBulkCancel"));
    await confirm(en("listBulkCancelConfirm").replace("{n}", "2"));
    await waitFor(() => { expect(pill("Charlie")).toBe("2"); expect(pill("Delta")).toBe("2"); });
    expect(docstatusOf(t, "B-3")).toBe(2); expect(docstatusOf(t, "B-4")).toBe(2);
    expect(status()).toContain(en("listBulkResult").replace("{ok}", "2").replace("{failed}", "0"));
  });

  it("mixed selection: Submit is sent for the draft only, the submitted ones are skipped and named; Cancel then handles the submitted ones", async () => {
    const t = site("m@x", ["Order Manager"]);
    mount(t); await ready();
    checkRow("Alpha"); checkRow("Charlie"); checkRow("Delta");
    await runAction(en("listBulkSubmit"));
    await confirm(en("listBulkSubmitConfirm").replace("{n}", "1"));
    await waitFor(() => expect(pill("Alpha")).toBe("1"));
    expect(JSON.parse(String(t.store.calls.find((c) => c.method === BULK)!.args.docnames))).toEqual(["B-1"]);
    expect(status()).toContain(en("listBulkResult").replace("{ok}", "1").replace("{failed}", "0"));
    expect(status()).toMatch(/Skipped 2: .*B-3.*B-4|Skipped 2: .*B-4.*B-3/);
    expect(pill("Charlie")).toBe("1"); expect(pill("Delta")).toBe("1"); // untouched
    // characterised: every SENT document went through, so the selection is cleared (selectionAfterBulk: skipped ones are
    // not failures); check the three again — all submitted now — and Cancel handles each
    await waitFor(() => expect(screen.queryByTestId("sf-list-actions")).toBeNull());
    checkRow("Alpha"); checkRow("Charlie"); checkRow("Delta");
    await runAction(en("listBulkCancel"));
    await confirm(en("listBulkCancelConfirm").replace("{n}", "3"));
    await waitFor(() => { expect(pill("Charlie")).toBe("2"); expect(pill("Delta")).toBe("2"); expect(pill("Alpha")).toBe("2"); });
  });

  it("permission restriction: Submit only through if_owner — the server refuses the other owner's draft, it is reported failed and stays a draft; no Cancel offered", async () => {
    const t = site("clerk@x", ["Order Clerk"]);
    mount(t); await ready();
    checkRow("Alpha"); checkRow("Bravo");
    const labels = await menuLabels();
    expect(labels).toContain(en("listBulkSubmit"));
    expect(labels).not.toContain(en("listBulkCancel"));
    await runAction(en("listBulkSubmit"));
    await confirm(en("listBulkSubmitConfirm").replace("{n}", "2"));
    await waitFor(() => expect(pill("Alpha")).toBe("1"));
    expect(status()).toContain(en("listBulkResult").replace("{ok}", "1").replace("{failed}", "1"));
    expect(pill("Bravo")).toBe("0");
    expect(docstatusOf(t, "B-2")).toBe(0);
  });

  it("no submit / cancel right: neither is offered; a non-submittable DocType offers neither; unknown rights offer no bulk action at all", async () => {
    const u = site("u@x", ["Order User"]);
    const a = mount(u); await ready();
    checkRow("Alpha"); checkRow("Charlie");
    let labels = await menuLabels();
    expect(labels).not.toContain(en("listBulkSubmit")); expect(labels).not.toContain(en("listBulkCancel"));
    a.unmount(); cleanup();
    const ns = site("m@x", ["Order Manager"], 0);
    const b = mount(ns);
    await waitFor(() => expect(rows()).toHaveLength(4));
    checkRow("Alpha");
    labels = await menuLabels();
    expect(labels).toContain(en("listBulkDelete"));
    expect(labels).not.toContain(en("listBulkSubmit")); expect(labels).not.toContain(en("listBulkCancel"));
    b.unmount(); cleanup();
    const unk = site("m@x", ["Order Manager"], 1, "unknown");
    mount(unk);
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    expect(unk.store.calls.some((c) => c.method === BULK)).toBe(false);
  });
});

// ---- select-only → "Not permitted" -----------------------------------------------------------------------------------
describe("record.5 — known rights, select but not read: the list shows Desk's 'Not permitted' state, not IDs with empty columns", () => {
  const meta = () => ({
    "Secret Deal": [{
      name: "Secret Deal", autoname: "hash",
      fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }, { fieldname: "amount", fieldtype: "Currency", label: "Amount", in_list_view: 1 }],
      permissions: [{ role: "Looker", permlevel: 0, select: 1 }, { role: "Reader", permlevel: 0, select: 1, read: 1 }],
    }],
  } as unknown as FixtureBackend["meta"]);
  const docs = () => ({ "Secret Deal": [
    { doctype: "Secret Deal", name: "SD-1", title: "Gulf merger", amount: 900, modified: "2026-11-02 10:00:00.000000" },
    { doctype: "Secret Deal", name: "SD-2", title: "Port lease", amount: 500, modified: "2026-11-01 10:00:00.000000" },
  ] } as unknown as FixtureBackend["docs"]);
  const site = (roles: string[], clientRoles: "known" | "unknown" = "known") => createFixtureTransport({ meta: meta(), docs: docs() }, { permissions: { user: "x@x", roles, clientRoles } });

  it("the simulator answers the select-only user with names only (the gap); FrappeListView shows the EmptyState instead (en)", async () => {
    const t = site(["Looker"]);
    const res = (await t("frappe.desk.reportview.get", { doctype: "Secret Deal", fields: JSON.stringify(["`tabSecret Deal`.`name`", "`tabSecret Deal`.`title`"]) })) as { message: { keys: string[] } };
    expect(res.message.keys).not.toContain("title");
    mountSim(t, "en", { doctype: "Secret Deal" }, t.store.session!);
    const box = await screen.findByTestId("sf-list-not-permitted");
    expect(within(box).getByText("Not permitted to view Secret Deal")).toBeTruthy();
    expect(within(box).getByText(en("listNotPermittedSelectOnly"))).toBeTruthy();
    expect(document.querySelectorAll("tbody tr")).toHaveLength(0);
    expect(screen.queryByText("SD-1")).toBeNull();
  });

  it("Arabic: the same state in Arabic", async () => {
    const t = site(["Looker"]);
    mountSim(t, "ar", { doctype: "Secret Deal" }, t.store.session!);
    const box = await screen.findByTestId("sf-list-not-permitted");
    expect(within(box).getByText(ar("listNotPermittedView").replace("{doctype}", "Secret Deal"))).toBeTruthy();
    expect(within(box).getByText(ar("listNotPermittedSelectOnly"))).toBeTruthy();
  });

  it("FrappeViews shows it too (every view would get names only)", async () => {
    const { FrappeViews } = await import("../src/frappe/views/FrappeViews");
    const t = site(["Looker"]);
    const client = createFrappeClient({ transport: t });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={t.store.session}><FrappeViews doctype="Secret Deal" list={{ storage: null, like: false }} /></FrappeProvider></QueryClientProvider></ThemeProvider>);
    expect(await screen.findByText("Not permitted to view Secret Deal")).toBeTruthy();
  });

  it("unchanged: a reader sees the rows with their values; unknown rights do not show the state (they keep failing closed as before)", async () => {
    const r = site(["Reader"]);
    const a = mountSim(r, "en", { doctype: "Secret Deal" }, r.store.session!);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rowOf("Gulf merger")).toBeTruthy();
    expect(screen.queryByTestId("sf-list-not-permitted")).toBeNull();
    a.unmount(); cleanup();
    const u = site(["Looker"], "unknown");
    mountSim(u, "en", { doctype: "Secret Deal" }, u.store.session ?? { user: "x@x" });
    await waitFor(() => expect(u.store.calls.some((c) => c.method === "frappe.desk.reportview.get")).toBe(true));
    await new Promise((res) => setTimeout(res, 50));
    expect(screen.queryByTestId("sf-list-not-permitted")).toBeNull();
  });
});

// ---- §7.5 status Links ---------------------------------------------------------------------------------------------
const LEAD_META = () => ({
  Lead: [{
    name: "Lead", autoname: "hash",
    fields: [
      { fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 },
      { fieldname: "lead_status", fieldtype: "Link", label: "Lead Status", options: "Lead Status", in_list_view: 1 },
      { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Customer", in_list_view: 1 },
      { fieldname: "stage", fieldtype: "Link", label: "Stage", options: "Sales Stage", in_list_view: 1 },
      { fieldname: "kind", fieldtype: "Select", label: "Kind", options: "Hot\nCold" },
    ],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, report: 1 }],
  }],
  "Lead Status": [{ name: "Lead Status", autoname: "field:status_name", title_field: "label", show_title_field_in_link: 1, fields: [{ fieldname: "status_name", fieldtype: "Data", label: "Name" }, { fieldname: "label", fieldtype: "Data", label: "Label" }], permissions: [{ role: "System Manager", permlevel: 0, read: 1 }] }],
  Customer: [{ name: "Customer", autoname: "field:customer_name", fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Name" }], permissions: [{ role: "System Manager", permlevel: 0, read: 1 }] }],
  "Sales Stage": [{ name: "Sales Stage", autoname: "field:stage_name", fields: [{ fieldname: "stage_name", fieldtype: "Data", label: "Name" }], permissions: [{ role: "System Manager", permlevel: 0, read: 1 }] }],
  ...KANBAN_BOARD_FIXTURE_META,
} as unknown as FixtureBackend["meta"]);
const LEAD_DOCS = () => ({
  Lead: [
    { doctype: "Lead", name: "L-1", title: "First", kind: "Hot", lead_status: "Open", customer: "Open", stage: "Won", modified: "2026-11-02 10:00:00.000000" },
    { doctype: "Lead", name: "L-2", title: "Second", kind: "Hot", lead_status: "Completed", customer: "Acme", stage: "Lost", modified: "2026-11-01 10:00:00.000000" },
  ],
  "Lead Status": [{ doctype: "Lead Status", name: "Open", status_name: "Open", label: "Open lead" }, { doctype: "Lead Status", name: "Completed", status_name: "Completed", label: "Done deal" }],
  Customer: [{ doctype: "Customer", name: "Open", customer_name: "Open" }, { doctype: "Customer", name: "Acme", customer_name: "Acme" }],
  "Sales Stage": [{ doctype: "Sales Stage", name: "Won", stage_name: "Won" }, { doctype: "Sales Stage", name: "Lost", stage_name: "Lost" }],
  "Kanban Board": [{ doctype: "Kanban Board", name: "Leads", kanban_board_name: "Leads", reference_doctype: "Lead", field_name: "kind", private: 0, fields: JSON.stringify(["lead_status", "customer", "stage"]), filters: "[]",
    columns: [{ column_name: "Hot", status: "Active", order: "[]" }, { column_name: "Cold", status: "Active", order: "[]" }] }],
} as unknown as FixtureBackend["docs"]);

describe("record.5 §7.5 — semantic colours for status fields of Link type", () => {
  it("the one rule: Select / status text (record.4) kept; a status Link or a Link to a '… Status' DocType qualifies; any other Link never; false turns it off; a map adds fields", async () => {
    const { semanticPill } = await import("../src/frappe/list/cells");
    expect(semanticPill("kind", { fieldtype: "Select" })).toBe(true);
    expect(semanticPill("status", { fieldtype: "Data" })).toBe(true);
    expect(semanticPill("note", { fieldtype: "Data" })).toBe(false);
    expect(semanticPill("status", { fieldtype: "Link", options: "Lead State" })).toBe(true);
    expect(semanticPill("lead_status", { fieldtype: "Link", options: "Lead Status" })).toBe(true);
    expect(semanticPill("customer", { fieldtype: "Link", options: "Customer" })).toBe(false);
    expect(semanticPill("owner_user", { fieldtype: "Link", options: "User" })).toBe(false);
    expect(semanticPill("status", { fieldtype: "Link", options: "User" })).toBe(false);
    expect(semanticPill("lead_status", { fieldtype: "Link", options: "Lead Status" }, false)).toBe(false);
    expect(semanticPill("customer", { fieldtype: "Link", options: "Customer" }, { customer: { Acme: "blue" } })).toBe(true);
  });

  const pillIn = (title: string, text: string) => [...rowOf(title).querySelectorAll("[data-select-colour]")].find((e) => e.textContent === text);

  it("FrappeListView: the status Link is a coloured pill (stored value decides, backend title is the label); a Customer named 'Open' stays plain; the app's map colours its own field", async () => {
    const t = createFixtureTransport({ meta: LEAD_META(), docs: LEAD_DOCS() });
    const client = createFrappeClient({ transport: t });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }} linkTitleDoctypes={["Lead Status"]}>
        <FrappeListView doctype="Lead" storage={null} like={false} columnLimit={false} selectColours={{ stage: { Won: "green", Lost: "red" } }} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    await waitFor(() => expect(rows()).toHaveLength(2));
    // Lead Status: guess_colour on the STORED value (Open → red, Completed → green); label = the linked record's title
    await waitFor(() => expect(pillIn("First", "Open lead")?.getAttribute("data-select-colour")).toBe("red"));
    expect(pillIn("First", "Open lead")!.getAttribute("title")).toBe("Open");
    expect(pillIn("Second", "Done deal")?.getAttribute("data-select-colour")).toBe("green");
    // the app's mapping
    expect(pillIn("First", "Won")?.getAttribute("data-select-colour")).toBe("green");
    expect(pillIn("Second", "Lost")?.getAttribute("data-select-colour")).toBe("red");
    // an unrelated Link is never coloured, even with a value guess_colour would paint
    const cells = [...rowOf("First").querySelectorAll("td")].filter((td) => td.textContent === "Open");
    expect(cells.length).toBeGreaterThan(0);
    for (const td of cells) expect(td.querySelector("[data-select-colour]")).toBeNull();
  });

  it("selectColours={false}: no Link pill at all (record.3's plain cells)", async () => {
    const t = createFixtureTransport({ meta: LEAD_META(), docs: LEAD_DOCS() });
    const client = createFrappeClient({ transport: t });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }}>
        <FrappeListView doctype="Lead" storage={null} like={false} columnLimit={false} selectColours={false} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(document.querySelectorAll("[data-select-colour]")).toHaveLength(0);
  });

  it("FrappeReportView (read-only cells; editable cells keep their editor as before) uses the same rule: the status Link is coloured, the Customer Link is not, the map reaches it", async () => {
    const { FrappeReportView } = await import("../src/frappe/views/FrappeReportView");
    const t = createFixtureTransport({ meta: LEAD_META(), docs: LEAD_DOCS() });
    const client = createFrappeClient({ transport: t });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }}>
        <FrappeReportView doctype="Lead" inlineEdit={false} selectColours={{ stage: { Won: "green" } }} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    await waitFor(() => expect(document.querySelectorAll("[data-select-colour]").length).toBeGreaterThan(0));
    const painted = [...document.querySelectorAll("[data-select-colour]")].map((e) => `${e.textContent}:${e.getAttribute("data-select-colour")}`);
    expect(painted).toEqual(expect.arrayContaining(["Open:red", "Completed:green", "Won:green", "Lost:gray"]));
    expect(painted.filter((p) => p.startsWith("Acme"))).toEqual([]);
    expect(painted.filter((p) => p === "Open:red")).toHaveLength(1); // the Lead Status one, not the Customer "Open"
  });
});

describe("record.5 §7.5 — FrappeKanbanView card fields follow the same rule", () => {
  it("board card fields: the status Link and the mapped field are pills, the Customer Link stays text", async () => {
    const { FrappeKanbanView } = await import("../src/frappe/views/FrappeKanbanView");
    const t = createFixtureTransport({ meta: LEAD_META(), docs: LEAD_DOCS() });
    const client = createFrappeClient({ transport: t });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }}>
        <FrappeKanbanView doctype="Lead" board="Leads" selectColours={{ stage: { Won: "green" } }} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    await waitFor(() => expect(document.querySelectorAll("[data-card-key]").length).toBe(2));
    const painted = [...document.querySelectorAll("[data-card-key] [data-select-colour]")].map((e) => `${e.textContent}:${e.getAttribute("data-select-colour")}`);
    expect(painted).toEqual(expect.arrayContaining(["Open:red", "Completed:green", "Won:green", "Lost:gray"]));
    expect(painted.filter((p) => p.startsWith("Acme"))).toEqual([]);
    expect(painted.filter((p) => p === "Open:red")).toHaveLength(1);
    expect(document.body.textContent).toContain("Acme");
  });
});

describe("record.5 §7.4 — wrapped simulators keep the print delivery", () => {
  for (const [label, wrap] of [["withSubmitRules", withSubmitRules], ["withSimulatedSidebar", withSimulatedSidebar]] as const) {
    it(`${label}: realtime delivers task_complete and fileAt serves the PDF`, async () => {
      const t = wrap(createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() }));
      expect(t.realtime).toBeTruthy();
      const task = (await t("frappe.utils.print_format.download_multi_pdf_async", { doctype: "Demo Order", name: JSON.stringify(["O-2", "O-3"]), format: "Plain", no_letterhead: "1", letterhead: "No Letterhead", options: '{"page-size":"A4"}' })) as { message: { task_id: string } };
      const got = await new Promise<{ file_url: string }>((resolve) => t.realtime.on(`task_complete:${task.message.task_id}`, (d) => resolve(d as { file_url: string })));
      expect(checkPdf(await bytesOf(t.fileAt(got.file_url)!.blob))).toBe(2);
      const sync = await t.files.download("frappe.utils.print_format.download_multi_pdf", { doctype: "Demo Order", name: JSON.stringify(["O-2"]), format: "Plain", no_letterhead: "1", letterhead: "No Letterhead", options: '{"page-size":"A4"}' });
      expect(checkPdf(await bytesOf(sync.blob))).toBe(1);
    });
  }
});

describe("record.5 §7.4 — the browser path of the dialog (object URLs)", () => {
  it("background print in the list: Download PDF links an object URL of the simulated PDF, opened in a new tab", async () => {
    const made = new Map<string, Blob>();
    Object.assign(globalThis.URL, { createObjectURL: (b: Blob) => { const u = `blob:sim/${made.size + 1}`; made.set(u, b); return u; }, revokeObjectURL: () => {} });
    const transport = withSubmitRules(createFixtureTransport({ meta: ORDER_META(), docs: ORDER_DOCS() }));
    mountSim(transport);
    await waitFor(() => expect(rows()).toHaveLength(3));
    checkRow("Jeddah visit"); checkRow("Dammam fair");
    await runAction(en("listBulkPrint"));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: en("listPrintLetterhead") }).textContent).toContain("Main LH"));
    fireEvent.click(within(dialog).getByRole("checkbox", { name: en("listPrintBackground") }));
    fireEvent.click(within(dialog).getByRole("button", { name: en("listBulkPrint") }));
    const link = await within(dialog).findByRole("link", { name: en("listPrintDownload") });
    const href = link.getAttribute("href")!;
    expect(href).toMatch(/^blob:sim\//);
    expect(link.getAttribute("target")).toBe("_blank");
    const blob = made.get(href)!;
    expect(blob.type).toBe("application/pdf");
    const u = await bytesOf(blob);
    expect(latin1(u.slice(0, 5))).toBe("%PDF-");
    expect(checkPdf(u)).toBe(2);
    expect(transport.fileAt(href)!.blob).toBe(blob);
  });
});

// ---- dedup (inventory "Letterhead loading effect x2", list half): characterization of FrappePrintDialog's letterheads ----
describe("record.5 dedup — FrappePrintDialog letterheads (characterized before useLetterheads)", () => {
  const mountDialog = async (getList: (doctype: string) => Promise<unknown[]>, open = true) => {
    const { FrappePrintDialog } = await import("../src/frappe/list/FrappePrintDialog");
    const calls: string[] = [];
    const api = {
      download: vi.fn(async () => ({ blob: new Blob(["%PDF-1.4"]), filename: "x.pdf", contentType: "application/pdf" })),
      call: (async () => ({ message: { html: "<p>x</p>", style: "" } })) as never,
      getList: (async (doctype: string) => { calls.push(doctype); return getList(doctype); }) as never,
    };
    const ui = (o: boolean) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><FrappePrintDialog api={api} doctype="ToDo" names={["a"]} open={o} onOpenChange={() => {}} preview={false} /></ThemeProvider>;
    const r = render(ui(open));
    return { calls, rerender: (o: boolean) => r.rerender(ui(o)) };
  };
  it("default letterhead first and chosen; reopening asks again", async () => {
    const { calls, rerender } = await mountDialog(async () => [{ name: "Plain LH", is_default: 0 }, { name: "Main LH", is_default: 1 }]);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: en("listPrintLetterhead") }).textContent).toContain("Main LH"));
    expect(calls).toEqual(["Letter Head"]);
    rerender(false); rerender(true);
    await waitFor(() => expect(calls).toEqual(["Letter Head", "Letter Head"]));
  });
  it("a refused Letter Head read: 'No Letterhead' is chosen, the reason is said, Print still works", async () => {
    await mountDialog(async () => { throw new Error("No permission for Letter Head"); });
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(new RegExp(`${en("listPrintLetterheadsFailed")}.*No permission for Letter Head`))).toBeTruthy();
    expect(within(dialog).getByRole("combobox", { name: en("listPrintLetterhead") }).textContent).toContain("No Letterhead");
    expect((within(dialog).getByRole("button", { name: en("listBulkPrint") }) as HTMLButtonElement).disabled).toBe(false);
  });
});
