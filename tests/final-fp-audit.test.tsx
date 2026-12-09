/**
 * 0.12.0 final consolidation — feature-preservation stream (FP), follow-up audit. The carried-over rows whose cited test
 * did not assert the row's own behaviour get an outcome test here, through the public entries (`../src`, `../src/frappe`)
 * and, where a server is involved, the SIMULATOR (`createFixtureTransport`) or the list's stub transport:
 *   LV-097 ViewToolbar · FV-170 FieldShell · GL-010 nav links (new tab) · GL-099 relative time / time groups ·
 *   CL-r3-20 phone top-bar slot + HeaderIconButton · DEV-15 RecordMenuItem.denied · DEV-17 FrappeRecordMenu
 *   permissions.known · DEV-04 the selection bar's Export disabled with the reason · CL-r3-10 Tasks (a ToDo with no
 *   allocated user) · FV-079 sections (label, description) · FV-164 translated labels / options / descriptions ·
 *   GL-113 the integration contract types (compile-time, `npm run typecheck` covers tests/) · CL-r3-08 RecordPage claims
 *   ShellOwnBackContext while it has a Back · GL-047 WorkspaceBackdrop draws the background's layers (the CSS side, CL-r3-18, is in final-fp-audit-visual.test.tsx).
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, expectTypeOf, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  HeaderIconButton, Navbar, NotificationPanel, RecordMenu, RecordPage, ShellOwnBackContext, Sidebar, ThemeProvider, ViewToolbar, relativeTime, timeGroup,
  useListState, useShellOwnBackHost, WorkspaceBackdrop, colorBackground, imageLayerStyle, BACKGROUND_PRESETS, presetBackground,
  DEFAULT_WORKSPACE_BACKGROUND, type ColumnDef,
} from "../src";
import { FieldShell } from "../src/fields";
import {
  FrappeFormView, FrappeListView, FrappeProvider, FrappeRecordMenu, FrappeRecordTasks, createFrappeClient,
  type Check, type DocPerm, type DocTypeMeta, type FrappeDoc, type FrappeDocField, type FrappeTransport, type MetaBundle, type PermType,
} from "../src/frappe";
import { createFixtureTransport, type FixtureTransport } from "../src/frappe/testing";
import { TODO_META, createMockFrappe } from "../playground/src/demo/mock-frappe";
import { polyfills } from "./helpers/form-harness";

let phone = false;
beforeAll(() => {
  polyfills();
  window.matchMedia = ((q: string) => ({ matches: /min-width:\s*(768|1024)px/.test(q) ? (q.startsWith("not") ? phone : !phone) : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); phone = false; window.localStorage.clear(); });

const wrap = (node: React.ReactNode, lang: "en" | "ar" = "en") =>
  render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{node}</ThemeProvider>);
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => !tr.hasAttribute("aria-hidden") && tr.querySelectorAll("td").length > 1);

// ---------------------------------------------------------------------------------------------------------------------
type Fruit = { id: string; name: string; qty: number };
const FRUIT: Fruit[] = [{ id: "1", name: "Apple", qty: 3 }, { id: "2", name: "Banana", qty: 9 }, { id: "3", name: "Cherry", qty: 1 }];
const FRUIT_COLS: ColumnDef<Fruit>[] = [
  { key: "name", label: "Name", field: "name", type: "text", sortable: true } as ColumnDef<Fruit>,
  { key: "qty", label: "Qty", field: "qty", type: "number", sortable: true } as ColumnDef<Fruit>,
];
function ToolbarView({ controls }: { controls?: React.ComponentProps<typeof ViewToolbar>["controls"] }) {
  const s = useListState<Fruit>({ rows: FRUIT, columns: FRUIT_COLS, rowKey: (r) => r.id, storage: null });
  return (
    <>
      <ViewToolbar state={s} controls={controls} leading={<span>Cards</span>} actions={<button type="button">Add</button>} />
      <ul data-cards="">{s.rows.map((r) => <li key={r.id}>{r.name}</li>)}</ul>
    </>
  );
}
const cards = () => [...document.querySelectorAll("[data-cards] li")].map((l) => l.textContent);

describe("FP.LV-097 ViewToolbar: search, quick filters, filter and sort on the list's own state, for non-table views", () => {
  it("FP.LV-097 typing in the search narrows the view's rows (same headless state); filter and sort controls are there; controls={{ search, filter, sort: false }} leaves them out", async () => {
    const { unmount } = wrap(<ToolbarView />);
    expect(cards()).toEqual(["Apple", "Banana", "Cherry"]);
    expect(screen.getByText("Cards")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /Search/ }), { target: { value: "ban" } });
    await waitFor(() => expect(cards()).toEqual(["Banana"]));
    expect(screen.getByRole("button", { name: /Filter/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Sort/ })).toBeTruthy();
    unmount();
    wrap(<ToolbarView controls={{ search: false, filter: false, sort: false, quickFilters: false }} />);
    expect(screen.queryByRole("textbox", { name: /Search/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Filter/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Sort/ })).toBeNull();
    expect(cards()).toEqual(["Apple", "Banana", "Cherry"]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.FV-170 FieldShell: label / required / description / error around one control", () => {
  it("FP.FV-170 the label names the control, required adds the mark and bold; the description is shown until an error replaces it (role=alert, describedby id)", () => {
    const { rerender } = wrap(<FieldShell label="Email" htmlFor="em" required description="Work address" describedById="em-d"><input id="em" aria-describedby="em-d" /></FieldShell>);
    const input = screen.getByRole("textbox", { name: /Email/ });
    expect(input.id).toBe("em");
    const label = document.querySelector("label[for='em']")!;
    expect(label.className).toContain("font-semibold");
    expect(label.querySelector("[aria-hidden]")!.textContent).toBe("*");
    expect(document.getElementById("em-d")!.textContent).toBe("Work address");
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <FieldShell label="Email" htmlFor="em" required description="Work address" error="Not a valid e-mail" describedById="em-d"><input id="em" aria-invalid aria-describedby="em-d" /></FieldShell>
    </ThemeProvider>);
    expect(screen.getByRole("alert").textContent).toContain("Not a valid e-mail");
    expect(screen.getByRole("alert").id).toBe("em-d");
    expect(screen.queryByText("Work address")).toBeNull();
    rerender(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <FieldShell label="Notes" htmlFor="n"><input id="n" /></FieldShell>
    </ThemeProvider>);
    expect(document.querySelector("label[for='n']")!.className).not.toContain("font-semibold");
    expect(document.querySelector("label[for='n'] [aria-hidden]")).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.GL-010 navigation items are links: a plain click goes through the app, a modified click is the browser's (new tab)", () => {
  it("FP.GL-010 Sidebar: the item is <a href>; plain click → onNavigate, default prevented; Ctrl / ⌘ / Shift / middle click → no app navigation, default not prevented", () => {
    const nav = vi.fn();
    wrap(<Sidebar brand={{ name: "Acme" }} items={[{ id: "deals", href: "/deals", label: "Deals" }]} currentPath="/home" onNavigate={nav} collapsed={false} onCollapsedChange={() => {}} />);
    const link = screen.getByRole("link", { name: "Deals" });
    expect(link.getAttribute("href")).toBe("/deals");
    const plain = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(nav).toHaveBeenCalledTimes(1);
    expect(nav.mock.calls[0][0]).toBe("/deals");
    // what the app left to the browser is read at the window, then stopped there (jsdom cannot open a tab)
    let leftToBrowser: boolean | null = null;
    const atWindow = (e: Event) => { leftToBrowser = !e.defaultPrevented; e.preventDefault(); };
    window.addEventListener("click", atWindow);
    try {
      for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }] as MouseEventInit[]) {
        leftToBrowser = null;
        link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
        expect(leftToBrowser, JSON.stringify(init)).toBe(true);
      }
    } finally { window.removeEventListener("click", atWindow); }
    expect(nav).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.GL-099 relative time and time groups", () => {
  it("FP.GL-099 relativeTime: m / h / d ago in English, قبل … in Arabic; timeGroup: today / yesterday / earlier by the local midnight", () => {
    const now = new Date(2026, 11, 9, 15, 0, 0).getTime();
    expect(relativeTime(now - 30_000, false, now)).toBe("1m ago");
    expect(relativeTime(now - 12 * 60_000, false, now)).toBe("12m ago");
    expect(relativeTime(now - 3 * 3_600_000, false, now)).toBe("3h ago");
    expect(relativeTime(now - 2 * 86_400_000, false, now)).toBe("2d ago");
    expect(relativeTime(now - 12 * 60_000, true, now)).toBe("قبل 12 د");
    expect(relativeTime(now - 3 * 3_600_000, true, now)).toBe("قبل 3 س");
    expect(timeGroup(new Date(2026, 11, 9, 0, 5).getTime(), now)).toBe("today");
    expect(timeGroup(new Date(2026, 11, 8, 23, 55).getTime(), now)).toBe("yesterday");
    expect(timeGroup(new Date(2026, 11, 7, 23, 55).getTime(), now)).toBe("earlier");
  });
  it("FP.GL-099 NotificationPanel groups its rows under Today / Yesterday / Earlier (newest first) and shows each row's relative time", () => {
    const now = Date.now();
    const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
    const items = [
      { id: "old", body: "Old one", at: midnight.getTime() - 3 * 86_400_000, read: true },
      { id: "y", body: "Yesterday's", at: midnight.getTime() - 3_600_000, read: false },
      { id: "t", body: "Fresh", at: now - 5 * 60_000, read: false },
    ];
    wrap(<NotificationPanel items={items} />);
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    const text = document.body.textContent!;
    const pos = (s: string) => text.indexOf(s);
    for (const s of ["Today", "Fresh", "Yesterday", "Yesterday's", "Earlier", "Old one"]) expect(pos(s), s).toBeGreaterThan(-1);
    expect(pos("Today")).toBeLessThan(pos("Fresh"));
    expect(pos("Fresh")).toBeLessThan(pos("Yesterday's"));
    expect(pos("Yesterday's")).toBeLessThan(pos("Earlier"));
    expect(pos("Earlier")).toBeLessThan(pos("Old one"));
    expect(text).toMatch(/5m ago/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.CL-r3-20 the phone top bar's slot for the app's own controls; HeaderIconButton", () => {
  it("FP.CL-r3-20 phone: Navbar `actions` sit in [data-sf-header-slot]; HeaderIconButton is a ghost 32 px icon button (sf-icon-button: the 44 px touch area) named by its label; desktop has no slot wrapper", () => {
    phone = true;
    const onScan = vi.fn();
    const { unmount } = wrap(<Navbar title="Tickets" actions={<HeaderIconButton label="Scan" onClick={onScan}><Search /></HeaderIconButton>} />);
    const slot = document.querySelector("[data-sf-header-slot]")!;
    expect(slot).toBeTruthy();
    const b = within(slot as HTMLElement).getByRole("button", { name: "Scan" });
    expect(b.getAttribute("title")).toBe("Scan");
    expect(b.getAttribute("type")).toBe("button");
    expect(b.hasAttribute("data-sf-header-icon")).toBe(true);
    expect(b.className).toContain("size-8");
    expect(b.className).toContain("sf-icon-button");
    fireEvent.click(b);
    expect(onScan).toHaveBeenCalledTimes(1);
    unmount();
    phone = false;
    wrap(<Navbar title="Tickets" actions={<HeaderIconButton label="Scan"><Search /></HeaderIconButton>} />);
    expect(screen.getByRole("button", { name: "Scan" })).toBeTruthy();
    expect(document.querySelector("[data-sf-header-slot]")).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
async function openMenu(name: string | RegExp = "Menu") {
  fireEvent.keyDown(await screen.findByRole("button", { name }), { key: "Enter" });
  return screen.findByRole("menu");
}

describe("FP.DEV-15 RecordMenuItem.denied: a lock and the reason read out", () => {
  it("FP.DEV-15 denied + disabled: aria-disabled, data-denied = the reason, a lock icon and the reason as screen-reader text; choosing it runs nothing; disabled without denied: no lock", async () => {
    const run = vi.fn();
    wrap(<RecordMenu items={[
      { id: "delete", label: "Delete", disabled: true, denied: true, disabledReason: "You don't have permission to delete this record", onSelect: run },
      { id: "undo", label: "Undo", disabled: true, disabledReason: "Nothing to undo", onSelect: run },
      { id: "print", label: "Print", onSelect: run },
    ]} />);
    const menu = await openMenu();
    const del = within(menu).getByRole("menuitem", { name: /Delete/ });
    expect(del.getAttribute("aria-disabled")).toBe("true");
    expect(del.getAttribute("data-denied")).toBe("You don't have permission to delete this record");
    expect(del.querySelector("svg.lucide-lock")).toBeTruthy();
    expect(del.querySelector(".sr-only")!.textContent).toBe("You don't have permission to delete this record");
    fireEvent.click(del);
    expect(run).not.toHaveBeenCalled();
    const undo = within(menu).getByRole("menuitem", { name: /Undo/ });
    expect(undo.getAttribute("aria-disabled")).toBe("true");
    expect(undo.hasAttribute("data-denied")).toBe(false);
    expect(undo.querySelector("svg.lucide-lock")).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
const ALL = { read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, amend: 1, select: 1, report: 1, export: 1, import: 1, print: 1, email: 1, share: 1 } as const;
const DEAL: DocTypeMeta = {
  name: "Deal", autoname: "hash", title_field: "title", allow_rename: 1,
  permissions: [{ role: "System Manager", permlevel: 0, ...ALL } as DocPerm],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
} as DocTypeMeta;
const DEAL_DOC = { doctype: "Deal", name: "D-1", title: "Big order", docstatus: 0, owner: "Administrator", modified: "2026-11-02 09:00:00.000000", creation: "2026-11-02 09:00:00.000000" } as FrappeDoc;
function mountSim(t: FixtureTransport, ui: React.ReactElement, opts: { lang?: "en" | "ar"; translations?: Record<string, string>; session?: { user: string; roles?: string[] } } = {}) {
  const client = createFrappeClient({ transport: t, files: t.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage={opts.lang ?? "en"} storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} queryClient={qc} session={opts.session ?? { user: "Administrator", roles: ["System Manager"] }} serverMessages={false} translations={opts.translations}>{ui}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("FP.DEV-17 FrappeRecordMenu `permissions.known`", () => {
  const readOnly = (p: PermType) => p === "read";
  it("FP.DEV-17 known: true → the entries the user may not use (Duplicate / Rename / Delete) stay, disabled with the missing right; known omitted → they are left out", async () => {
    const t = createFixtureTransport({ meta: { Deal: [DEAL] }, docs: { Deal: [DEAL_DOC] } });
    const b: MetaBundle = { doctype: "Deal", meta: DEAL, children: {} };
    const { unmount } = mountSim(t, <FrappeRecordMenu bundle={b} doc={DEAL_DOC} onDuplicate={() => {}} permissions={{ can: readOnly, known: true }} />);
    let menu = await openMenu();
    const denied = within(menu).getAllByRole("menuitem").filter((m) => m.hasAttribute("data-denied")).map((m) => m.querySelector("span")!.textContent);
    expect(denied).toEqual(expect.arrayContaining(["Duplicate", "Rename", "Delete"]));
    for (const m of within(menu).getAllByRole("menuitem").filter((x) => x.hasAttribute("data-denied"))) {
      expect(m.getAttribute("aria-disabled")).toBe("true");
      expect(m.getAttribute("data-denied")).not.toBe("");
    }
    unmount();
    mountSim(t, <FrappeRecordMenu bundle={b} doc={DEAL_DOC} onDuplicate={() => {}} permissions={{ can: readOnly }} />);
    menu = await openMenu();
    const shown = within(menu).getAllByRole("menuitem").map((m) => m.querySelector("span")!.textContent);
    for (const l of ["Duplicate", "Rename", "Delete"]) expect(shown).not.toContain(l);
    expect(within(menu).getAllByRole("menuitem").filter((m) => m.hasAttribute("data-denied"))).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.DEV-04 selectionMode=\"bar\": the selection bar's Export, refused and known, is disabled with the reason", () => {
  const PERMS = [
    { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, import: 1, export: 1 },
    { role: "Guest", permlevel: 0, read: 1 },
  ];
  function mountList(roles: string[]) {
    const mock = createMockFrappe();
    const meta = { ...TODO_META, allow_import: 1, permissions: PERMS };
    const transport: FrappeTransport = async (m, a) => (m === "frappe.desk.form.load.getdoctype" ? { docs: [meta], user_settings: "{}" } : mock.transport(m, a)) as never;
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: "u@x.com", roles }}><FrappeListView doctype="ToDo" storage={null} selectionMode="bar" selectable /></FrappeProvider></QueryClientProvider>
      </ThemeProvider>,
    );
  }
  it("FP.DEV-04 a reader (no export right) selects a row: the bar shows Export disabled with \"You don't have permission to export ToDo\"; a System Manager's bar Export is enabled", async () => {
    const { unmount } = mountList(["Guest"]);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    const bar = await screen.findByRole("region", { name: /selected/ });
    const exp = within(bar).getByRole("button", { name: /Export/ });
    expect(exp.hasAttribute("disabled") || exp.getAttribute("aria-disabled") === "true").toBe(true);
    const reason = exp.closest("[data-denied]") ?? exp;
    expect(reason.getAttribute("title") ?? reason.getAttribute("data-denied")).toBe("You don't have permission to export ToDo");
    fireEvent.click(exp);
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    mountList(["System Manager"]);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    const bar2 = await screen.findByRole("region", { name: /selected/ });
    const exp2 = within(bar2).getByRole("button", { name: /Export/ });
    expect(exp2.hasAttribute("disabled")).toBe(false);
    expect(exp2.closest("[data-denied]")).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.CL-r3-10 FrappeRecordTasks: the record's ToDos; Add makes a task (no allocated user), not an assignment", () => {
  const SC: DocTypeMeta = { name: "Support Case", autoname: "hash", permissions: [{ role: "System Manager", permlevel: 0, ...ALL } as DocPerm], fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] } as DocTypeMeta;
  const backend = () => createFixtureTransport({
    meta: { "Support Case": [SC] },
    docs: {
      "Support Case": [{ doctype: "Support Case", name: "SC-1", subject: "Printer" }] as FrappeDoc[],
      ToDo: [
        { doctype: "ToDo", name: "TD-1", status: "Open", reference_type: "Support Case", reference_name: "SC-1", description: "Call back", allocated_to: "omar@x.test" },
        { doctype: "ToDo", name: "TD-9", status: "Open", reference_type: "Support Case", reference_name: "SC-2", description: "Other record" },
      ] as FrappeDoc[],
    },
  });
  it("FP.CL-r3-10 lists only this record's ToDos; Add inserts a ToDo with reference_type / reference_name and NO allocated_to; without canWrite no Add (fail closed)", async () => {
    const t = backend();
    const { unmount } = mountSim(t, <FrappeRecordTasks doctype="Support Case" name="SC-1" canWrite />);
    await waitFor(() => expect(document.querySelectorAll("[data-task]")).toHaveLength(1));
    expect(document.body.textContent).toContain("Call back");
    expect(document.body.textContent).not.toContain("Other record");
    const box = document.querySelector<HTMLElement>("[data-record-tasks]")!;
    fireEvent.change(within(box).getByRole("textbox", { name: /task/i }), { target: { value: "Order toner" } });
    fireEvent.submit(box.querySelector("[data-task-add]")!);
    await waitFor(() => expect(t.store.calls.filter((c) => c.method === "frappe.client.insert")).toHaveLength(1));
    const ins = t.store.calls.find((c) => c.method === "frappe.client.insert")!;
    const doc = (typeof ins.args.doc === "string" ? JSON.parse(ins.args.doc) : ins.args.doc) as Record<string, unknown>;
    expect(doc).toMatchObject({ doctype: "ToDo", reference_type: "Support Case", reference_name: "SC-1" });
    expect(doc.allocated_to ?? null).toBeNull();
    await waitFor(() => expect(document.querySelectorAll("[data-task]")).toHaveLength(2));
    unmount();
    mountSim(backend(), <FrappeRecordTasks doctype="Support Case" name="SC-1" />);
    await waitFor(() => expect(document.querySelectorAll("[data-task]")).toHaveLength(1));
    expect(document.querySelector("[data-task-add]")).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.FV-079 / FP.FV-164 a FrappeFormView's sections and the site's translations", () => {
  const MEMO: DocTypeMeta = {
    name: "Memo", autoname: "hash",
    permissions: [{ role: "System Manager", permlevel: 0, ...ALL } as DocPerm],
    fields: [
      { fieldname: "title", fieldtype: "Data", label: "Title" },
      { fieldname: "contact_section", fieldtype: "Section Break", label: "Contact", description: "How to reach the customer" },
      { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed" },
      { fieldname: "phone_no", fieldtype: "Data", label: "Phone", description: "With the country code" },
    ] as FrappeDocField[],
  } as DocTypeMeta;
  const DOC = { doctype: "Memo", name: "M-1", title: "Hello", status: "Open", phone_no: "" } as FrappeDoc;
  const rights = { levels: [{ read: true, write: true }], can: (p: string) => p === "read" || p === "write", known: true };
  const form = (lang: "en" | "ar", translations?: Record<string, string>) =>
    mountSim(createFixtureTransport({ meta: { Memo: [MEMO] }, docs: { Memo: [DOC] } }),
      <FrappeFormView bundle={{ doctype: "Memo", meta: MEMO, children: {} }} doc={DOC} onSave={async (d) => d} guardUnload={false} permissions={rights as never} />,
      { lang, translations });
  it("FP.FV-079 a Section Break draws its label and its description; the fields after it sit in that section", () => {
    form("en");
    const heading = screen.getByText("Contact");
    const section = heading.closest("section, [data-section], fieldset") as HTMLElement ?? heading.parentElement!.parentElement!;
    expect(within(section).getByText("How to reach the customer")).toBeTruthy();
    expect(within(section).getByText("Phone")).toBeTruthy();
    expect(within(section).queryByText("Title")).toBeNull();
  });
  it("FP.FV-164 Arabic with the site's translations: section label and description, field labels, the field description and the Select's option read translated; the stored value is unchanged", () => {
    form("ar", { Contact: "التواصل", "How to reach the customer": "طريقة الوصول إلى العميل", Title: "العنوان", Status: "الحالة", Open: "مفتوح", Phone: "الهاتف", "With the country code": "مع رمز الدولة" });
    for (const s of ["التواصل", "طريقة الوصول إلى العميل", "العنوان", "الحالة", "الهاتف", "مع رمز الدولة"]) expect(screen.getAllByText(s).length, s).toBeGreaterThan(0);
    for (const s of ["Contact", "How to reach the customer", "With the country code"]) expect(screen.queryByText(s), s).toBeNull();
    expect(screen.getByRole("combobox", { name: /الحالة/ }).textContent).toContain("مفتوح");
    expect(document.querySelector('[dir="rtl"]')).toBeTruthy();
    expect(DOC.status).toBe("Open");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.GL-113 the integration contract types (compile-time: `npm run typecheck` includes tests/)", () => {
  it("FP.GL-113 Check is 0 | 1; a field, a DocType, a bundle and a document have the contract's shape; a PermType outside the set does not compile", () => {
    expectTypeOf<Check>().toEqualTypeOf<0 | 1>();
    // @ts-expect-error — a Check is 0 or 1, never 2
    const bad: Check = 2;
    void bad;
    expectTypeOf<FrappeDocField>().toHaveProperty("fieldname").toEqualTypeOf<string>();
    expectTypeOf<FrappeDocField>().toHaveProperty("fieldtype");
    expectTypeOf<DocTypeMeta>().toHaveProperty("fields");
    expectTypeOf<MetaBundle>().toHaveProperty("children");
    expectTypeOf<FrappeDoc>().toHaveProperty("doctype").toEqualTypeOf<string>();
    expectTypeOf<"read">().toMatchTypeOf<PermType>();
    // @ts-expect-error — not a Frappe right
    const nope: PermType = "fly";
    void nope;
    const b: MetaBundle = { doctype: "Deal", meta: DEAL, children: {} };
    expect(b.meta.fields[0].fieldname).toBe("title");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.CL-r3-08 one Back on phones: RecordPage claims ShellOwnBackContext while it has a Back and marks its root", () => {
  function Host({ back, show = true }: { back: boolean; show?: boolean }) {
    const [owned, api] = useShellOwnBackHost();
    return (
      <ShellOwnBackContext.Provider value={api}>
        <output data-owned={owned ? "yes" : "no"} />
        {show && <RecordPage back={back ? { label: "Cases", onClick: () => {} } : undefined} header={<section>SUP-0002</section>}><div>body</div></RecordPage>}
      </ShellOwnBackContext.Provider>
    );
  }
  const owned = () => document.querySelector("[data-owned]")!.getAttribute("data-owned");
  it("FP.CL-r3-08 with `back`: the host sees the claim and the root carries data-record-back; unmounted → released; without `back`: no claim, no marker", async () => {
    phone = true;
    const wrapIn = (n: React.ReactNode) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{n}</ThemeProvider>;
    const { rerender } = render(wrapIn(<Host back />));
    await waitFor(() => expect(owned()).toBe("yes"));
    expect(document.querySelector("[data-record-page]")!.hasAttribute("data-record-back")).toBe(true);
    rerender(wrapIn(<Host back show={false} />));
    await waitFor(() => expect(owned()).toBe("no"));
    rerender(wrapIn(<Host back={false} />));
    await new Promise((r) => setTimeout(r, 20));
    expect(owned()).toBe("no");
    expect(document.querySelector("[data-record-page]")!.hasAttribute("data-record-back")).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
describe("FP.GL-047 WorkspaceBackdrop: the workspace background as decorative layers", () => {
  it("FP.GL-047 colour mode: one aria-hidden layer painted with colorBackground for the theme (light / dark from the ThemeProvider or isDark); image mode: the image layer and its overlay", () => {
    const ocean = presetBackground(BACKGROUND_PRESETS.find((p) => p.id === "ocean")!);
    const probe = document.createElement("div");
    const painted = (css: string) => { probe.style.background = ""; probe.style.background = css; return probe.style.background; };
    const { rerender } = wrap(<WorkspaceBackdrop bg={ocean} />);
    const root = document.querySelector<HTMLElement>("[data-sf-backdrop]")!;
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.className).toContain("pointer-events-none");
    expect(root.children).toHaveLength(1);
    expect((root.firstElementChild as HTMLElement).style.background).toBe(painted(colorBackground(ocean, false)));
    rerender(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><WorkspaceBackdrop bg={ocean} isDark base="transparent" /></ThemeProvider>);
    const dark = (document.querySelector("[data-sf-backdrop]")!.firstElementChild as HTMLElement).style.background;
    expect(dark).toBe(painted(colorBackground(ocean, true, "transparent")));
    expect(dark).not.toBe(painted(colorBackground(ocean, false)));
    const photo = { ...DEFAULT_WORKSPACE_BACKGROUND, mode: "image" as const, image: "/files/bg (2).jpg" };
    rerender(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><WorkspaceBackdrop bg={photo} isDark={false} /></ThemeProvider>);
    const img = document.querySelector("[data-sf-backdrop]")!;
    expect(img.children).toHaveLength(2);
    expect(imageLayerStyle(photo, false).backgroundImage).toBe('url("/files/bg (2).jpg")');
    // jsdom's CSSOM drops url() values; the server markup carries the style as React writes it
    expect(renderToStaticMarkup(<WorkspaceBackdrop bg={photo} isDark={false} />)).toContain("background-image:url(&quot;/files/bg (2).jpg&quot;)");
  });
});
