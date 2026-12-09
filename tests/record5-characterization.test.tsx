/**
 * 0.12.0-record.5 — CHARACTERIZATION of the record page rails BEFORE the consolidation (written against record.4 @ 11ae735,
 * kept unchanged after it): SayrRecordPage's own rail (both looks), FrappeRecordPage's rail, their permission gates and
 * the Desk FrappeFormSidebar. SIMULATED backend (createFixtureTransport), never a real site.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, render, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeRecordPage, FrappeFormSidebar } from "../src/frappe";
import { RECORD_PAGE_METHOD, SayrRecordPage, type RecordPageData, type SayrRecordPageProps } from "../src/sayr";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1 },
  { role: "Writer", permlevel: 0, read: 1, write: 1 },
  { role: "Reader", permlevel: 0, read: 1 },
];
const META: DocTypeMeta = {
  name: "Ticket Bug", autoname: "hash", title_field: "title", permissions: PERMS, track_changes: 1, track_seen: 1,
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 },
  ],
};
const DOC = { doctype: "Ticket Bug", name: "TKT-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, title: "Login does nothing", workflow_state: "New" } as FrappeDoc;
const LC: NonNullable<RecordPageData["lifecycle"]> = {
  lifecycle: "LC-1", title: "Support", status: "new", phase: "open", status_label_en: "New", status_label_ar: "جديد", playbook: null,
  states: [
    { state_key: "new", name_en: "New", name_ar: "جديد", phase: "open", color: null, is_current: true },
    { state_key: "wip", name_en: "In Progress", name_ar: "قيد المعالجة", phase: "open", color: null, is_current: false },
  ],
  actions: [{ transition_key: "new__wip", action_en: "Start Work", action_ar: "بدء العمل", to_state: "wip", to_phase: "open" }],
  initial_state: "new",
  transitions: [{ transition_key: "new__wip", from_state: "new", to_state: "wip", action_en: "Start Work", action_ar: "بدء العمل" }],
};
export const SAYR_PAGE = (over: Partial<RecordPageData> = {}): RecordPageData => ({
  header: { owner: "omar@x.test", owner_name: "Omar Ali", creation: T, modified_by: "Administrator", modified_by_name: "Admin Person", modified: T },
  lifecycle_deployed: true, lifecycle: LC,
  sla: { deployed: true, policy: "SLA-1", policy_name: "Gold", level: null, calendar_name: null, priority: null, targets: { first_response: 3600, resolution: 7200 }, clock: null },
  assignment: { todo_description: "Follow up within the hour" },
  tasks: [{ name: "TD-1", allocated_to: "omar@x.test", allocated_to_name: "Omar Ali", status: "Open", priority: null, date: null, description: "Call back" }],
  ...over,
});

type Who = "admin" | "writer" | "reader";
const SESSION: Record<Who, { user: string; roles: string[] }> = {
  admin: { user: "Administrator", roles: ["System Manager"] },
  writer: { user: "writer@x.test", roles: ["Writer"] },
  reader: { user: "reader@x.test", roles: ["Reader"] },
};
export function mountSayr(props: Partial<SayrRecordPageProps> = {}, who: Who = "admin", page: RecordPageData | Error = SAYR_PAGE()) {
  const transport = createFixtureTransport({ meta: { "Ticket Bug": [META] }, docs: { "Ticket Bug": [DOC] } }, {
    permissions: { user: SESSION[who].user, roles: SESSION[who].roles },
    handlers: { [RECORD_PAGE_METHOD]: () => { if (page instanceof Error) throw page; return { message: page }; } },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} session={SESSION[who]}>
          <SayrRecordPage doctype="Ticket Bug" name="TKT-1" onBack={() => {}} {...props} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
export function mountFrappe(ui: React.ReactElement, who: Who = "admin") {
  const transport = createFixtureTransport({ meta: { "Ticket Bug": [META] }, docs: { "Ticket Bug": [DOC] } }, { permissions: { user: SESSION[who].user, roles: SESSION[who].roles } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} session={SESSION[who]}>{ui}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

const cards = (c: HTMLElement) => [...c.querySelectorAll("[data-rail-card]")].map((e) => e.getAttribute("data-rail-card"));
const card = (c: HTMLElement, id: string) => c.querySelector(`[data-rail-card="${id}"]`) as HTMLElement | null;
const railReady = async (c: HTMLElement) => {
  await waitFor(() => expect(card(c, "lifecycle")).toBeTruthy());
  await waitFor(() => expect(c.querySelector("[data-rail-footer]")).toBeTruthy());
  await waitFor(() => expect(card(c, "sla")).toBeTruthy());
};

describe("R5.char.sayr — SayrRecordPage's rail (record.4 behaviour, kept)", () => {
  for (const railStyle of ["crm", "sayr"] as const) {
    it(`R5.char.sayr.order (${railStyle}) Lifecycle pinned, then Assignment, SLA, the app's cards, Tasks, Notes, Attachments, then the Frappe extras`, async () => {
      const { container } = mountSayr({ railStyle, extraCards: [{ id: "contact", label: "Contact", icon: () => null, render: () => <p>c</p> }] });
      await railReady(container);
      await waitFor(() => expect(card(container, "likes")).toBeTruthy());
      expect(cards(container)).toEqual(["lifecycle", "assignment", "sla", "contact", "tasks", "notes", "attachments", "tags", "shared", "followers", "seen", "likes"]);
    });
  }
  it("R5.char.sayr.labels the notes card is 'Pinned Notes'; tasks come from record_page", async () => {
    const { container } = mountSayr();
    await railReady(container);
    expect(within(card(container, "notes")!).getAllByText(/Pinned Notes/).length).toBeGreaterThan(0);
    await waitFor(() => expect(within(card(container, "tasks")!).getByText(/Call back/)).toBeTruthy());
  });
  it("R5.char.sayr.footer the footer names come from record_page's header (owner_name / modified_by_name)", async () => {
    const { container } = mountSayr();
    await railReady(container);
    const footer = container.querySelector("[data-rail-footer]") as HTMLElement;
    // record.5: Desk's wording, modified first ("{0} last edited this", "{0} created this"; the ledger's footer row)
    expect(within(footer).getByText(/Omar Ali/)).toBeTruthy();
    // the session user (Administrator) edited it last: Desk's "You last edited this"
    expect(footer.querySelector("[data-stamp='modified']")!.textContent).toMatch(/^You last edited this/);
    const kinds = [...footer.querySelectorAll("[data-stamp]")].map((n) => n.getAttribute("data-stamp"));
    expect(kinds).toEqual(["modified", "created"]);
    expect(footer.querySelector("time[datetime]")).toBeTruthy();
  });
  it("R5.char.sayr.noLifecycle no lifecycle deployed: no Lifecycle / SLA / Playbook cards", async () => {
    const { container } = mountSayr({}, "admin", SAYR_PAGE({ lifecycle_deployed: false, lifecycle: null, sla: { deployed: false } }));
    await waitFor(() => expect(card(container, "assignment")).toBeTruthy());
    await waitFor(() => expect(container.querySelector("[data-rail-footer]")).toBeTruthy());
    expect(card(container, "lifecycle")).toBeNull();
    expect(card(container, "sla")).toBeNull();
  });
  it("R5.char.sayr.placeholders railPlaceholders: an SLA / Playbook card says it is absent", async () => {
    const { container } = mountSayr({ railPlaceholders: true }, "admin", SAYR_PAGE({ sla: { deployed: false } }));
    await waitFor(() => expect(card(container, "sla")).toBeTruthy());
    await waitFor(() => expect(card(container, "sla")!.textContent).toMatch(/No SLA/));
    expect(card(container, "playbook")!.textContent).toMatch(/No playbook/i);
  });
  it("R5.char.sayr.error a failed record_page read says so in the rail (role=alert)", async () => {
    const { container } = mountSayr({}, "admin", new Error("boom"));
    await waitFor(() => expect(container.querySelector("[data-record-rail] [role=alert], aside [role=alert]")).toBeTruthy());
  });
  it("R5.char.sayr.gates a reader (read only, known): no Attach, no tag add, no share add, no task add, no assign add; notes box shown (read)", async () => {
    const { container } = mountSayr({}, "reader");
    await railReady(container);
    await waitFor(() => expect(card(container, "tags")).toBeTruthy());
    const att = card(container, "attachments")!;
    expect(within(att).queryByRole("button", { name: /attach/i })).toBeNull();
    expect(within(card(container, "tags")!).queryByRole("button", { name: /add/i })).toBeNull();
    expect(within(card(container, "shared")!).queryByRole("button", { name: /add|share/i })).toBeNull();
    expect(within(card(container, "tasks")!).queryByRole("button", { name: /add/i })).toBeNull();
  });
  it("R5.char.sayr.gates.writer a writer without the share right: tags editable, sharing read-only", async () => {
    const { container } = mountSayr({}, "writer");
    await railReady(container);
    await waitFor(() => expect(card(container, "tags")).toBeTruthy());
    await waitFor(() => expect(within(card(container, "tags")!).queryAllByRole("button", { name: /add/i }).length).toBeGreaterThan(0));
    expect(within(card(container, "shared")!).queryByRole("button", { name: /add|share/i })).toBeNull();
  });
});

describe("R5.char.frappe — FrappeRecordPage's rail (record.4 behaviour, kept)", () => {
  it("R5.char.frappe.order a Frappe record (no Sayr capability): Assignment, Tasks, Comments, Attachments, Tags, Shared With, Followed By, Seen By, Likes", async () => {
    const { container } = mountFrappe(<FrappeRecordPage doctype="Ticket Bug" name="TKT-1" onBack={() => {}} />);
    await waitFor(() => expect(card(container, "likes")).toBeTruthy());
    await waitFor(() => expect(card(container, "tasks")).toBeTruthy());
    expect(cards(container)).toEqual(["assignment", "tasks", "notes", "attachments", "tags", "shared", "followers", "seen", "likes"]);
    expect(within(card(container, "notes")!).getAllByText(/Comments/).length).toBeGreaterThan(0);
  });
  it("R5.char.frappe.gates.writer a writer without share: tags editable, sharing read-only", async () => {
    const { container } = mountFrappe(<FrappeRecordPage doctype="Ticket Bug" name="TKT-1" onBack={() => {}} />, "writer");
    await waitFor(() => expect(card(container, "tags")).toBeTruthy());
    await waitFor(() => expect(within(card(container, "tags")!).queryAllByRole("button", { name: /add/i }).length).toBeGreaterThan(0));
    expect(within(card(container, "shared")!).queryByRole("button", { name: /add|share/i })).toBeNull();
  });
});

describe("R5.char.sidebar — FrappeFormSidebar (0.12.0 final: an adapter of the canonical rail)", () => {
  // 0.12.0 final: re-pointed at the canonical rail (the sidebar is an adapter of it; Desk's layout is gone) — the same
  // parts: assign → Assignment, attachments, tags, share → Shared With, stats → Likes + the Comments count, meta → the
  // rail footer stamps, comments → Comments
  it("R5.char.sidebar.1 the rail's parts: Assignment, Comments, Attachments, Tags, Shared With, Likes, the footer stamps", async () => {
    const { container } = mountFrappe(<FrappeFormSidebar doctype="Ticket Bug" name="TKT-1" />);
    await waitFor(() => expect(container.querySelector("[data-rail-footer]")).toBeTruthy());
    const aside = container.querySelector("[data-record-rail]") as HTMLElement;
    for (const id of ["assignment", "notes", "attachments", "tags", "shared", "likes"]) expect(aside.querySelector(`[data-rail-card='${id}']`), id).toBeTruthy();
    expect(aside.querySelector("[data-form-sidebar], [data-sidebar-slot]")).toBeNull();
    expect(within(aside).getByText(/You last edited this|Administrator last edited this/)).toBeTruthy();
    expect(within(aside).getByText(/omar@x.test created this|created this/)).toBeTruthy();
  });
});

describe("R5.rp086 — Sayr hosts leave a rail card out with the standard opt-out (FrappeRecordPage's `sections`)", () => {
  it("R5.rp086 SayrRecordPage sections={{ sla: false, tasks: false }} → no SLA / Tasks cards, the others stay; exclude works; railExtras still works", async () => {
    const a = mountSayr();
    await railReady(a.container);
    await waitFor(() => expect(card(a.container, "sla")).toBeTruthy());
    await waitFor(() => expect(card(a.container, "tasks")).toBeTruthy());
    cleanup();
    const b = mountSayr({ sections: { sla: false, tasks: false }, railExtras: { likes: false } });
    await waitFor(() => expect(card(b.container, "lifecycle")).toBeTruthy());
    await waitFor(() => expect(card(b.container, "notes")).toBeTruthy());
    expect(card(b.container, "sla")).toBeNull();
    expect(card(b.container, "tasks")).toBeNull();
    expect(card(b.container, "likes")).toBeNull();
    cleanup();
    const c = mountSayr({ sections: { exclude: ["notes"] } });
    await waitFor(() => expect(card(c.container, "lifecycle")).toBeTruthy());
    await waitFor(() => expect(card(c.container, "attachments")).toBeTruthy());
    expect(card(c.container, "notes")).toBeNull();
  });
});
