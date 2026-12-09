/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). `moved` rows whose cited test did not assert the row's
 * own outcome through the new location: here each goes through the PUBLIC SayrRecordPage (now a configuration over
 * FrappeRecordFrame + useFrappeRecordSections + lifecycleCards/*) on the SIMULATOR (`createFixtureTransport` +
 * `sayrHandlers` + `withSimulatedSidebar`):
 *   RP-078 the Playbook card (checklist of the current status): open_checklist read, a tick sends tick_step with the
 *          checklist / step / done and the card follows; no ticking for a reader (can_tick false);
 *   RP-080 the Pinned Notes card is the record's comments: listed from docinfo, a new note → add_comment for this record.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src";
import { createFrappeClient, FrappeProvider, type DocPerm, type DocTypeMeta, type FrappeDoc } from "../src/frappe";
import { BUILTIN_FIXTURE_META, createFixtureTransport, sayrHandlers, withSimulatedSidebar, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import { OPEN_CHECKLIST_METHOD, SayrRecordPage, TICK_STEP_METHOD } from "../src/sayr";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const ALL = { read: 1, write: 1, create: 1, delete: 1, select: 1, report: 1, export: 1, import: 1, print: 1, email: 1, share: 1 } as const;
const CASE: DocTypeMeta = {
  name: "Case", autoname: "hash", title_field: "title",
  permissions: [
    { role: "System Manager", permlevel: 0, ...ALL },
    { role: "Agent", permlevel: 0, read: 1, write: 1, create: 1, email: 1, print: 1, report: 1, select: 1, share: 1 },
    { role: "Viewer", permlevel: 0, read: 1, select: 1 },
  ] as DocPerm[],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 }],
};
const USER_META: DocTypeMeta = { ...BUILTIN_FIXTURE_META.User[0], permissions: [{ role: "System Manager", permlevel: 0, ...ALL }, { role: "Desk User", permlevel: 0, select: 1, read: 1 }] as DocPerm[] };
const T = "2026-11-02 09:00:00.000000";
const users = [["ann@x", "Ann Agent"], ["vic@x", "Vic Viewer"]].map(([name, full_name]) => ({ doctype: "User", name, email: name, full_name, first_name: full_name, user_type: "System User", enabled: 1 })) as unknown as FrappeDoc[];

function site(perm: SimulatedPermissions, canTick = true): FixtureTransport {
  const base = createFixtureTransport({
    meta: { Case: [CASE], User: [USER_META] },
    docs: { User: users, Case: [{ doctype: "Case", name: "C-1", title: "Leaking pipe", owner: "ann@x", creation: T, modified: T, modified_by: "ann@x", docstatus: 0, workflow_state: "Triage" }] as FrappeDoc[] },
  }, {
    permissions: perm, now: () => new Date("2026-11-08T10:00:00Z"),
    handlers: { ...sayrHandlers({ canTick, doctypes: { Case: { lifecycle: {
      states: [{ key: "triage", en: "Triage", ar: "فرز", phase: "open" }, { key: "done", en: "Done", ar: "تم", phase: "closed" }],
      transitions: [{ key: "finish", from: "triage", to: "done", en: "Finish" }],
      playbooks: { triage: { title: "Triage checklist", steps: ["Call the customer", { title: "Book a plumber", instruction: "Within 4 hours" }] } },
    } } } }) },
  });
  return withSimulatedSidebar(base);
}
function mount(t: FixtureTransport) {
  const client = createFrappeClient({ transport: t, files: t.files, session: t.store.session });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={client} queryClient={qc} session={t.store.session} serverMessages={false}>
        <ThemeProvider defaultLanguage="en" storageKeys={null}>
          <SayrRecordPage doctype="Case" name="C-1" onBack={() => {}} />
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
}
const callsOf = (t: FixtureTransport, method: string) => t.store.calls.filter((c) => c.method === method).map((c) => c.args);
const railCard = (id: string) => waitFor(() => { const c = document.querySelector<HTMLElement>(`[data-rail-card="${id}"]`); if (!c) throw new Error(`no rail card ${id}`); return c; }, { timeout: 4000 });

describe("FP.RP-078 Sayr Playbook card (checklist of the current status) — through SayrRecordPage", () => {
  it("FP.RP-078.tick the current status's checklist is read (open_checklist {doctype, name}); ticking a step sends tick_step {checklist, step, done 1} and the card shows it done", async () => {
    const t = site({ user: "ann@x", roles: ["Agent"] });
    mount(t);
    const c = await railCard("playbook");
    await waitFor(() => expect(c.textContent).toContain("Call the customer"));
    expect(c.textContent).toContain("Book a plumber");
    expect(callsOf(t, OPEN_CHECKLIST_METHOD)[0]).toMatchObject({ doctype: "Case", name: "C-1" });
    const boxes = within(c).getAllByRole("checkbox");
    expect(boxes.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(boxes[0]);
    await waitFor(() => expect(callsOf(t, TICK_STEP_METHOD)).toHaveLength(1));
    const sent = callsOf(t, TICK_STEP_METHOD)[0] as Record<string, unknown>;
    expect(sent.checklist).toBe("CL-Case:C-1:triage");
    expect(sent.step).toBe("Case:C-1:triage-0");
    expect(Number(sent.done)).toBe(1);
    await waitFor(() => expect(within(c).getAllByRole("checkbox")[0].getAttribute("aria-checked")).toBe("true"));
    expect(within(c).getAllByRole("checkbox")[1].getAttribute("aria-checked")).toBe("false");
  });
  it("FP.RP-078.reader a reader (no write) sees the steps but cannot tick: the boxes are disabled and no tick_step is ever sent", async () => {
    const t = site({ user: "vic@x", roles: ["Viewer"] });
    mount(t);
    const c = await railCard("playbook");
    await waitFor(() => expect(c.textContent).toContain("Call the customer"));
    const boxes = within(c).getAllByRole("checkbox");
    expect(boxes.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(boxes[0]);
    expect(callsOf(t, TICK_STEP_METHOD)).toHaveLength(0);
  });
});

describe("FP.RP-080 Sayr Pinned Notes card — the record's comments, through SayrRecordPage", () => {
  it("FP.RP-080 titled Pinned Notes; lists the record's comments (docinfo); a new note → add_comment {reference_doctype, reference_name, content} and it is listed", async () => {
    const t = site({ user: "ann@x", roles: ["Agent"] });
    t.store.comments.set("CM-1", { doctype: "Comment", name: "CM-1", comment_type: "Comment", reference_doctype: "Case", reference_name: "C-1", content: "Customer called twice", owner: "ann@x", creation: T, comment_email: "ann@x", published: 0 });
    mount(t);
    const c = await railCard("notes");
    expect(c.textContent).toContain("Pinned Notes");
    await waitFor(() => expect(c.textContent).toContain("Customer called twice"));
    const ta = within(c).getByRole("textbox", { name: "Comment" });
    fireEvent.change(ta, { target: { value: "Plumber booked for 3 pm" } });
    fireEvent.keyDown(ta, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(callsOf(t, "frappe.desk.form.utils.add_comment")).toHaveLength(1));
    expect(callsOf(t, "frappe.desk.form.utils.add_comment")[0]).toMatchObject({ reference_doctype: "Case", reference_name: "C-1", content: "Plumber booked for 3 pm", comment_email: "ann@x" });
    await waitFor(() => expect(c.textContent).toContain("Plumber booked for 3 pm"));
  });
});
