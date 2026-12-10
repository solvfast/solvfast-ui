/**
 * 0.12.0-record.5 — in-rail evidence for the Assign atoms (#12–20 of rc-artifacts/record5-ledger/sidebar-parity-record5.tsv):
 * FrappeRecordPage (and SayrRecordPage for the Sayr ToDo note) mounted on the SIMULATOR (createFixtureTransport +
 * withSimulatedSidebar + userGroupFixture + sayrHandlers — never a real site). Every outcome is asserted THROUGH the
 * rail's Assignment card [data-rail-card="assignment"]: the request sent (store.calls), what the card then shows, and the
 * gate applied. Request shapes follow Frappe 15.110 assign_to.py / assign_to.js.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, configure as configureTL, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import todoEn from "./fixtures/real-15.110/todo.en.json";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, FrappeError, type FrappeTransport } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { frappeKeys, type DocPerm, type DocTypeMeta, type FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, sayrHandlers, simScenario, type SimulatedPermissions } from "../src/frappe/testing";
import { userGroupFixture, withSimulatedSidebar } from "../src/frappe/testing/handlers/sidebar";
import { USER_GROUP_MEMBERS_METHOD } from "../src/frappe/record";
import { FrappeRecordPage } from "../src/frappe";
import { SayrRecordPage } from "../src/sayr";
import { defaultMessages } from "../src/theme/messages";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); configureTL({ asyncUtilTimeout: 5000 }); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const m = defaultMessages.en;
const T = "2026-11-02 09:00:00.000000";
const docsOf = (x: unknown) => (x as { docs: DocTypeMeta[] }).docs;
const ALL = { read: 1, write: 1, create: 1, delete: 1, share: 1, print: 1, export: 1, report: 1 } as const;
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, ...ALL },
  { role: "Visit Writer", permlevel: 0, ...ALL },
  { role: "Visit Reader", permlevel: 0, read: 1 },
];
const VISIT: DocTypeMeta = {
  name: "Site Visit", autoname: "hash", title_field: "subject", permissions: PERMS,
  fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 }],
} as DocTypeMeta;
const person = (u: string) => ({ doctype: "User", name: u, email: u, full_name: `${u.split("@")[0]} Q`, first_name: u.split("@")[0], enabled: 1, user_type: "System User", modified: T, creation: T });
const USERS = [person("sara@example.com"), person("lina@example.com"), person("omar@example.com"), person("nadia@example.com")] as FrappeDoc[];
const GROUPS = { "Field Team": ["lina@example.com", "omar@example.com", "nadia@example.com"] };
const others = { "lina@example.com": { roles: ["Visit Writer"] }, "omar@example.com": { roles: ["Visit Writer"] }, "nadia@example.com": { roles: ["Visit Writer"] } };
const WRITER = simScenario.fullAccess("sara@example.com", ["Visit Writer"], { fullName: "Sara Q", users: others });
const READER = simScenario.readOnly("sara@example.com", ["Visit Reader"], { fullName: "Sara Q", users: others });
const DOCINFO = "frappe.desk.form.load.get_docinfo";

type Opts = { permissions?: SimulatedPermissions; todos?: { user: string; description?: string }[]; sayrNote?: string };
function site(o: Opts = {}) {
  const ug = userGroupFixture(GROUPS, { stamp: T });
  const base = createFixtureTransport({
    meta: { "Site Visit": [VISIT], ToDo: docsOf(todoEn), ...ug.meta },
    docs: { User: USERS, ...ug.docs, "Site Visit": [{ doctype: "Site Visit", name: "SV-1", subject: "Riyadh depot", owner: "sara@example.com", modified: T, creation: T, docstatus: 0, workflow_state: "New" }] as FrappeDoc[] },
  }, {
    permissions: o.permissions ?? WRITER,
    handlers: o.sayrNote !== undefined ? sayrHandlers({ assignmentNote: o.sayrNote, doctypes: { "Site Visit": { lifecycle: {
      states: [{ key: "new", en: "New", ar: "جديد", phase: "open" }, { key: "done", en: "Done", ar: "تم", phase: "closed" }],
      transitions: [{ key: "close", from: "new", to: "done", en: "Close" }],
    } } } }) : undefined,
  });
  const t = withSimulatedSidebar(base);
  // ToDos seeded before the page reads (docinfo.assignments are the open ToDos)
  for (const [i, x] of (o.todos ?? []).entries()) {
    t.store.todos.set(`TD-${i}`, { doctype: "ToDo", name: `TD-${i}`, allocated_to: x.user, reference_type: "Site Visit", reference_name: "SV-1", status: "Open", description: x.description ?? "Check the depot", owner: "omar@example.com", assigned_by: "omar@example.com", modified: T, creation: T });
  }
  // a switch that makes a method fail until cleared (the request is still counted)
  const down = new Map<string, () => Error>();
  const transport = Object.assign(((method, args) => {
    const fail = down.get(method);
    return fail ? Promise.reject(fail()) : t(method, args);
  }) as FrappeTransport, t);
  return { t, down, client: createFrappeClient({ transport, files: t.files }) };
}
type Site = ReturnType<typeof site>;
function mount(s: Site, page: "frappe" | "sayr" = "frappe") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ses = s.t.store.session!;
  render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={s.client} queryClient={qc} session={{ user: ses.user, fullName: ses.fullName, roles: ses.roles }}>
        <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
          {page === "sayr" ? <SayrRecordPage doctype="Site Visit" name="SV-1" onBack={() => {}} /> : <FrappeRecordPage doctype="Site Visit" name="SV-1" onBack={() => {}} />}
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
  return qc;
}
const calls = (s: Site, method: string) => s.t.store.calls.filter((c) => c.method === method);
const card = () => document.querySelector<HTMLElement>('[data-rail-card="assignment"]');
const railCard = () => waitFor(() => { const c = card(); if (!c?.querySelector("[data-sidebar-section='assign']")) throw new Error("no assignment card yet"); return c!; });
const openTodos = (s: Site) => [...s.t.store.todos.values()].filter((x) => x.reference_name === "SV-1" && x.status === "Open");
/** Open "Add to ToDo" from the rail card. */
async function openDialog() {
  const c = await railCard();
  fireEvent.click(await waitFor(() => within(c).getByRole("button", { name: m.sbAssignAdd as string })));
  return screen.findByTestId("sf-assign-dialog");
}
const confirm = (dlg: HTMLElement) => fireEvent.click(within(dlg).getByRole("button", { name: m.recAssignConfirm }));
const added = (s: Site) => waitFor(() => { const c = calls(s, "frappe.desk.form.assign_to.add"); if (!c.length) throw new Error("no assign_to.add"); return c[c.length - 1].args; });
const pills = (dlg: HTMLElement) => within(dlg).queryAllByRole("button", { name: /^Remove / }).map((b) => b.getAttribute("aria-label")!.replace(/^Remove /, ""));

describe("R5.inrail.assign — the Assign atoms through FrappeRecordPage's rail (simulator)", () => {
  it("R5.inrail.#12 Add to ToDo: several System Users found with search_link; assign_to.add carries them; the card then lists them", async () => {
    const s = site();
    mount(s);
    const dlg = await openDialog();
    fireEvent.click(await within(dlg).findByRole("option", { name: /lina Q/ }));
    // System Users, enabled — searched through search_link on User (assign_to.js)
    const search = calls(s, "frappe.desk.search.search_link").find((c) => c.args.doctype === "User")!;
    expect(search).toBeTruthy();
    expect(JSON.stringify(search.args.filters)).toMatch(/user_type[\s\S]*System User/);
    fireEvent.click(await within(dlg).findByRole("option", { name: /omar Q/ }));
    confirm(dlg);
    const a = await added(s);
    expect(a).toMatchObject({ doctype: "Site Visit", name: "SV-1" });
    expect(JSON.parse(String(a.assign_to))).toEqual(["lina@example.com", "omar@example.com"]);
    await waitFor(() => expect(card()!.textContent).toMatch(/lina Q[\s\S]*omar Q|omar Q[\s\S]*lina Q/));
    expect(openTodos(s).map((x) => x.allocated_to).sort()).toEqual(["lina@example.com", "omar@example.com"]);
  });

  it("R5.inrail.#13 Assign to me: the session user is assigned (assign_to.add with the user) and listed in the card", async () => {
    const s = site();
    mount(s);
    const dlg = await openDialog();
    fireEvent.click(within(dlg).getByRole("checkbox", { name: m.recAssignToMe }));
    expect(pills(dlg)).toEqual(["Sara Q"]);
    confirm(dlg);
    expect(JSON.parse(String((await added(s)).assign_to))).toEqual(["sara@example.com"]);
    await waitFor(() => expect(within(card()!).getByRole("button", { name: /^Done: / })).toBeTruthy()); // own assignment → Done
  });

  it("R5.inrail.#14 details: Complete By (DS calendar), Priority (DS select) and Comment are sent and stored on the ToDo", async () => {
    const s = site();
    mount(s);
    const dlg = await openDialog();
    fireEvent.click(await within(dlg).findByRole("option", { name: /lina Q/ }));
    fireEvent.click(within(dlg).getByLabelText(m.recAssignDue));
    const day = (await screen.findAllByRole("gridcell")).find((c) => c.textContent === "15")!;
    fireEvent.click(within(day).queryByRole("button") ?? day);
    fireEvent.keyDown(within(dlg).getByRole("combobox", { name: m.recAssignPriority }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: m.recPriorityHigh }));
    await act(() => Promise.resolve());
    fireEvent.change(within(dlg).getByLabelText(m.recAssignDescription), { target: { value: "Bring the gate key" } });
    confirm(dlg);
    const a = await added(s);
    expect(a).toMatchObject({ priority: "High", description: "Bring the gate key" });
    expect(String(a.date)).toMatch(/^\d{4}-\d{2}-15$/);
    await waitFor(() => expect(openTodos(s)).toHaveLength(1));
    expect(openTodos(s)[0]).toMatchObject({ allocated_to: "lina@example.com", priority: "High", description: "Bring the gate key" });
    await waitFor(() => expect(card()!.textContent).toContain("Bring the gate key"));
  });

  it("R5.inrail.#15 Comment prefilled: the title field on a Frappe page; Sayr's record_page todo_description (as plain text) on a Sayr page", async () => {
    const s = site();
    mount(s);
    let dlg = await openDialog();
    expect((within(dlg).getByLabelText(m.recAssignDescription) as HTMLTextAreaElement).value).toBe("Riyadh depot");
    fireEvent.click(await within(dlg).findByRole("option", { name: /omar Q/ }));
    confirm(dlg);
    expect((await added(s)).description).toBe("Riyadh depot");
    cleanup();
    const s2 = site({ sayrNote: "<p>Call the <b>customer</b> first</p>" });
    mount(s2, "sayr");
    await waitFor(() => expect(calls(s2, "sear_product.apis.tickets.tickets.record_page").length).toBeGreaterThan(0));
    await waitFor(() => expect(document.querySelector("[data-rail-card='lifecycle'] [data-lifecycle-rail]")).toBeTruthy());
    dlg = await openDialog();
    expect((within(dlg).getByLabelText(m.recAssignDescription) as HTMLTextAreaElement).value).toBe("Call the customer first");
  });

  it("R5.inrail.#16 Assign To User Group: the group's members (read as Desk does, limit 20) REPLACE the users; assign_to.add carries them", async () => {
    const s = site();
    mount(s);
    const dlg = await openDialog();
    fireEvent.click(within(dlg).getByRole("checkbox", { name: m.recAssignToMe }));
    const box = within(within(dlg).getByTestId("sf-assign-group")).getByRole("combobox");
    fireEvent.focus(box);
    fireEvent.click(await screen.findByRole("option", { name: /^Field Team/ }));
    await waitFor(() => expect(calls(s, USER_GROUP_MEMBERS_METHOD).filter((c) => c.args.doctype === "User Group Member")).toHaveLength(1));
    expect(calls(s, USER_GROUP_MEMBERS_METHOD).find((c) => c.args.doctype === "User Group Member")!.args).toMatchObject({ parent_doctype: "User Group", filters: JSON.stringify({ parent: "Field Team" }), limit: 20 });
    await waitFor(() => expect(pills(dlg)).toEqual(["lina@example.com", "omar@example.com", "nadia@example.com"]));
    confirm(dlg);
    expect(JSON.parse(String((await added(s)).assign_to))).toEqual(["lina@example.com", "omar@example.com", "nadia@example.com"]);
    await waitFor(() => expect(openTodos(s)).toHaveLength(3));
  });

  it("R5.inrail.#17 the dialog lists the current assignees ('Currently assigned') from the same docinfo the card shows", async () => {
    const s = site({ todos: [{ user: "lina@example.com" }] });
    mount(s);
    await waitFor(() => expect(card()?.textContent).toContain("lina Q"));
    const dlg = await openDialog();
    const existing = within(dlg).getByTestId("sf-assign-existing");
    expect(existing.textContent).toContain(m.recAssignCurrent);
    expect(existing.textContent).toContain("lina Q");
    expect(existing.textContent).not.toContain("omar Q");
  });

  it("R5.inrail.#18 Done on the session user's own assignment: assign_to.close (assign_to = the user); the ToDo closes and leaves the card; no Done on someone else's", async () => {
    const s = site({ todos: [{ user: "sara@example.com" }, { user: "lina@example.com" }] });
    mount(s);
    const c = await railCard();
    const done = await waitFor(() => within(c).getAllByRole("button", { name: /^Done: / }));
    expect(done).toHaveLength(1); // only the own assignment
    fireEvent.click(done[0]);
    await waitFor(() => expect(calls(s, "frappe.desk.form.assign_to.close")).toHaveLength(1));
    expect(calls(s, "frappe.desk.form.assign_to.close")[0].args).toMatchObject({ doctype: "Site Visit", name: "SV-1", assign_to: "sara@example.com" });
    await waitFor(() => expect(within(card()!).queryByRole("button", { name: /^Done: / })).toBeNull());
    expect(openTodos(s).map((x) => x.allocated_to)).toEqual(["lina@example.com"]);
    expect([...s.t.store.todos.values()].find((x) => x.allocated_to === "sara@example.com")!.status).toBe("Closed");
  });

  it("R5.inrail.#19 Remove: a writer removes anyone (assign_to.remove → the card drops them); a reader only their own", async () => {
    const s = site({ todos: [{ user: "lina@example.com" }] });
    mount(s);
    await waitFor(() => expect(card()?.textContent).toContain("lina Q"));
    fireEvent.click(await waitFor(() => within(card()!).getByRole("button", { name: "Remove lina Q" })));
    await waitFor(() => expect(calls(s, "frappe.desk.form.assign_to.remove")).toHaveLength(1));
    expect(calls(s, "frappe.desk.form.assign_to.remove")[0].args).toMatchObject({ doctype: "Site Visit", name: "SV-1", assign_to: "lina@example.com" });
    await waitFor(() => expect(card()!.textContent).not.toContain("lina Q"));
    expect(openTodos(s)).toHaveLength(0);
    cleanup();
    // known read-only rights (no write): Remove only on the own assignment (assign_to.js:358)
    const r = site({ permissions: READER, todos: [{ user: "lina@example.com" }, { user: "sara@example.com" }] });
    mount(r);
    await waitFor(() => expect(card()?.textContent).toContain("lina Q"));
    await waitFor(() => expect(within(card()!).getByRole("button", { name: "Remove sara Q" })).toBeTruthy());
    expect(within(card()!).queryByRole("button", { name: "Remove lina Q" })).toBeNull();
    // and a reader may still assign (assign_to.add checks read only)
    expect(within(card()!).getByRole("button", { name: m.sbAssignAdd as string })).toBeTruthy();
  });

  it("R5.inrail.#20 a failed get_docinfo re-read is said in the rail (with Retry), never read as 'nobody assigned'", async () => {
    const s = site({ todos: [{ user: "lina@example.com" }] });
    const qc = mount(s);
    await waitFor(() => expect(card()?.textContent).toContain("lina Q"));
    s.down.set(DOCINFO, () => new FrappeError("Internal Server Error", 500, "Exception", { kind: "server" }));
    await act(async () => { await qc.invalidateQueries({ queryKey: frappeKeys.docinfo("Site Visit", "SV-1") }); });
    const line = await waitFor(() => { const e = document.querySelector<HTMLElement>("[data-rail-load-error]"); if (!e) throw new Error("no rail error"); return e; });
    expect(line.getAttribute("role")).toBe("alert");
    expect(card()!.textContent).toContain("lina Q");
    expect(card()!.textContent).not.toContain(m.recAssignNone);
    s.down.delete(DOCINFO);
    fireEvent.click(line.querySelector("[data-rail-retry]")!);
    await waitFor(() => expect(document.querySelector("[data-rail-load-error]")).toBeNull());
    expect(card()!.textContent).toContain("lina Q");
  });
});
