/**
 * record.5 list dedup — characterization tests written against the implementations BEFORE consolidation, kept after:
 * - the Report / Image views' selection wiring (List View Settings `allow_edit` under a workflow, Export on the checked
 *   names, no settings request without `bulk`);
 * - the List View Settings query (one request shared by the list and the report, the list's meta-cache entry);
 * - FrappePrintDialog's preview request (get_html_and_style of the first document in the chosen format / letterhead).
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeListView } from "../src/frappe/FrappeListView";
import { FrappeReportView } from "../src/frappe/views/FrappeReportView";
import { FrappeImageView } from "../src/frappe/views/FrappeImageView";
import { createFixtureTransport } from "../src/frappe/testing";
import type { DocTypeMeta, FixtureBackend, FrappeDoc, WorkflowInfo } from "../src/frappe/contract";

beforeAll(() => { configure({ asyncUtilTimeout: 5000 }); });
afterEach(() => { cleanup(); localStorage.clear(); });
const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];

const META: DocTypeMeta = {
  name: "Flow Doc", autoname: "hash", title_field: "title", image_field: "image",
  permissions: [{ role: "Flow Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, export: 1, report: 1, print: 1 }],
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 },
    { fieldname: "image", fieldtype: "Attach Image", label: "Image" },
    { fieldname: "workflow_state", fieldtype: "Link", label: "Workflow State", options: "Workflow State", hidden: 1 },
  ],
} as DocTypeMeta;
const WF = { name: "Flow", document_type: "Flow Doc", workflow_state_field: "workflow_state", states: [{ state: "Draft", doc_status: "0", allow_edit: "Flow Manager" }], transitions: [] } as unknown as WorkflowInfo;
const docs = () => ["F-1", "F-2"].map((name, i) => ({ doctype: "Flow Doc", name, title: `Flow ${i + 1}`, workflow_state: "Draft", docstatus: 0, modified: `2026-11-0${i + 1} 10:00:00.000000` })) as unknown as FrappeDoc[];
const site = (allowEdit: boolean) => createFixtureTransport({ meta: { "Flow Doc": [META] }, docs: { "Flow Doc": docs() }, workflows: { "Flow Doc": WF } } as unknown as FixtureBackend,
  { permissions: { user: "m@x", roles: ["Flow Manager"] }, listSettings: allowEdit ? { "Flow Doc": { allow_edit: 1 } } : {} });
type T = ReturnType<typeof site>;
const settingsCalls = (t: T) => t.store.calls.filter((c) => c.method === "frappe.desk.listview.get_list_settings").length;

function mount(t: T, node: React.ReactNode) {
  const client = createFrappeClient({ transport: t });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={client} session={t.store.session}>{node}</FrappeProvider></QueryClientProvider></ThemeProvider>);
  return qc;
}
const menuLabels = async () => { fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" }); const l = (await screen.findAllByRole("menuitem")).map((i) => i.textContent?.trim()); fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }); return l; };
const settle = () => act(() => new Promise((r) => setTimeout(r, 80)));

describe("record.5 dedup — Report / Image selection wiring (characterized before useFrappeViewSelection)", () => {
  for (const view of ["report", "image"] as const) {
    const node = (bulk: boolean) => view === "report"
      ? <FrappeReportView doctype="Flow Doc" storage={null} inlineEdit={false} bulk={bulk ? {} : undefined} />
      : <FrappeImageView doctype="Flow Doc" storage={null} bulk={bulk ? {} : undefined} />;
    const checkFirst = async () => {
      await waitFor(() => expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(1));
      fireEvent.click(screen.getAllByRole("checkbox").find((c) => !c.closest("thead") && !c.closest("[data-select-all]"))!);
    };
    it(`${view}: under a workflow, Edit / Delete only with List View Settings allow_edit; one settings request; Export on the checked names`, async () => {
      const t = site(false);
      mount(t, node(true));
      await screen.findByText("Flow 1");
      await checkFirst();
      let labels = await menuLabels();
      expect(labels).not.toContain(en("listBulkEdit")); expect(labels).not.toContain(en("listBulkDelete"));
      expect(labels).toContain(en("listBulkExport"));
      expect(settingsCalls(t)).toBe(1);
      cleanup();
      const t2 = site(true);
      mount(t2, node(true));
      await screen.findByText("Flow 1");
      await checkFirst();
      await waitFor(async () => { labels = await menuLabels(); expect(labels).toContain(en("listBulkEdit")); });
      expect(labels).toContain(en("listBulkDelete"));
      // Export opens the exporter on the checked name
      fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: en("listBulkExport") }));
      expect(await screen.findByRole("dialog")).toBeTruthy();
    });
    it(`${view}: without bulk no List View Settings request and no checkboxes`, async () => {
      const t = site(true);
      mount(t, node(false));
      await screen.findByText("Flow 1");
      await settle();
      expect(settingsCalls(t)).toBe(0);
      expect(screen.queryByTestId("sf-list-actions")).toBeNull();
    });
  }
});

describe("record.5 dedup — the List View Settings query (characterized before useListViewSettings)", () => {
  it("the list asks once and keeps the answer in the meta cache (a repeat visit starts from it); the report on the same client shares the entry", async () => {
    const t = site(true);
    const qc = mount(t, <FrappeListView doctype="Flow Doc" storage={null} like={false} />);
    await screen.findByText("Flow 1");
    await waitFor(() => expect(settingsCalls(t)).toBe(1));
    expect(qc.getQueryData(["sf-frappe", "list-settings", "Flow Doc"])).toEqual({ allow_edit: 1 });
    expect(Object.keys(localStorage).some((k) => k.endsWith(":list-settings") && localStorage.getItem(k)!.includes("allow_edit"))).toBe(true);
    cleanup();
    // a second client: the stored settings are the initial data — the list does not wait for them (it still revalidates)
    const t2 = site(true);
    mount(t2, <FrappeListView doctype="Flow Doc" storage={null} like={false} />);
    await screen.findByText("Flow 1");
    await waitFor(() => expect(settingsCalls(t2)).toBe(1));
  });
});

describe("record.5 dedup — list query keys are frappeKeys (same values as the literals they replaced)", () => {
  it("the list's rows / count and the report's view rows live under frappeKeys.list / count — invalidateFrappeList reaches them", async () => {
    const { frappeKeys } = await import("../src/frappe/contract");
    expect(frappeKeys.list("Flow Doc")).toEqual(["sf-frappe", "list", "Flow Doc"]);
    expect(frappeKeys.count("Flow Doc")).toEqual(["sf-frappe", "count", "Flow Doc"]);
    const t = site(false);
    const qc = mount(t, <><FrappeListView doctype="Flow Doc" storage={null} like={false} /><FrappeReportView doctype="Flow Doc" storage={null} inlineEdit={false} /></>);
    await waitFor(() => expect(screen.getAllByText("Flow 1").length).toBe(2));
    const lists = qc.getQueryCache().findAll({ queryKey: ["sf-frappe", "list", "Flow Doc"] }).map((q) => q.queryKey);
    expect(lists.some((k) => k.length === 4)).toBe(true); // the List view: [..., request]
    expect(lists.some((k) => k[3] === "view" && k[4] === "report")).toBe(true); // the Report view
    expect(qc.getQueryCache().findAll({ queryKey: ["sf-frappe", "count", "Flow Doc"] }).length).toBeGreaterThan(0);
  });
});

describe("record.5 dedup — the Frappe saved-filters store's browser copy and the core local store (characterization)", () => {
  const Q = { conjunction: "and", conditions: [] } as unknown as import("../src/list/model/filters").FilterQuery;
  const fmeta = { fields: [], fieldDefs: {} } as never;
  const down = { getList: async () => { throw Object.assign(new Error("down"), { status: 500 }); }, call: async () => ({}) } as never;
  it("both keep sf:list:<view>:saved with the same rows, the same duplicate error, and remove by id", async () => {
    const { createLocalStorageAdapter } = await import("../src/list/model/storage");
    const { createFrappeSavedFilters } = await import("../src/frappe/list/storage");
    const core = createLocalStorageAdapter().saved;
    const a = core.save("Ticket", "Mine", Q) as { id: string; label: string }[];
    expect(a).toEqual([expect.objectContaining({ id: expect.stringMatching(/^f\d+$/), label: "Mine", query: Q })]);
    expect(JSON.parse(localStorage.getItem("sf:list:Ticket:saved")!)).toEqual(a);
    expect(() => core.save("Ticket", "Mine", Q)).toThrow('A filter named "Mine" already exists.');
    const s = createFrappeSavedFilters(down, { user: "u@x", meta: fmeta, doctype: "Ticket", fallback: "local", localLabel: "(this browser)" });
    const listed = await s.list("Ticket");
    expect(listed).toEqual([expect.objectContaining({ id: `legacy:${a[0].id}`, label: "Mine (this browser)", legacy: true })]);
    await expect(s.save("Ticket", "Mine", Q)).rejects.toThrow('A filter named "Mine" already exists.');
    const after = await s.save("Ticket", "Global one", Q, { global: true });
    expect(after.map((f) => f.label)).toEqual(["Mine (this browser)", "Global one (this browser)"]);
    expect(JSON.parse(localStorage.getItem("sf:list:Ticket:saved")!)[1]).toEqual(expect.objectContaining({ label: "Global one", global: true }));
    expect((await s.remove("Ticket", `legacy:${a[0].id}`)).map((f) => f.label)).toEqual(["Global one (this browser)"]);
    expect((core.list("Ticket") as { label: string }[]).map((f) => f.label)).toEqual(["Global one"]);
  });
  it("a named legacyLocal key is read and written as given; an unreadable or non-array value lists nothing", async () => {
    const { createFrappeSavedFilters } = await import("../src/frappe/list/storage");
    const s = createFrappeSavedFilters(down, { user: "u@x", meta: fmeta, doctype: "Ticket", fallback: "local", legacyLocal: "old:key" });
    localStorage.setItem("old:key", "{not json"); expect(await s.list("Ticket")).toEqual([]);
    localStorage.setItem("old:key", '{"a":1}'); expect(await s.list("Ticket")).toEqual([]);
    localStorage.removeItem("old:key");
    localStorage.setItem("sf:list:Ticket:saved", '{"a":1}');
    const { createLocalStorageAdapter } = await import("../src/list/model/storage");
    expect(createLocalStorageAdapter().saved.list("Ticket")).toEqual([]); // record.5: the core store now lists nothing for a non-array value too
    localStorage.removeItem("sf:list:Ticket:saved");
    await s.save("Ticket", "Kept", Q);
    expect(JSON.parse(localStorage.getItem("old:key")!)).toEqual([expect.objectContaining({ label: "Kept" })]);
    expect(localStorage.getItem("sf:list:Ticket:saved")).toBeNull();
  });
});

describe("record.5 dedup — FrappePrintDialog's preview (characterization; FrappePrintPreview cannot replace it without an export change)", () => {
  it("asks get_html_and_style for the FIRST name by doctype + name (the server loads the stored document), titles the frame '<DocType> <name>', no Retry", async () => {
    const { FrappePrintDialog } = await import("../src/frappe/list/FrappePrintDialog");
    const t = site(false);
    const api = createFrappeClient({ transport: t });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <FrappePrintDialog api={api} doctype="Flow Doc" names={["F-2", "F-1"]} open onOpenChange={() => {}} />
    </ThemeProvider>);
    await waitFor(() => expect(t.store.calls.some((c) => c.method === "frappe.www.printview.get_html_and_style")).toBe(true));
    const call = t.store.calls.find((c) => c.method === "frappe.www.printview.get_html_and_style")!;
    expect(call.args).toMatchObject({ doc: "Flow Doc", name: "F-2", no_letterhead: 1, settings: "{}" });
    expect(typeof call.args.print_format).toBe("string");
    const frame = await screen.findByTitle("Flow Doc F-2");
    expect(frame.tagName).toBe("IFRAME");
    await waitFor(() => expect(frame.getAttribute("srcdoc") ?? "").toContain("F-2"));
    expect(screen.getByText("F-2 · 1 / 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /retry/i })).toBeNull();
  });
});

describe("record.5 dedup — counted list messages through useLocale().tn (the strings pluralText produced, pinned before it was removed)", () => {
  const PINNED: Record<string, string[]> = {"en:listItemsSelected": ["0 items selected", "1 item selected", "2 items selected", "3 items selected", "11 items selected", "500 items selected", "1234 items selected"], "en:listAllMatchingSelected": ["All 0 matching records selected", "All 1 matching records selected", "All 2 matching records selected", "All 3 matching records selected", "All 11 matching records selected", "All 500 matching records selected", "All 1,234 matching records selected"], "en:listPrintTooMany": ["You can only print up to 0 documents at a time", "You can only print up to 1 document at a time", "You can only print up to 2 documents at a time", "You can only print up to 3 documents at a time", "You can only print up to 11 documents at a time", "You can only print up to 500 documents at a time", "You can only print up to 1234 documents at a time"], "en:kanbanCardCount": ["0 cards", "1 card", "2 cards", "3 cards", "11 cards", "500 cards", "1234 cards"], "ar:listItemsSelected": ["0 عنصر محدد", "عنصر واحد محدد", "عنصران محددان", "3 عناصر محددة", "11 عنصرًا محددًا", "500 عنصر محدد", "1234 عنصرًا محددًا"], "ar:listAllMatchingSelected": ["تم تحديد كل السجلات المطابقة (0)", "تم تحديد كل السجلات المطابقة (1)", "تم تحديد كل السجلات المطابقة (2)", "تم تحديد كل السجلات المطابقة (3)", "تم تحديد كل السجلات المطابقة (11)", "تم تحديد كل السجلات المطابقة (500)", "تم تحديد كل السجلات المطابقة (1,234)"], "ar:listPrintTooMany": ["يمكنك طباعة 0 مستند على الأكثر في المرة الواحدة", "يمكنك طباعة مستند واحد على الأكثر في المرة الواحدة", "يمكنك طباعة مستندين على الأكثر في المرة الواحدة", "يمكنك طباعة 3 مستندات على الأكثر في المرة الواحدة", "يمكنك طباعة 11 مستندًا على الأكثر في المرة الواحدة", "يمكنك طباعة 500 مستند على الأكثر في المرة الواحدة", "يمكنك طباعة 1234 مستندًا على الأكثر في المرة الواحدة"], "ar:kanbanCardCount": ["0 بطاقات", "بطاقة واحدة", "بطاقتان", "3 بطاقات", "11 بطاقة", "500 بطاقة", "1234 بطاقة"]};
  const NS = [0, 1, 2, 3, 11, 500, 1234];
  it("tn(key, n[, shown]) gives exactly the old text in English and Arabic", async () => {
    const { useLocale } = await import("../src/theme/ThemeProvider");
    for (const lang of ["en", "ar"] as const) {
      let got: Record<string, string[]> = {};
      const Probe = () => {
        const { tn } = useLocale();
        got = Object.fromEntries(["listItemsSelected", "listAllMatchingSelected", "listPrintTooMany", "kanbanCardCount"].map((k) =>
          [`${lang}:${k}`, NS.map((n) => tn(k as never, n, k === "listAllMatchingSelected" ? n.toLocaleString("en-US") : undefined))]));
        return null;
      };
      render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}><Probe /></ThemeProvider>);
      for (const [k, v] of Object.entries(got)) expect(v, k).toEqual(PINNED[k]);
      cleanup();
    }
  });
  it("the selection header shows the same counted text (Arabic dual; all matching with the formatted total)", async () => {
    const { SelectionHeaderContent } = await import("../src/list/parts/ListTable");
    render(<ThemeProvider defaultTheme="light" defaultLanguage="ar" storageKeys={null}><SelectionHeaderContent count={2} onClear={() => {}} allShownSelected={false} /></ThemeProvider>);
    expect(screen.getByText("عنصران محددان")).toBeTruthy();
    cleanup();
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><SelectionHeaderContent count={20} onClear={() => {}} allShownSelected matching={{ active: true, total: 1234, label: "1,234", onSelect: () => {} } as never} /></ThemeProvider>);
    expect(screen.getByText("All 1,234 matching records selected")).toBeTruthy();
  });
});
