/**
 * 0.12.0 (P1 record foundation) — FrappeRecordPage on the in-package SIMULATOR (createFixtureTransport; never a real
 * site): one frame (Back · header · one toolbar · tabs · form · rail), the lifted form toolbar (no duplicate Save / ⋯ /
 * header / requests), the Frappe rail sections (render, customise, persist; late sections; unknown ids kept), phone /
 * tablet / rotation, fail-closed permissions, the D5 card body, and FrappeFormView `phoneAside="sheet"` (D6).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFixtureTransport, sayrHandlers, type FixtureHandler } from "../src/frappe/testing";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc, WorkflowInfo } from "../src/frappe/contract";
import { FrappeForm } from "../src/frappe/form/FrappeForm";
import { FrappeRecordPage, type FrappeRecordPageProps } from "../src/frappe";
import { harness, polyfills } from "./helpers/form-harness";

// ---- a controllable matchMedia (width; change events) ------------------------------------------------------------------
let width = 1440;
const listeners = new Set<() => void>();
function evalQuery(q: string): boolean {
  const neg = q.trim().startsWith("not all and ");
  const body = neg ? q.trim().slice("not all and ".length) : q;
  const min = /min-width:\s*(\d+)px/.exec(body);
  const max = /max-width:\s*(\d+)px/.exec(body);
  let m = false;
  if (min) m = width >= Number(min[1]);
  else if (max) m = width <= Number(max[1]);
  else if (/pointer:\s*coarse/.test(body)) m = width < 768;
  return neg ? !m : m;
}
function setWidth(w: number) { width = w; act(() => { for (const l of [...listeners]) l(); }); }
beforeAll(() => {
  polyfills();
  window.matchMedia = ((q: string) => ({
    get matches() { return evalQuery(q); }, media: q, onchange: null,
    addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    addListener: (l: () => void) => listeners.add(l), removeListener: (l: () => void) => listeners.delete(l), dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
beforeEach(() => { width = 1440; });
afterEach(() => { cleanup(); window.localStorage.clear(); });

// ---- fixtures -------------------------------------------------------------------------------------------------------------
const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1, print: 1, email: 1 },
  { role: "Reader", permlevel: 0, read: 1 },
];
const ITEM: DocTypeMeta = { name: "Ticket Item", istable: 1, fields: [{ fieldname: "item", fieldtype: "Data", label: "Item", in_list_view: 1 }] };
const TICKET: DocTypeMeta = {
  name: "Ticket", autoname: "hash", title_field: "subject", permissions: PERMS, track_changes: 1,
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject", reqd: 1 },
    { fieldname: "priority", fieldtype: "Select", label: "Priority", options: "Low\nHigh" },
    { fieldname: "notes_section", fieldtype: "Section Break", label: "Notes" },
    { fieldname: "description", fieldtype: "Small Text", label: "Description" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Ticket Item" },
    { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 },
  ],
};
const doc = { doctype: "Ticket", name: "TCK-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams", priority: "High", description: "Paper tray 2", items: [], workflow_state: "Open" } as FrappeDoc;
const WF: WorkflowInfo = {
  name: "Ticket Flow", document_type: "Ticket", workflow_state_field: "workflow_state",
  states: [{ state: "Open", doc_status: "0", allow_edit: "System Manager", style: "Info" }, { state: "Closed", doc_status: "0", allow_edit: "System Manager", style: "Success" }],
  transitions: [{ state: "Open", action: "Close", next_state: "Closed", allowed: "System Manager" }],
};

type MountOpts = { submitted?: boolean; submittable?: boolean; workflow?: boolean; reader?: boolean; unknown?: boolean; noRoles?: boolean; denied?: "disable" | "hide"; web?: boolean; lang?: "en" | "ar"; ui?: React.ReactElement };
function mount(props: Partial<FrappeRecordPageProps> = {}, o: MountOpts = {}) {
  const baseMeta = o.web ? { ...TICKET, has_web_view: 1, is_published_field: "published", fields: [...TICKET.fields, { fieldname: "published", fieldtype: "Check", label: "Published" }, { fieldname: "route", fieldtype: "Data", label: "Route" }] } as DocTypeMeta : TICKET;
  const baseDoc = o.web ? { ...doc, published: 1, route: "tickets/tck-1" } as FrappeDoc : doc;
  const raw = createFixtureTransport({ meta: { Ticket: [o.submittable || o.submitted ? { ...baseMeta, is_submittable: 1, permissions: PERMS.map((p) => ({ ...p, submit: p.write, cancel: p.write })) } : baseMeta], "Ticket Item": [ITEM] }, docs: { Ticket: [o.submitted ? { ...baseDoc, docstatus: 1 } : baseDoc] }, ...(o.workflow ? { workflows: { Ticket: WF } } : {}) },
    o.reader ? { permissions: { user: "reader@x.test", roles: ["Reader"] } } : {});
  // unknown rights: no roles in the session and no server-evaluated docinfo.permissions (rule 9)
  const transport = o.unknown ? (async (m: string, a: Record<string, unknown>) => {
    const r = await raw(m, a) as { docinfo?: Record<string, unknown>; message?: Record<string, unknown> };
    if (r?.docinfo) delete r.docinfo.permissions;
    if (m.includes("docinfo") && r?.message && typeof r.message === "object") delete r.message.permissions;
    return r as never;
  }) : raw;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const session = o.unknown || o.noRoles ? { user: "someone@x.test" } : o.reader ? { user: "reader@x.test", roles: ["Reader"] } : { user: "Administrator", roles: ["System Manager"] };
  const r = render(
    <ThemeProvider defaultTheme="light" defaultLanguage={o.lang ?? "en"} storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} session={session} deniedControls={o.denied}>
          {/* 0.12.0-record.2: the page reads first by default; the frame tests that edit fields run on the opt-out
              (viewFirst={false}, every field editable) — the default is pinned by FRP.body.0 / FRP.body.3 */}
          {o.ui ?? <FrappeRecordPage doctype="Ticket" name="TCK-1" onBack={() => {}} backLabel="Back to Tickets" viewFirst={false} {...props} />}
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { ...r, calls: (m?: string) => raw.store.calls.filter((c) => !m || c.method === m) };
}
const mountWf = (props: Partial<FrappeRecordPageProps> = {}) => mount(props, { workflow: true });

const page = () => document.querySelector("[data-record-page]") as HTMLElement;
const ready = async () => {
  await waitFor(() => expect(document.querySelector("[data-record-header]")).toBeTruthy());
  await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
  await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
};
const buttons = (name: string | RegExp) => screen.queryAllByRole("button", { name });

describe("FRP.frame — one frame: one Back, one header, one toolbar, one Save, one ⋯", () => {
  it("FRP.frame.state a state is drawn once: Draft in the header (the saved copy), not in the toolbar; Not saved stays in the toolbar", async () => {
    await mount({}, { submittable: true });
    await ready();
    const header = document.querySelector("[data-record-header]") as HTMLElement;
    await waitFor(() => expect(within(header).getByText("Draft")).toBeTruthy());
    const toolbar = document.querySelector("[data-form-toolbar='frame']") as HTMLElement;
    expect(toolbar.querySelector("[data-form-indicator]")).toBeNull();
    expect(screen.getAllByText("Draft")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    await waitFor(() => expect(toolbar.querySelector("[data-form-indicator]")?.textContent).toBe("Not Saved"));
  });
  it("FRP.frame.1 the form's toolbar is drawn in the frame's toolbar (no second toolbar, title block or Back)", async () => {
    await mount();
    await ready();
    expect(document.querySelectorAll("[data-record-page]")).toHaveLength(1);
    expect(document.querySelectorAll("[data-record-header]")).toHaveLength(1);
    expect(buttons("Back to Tickets")).toHaveLength(1);
    // the form's own toolbar row is not drawn; its controls are in the frame's toolbar
    expect(document.querySelector('[data-sf-header="form"]')).toBeNull();
    const target = document.querySelector("[data-record-toolbar-target]") as HTMLElement;
    expect(target.querySelectorAll('[data-form-toolbar="frame"]')).toHaveLength(1);
    expect(buttons("Save")).toHaveLength(1);
    expect(within(target).getByRole("button", { name: "Save" })).toBeTruthy();
    // the ⋯ menu (FrappeRecordMenu) once, in the frame toolbar
    const menus = document.querySelectorAll("[data-record-menu], [data-sf-record-menu], button[aria-label='More actions'], button[aria-label='Menu']");
    expect(menus.length).toBeLessThanOrEqual(1);
    // the header: title, #name; the title drawn once on the page (not again in a toolbar)
    const header = document.querySelector("[data-record-header]") as HTMLElement;
    expect(within(header).getByText("Printer jams")).toBeTruthy();
    expect(within(header).getByText("#TCK-1")).toBeTruthy();
    expect(screen.getAllByText("Printer jams").filter((el) => !el.closest("[data-record-header]") && !el.closest("input"))).toEqual([]);
    // glass surface by default, the rail in an aside next to the form
    expect(page().classList.contains("sf-record-page")).toBe(true);
    expect(document.querySelector("aside[data-record-rail]")).toBeTruthy();
  });

  it("FRP.frame.2 page tabs About · History · Activity (record.4); History shows the timeline and keeps the form (and its edits)", async () => {
    await mount();
    await ready();
    expect([...document.querySelectorAll("[data-page-tab]")].map((t) => t.getAttribute("data-page-tab"))).toEqual(["about", "history", "activity"]);
    const subject = screen.getByLabelText(/Subject/) as HTMLInputElement;
    fireEvent.change(subject, { target: { value: "Printer jams twice" } });
    fireEvent.blur(subject);
    fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel]")).toBeTruthy());
    fireEvent.mouseDown(document.querySelector("[data-page-tab='about']") as HTMLElement);
    await waitFor(() => expect((screen.getByLabelText(/Subject/) as HTMLInputElement).value).toBe("Printer jams twice"));
  });

  it("FRP.frame.3 one save pipeline: Save sends one savedocs, the header follows", async () => {
    const h = await mount();
    await ready();
    const subject = screen.getByLabelText(/Subject/) as HTMLInputElement;
    fireEvent.change(subject, { target: { value: "Printer fixed" } });
    fireEvent.blur(subject);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(h.calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    await waitFor(() => expect(within(document.querySelector("[data-record-header]") as HTMLElement).getByText("Printer fixed")).toBeTruthy());
  });
});

describe("FRP.calls — no duplicate requests (compared with FrappeForm alone)", () => {
  it("FRP.calls.1 getdoctype / getdoc once each, as FrappeForm alone; no method twice", async () => {
    const alone = harness(<FrappeForm doctype="Ticket" name="TCK-1" />, { meta: { Ticket: [TICKET], "Ticket Item": [ITEM] }, docs: { Ticket: [doc] } });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    const formCounts = count(alone.calls().map((c) => c.method));
    cleanup();
    const h = await mount();
    await ready();
    await new Promise((r) => setTimeout(r, 50));
    const pageCounts = count(h.calls().map((c) => c.method));
    for (const m of ["frappe.desk.form.load.getdoctype", "frappe.desk.form.load.getdoc"]) expect(pageCounts[m], m).toBe(formCounts[m]);
    // 0.12.0-record.2: a fresh mount reads the meta ONCE (the workflow definition comes from the cached bundle; it was
    // a second getdoctype before, in FrappeForm alone too)
    expect(formCounts["frappe.desk.form.load.getdoctype"]).toBe(1);
    expect(pageCounts["frappe.desk.form.load.getdoctype"]).toBe(1);
    for (const [m, n] of Object.entries(pageCounts)) expect(n, m).toBeLessThanOrEqual(Math.max(1, formCounts[m] ?? 0));
  });
  it("FRP.calls.2 with a workflow: no request more than FrappeForm alone makes; one Actions control, the rail read-only", async () => {
    const alone = mount({}, { workflow: true, ui: <FrappeForm doctype="Ticket" name="TCK-1" /> });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^(Actions|Close)/ }).length).toBeGreaterThan(0));
    await new Promise((res) => setTimeout(res, 80));
    const formCounts = count(alone.calls().map((x) => x.method));
    cleanup();
    const r = await mountWf();
    await ready();
    await waitFor(() => expect(document.querySelector("[data-rail-card='lifecycle']")).toBeTruthy());
    await new Promise((res) => setTimeout(res, 80));
    const c = count(r.calls().map((x) => x.method));
    for (const [m, n] of Object.entries(c)) expect(n, m).toBeLessThanOrEqual(formCounts[m] ?? 1);
    // the transitions run from the toolbar's Actions (one), never from the rail (read-only)
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^(Actions|Close)/ }).length).toBeGreaterThan(0));
    expect(within(document.querySelector("[data-rail-card='lifecycle']") as HTMLElement).queryByRole("button", { name: /^Close$/ })).toBeNull();
  });
});
const count = (xs: string[]) => xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {});

describe("FRP.rail — the Frappe sections over RecordRail", () => {
  it("FRP.rail.1 the sections in order; Customize hides one and the choice is kept for the DocType (same key / format)", async () => {
    await mount();
    await ready();
    const ids = () => [...document.querySelectorAll("[data-rail-card]")].map((c) => c.getAttribute("data-rail-card"));
    // 0.12.0-record.3: complete by default — Tasks (the ToDos), Followed By (track_changes) and Likes too; Seen By needs
    // track_seen / track_views (not on this DocType)
    await waitFor(() => expect(ids()).toEqual(["assignment", "tasks", "notes", "attachments", "tags", "shared", "followers", "likes"]));
    // 0.12.0-record.4: no standalone button by default — "Customize sections" is in the record ⋯ menu (a dialog, same storage)
    expect(screen.queryByRole("button", { name: "Customize sections" })).toBeNull();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Customize sections" }));
    await waitFor(() => expect(document.querySelector("[data-rail-customize-dialog]")).toBeTruthy());
    fireEvent.click(await waitFor(() => document.querySelector("[data-rail-customize-dialog] [data-rail-toggle='tags']") as HTMLElement));
    await waitFor(() => expect(document.querySelector("[data-rail-card='tags']")).toBeNull());
    expect(JSON.parse(window.localStorage.getItem("sf-record-rail:Ticket") ?? "[]")).toEqual(["tags"]);
    cleanup();
    await mount();
    await ready();
    expect(document.querySelector("[data-rail-card='tags']")).toBeNull();
    expect(document.querySelector("[data-rail-card='shared']")).toBeTruthy();
  });

  it("FRP.rail.2 an id saved for a section not shown is kept; a section never hidden (late, the app's) is visible", async () => {
    window.localStorage.setItem("sf-record-rail:Ticket", JSON.stringify(["sla", "shared"]));
    const Late = () => {
      const [on, setOn] = React.useState(false);
      React.useEffect(() => { const id = setTimeout(() => setOn(true), 20); return () => clearTimeout(id); }, []);
      return on ? <p>late body</p> : null;
    };
    await mount({ customizeButton: true, extraSections: [{ id: "contact", label: "Contact", render: () => <div data-rail-card="contact"><Late /></div> }] });
    await ready();
    expect(document.querySelector("[data-rail-card='shared']")).toBeNull();
    expect(document.querySelector("[data-rail-card='contact']")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
    fireEvent.click(await waitFor(() => document.querySelector("[data-rail-toggle='tags']") as HTMLElement));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem("sf-record-rail:Ticket") ?? "[]").sort()).toEqual(["shared", "sla", "tags"]));
  });

  it("FRP.rail.3 sections: include / order / replace / exclude", async () => {
    await mount({ sections: { include: ["attachments", "assignment", "custom"], order: ["attachments"], extra: [{ id: "custom", label: "Custom", render: () => <div data-rail-card="custom" /> }] } });
    await ready();
    expect([...document.querySelectorAll("[data-rail-card]")].map((c) => c.getAttribute("data-rail-card"))).toEqual(["attachments", "assignment", "custom"]);
  });

  it("FRP.rail.4 with a workflow the Lifecycle section is pinned first and not in Customize", async () => {
    await mountWf({ customizeButton: true });
    await ready();
    await waitFor(() => expect(document.querySelector("[data-rail-card]")?.getAttribute("data-rail-card")).toBe("lifecycle"));
    fireEvent.click(screen.getByRole("button", { name: "Customize sections" }));
    await waitFor(() => expect(document.querySelector("[data-rail-toggle='assignment']")).toBeTruthy());
    expect(document.querySelector("[data-rail-toggle='lifecycle']")).toBeNull();
  });
});

describe("FRP.phone — Back · Details · actions (⋯ last); the rail in a sheet; tablets stack; one tree across 768 px", () => {
  it("FRP.phone.menu phone: one ⋯ in the toolbar — the record menu lists the overflow actions (here Cancel of a submitted record)", async () => {
    width = 390;
    await mount({}, { submitted: true });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    const bar = document.querySelector("[data-sf-header='record-toolbar']") as HTMLElement;
    await waitFor(() => expect(within(bar).getAllByRole("button", { name: /^(Menu|More actions)$/ })).toHaveLength(1));
    expect(bar.querySelector("[data-header-overflow]")).toBeNull();
    const controls = [...bar.querySelectorAll("button")];
    const menu = controls[controls.length - 1];
    expect(menu.getAttribute("aria-label")).toBe("Menu");
    fireEvent.pointerDown(menu, { button: 0, ctrlKey: false });
    fireEvent.keyDown(menu, { key: "Enter" });
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Cancel" })).toBeTruthy());
  });
  it("FRP.phone.dirty phone, after an edit: Not saved is said in the header; the toolbar row has Save (no state pill there)", async () => {
    width = 390;
    await mount({}, { workflow: true });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    const header = document.querySelector("[data-record-header]") as HTMLElement;
    await waitFor(() => expect(header.querySelector("[data-not-saved]")?.textContent).toBe("Not Saved"));
    const bar = document.querySelector("[data-sf-header='record-toolbar']") as HTMLElement;
    expect(bar.querySelector("[data-form-indicator]")).toBeNull();
    expect(within(bar).getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.getAllByText("Not Saved")).toHaveLength(1);
  });
  it("FRP.phone.dirty3 phone workflow record, after an edit: the toolbar row is Back · Details · Save · ⋯ (the blocked Actions leave the row until saved, so it fits 360 px); desktop keeps them", async () => {
    width = 390;
    await mount({}, { workflow: true });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    const bar = () => document.querySelector("[data-sf-header='record-toolbar']") as HTMLElement;
    await waitFor(() => expect(within(bar()).getAllByRole("button", { name: /^Actions/ }).length).toBe(1));
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    await waitFor(() => expect(within(bar()).getByRole("button", { name: "Save" })).toBeTruthy());
    await waitFor(() => expect(within(bar()).queryAllByRole("button", { name: /^Actions/ })).toHaveLength(0));
    const names = [...bar().querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.textContent?.trim());
    expect(names).toEqual(["Back to Tickets", "Details", "Save", "Menu"]);
    cleanup();
    width = 1440;
    await mount({}, { workflow: true });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    // desktop: unchanged — the Actions stay in the toolbar
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeTruthy());
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Actions/ }).length).toBeGreaterThan(0));
  });
  it("FRP.phone.dirty2 phone, no workflow: an edit says Not saved in the header (not the toolbar row), Save is in the toolbar", async () => {
    width = 390;
    await mount();
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    const header = document.querySelector("[data-record-header]") as HTMLElement;
    await waitFor(() => expect(header.querySelector("[data-not-saved]")?.textContent).toBe("Not Saved"));
    const bar = document.querySelector("[data-sf-header='record-toolbar']") as HTMLElement;
    expect(bar.querySelector("[data-form-indicator]")).toBeNull();
    expect(within(bar).getByRole("button", { name: "Save" })).toBeTruthy();
  });
  it("FRP.phone.1 phone: no rail inline; Details opens the sheet with the rail", async () => {
    width = 390;
    await mount();
    await waitFor(() => expect(document.querySelector("[data-record-header]")).toBeTruthy());
    await waitFor(() => expect(document.querySelector("[data-record-aside-open]")).toBeTruthy());
    expect(page().querySelector("[data-record-rail]")).toBeNull();
    // order in the toolbar: Back, then Details, then the form's controls; the ⋯ menu is the last control
    const bar = document.querySelector("[data-sf-header='record-toolbar']") as HTMLElement;
    const controls = [...bar.querySelectorAll("button")];
    expect(controls[0].getAttribute("aria-label")).toBe("Back to Tickets");
    expect(controls[1].hasAttribute("data-record-aside-open")).toBe(true);
    fireEvent.click(document.querySelector("[data-record-aside-open]") as HTMLElement);
    const sheet = await waitFor(() => document.querySelector("[data-record-aside-sheet]") as HTMLElement);
    await waitFor(() => expect(sheet.querySelector("[data-rail-card='attachments']")).toBeTruthy());
  });

  it("FRP.phone.hit DS-1: the phone actions row (it scrolls sideways, so it clips) is at least 44 px tall, so the Details / ⋯ 44 × 44 hit areas fit in it even with only icon buttons; desktop has no such row", async () => {
    width = 390;
    await mount({}, { reader: true });
    await waitFor(() => expect(document.querySelector("[data-record-aside-open]")).toBeTruthy());
    const row = document.querySelector("[data-record-toolbar-actions]") as HTMLElement;
    expect(row.contains(document.querySelector("[data-record-aside-open]"))).toBe(true);
    expect(row.className.split(/\s+/)).toEqual(expect.arrayContaining(["min-h-11", "overflow-x-auto", "items-center"]));
    // the icon-only controls carry the touch hook (44 × 44 ::after, inline margins inside the row)
    expect((document.querySelector("[data-record-aside-open]") as HTMLElement).classList.contains("sf-icon-button")).toBe(true);
    cleanup();
    width = 1440;
    await mount();
    await ready();
    expect(document.querySelector("[data-record-toolbar-actions]")).toBeNull();
  });

  it("FRP.phone.2 tablet: the rail stacks under the form, no Details button", async () => {
    width = 800;
    await mount();
    await ready();
    expect(document.querySelector("[data-record-aside-open]")).toBeNull();
    expect(page().querySelector("[data-record-rail]")).toBeTruthy();
  });

  it("FRP.phone.3 rotating across 768 px keeps the form's edits and the rail mounted (no remount)", async () => {
    let mounts = 0;
    const Probe = () => { React.useEffect(() => { mounts += 1; }, []); return <span data-probe="" />; };
    await mount({ extraSections: [{ id: "probe", label: "Probe", render: () => <div data-rail-card="probe"><Probe /></div> }] });
    await ready();
    const subject = screen.getByLabelText(/Subject/) as HTMLInputElement;
    fireEvent.change(subject, { target: { value: "Edited before rotating" } });
    expect(mounts).toBe(1);
    setWidth(390);
    await waitFor(() => expect(document.querySelector("[data-record-aside-open]")).toBeTruthy());
    expect(screen.getByLabelText(/Subject/)).toBe(subject);
    expect(subject.value).toBe("Edited before rotating");
    fireEvent.click(document.querySelector("[data-record-aside-open]") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-record-aside-sheet] [data-probe]")).toBeTruthy());
    setWidth(1440);
    await waitFor(() => expect(page().querySelector("[data-record-rail] [data-probe]")).toBeTruthy());
    expect(mounts).toBe(1);
    expect((screen.getByLabelText(/Subject/) as HTMLInputElement).value).toBe("Edited before rotating");
  });
});

describe("FRP.perm — fail closed (allowed / known denied / unknown)", () => {
  it("FRP.perm.1 allowed: Save, the assignment's add, attach, tags, share offered", async () => {
    await mount();
    await ready();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false);
    const rail = document.querySelector("[data-record-rail]") as HTMLElement;
    expect(rail.querySelector("[data-rail-card='attachments'] button")).toBeTruthy();
    expect(rail.querySelector("[data-rail-card='assignment'] button")).toBeTruthy();
    await waitFor(() => expect(rail.querySelector("[data-rail-card='shared'] [data-share-open]")).toBeTruthy());
  });

  it("FRP.perm.2 known denied (read only): Save shown disabled with the reason; no rail change offered; fields read", async () => {
    await mount({}, { reader: true });
    await ready();
    const denied = document.querySelector("[data-save-denied]") as HTMLButtonElement;
    expect(denied).toBeTruthy();
    expect(denied.disabled).toBe(true);
    expect(denied.closest("[data-denied]")).toBeTruthy();
    const rail = document.querySelector("[data-record-rail]") as HTMLElement;
    expect(rail.querySelector("[data-rail-card='shared'] [data-share-open]")).toBeNull();
    expect(rail.querySelector("[data-rail-card='tags'] input")).toBeNull();
    expect(document.querySelector("input[name='subject'], [data-fieldname='subject'] input:not([readonly])")).toBeNull();
  });

  it("FRP.perm.3 unknown (no roles in the session, a new record): no Save at all, the read-only notice", async () => {
    // A saved record always carries server-evaluated docinfo.permissions (the client normalises it), so "unknown"
    // is reachable on a new record whose rights come from the session roles alone. 0.12.0-record.5: a NEW record under
    // unknown rights fails closed in the DS — no blank read-only form, the page's own notice instead (desktop and phone).
    await mount({ name: undefined }, { unknown: true });
    await waitFor(() => expect(document.querySelector("[data-record-create-blocked='unknown']")).toBeTruthy());
    expect(buttons("Save")).toHaveLength(0);
    cleanup();
    width = 390;
    await mount({ name: undefined }, { unknown: true });
    const note = await waitFor(() => { const el = document.querySelector("[data-record-create-blocked='unknown']") as HTMLElement; expect(el).toBeTruthy(); return el; });
    expect(note.textContent).toBeTruthy();
    expect(buttons("Save")).toHaveLength(0);
  });
});

describe("FRP.web — Desk's See on Website in the frame (0.12.0-record.2)", () => {
  it("FRP.web.1 a published web-view record: the link is in the header on desktop; none without a web view", async () => {
    await mount({}, { web: true });
    await ready();
    const link = await waitFor(() => { const a = document.querySelector("[data-record-header] a[data-web-link]") as HTMLAnchorElement; expect(a).toBeTruthy(); return a; });
    expect(link.getAttribute("href")).toBe("/tickets/tck-1");
    expect(link.textContent).toContain("See on Website");
    cleanup();
    await mount();
    await ready();
    expect(document.querySelector("a[data-web-link]")).toBeNull();
  });
});

describe("FRP.comment — D9: the History tab's comment box follows the rights (add_comment needs read)", () => {
  const openHistory = async () => {
    await waitFor(() => expect(document.querySelector("[data-page-tab='history']")).toBeTruthy());
    fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel]")).toBeTruthy());
  };
  const box = () => document.querySelector("[data-page-tab-panel] [data-sf-comment-box]") as HTMLElement | null;

  it("FRP.comment.history historyProps reach the History timeline (showFilters: the activity filters)", async () => {
    // 0.12.0-record.5 (7.2): History shows the All / Comments / Changes filter by default (the CRM's History);
    // historyProps still reach the timeline — `showFilters: false` takes it away
    await mount();
    await ready();
    await openHistory();
    await waitFor(() => expect(document.querySelectorAll("[data-page-tab-panel] [role='group'] button[aria-pressed]").length).toBeGreaterThan(0));
    cleanup();
    await mount({ historyProps: { showFilters: false } });
    await ready();
    await openHistory();
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelectorAll("[data-page-tab-panel] [role='group'] button[aria-pressed]").length).toBe(0);
  });

  it("FRP.comment.1 allowed (read known): the box is enabled, no reason", async () => {
    await mount();
    await ready();
    await openHistory();
    await waitFor(() => expect(box()?.querySelector("textarea")).toBeTruthy());
    expect((box()!.querySelector("textarea") as HTMLTextAreaElement).disabled).toBe(false);
    expect(box()!.hasAttribute("data-comment-denied")).toBe(false);
    // the Reader role reads, so it may comment too (the server's rule)
    cleanup();
    await mount({}, { reader: true });
    await openHistory();
    await waitFor(() => expect((box()?.querySelector("textarea") as HTMLTextAreaElement | null)?.disabled).toBe(false));
  });

  it("FRP.comment.2 known denied (no read in docinfo.permissions): disabled with the reason; deniedControls=\"hide\": no box", async () => {
    // 0.12.0-record.4: no session roles → unknown by default (fail closed: no box at all)
    await mount({}, { unknown: true });
    await openHistory();
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel]")?.textContent).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(box()).toBeNull();
    cleanup();
    // record.3 (`requireKnownRoles={false}`): a getdoc answer without docinfo.permissions is normalised to "nothing granted"
    // (known): the record's rights refuse read
    await mount({ requireKnownRoles: false }, { unknown: true });
    await openHistory();
    await waitFor(() => expect(box()).toBeTruthy());
    const ta = box()!.querySelector("textarea") as HTMLTextAreaElement;
    expect(ta.disabled).toBe(true);
    expect(ta.title).toBe("You don't have permission to comment on this record");
    expect(box()!.querySelector("[data-comment-denied-reason]")?.textContent).toBe("You don't have permission to comment on this record");
    expect(screen.queryByRole("button", { name: "Comment" })).toBeNull();
    cleanup();
    await mount({ requireKnownRoles: false }, { unknown: true, denied: "hide" });
    await openHistory();
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel]")?.textContent).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(box()).toBeNull();
  });

  it("FRP.comment.3 unknown (a workflow record, no roles in the session): no box (fail closed), and none in the rail's Comments", async () => {
    await mount({}, { workflow: true, noRoles: true });
    await openHistory();
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel]")?.textContent).toBeTruthy());
    await new Promise((r) => setTimeout(r, 50));
    expect(box()).toBeNull();
    await waitFor(() => expect(document.querySelector("[data-record-rail] [data-rail-card='notes']")).toBeTruthy());
    expect(document.querySelector("[data-record-rail] [data-rail-card='notes'] [data-sf-comment-box]")).toBeNull();
  });
});

describe("FRP.body — D5: the CRM card body (editing too), new records, child tables, Missing Fields", () => {
  it("FRP.body.1 every section is a card (icon chip, title) and stays editable; a one-column section is two to a line", async () => {
    await mount();
    await ready();
    const cards = [...document.querySelectorAll("section[data-section]")] as HTMLElement[];
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["Details", "Notes"]);
    for (const c of cards) expect(c.className).toContain("rounded-xl");
    expect(cards[0].querySelector("[data-card-grid]")?.className).toContain("md:grid-cols-2");
    expect((screen.getByLabelText(/Subject/) as HTMLInputElement).readOnly).toBeFalsy();
    // the child table is inside its card, on the whole line
    expect(cards[1].querySelector("[data-card-grid] .md\\:col-span-2")).toBeTruthy();
  });

  it("FRP.body.2 a new record: cards, \"New Ticket\", no rail and no History; Save with a required field empty → Missing Fields", async () => {
    await mount({ name: undefined });
    await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
    expect(within(document.querySelector("[data-record-header]") as HTMLElement).getByText("New Ticket")).toBeTruthy();
    expect(document.querySelector("[data-record-rail]")).toBeNull();
    expect(document.querySelector("[data-page-tabs]")).toBeNull();
    expect(document.querySelectorAll("section[data-section]").length).toBeGreaterThan(0);
    const priority = document.querySelector("section[data-section]") as HTMLElement;
    expect(priority).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByText("Missing Fields")).toBeTruthy());
  });

  it("FRP.body.0 the default reads first (D5, 0.12.0-record.2): read rows in every card, an Edit per card, no editable input until Edit; a reader's Edit is disabled with the reason; a new record is editable", async () => {
    await mount({ viewFirst: undefined });
    await ready();
    expect(document.querySelector("[data-read-row='subject']")).toBeTruthy();
    expect(document.querySelectorAll("[data-section-edit]").length).toBeGreaterThan(0);
    expect(document.querySelector("[data-form-fields] input:not([readonly]):not([type=checkbox]), [data-form-fields] textarea:not([readonly])")).toBeNull();
    fireEvent.click(document.querySelector("[data-section-edit]") as HTMLElement);
    await waitFor(() => expect((screen.getByLabelText(/Subject/) as HTMLInputElement).readOnly).toBe(false));
    cleanup();
    await mount({ viewFirst: undefined }, { reader: true });
    await ready();
    await waitFor(() => expect(document.querySelector("[data-denied] [data-section-edit]")).toBeTruthy());
    cleanup();
    await mount({ viewFirst: undefined, name: undefined });
    await waitFor(() => expect(screen.getByLabelText(/Subject/)).toBeTruthy());
    expect(document.querySelector("[data-section-edit]")).toBeNull();
  });

  it("FRP.body.3 viewFirst: read rows; Edit opens the section", async () => {
    await mount({ viewFirst: true });
    await ready();
    expect(document.querySelector("[data-read-row='subject']")).toBeTruthy();
    fireEvent.click(document.querySelector("[data-section-edit]") as HTMLElement);
    await waitFor(() => expect(screen.getByLabelText(/Subject/)).toBeTruthy());
  });

  it("FRP.body.4 sectionStyle=\"plain\" keeps Desk's sections; surface=\"plain\" has no glass class", async () => {
    await mount({ sectionStyle: "plain", surface: "plain" });
    await ready();
    expect(document.querySelector("section[data-section]")?.className).toBe("space-y-3");
    expect(page().classList.contains("sf-record-page")).toBe(false);
  });

  it("FRP.body.5 Arabic: the page tabs and Customize in Arabic", async () => {
    await mount({ customizeButton: true }, { lang: "ar" });
    await ready();
    expect(screen.getByRole("button", { name: "تخصيص الأقسام" })).toBeTruthy();
  });
});

describe("FV.phoneAside — D6: standalone FrappeForm aside in a phone sheet (opt-in)", () => {
  const mk = (phoneAside?: "sheet" | "stack") => harness(
    <FrappeForm doctype="Ticket" name="TCK-1" phoneAside={phoneAside} aside={<div data-testid="aside">rail</div>} />,
    { meta: { Ticket: [TICKET], "Ticket Item": [ITEM] }, docs: { Ticket: [doc] } },
  );
  it("FV.phoneAside.1 default (stack): the aside under the form, no Details", async () => {
    width = 390;
    mk();
    await waitFor(() => expect(screen.getByTestId("aside")).toBeTruthy());
    expect(document.querySelector("[data-record-aside-open]")).toBeNull();
  });
  it("FV.phoneAside.2 sheet: Details in the toolbar opens the aside in a bottom sheet; desktop unchanged", async () => {
    width = 390;
    mk("sheet");
    await waitFor(() => expect(document.querySelector("[data-record-aside-open]")).toBeTruthy());
    expect(screen.queryByTestId("aside")).toBeNull();
    fireEvent.click(document.querySelector("[data-record-aside-open]") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-record-aside-sheet] [data-testid='aside']")).toBeTruthy());
    cleanup();
    width = 1440;
    mk("sheet");
    await waitFor(() => expect(document.querySelector("[data-form-layout='aside'] [data-testid='aside']")).toBeTruthy());
    expect(document.querySelector("[data-record-aside-open]")).toBeNull();
  });
});

describe("FRP.r3 — 0.12.0-record.3: page Save, leave dialog, one tab bar", () => {
  it("FRP.r3.save one Save in the toolbar while a section is open; the section keeps Cancel only; it saves", async () => {
    const r = mount({ viewFirst: true });
    await ready();
    expect(document.querySelector("[data-page-save]")).toBeNull();
    fireEvent.click(document.querySelector("[data-section-edit]") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-page-save]")).not.toBeNull());
    expect(document.querySelector("[data-section-save]")).toBeNull();
    expect(document.querySelector("[data-section-cancel]")).not.toBeNull();
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Printer jams twice" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    expect(buttons("Save")).toHaveLength(1);
    fireEvent.click(document.querySelector("[data-page-save]") as HTMLElement);
    await waitFor(() => expect(r.calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
  });
  it("FRP.r3.leave Back with unsaved changes asks with the DS dialog; Discard leaves; clean Back leaves at once", async () => {
    let left = 0;
    mount({ onBack: () => { left += 1; } });
    await ready();
    fireEvent.click(buttons("Back to Tickets")[0]);
    expect(left).toBe(1);
    fireEvent.change(screen.getByLabelText(/Subject/), { target: { value: "Edited" } });
    fireEvent.blur(screen.getByLabelText(/Subject/));
    fireEvent.click(buttons("Back to Tickets")[0]);
    await waitFor(() => expect(document.querySelector("[data-unsaved-dialog]")).not.toBeNull());
    expect(left).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(left).toBe(2);
  });
  it("FRP.r3.tabs DocType tabs join the page tab bar (one bar); tabsLayout=\"nested\" keeps the form's own bar", async () => {
    const tabbed = { ...TICKET, fields: [{ fieldname: "main_tab", fieldtype: "Tab Break", label: "Main" }, ...TICKET.fields.slice(0, 2), { fieldname: "more_tab", fieldtype: "Tab Break", label: "More" }, ...TICKET.fields.slice(2)] } as DocTypeMeta;
    const raw = createFixtureTransport({ meta: { Ticket: [tabbed], "Ticket Item": [ITEM] }, docs: { Ticket: [doc] } });
    const ui = (layout?: "nested") => (
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient()}>
          <FrappeProvider client={createFrappeClient({ transport: raw })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Ticket" name="TCK-1" tabsLayout={layout} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
    const r = render(ui());
    await waitFor(() => expect(document.querySelector("[data-page-tab='form:more_tab']")).toBeTruthy());
    expect(document.querySelectorAll("[role='tablist']")).toHaveLength(1);
    expect(document.querySelector("[data-page-tab='about']")?.textContent).toContain("Main");
    fireEvent.mouseDown(document.querySelector("[data-page-tab='form:more_tab']") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-section='notes_section'], [data-section]")).toBeTruthy());
    r.unmount();
    render(ui("nested"));
    await waitFor(() => expect(document.querySelectorAll("[role='tablist']")).toHaveLength(2));
  });
});

describe("FRP.r3.image — header image Change / Remove (FV-145)", () => {
  const withImage = (reader: boolean) => {
    const meta = { ...TICKET, image_field: "photo", fields: [...TICKET.fields, { fieldname: "photo", fieldtype: "Attach Image", label: "Photo" }] } as DocTypeMeta;
    const raw = createFixtureTransport({ meta: { Ticket: [meta], "Ticket Item": [ITEM] }, docs: { Ticket: [{ ...doc, photo: "/files/a.png" } as FrappeDoc] } },
      reader ? { permissions: { user: "reader@x.test", roles: ["Reader"] } } : {});
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient()}>
          <FrappeProvider client={createFrappeClient({ transport: raw })} session={reader ? { user: "reader@x.test", roles: ["Reader"] } : { user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Ticket" name="TCK-1" />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
  };
  it("with write: the menu is in the header; a reader gets none", async () => {
    withImage(false);
    await waitFor(() => expect(document.querySelector("[data-record-header] [data-header-image-menu]")).toBeTruthy());
    cleanup();
    withImage(true);
    await waitFor(() => expect(document.querySelector("[data-record-header]")).toBeTruthy());
    await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
    expect(document.querySelector("[data-header-image-menu]")).toBeNull();
  });
});

describe("FRP.r3.print — the record's Print opens the DS print flow on the simulator (K)", () => {
  it("Ctrl+P / ⋯ Print: the print dialog (format, letterhead, server preview), not the browser's print", async () => {
    const r = mount();
    await ready();
    const printed: unknown[] = [];
    const prev = window.print;
    window.print = () => { printed.push(1); };
    try {
      fireEvent.keyDown(document, { key: "p", ctrlKey: true });
      await waitFor(() => expect(r.calls("frappe.www.printview.get_html_and_style").length).toBeGreaterThan(0), { timeout: 5000 });
      expect(document.querySelector("[role='dialog']")).toBeTruthy();
      expect(printed).toHaveLength(0);
    } finally { window.print = prev; }
  });
});

describe("FRP.r3.sayr — Sayr's Lifecycle / SLA / Playbook on FrappeRecordPage by the declared `sayr` capability", () => {
  const SC = { ...TICKET, fields: [...TICKET.fields] } as DocTypeMeta;
  const handlersFor = (known: boolean) => sayrHandlers({ doctypes: known ? { Ticket: {
    lifecycle: { states: [{ key: "open", en: "Open", phase: "open" }, { key: "closed", en: "Closed", phase: "closed" }], transitions: [{ key: "close", from: "open", to: "closed", en: "Close it" }], playbooks: { open: { title: "Intake", steps: ["Call back"] } } },
    sla: { policyName: "Gold", targets: { first_response: 3600, resolution: 7200 } },
  } } : {} });
  const mountSayr = (o: { handlers?: Record<string, FixtureHandler>; props?: Partial<FrappeRecordPageProps> } = {}) => {
    const raw = createFixtureTransport({ meta: { Ticket: [SC], "Ticket Item": [ITEM] }, docs: { Ticket: [doc] } }, { handlers: o.handlers });
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FrappeProvider client={createFrappeClient({ transport: raw })} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Ticket" name="TCK-1" {...o.props} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    return raw;
  };
  const card = (id: string) => document.querySelector(`[data-rail-card='${id}']`);
  it("the simulator advertises it: Lifecycle (Sayr's), SLA and Playbook appear; a transition moves the record", async () => {
    const raw = mountSayr({ handlers: handlersFor(true) });
    await waitFor(() => expect(card("sla")).toBeTruthy());
    expect(card("playbook")).toBeTruthy();
    await waitFor(() => expect(card("lifecycle")?.textContent).toContain("Close it"));
    fireEvent.click(within(card("lifecycle") as HTMLElement).getByRole("button", { name: /Close it/ }));
    await waitFor(() => expect(raw.store.docs.get("Ticket")?.get("TCK-1")?.workflow_state).toBe("Closed"));
  });
  it("opt out: sections={{ sla: false, playbook: false }}", async () => {
    mountSayr({ handlers: handlersFor(true), props: { sections: { sla: false, playbook: false } } });
    await waitFor(() => expect(card("lifecycle")).toBeTruthy());
    expect(card("sla")).toBeNull();
    expect(card("playbook")).toBeNull();
  });
  it("no capability: no probe, no cards; a DocType Sayr does not know: no cards, no alert; a server error: no cards, only the ONE rail Retry line (record.5 atom #6)", async () => {
    const plain = mountSayr();
    await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(plain.store.calls.filter((c) => c.method.includes("record_page"))).toHaveLength(0);
    expect(card("sla")).toBeNull();
    cleanup();
    mountSayr({ handlers: handlersFor(false) });
    await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(card("sla")).toBeNull(); expect(card("lifecycle")).toBeNull();
    cleanup();
    mountSayr({ handlers: { "sear_product.apis.tickets.tickets.record_page": () => { throw new Error("boom"); } } });
    await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(card("sla")).toBeNull();
    // 0.12.0-record.5 (atom #6): a failed record_page read (a 5xx: retrying can help) is said once in the rail, with Retry
    expect(document.querySelectorAll("[role='alert']")).toHaveLength(1);
    expect(document.querySelector("[data-rail-load-error] [data-rail-retry]")).toBeTruthy();
  });
});

describe("FRP.r4 — 0.12.0-record.4: toolbar lifecycle Actions, unknown roles, Submit / Cancel / Amend, SLA labels, comments", () => {
  const SC = { ...TICKET, fields: [...TICKET.fields] } as DocTypeMeta;
  const handlers = (sla: Record<string, unknown> = {}) => sayrHandlers({ doctypes: { Ticket: {
    lifecycle: { states: [{ key: "open", en: "Open", phase: "open" }, { key: "hold", en: "On Hold", phase: "on_hold" }, { key: "closed", en: "Closed", phase: "closed" }],
      transitions: [{ key: "hold", from: "open", to: "hold", en: "Put on hold" }, { key: "close", from: "open", to: "closed", en: "Complete" }], playbooks: { open: { title: "Intake", steps: ["Call back"] } } },
    sla: { policyName: "Gold", targets: { first_response: 3600, resolution: 7200 }, ...sla },
  } } });
  const mountSayr = (o: { session?: { user: string; roles?: string[] }; sla?: Record<string, unknown>; props?: Partial<FrappeRecordPageProps>; workflow?: boolean | WorkflowInfo; lang?: "en" | "ar"; seed?: (raw: ReturnType<typeof createFixtureTransport>) => void } = {}) => {
    const raw = createFixtureTransport({ meta: { Ticket: [SC], "Ticket Item": [ITEM] }, docs: { Ticket: [doc] }, ...(o.workflow ? { workflows: { Ticket: o.workflow === true ? WF : o.workflow } } : {}) }, { handlers: handlers(o.sla) });
    o.seed?.(raw);
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage={o.lang ?? "en"} storageKeys={null}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <FrappeProvider client={createFrappeClient({ transport: raw })} session={o.session ?? { user: "Administrator", roles: ["System Manager"] }}>
            <FrappeRecordPage doctype="Ticket" name="TCK-1" {...o.props} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    return raw;
  };
  const card = (id: string) => document.querySelector(`[data-rail-card='${id}']`);
  const toolbar = () => document.querySelector("[data-record-toolbar]") as HTMLElement;

  it("FRP.r4.1 the toolbar's Actions list the rail card's transitions (one controller); a move from the toolbar refreshes both", async () => {
    const raw = mountSayr();
    await waitFor(() => expect(card("lifecycle")?.textContent).toContain("Complete"));
    const trigger = await waitFor(() => within(toolbar()).getByRole("button", { name: /Actions/ }));
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect((await screen.findAllByRole("menuitem")).map((m) => m.textContent)).toEqual(["Put on hold", "Complete"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Put on hold" }));
    await waitFor(() => expect(raw.store.docs.get("Ticket")?.get("TCK-1")?.workflow_state).toBe("On Hold"));
    // the rail and the toolbar follow the same answer: from On Hold there is no way forward
    await waitFor(() => expect(card("lifecycle")?.textContent).not.toContain("Complete"));
    await waitFor(() => expect(within(toolbar()).queryByRole("button", { name: /Actions/ })).toBeNull());
    // one record_page read per refresh (no second fetch for the toolbar)
    expect(raw.store.calls.filter((c) => c.method.endsWith("record_page")).length).toBeLessThanOrEqual(3);
  });

  it("FRP.r4.2 a Frappe Workflow on the same DocType: one Actions button (Sayr's)", async () => {
    mountSayr({ workflow: true });
    await waitFor(() => expect(card("lifecycle")?.textContent).toContain("Complete"));
    await waitFor(() => expect(within(toolbar()).getAllByRole("button", { name: /Actions/ })).toHaveLength(1));
    expect(within(toolbar()).queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("FRP.r4.3 unknown roles (getdoc sends docinfo.permissions): no Actions, no transition, no tick, no Save / Edit, no ⋯ write, no assign / comment box", async () => {
    mountSayr({ session: { user: "someone@x.test" } });
    await waitFor(() => expect(card("playbook")?.textContent).toContain("Call back"));
    await waitFor(() => expect(card("lifecycle")).toBeTruthy());
    expect(card("lifecycle")?.textContent).not.toContain("Complete");
    expect(within(toolbar()).queryByRole("button", { name: /Actions/ })).toBeNull();
    expect(card("playbook")?.querySelector("[role='checkbox']")).toBeNull();
    expect(document.querySelector("[data-section-edit]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(card("notes")?.querySelector("textarea")).toBeNull();
    expect(card("assignment")?.querySelector("[data-assign-add], button[aria-label*='Assign']")).toBeNull();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    const items = (await screen.findAllByRole("menuitem")).map((m) => m.textContent ?? "");
    for (const w of ["Rename", "Delete", "Duplicate"]) expect(items.some((x) => x.includes(w))).toBe(false);
  });

  it("FRP.r4.4 requireKnownRoles={false}: record.3 (docinfo.permissions is trusted)", async () => {
    mountSayr({ session: { user: "someone@x.test" }, props: { requireKnownRoles: false } });
    await waitFor(() => expect(card("lifecycle")?.textContent).toContain("Complete"));
  });

  it("FRP.r4.5 SLA: a custom level shows the server's label, else humanised — never a message key", async () => {
    mountSayr({ sla: { level: "Platinum", levelLabel: "Platinum Care" } });
    await waitFor(() => expect(card("sla")?.textContent).toContain("Platinum Care"));
    expect(card("sla")?.textContent).not.toContain("rpLevel");
    cleanup();
    mountSayr({ sla: { level: "gold_plus" } });
    await waitFor(() => expect(card("sla")?.textContent).toContain("Gold Plus"));
    cleanup();
    mountSayr({ sla: { level: "Corporate" }, lang: "ar" });
    await waitFor(() => expect(card("sla")?.textContent).toContain("مؤسسي"));
  });

  it("FRP.r4.6 Submit (draft) → Cancel (submitted) → Amend (cancelled) in the record toolbar, through the form's save pipeline", async () => {
    const r = mount({}, { submittable: true });
    await ready();
    const submit = await waitFor(() => within(toolbar()).getByRole("button", { name: "Submit" }));
    fireEvent.click(submit);
    const dlg = await screen.findByRole("alertdialog");
    fireEvent.click(within(dlg).getAllByRole("button").at(-1)!);
    await waitFor(() => expect(r.calls("frappe.desk.form.save.savedocs").some((c) => (c.args as { action?: string }).action === "Submit")).toBe(true));
    const cancel = await waitFor(() => within(toolbar()).getByRole("button", { name: "Cancel" }));
    fireEvent.click(cancel);
    const dlg2 = await screen.findByRole("alertdialog");
    fireEvent.click(within(dlg2).getAllByRole("button").at(-1)!);
    await waitFor(() => expect(r.calls("frappe.desk.form.save.cancel")).toHaveLength(1));
    await waitFor(() => expect(within(toolbar()).getByRole("button", { name: "Amend" })).toBeTruthy());
  });

  it("FRP.r4.7 the Activity tab: the record's communications; the rights-gated comment box is History's (record.5, 7.2)", async () => {
    mount({}, {});
    await ready();
    fireEvent.mouseDown(document.querySelector("[data-page-tab='activity']") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-record-activity]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector("[data-record-activity] [data-sf-comment-box]")).toBeNull();
    fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(document.querySelector("[data-record-history] [data-sf-comment-box]")).toBeTruthy());
  });

  const seedComments = (raw: ReturnType<typeof createFixtureTransport>) => {
    for (const [name, owner] of [["C-own", "sm@x.test"], ["C-other", "omar@x.test"]]) {
      raw.store.comments.set(name, { doctype: "Comment", name, comment_type: "Comment", reference_doctype: "Ticket", reference_name: "TCK-1", content: `<p>${name} body</p>`, owner, creation: T, modified: T });
    }
  };
  const commentButtons = (id: string) => {
    const li = document.getElementById(`comment-${id}`) as HTMLElement | null;
    return li ? [...li.querySelectorAll("button[aria-label]")].map((b) => b.getAttribute("aria-label")) : null;
  };

  it("FRP.r4.8 History comments: Edit on your own comment only; Delete for a System Manager (delete on Comment); none while rights are unknown", async () => {
    mountSayr({ seed: seedComments, session: { user: "sm@x.test", roles: ["System Manager"] } });
    await waitFor(() => expect(document.querySelector("[data-page-tab='history']")).toBeTruthy());
    fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(commentButtons("C-own")).toBeTruthy());
    expect(commentButtons("C-own")).toEqual(expect.arrayContaining(["Edit", "Delete"]));
    expect(commentButtons("C-other")).not.toContain("Edit");
    expect(commentButtons("C-other")).toContain("Delete");
    cleanup();
    mountSayr({ seed: (raw) => { seedComments(raw); raw.store.comments.get("C-other")!.owner = "someone@x.test"; }, session: { user: "someone@x.test" } });
    await waitFor(() => expect(document.querySelector("[data-page-tab='history']")).toBeTruthy());
    fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
    await waitFor(() => expect(document.getElementById("comment-C-other")).toBeTruthy());
    expect(commentButtons("C-other")).not.toContain("Edit");
    expect(commentButtons("C-other")).not.toContain("Delete");
    expect(document.querySelector("[data-page-tab-panel] [data-sf-comment-box]")).toBeNull();
  });

  it("FRP.r4.9 a workflow state's edit lock does not hide the lifecycle transitions (the server's list decides)", async () => {
    const locked: WorkflowInfo = { ...WF, states: WF.states.map((st) => ({ ...st, allow_edit: "Supervisor" })) };
    mountSayr({ workflow: locked });
    await waitFor(() => expect(card("lifecycle")?.textContent).toContain("Complete"));
    await waitFor(() => expect(within(toolbar()).getByRole("button", { name: /Actions/ })).toBeTruthy());
  });

  it("FRP.r4.10 phone: the Actions sit in the toolbar row while clean; with unsaved edits they step aside for Save", async () => {
    setWidth(390);
    mountSayr({ props: { viewFirst: false } });
    await waitFor(() => expect(within(toolbar()).getByRole("button", { name: /Actions/ })).toBeTruthy());
    const subject = await waitFor(() => screen.getByLabelText(/Subject/) as HTMLInputElement);
    fireEvent.change(subject, { target: { value: "Printer jams twice" } });
    fireEvent.blur(subject);
    await waitFor(() => expect(within(toolbar()).queryByRole("button", { name: /Actions/ })).toBeNull());
    expect(within(toolbar()).getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("FRP.r4.11 menu={false}: no ⋯ entry, so the standalone Customize button stays", async () => {
    mountSayr({ props: { menu: false } });
    await waitFor(() => expect(card("assignment")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Customize sections" })).toBeTruthy();
  });

  const seedOwnTodo = (user: string) => (raw: ReturnType<typeof createFixtureTransport>) => {
    raw.store.todos.set("TD-own", { doctype: "ToDo", name: "TD-own", allocated_to: user, reference_type: "Ticket", reference_name: "TCK-1", status: "Open", description: "Mine", owner: "Administrator", creation: T, modified: T });
  };
  const assignCard = () => card("assignment") as HTMLElement | null;
  it("FRP.r4.12 (E10) own assignment: Done / Remove with known rights; read-only (no Add / Done / Remove) while rights are unknown or sections.readOnly", async () => {
    mountSayr({ seed: seedOwnTodo("omar@x.test"), session: { user: "omar@x.test", roles: ["System Manager"] } });
    await waitFor(() => expect(assignCard()?.querySelector("[aria-label^='Remove']")).toBeTruthy());
    cleanup();
    mountSayr({ seed: seedOwnTodo("omar@x.test"), session: { user: "omar@x.test" } });
    await waitFor(() => expect(assignCard()?.textContent).toContain("omar"));
    await new Promise((r) => setTimeout(r, 50));
    expect(assignCard()!.querySelectorAll("button").length).toBe(0);
    cleanup();
    mountSayr({ seed: seedOwnTodo("omar@x.test"), session: { user: "omar@x.test", roles: ["System Manager"] }, props: { sections: { readOnly: true } } });
    await waitFor(() => expect(assignCard()?.textContent).toContain("omar"));
    await new Promise((r) => setTimeout(r, 50));
    expect(assignCard()!.querySelectorAll("button").length).toBe(0);
  });

  it("FRP.r4.13 ⋯ Remind Me: offered with known rights, left out while rights are unknown", async () => {
    mountSayr();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    expect((await screen.findAllByRole("menuitem")).some((m) => (m.textContent ?? "").includes("Remind Me"))).toBe(true);
    cleanup();
    mountSayr({ session: { user: "someone@x.test" } });
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    const items = (await screen.findAllByRole("menuitem")).map((m) => m.textContent ?? "");
    expect(items.some((x) => x.includes("Remind Me"))).toBe(false);
  });
});
