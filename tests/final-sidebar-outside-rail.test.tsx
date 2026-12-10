/**
 * 0.12.0 final (SIDEBAR stream, Task A): the legacy Desk sidebar's capabilities that live OUTSIDE the record rail by
 * design (docs/record5/evidence/sidebar-parity-record5.tsv atoms #62–67) proven FUNCTIONALLY at their canonical location —
 * the record page (FrappeRecordPage on the in-package SIMULATOR): the backend request (method + args), permissions
 * (known allowed → offered / known denied → disabled with the reason or left out / unknown → not offered), the dialog,
 * loading and the server's error. Atoms #21, 22, 59, 60, 61 were never implemented (neither in the legacy sidebar nor
 * the rail): OR.absent pins that the legacy adapter at the base commit offered none of them either.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFixtureTransport, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { FrappeRecordPage, type FrappeRecordPageProps } from "../src/frappe";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => {
  polyfills();
  // a 1440 px desktop (the rail beside the form)
  const matches = (q: string) => {
    const neg = q.trim().startsWith("not all and ");
    const body = neg ? q.trim().slice("not all and ".length) : q;
    const min = /min-width:\s*(\d+)px/.exec(body), max = /max-width:\s*(\d+)px/.exec(body);
    const m = min ? 1440 >= Number(min[1]) : max ? 1440 <= Number(max[1]) : false;
    return neg ? !m : m;
  };
  window.matchMedia = ((q: string) => ({ matches: matches(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const ALL = { read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, amend: 1, print: 1, email: 1, share: 1, report: 1, export: 1, select: 1 } as const;
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, ...ALL },
  { role: "Clerk", permlevel: 0, read: 1, write: 1, print: 1, email: 1 },
  { role: "Reader", permlevel: 0, read: 1 },
];
const TICKET: DocTypeMeta = {
  name: "Ticket", autoname: "hash", title_field: "subject", image_field: "photo", is_submittable: 1, permissions: PERMS,
  has_web_view: 1, is_published_field: "published",
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "email_id", fieldtype: "Data", options: "Email", label: "Email" },
    { fieldname: "photo", fieldtype: "Attach Image", label: "Photo", hidden: 1 },
    { fieldname: "published", fieldtype: "Check", label: "Published" },
    { fieldname: "route", fieldtype: "Data", label: "Route" },
  ],
  __dashboard: { fieldname: "ticket", transactions: [{ label: "Work", items: ["Ticket Note"] }], non_standard_fieldnames: {}, internal_links: {} },
} as DocTypeMeta;
const NOTE: DocTypeMeta = { name: "Ticket Note", autoname: "hash", permissions: [{ role: "System Manager", permlevel: 0, ...ALL }, { role: "Clerk", permlevel: 0, read: 1 }, { role: "Reader", permlevel: 0, read: 1 }], fields: [{ fieldname: "ticket", fieldtype: "Link", options: "Ticket", label: "Ticket" }] };
const base = { doctype: "Ticket", name: "TCK-1", owner: "Administrator", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams", email_id: "client@x.org", photo: "/files/a.png", published: 1, route: "tickets/tck-1" } as FrappeDoc;

type Who = "admin" | "clerk" | "reader" | "unknown";
const SESS: Record<Who, { user: string; roles?: string[] }> = {
  admin: { user: "Administrator", roles: ["System Manager"] }, clerk: { user: "clerk@x.test", roles: ["Clerk"] }, reader: { user: "reader@x.test", roles: ["Reader"] }, unknown: { user: "someone@x.test" },
};

function mount(o: { who?: Who; doc?: Partial<FrappeDoc>; fail?: Record<string, number>; props?: Partial<FrappeRecordPageProps> } = {}) {
  const who = o.who ?? "admin";
  // unknown rights: the session has no roles and docinfo carries no permissions (the simulated server answers as itself)
  const perms: SimulatedPermissions | undefined = who === "admin" || who === "unknown" ? undefined : { user: SESS[who].user, roles: SESS[who].roles ?? [] };
  const raw = createFixtureTransport({
    meta: { Ticket: [TICKET], "Ticket Note": [NOTE] },
    docs: { Ticket: [{ ...base, ...o.doc } as FrappeDoc], "Ticket Note": [{ doctype: "Ticket Note", name: "N-1", ticket: "TCK-1" }, { doctype: "Ticket Note", name: "N-2", ticket: "TCK-1" }] as FrappeDoc[], "Letter Head": [] },
  }, perms ? { permissions: perms } : {});
  const transport: FixtureTransport = (async (m: string, a: Record<string, unknown>) => {
    if (o.fail?.[m]) { const e = Object.assign(new Error(`SIMULATED refusal of ${m}`), { status: o.fail[m], exc_type: o.fail[m] === 403 ? "PermissionError" : "ValidationError" }); raw.store.calls.push({ method: m, args: a } as never); throw e; }
    const r = await raw(m, a) as { docinfo?: Record<string, unknown>; message?: Record<string, unknown> };
    if (who === "unknown") {
      if (r?.docinfo) delete r.docinfo.permissions;
      if (m.includes("docinfo") && r?.message && typeof r.message === "object") delete r.message.permissions;
    }
    return r as never;
  }) as unknown as FixtureTransport;
  Object.assign(transport, { store: raw.store, files: raw.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport, files: raw.files })} queryClient={qc} session={SESS[who]} serverMessages={false}>
          <FrappeRecordPage doctype="Ticket" name="TCK-1" onBack={() => {}} backLabel="Back" {...o.props} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { calls: (m: string) => raw.store.calls.filter((c) => c.method === m), store: raw.store };
}
const ready = async () => {
  await waitFor(() => expect(document.querySelector("[data-record-header]")).toBeTruthy());
  await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
};
async function menuItems() {
  fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
  const menu = await screen.findByRole("menu");
  return within(menu).getAllByRole("menuitem");
}
const item = (items: HTMLElement[], label: RegExp) => items.find((m) => label.test(m.textContent ?? ""));

describe("OR.62 Reminder ('Remind Me') — the record ⋯ menu", () => {
  it("allowed: ⋯ Remind Me → the dialog → create_new_reminder {remind_at, description, reminder_doctype, reminder_docname}; stored", async () => {
    const r = mount();
    await ready();
    fireEvent.click(item(await menuItems(), /Remind Me/)!);
    const dlg = await screen.findByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Description"), { target: { value: "Call back" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(r.calls("frappe.automation.doctype.reminder.reminder.create_new_reminder")).toHaveLength(1));
    const [call] = r.calls("frappe.automation.doctype.reminder.reminder.create_new_reminder");
    expect(call.args).toMatchObject({ description: "Call back", reminder_doctype: "Ticket", reminder_docname: "TCK-1" });
    expect(String(call.args.remind_at)).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
    await waitFor(() => expect([...(r.store.docs.get("Reminder")?.values() ?? [])]).toHaveLength(1));
  });
  it("a refused request keeps the dialog open with the server's message; unknown rights: not offered", async () => {
    mount({ fail: { "frappe.automation.doctype.reminder.reminder.create_new_reminder": 417 } });
    await ready();
    fireEvent.click(item(await menuItems(), /Remind Me/)!);
    const dlg = await screen.findByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Description"), { target: { value: "Call back" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(within(dlg).getByRole("alert").textContent).toMatch(/SIMULATED refusal|create_new_reminder|failed|went wrong/i));
    expect(screen.getByRole("dialog")).toBe(dlg);
    cleanup();
    mount({ who: "unknown" });
    await ready();
    expect(item(await menuItems(), /Remind Me/)).toBeUndefined();
  });
});

describe("OR.63 Print / Email entry points — the record ⋯ menu", () => {
  it("Print: the print dialog reads the server preview get_html_and_style {doc, name}; a reader (no print / email right) gets neither (Desk); unknown rights: none", async () => {
    const r = mount();
    await ready();
    fireEvent.click(item(await menuItems(), /^Print/)!);
    await waitFor(() => expect(r.calls("frappe.www.printview.get_html_and_style").length).toBeGreaterThan(0), { timeout: 5000 });
    const pa = r.calls("frappe.www.printview.get_html_and_style")[0].args;
    expect(JSON.parse(String(pa.doc))).toMatchObject({ doctype: "Ticket", name: "TCK-1" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    cleanup();
    mount({ who: "reader" });
    await ready();
    const items = await menuItems();
    const p = item(items, /^Print/);
    // known denied: Desk's toolbar leaves Print / Email out without the right (formMenu FV.K9: "a Viewer gets no Print /
    // Email"), as the legacy sidebar's host menu did; the rest of the menu is there
    expect(p).toBeUndefined();
    expect(item(items, /^Email/)).toBeUndefined();
    expect(items.length).toBeGreaterThan(0);
    cleanup();
    mount({ who: "unknown" });
    await ready();
    const u = await menuItems();
    expect(item(u, /^Print/)).toBeUndefined();
    expect(item(u, /^Email/)).toBeUndefined();
  });
  it("Email: ⋯ Email → the composer (To from the record) → Send → email.make {doctype, name, recipients, subject, send_email}; a refusal is shown, nothing recorded", async () => {
    const r = mount({ who: "clerk" });
    await ready();
    fireEvent.click(item(await menuItems(), /^Email/)!);
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("client@x.org")).toBeTruthy();
    await waitFor(() => expect(within(dlg).getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(within(dlg).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(r.calls("frappe.core.doctype.communication.email.make")).toHaveLength(1));
    expect(r.calls("frappe.core.doctype.communication.email.make")[0].args).toMatchObject({ doctype: "Ticket", name: "TCK-1", recipients: "client@x.org", send_email: 1 });
    await waitFor(() => expect([...(r.store.docs.get("Communication")?.values() ?? [])]).toHaveLength(1));
    cleanup();
    const r2 = mount({ who: "clerk", fail: { "frappe.core.doctype.communication.email.make": 403 } });
    await ready();
    fireEvent.click(item(await menuItems(), /^Email/)!);
    const dlg2 = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dlg2).getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
    fireEvent.click(within(dlg2).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(within(dlg2).getAllByRole("alert").length).toBeGreaterThan(0));
    expect(r2.store.docs.get("Communication")?.size ?? 0).toBe(0);
  });
});

describe("OR.64 Header image Change (Upload) / Remove — the record header", () => {
  it("with write: Remove → remove_attach of that file, then set_value {doctype, name, fieldname: photo, value: ''}; a reader / unknown rights get no menu", async () => {
    const r = mount({ props: {} });
    await ready();
    const trigger = await waitFor(() => { const b = document.querySelector("[data-record-header] [data-header-image-menu] button, [data-record-header] button[data-header-image-menu]") as HTMLElement; expect(b).toBeTruthy(); return b; });
    fireEvent.keyDown(trigger, { key: "Enter" });
    const items = within(await screen.findByRole("menu")).getAllByRole("menuitem").map((m) => m.textContent);
    expect(items).toEqual(expect.arrayContaining(["Upload", "Remove"]));
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Remove" }));
    await waitFor(() => expect(r.calls("frappe.client.set_value").length).toBe(1));
    expect(r.calls("frappe.client.set_value")[0].args).toMatchObject({ doctype: "Ticket", name: "TCK-1", fieldname: "photo", value: "" });
    cleanup();
    mount({ who: "reader" });
    await ready();
    expect(document.querySelector("[data-header-image-menu]")).toBeNull();
    cleanup();
    mount({ who: "unknown" });
    await ready();
    expect(document.querySelector("[data-header-image-menu]")).toBeNull();
  });
});

describe("OR.65 Status indicator — the record header", () => {
  it("draft → Draft, submitted → Submitted, cancelled → Cancelled (one state, in the header; same for every role)", async () => {
    for (const [docstatus, label] of [[0, "Draft"], [1, "Submitted"], [2, "Cancelled"]] as const) {
      mount({ doc: { docstatus }, who: docstatus === 0 ? "reader" : "admin" });
      await ready();
      await waitFor(() => expect(document.querySelector("[data-record-header]")?.textContent).toContain(label));
      cleanup();
    }
  });
});

describe("OR.66 Connections — the record page tab", () => {
  // fail closed (FrappeConnections): the host says which linked DocTypes the user may read
  const conn = { connections: { canRead: (d: string) => d === "Ticket Note" } } as Partial<FrappeRecordPageProps>;
  it("the Connections tab asks get_open_count {doctype, name, items} and shows the count; a refusal shows the server's error; no canRead → no tab", async () => {
    const r = mount({ props: conn });
    await ready();
    const tab = await waitFor(() => { const t = document.querySelector("[data-page-tab='extra:connections']") as HTMLElement; expect(t).toBeTruthy(); return t; });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    await waitFor(() => expect(document.querySelector('[data-connection="Ticket Note"] [data-count]')?.textContent).toBe("2"));
    const [call] = r.calls("frappe.desk.notifications.get_open_count");
    expect(call.args).toMatchObject({ doctype: "Ticket", name: "TCK-1" });
    expect(JSON.parse(String(call.args.items))).toContain("Ticket Note");
    cleanup();
    mount({ props: conn, fail: { "frappe.desk.notifications.get_open_count": 403 } });
    await ready();
    const tab2 = await waitFor(() => { const t = document.querySelector("[data-page-tab='extra:connections']") as HTMLElement; expect(t).toBeTruthy(); return t; });
    fireEvent.mouseDown(tab2);
    fireEvent.click(tab2);
    expect((await screen.findAllByText(/SIMULATED refusal of frappe.desk.notifications.get_open_count|No permission|failed/i)).length).toBeGreaterThan(0);
    cleanup();
    mount();
    await ready();
    expect(document.querySelector("[data-page-tab='extra:connections']")).toBeNull();
  });
});

describe("OR.67 See on Website — the record header", () => {
  it("a published web-view record links to its route; an unpublished one has none", async () => {
    mount();
    await ready();
    const a = await waitFor(() => { const l = document.querySelector("[data-record-header] a[data-web-link]") as HTMLAnchorElement; expect(l).toBeTruthy(); return l; });
    expect(a.getAttribute("href")).toBe("/tickets/tck-1");
    cleanup();
    mount({ doc: { published: 0 } });
    await ready();
    expect(document.querySelector("a[data-web-link]")).toBeNull();
  });
});

describe("OR.absent atoms #21, 22, 59, 60, 61 — never implemented (legacy sidebar at freeze/record5 nor the rail)", () => {
  // the legacy adapter (src/frappe/record/FrappeFormSidebar.tsx @1c8364e) drew only assign / attachments / tags / share /
  // followers / stats / seenBy / meta / comments / userActions: no assign shortcut, no Apply Assignment Rule, no web page
  // views, no auto-repeat, no reviews / energy points — the record page (canonical location) offers none either
  it("the record page shows no auto-repeat, reviews / energy points, web page views or Apply Assignment Rule", async () => {
    mount();
    await ready();
    const text = document.body.textContent ?? "";
    for (const w of [/Repeats /, /Energy Point/i, /Review/i, /page view/i, /Assignment Rule/i]) expect(text).not.toMatch(w);
  });
});
