/**
 * 0.12.0-record.5 (record stream, D) — Frappe document actions EXECUTED on FrappeRecordPage over the simulator
 * (createFixtureTransport: savedocs Submit / cancel / insert of the amendment; never a real site), on a desktop and a
 * phone width: draft → Submit → submitted → Cancel → cancelled → Amend → a new draft; a role without submit / cancel; a
 * DocType that is not submittable; unknown rights. Each step asserts the stored docstatus, the actions offered and the
 * displayed state. These are Frappe's document actions (docstatus) — NOT Sayr lifecycle transitions (record5-record
 * R5.lc), which never appear here.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeRecordPage } from "../src/frappe";
import { polyfills } from "./helpers/form-harness";

const realMatchMedia = window.matchMedia;
beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); window.matchMedia = realMatchMedia; MENU_ITEMS.clear(); });

/** The viewport: `(min-width: N)` queries answer for this width (phone: 390). */
function viewport(width: number) {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const matches = m ? (width >= Number(m[2])) !== !!m[1] : false;
    return { media: q, matches, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
}

const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, amend: 1 },
  { role: "Clerk", permlevel: 0, read: 1, write: 1, create: 1 },
];
const META = (submittable: boolean): DocTypeMeta => ({
  name: "Expense Claim", autoname: "hash", title_field: "subject", is_submittable: submittable ? 1 : 0, permissions: PERMS,
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "amount", fieldtype: "Currency", label: "Amount" },
    // Frappe adds it to every submittable DocType (the amendment's link to the cancelled original)
    ...(submittable ? [{ fieldname: "amended_from", fieldtype: "Link", label: "Amended From", options: "Expense Claim", read_only: 1 as const, no_copy: 1 as const }] : []),
  ],
});
const DOC = (docstatus = 0) => ({ doctype: "Expense Claim", name: "EC-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus, subject: "Taxi", amount: 40 } as FrappeDoc);

type Who = "manager" | "clerk" | "unknown";
function mount(o: { who?: Who; submittable?: boolean; docstatus?: number; width?: number; onAlert?: (m: { message: string }) => void; noServerAlerts?: boolean } = {}) {
  viewport(o.width ?? 1280);
  const who = o.who ?? "manager";
  const raw = createFixtureTransport({ meta: { "Expense Claim": [META(o.submittable ?? true)] }, docs: { "Expense Claim": [DOC(o.docstatus)] } },
    who === "unknown" ? {} : { permissions: { user: who === "manager" ? "Administrator" : "clerk@x.test", roles: [who === "manager" ? "System Manager" : "Clerk"] } });
  // unknown rights: no roles in the session and no server-evaluated docinfo.permissions (rule 9)
  const transport = who === "unknown" ? (async (m: string, a: Record<string, unknown>) => {
    const r = await raw(m, a) as { docinfo?: Record<string, unknown> };
    if (r?.docinfo) delete r.docinfo.permissions;
    return r as never;
  }) : o.noServerAlerts ? (async (m: string, a: Record<string, unknown>) => {
    const r = await raw(m, a) as { _server_messages?: unknown };
    if (r) delete r._server_messages;
    return r as never;
  }) : raw;
  const session = who === "unknown" ? { user: "someone@x.test" } : who === "manager" ? { user: "Administrator", roles: ["System Manager"] } : { user: "clerk@x.test", roles: ["Clerk"] };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} session={session} onAlert={o.onAlert}>
          <FrappeRecordPage doctype="Expense Claim" name="EC-1" onBack={() => {}} viewFirst={false} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  const stored = (name = "EC-1") => raw.store.docs.get("Expense Claim")?.get(name);
  const calls = (m: string) => raw.store.calls.filter((c) => c.method === m);
  return { raw, stored, calls };
}

const header = () => document.querySelector("[data-record-header]") as HTMLElement;
const ready = async () => {
  await waitFor(() => expect(header()).toBeTruthy());
  await waitFor(() => expect(document.querySelector("[data-form-fields]")).toBeTruthy());
};
const action = (name: string) => screen.queryAllByRole("button", { name }).filter((b) => !b.closest("[role='alertdialog']"));
/** The document actions offered (enabled): the toolbar's buttons and the record ⋯ menu's items (a phone puts Cancel there). */
const MENU_ITEMS = new Set<string>();
const offered = () => ["Save", "Submit", "Cancel", "Amend"].filter((n) => action(n).some((b) => !b.hasAttribute("disabled")) || MENU_ITEMS.has(n));
/** Open the record ⋯ menu, read its enabled items, close it. */
async function readMenu() {
  MENU_ITEMS.clear();
  const trigger = screen.queryAllByRole("button", { name: "Menu" })[0];
  if (!trigger) return;
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.keyDown(trigger, { key: "Enter" });
  const menu = await screen.findByRole("menu");
  for (const it of within(menu).queryAllByRole("menuitem")) if (it.getAttribute("aria-disabled") !== "true" && !it.hasAttribute("data-disabled")) MENU_ITEMS.add((it.textContent ?? "").trim());
  fireEvent.keyDown(menu, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
}
/** Run an action: its toolbar button, else its ⋯ menu item. */
async function run(name: string) {
  const b = action(name).find((x) => !x.hasAttribute("disabled"));
  if (b) { fireEvent.click(b); return; }
  const trigger = screen.getAllByRole("button", { name: "Menu" })[0];
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.keyDown(trigger, { key: "Enter" });
  const menu = await screen.findByRole("menu");
  fireEvent.click(within(menu).getByRole("menuitem", { name }));
}
const confirm = async () => {
  const dlg = await screen.findByRole("alertdialog");
  fireEvent.click(within(dlg).getAllByRole("button").at(-1)!);
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
};
const subjectInput = () => screen.queryByLabelText(/Subject/) as HTMLInputElement | null;

for (const [label, width] of [["desktop", 1280], ["phone", 390]] as const) {
  describe(`R5.submit (${label}) — Frappe document actions executed on the record page`, () => {
    it(`R5.submit.flow.${label} draft → Submit → submitted → Cancel → cancelled → Amend → a new draft; docstatus, actions and the shown state follow each step`, async () => {
      const s = mount({ width });
      await ready();
      // draft: Submit offered (no unsaved change); the header says Draft
      await waitFor(() => expect(within(header()).getByText("Draft")).toBeTruthy());
      await waitFor(() => expect(offered()).toContain("Submit"));
      await readMenu();
      expect(offered()).not.toContain("Cancel");
      expect(offered()).not.toContain("Amend");
      fireEvent.click(action("Submit")[0]);
      await confirm();
      await waitFor(() => expect(Number(s.stored()?.docstatus)).toBe(1));
      expect(s.calls("frappe.desk.form.save.savedocs").filter((c) => (c.args as { action?: string }).action === "Submit")).toHaveLength(1);
      // submitted: the header follows, Cancel offered, no Submit / Save, the fields locked
      await waitFor(() => expect(within(header()).getByText("Submitted")).toBeTruthy());
      await waitFor(async () => { await readMenu(); expect(offered()).toContain("Cancel"); });
      expect(offered()).not.toContain("Submit");
      expect(offered()).not.toContain("Save");
      const locked = subjectInput();
      expect(locked instanceof HTMLInputElement ? locked.readOnly || locked.disabled : true).toBe(true);
      await run("Cancel");
      await confirm();
      await waitFor(() => expect(Number(s.stored()?.docstatus)).toBe(2));
      expect(s.calls("frappe.desk.form.save.cancel")).toHaveLength(1);
      // cancelled: the header follows; Amend is the one action
      await waitFor(() => expect(within(header()).getByText("Cancelled")).toBeTruthy());
      await waitFor(async () => { await readMenu(); expect(offered()).toContain("Amend"); });
      expect(offered()).not.toContain("Cancel");
      expect(offered()).not.toContain("Submit");
      await run("Amend");
      // the amendment: a local draft copy (amended_from) — saved, it is EC-1-1 at docstatus 0, and the original stays cancelled
      await waitFor(async () => { await readMenu(); expect(offered()).toContain("Save"); });
      await run("Save");
      await waitFor(() => expect(s.stored("EC-1-1")).toBeTruthy());
      expect(Number(s.stored("EC-1-1")!.docstatus)).toBe(0);
      expect(s.stored("EC-1-1")!.amended_from).toBe("EC-1");
      expect(Number(s.stored()!.docstatus)).toBe(2);
      // the page now shows the amendment, a draft: Submit offered again
      expect(within(header()).getByText("#EC-1-1")).toBeTruthy();
      expect(within(header()).queryByText("Cancelled")).toBeNull();
      await waitFor(() => expect(within(header()).getByText("Draft")).toBeTruthy());
      await waitFor(async () => { await readMenu(); expect(offered()).toContain("Submit"); });
      // data integrity: the page follows the document on screen — a comment added in History now lands on EC-1-1, and the
      // rail's sections read EC-1-1 (not the cancelled original)
      if (width >= 768) {
        await waitFor(() => expect(document.querySelector("[data-rail-footer]")).toBeTruthy());
      }
      await waitFor(() => expect(document.querySelector("[data-page-tab='history']")).toBeTruthy());
      fireEvent.mouseDown(document.querySelector("[data-page-tab='history']") as HTMLElement);
      const ta = await waitFor(() => { const x = document.querySelector("[data-page-tab-panel] [data-sf-comment-box] textarea") as HTMLTextAreaElement | null; if (!x) throw new Error("no box"); return x; });
      fireEvent.change(ta, { target: { value: "After the amendment" } });
      fireEvent.click(within(document.querySelector("[data-page-tab-panel] [data-sf-comment-box]") as HTMLElement).getByRole("button", { name: "Comment" }));
      await waitFor(() => expect(s.calls("frappe.desk.form.utils.add_comment")).toHaveLength(1));
      expect(s.calls("frappe.desk.form.utils.add_comment")[0].args).toMatchObject({ reference_doctype: "Expense Claim", reference_name: "EC-1-1" });
      const stored = [...s.raw.store.comments.values()].filter((c) => c.content === "After the amendment" || String(c.content).includes("After the amendment"));
      expect(stored.map((c) => c.reference_name)).toEqual(["EC-1-1"]);
      // nothing the page reads after the save asks for the cancelled original's docinfo / comments
      const after = s.raw.store.calls.slice(s.raw.store.calls.findIndex((c) => c.method === "frappe.client.insert" || (c.method === "frappe.desk.form.save.savedocs" && JSON.stringify(c.args).includes("EC-1-1"))));
      expect(after.filter((c) => /docinfo|add_comment|get_list/.test(c.method) && JSON.stringify(c.args).includes('"EC-1"'))).toHaveLength(0);
    }, 30_000);

    it(`R5.submit.perm.${label} a role with write but no submit / cancel: Save only on the draft; nothing on the submitted record; no request sent`, async () => {
      const s = mount({ who: "clerk", width });
      await ready();
      await waitFor(() => expect(within(header()).getByText("Draft")).toBeTruthy());
      await new Promise((r) => setTimeout(r, 30));
      await readMenu();
      expect(offered()).not.toContain("Submit");
      cleanup();
      const s2 = mount({ who: "clerk", width, docstatus: 1 });
      await ready();
      await waitFor(() => expect(within(header()).getByText("Submitted")).toBeTruthy());
      await new Promise((r) => setTimeout(r, 30));
      await readMenu();
      expect(offered()).not.toContain("Cancel");
      expect(offered()).not.toContain("Save");
      for (const x of [s, s2]) {
        expect(x.calls("frappe.desk.form.save.savedocs").filter((c) => (c.args as { action?: string }).action === "Submit")).toHaveLength(0);
        expect(x.calls("frappe.desk.form.save.cancel")).toHaveLength(0);
      }
    }, 20_000);

    it(`R5.submit.plain.${label} a DocType that is not submittable: Save only — no Submit / Cancel / Amend; the header has no docstatus words`, async () => {
      mount({ submittable: false, width });
      await ready();
      await new Promise((r) => setTimeout(r, 30));
      await readMenu();
      expect(offered()).not.toContain("Submit");
      expect(offered()).not.toContain("Cancel");
      expect(offered()).not.toContain("Amend");
      expect(within(header()).queryByText("Submitted")).toBeNull();
      expect(within(header()).queryByText("Draft")).toBeNull();
    });

    it(`R5.submit.unknown.${label} unknown rights: no Submit, Cancel, Amend or Save offered (fail closed); nothing sent`, async () => {
      const s = mount({ who: "unknown", width });
      await waitFor(() => expect(header()).toBeTruthy());
      await new Promise((r) => setTimeout(r, 50));
      await readMenu();
      expect(offered()).toEqual([]);
      expect(s.calls("frappe.desk.form.save.savedocs")).toHaveLength(0);
    });
  });
}

describe("R5.alerts — one alert per document action (the server's when it sent one, else the form's)", () => {
  for (const noServerAlerts of [false, true]) {
    it(`R5.alerts.${noServerAlerts ? "fallback" : "server"} Save, Submit and Cancel each show exactly ONE alert${noServerAlerts ? " (response without _server_messages: the form's)" : " (savedocs / cancel answer their own, save.py:47 / :60)"}`, async () => {
      const alerts: string[] = [];
      const s = mount({ onAlert: (m) => alerts.push(String(m.message)), noServerAlerts });
      await ready();
      await waitFor(() => expect(subjectInput()).toBeTruthy());
      fireEvent.change(subjectInput()!, { target: { value: "Taxi home" } });
      await waitFor(() => expect(action("Save").some((b) => !b.hasAttribute("disabled"))).toBe(true));
      fireEvent.click(action("Save").find((b) => !b.hasAttribute("disabled"))!);
      await waitFor(() => expect(s.stored()?.subject).toBe("Taxi home"));
      await waitFor(() => expect(alerts).toEqual(["Saved"]));
      await waitFor(() => expect(action("Submit").some((b) => !b.hasAttribute("disabled"))).toBe(true));
      fireEvent.click(action("Submit")[0]);
      await confirm();
      await waitFor(() => expect(Number(s.stored()?.docstatus)).toBe(1));
      await waitFor(() => expect(alerts).toEqual(["Saved", "Submitted"]));
      await waitFor(async () => { await readMenu(); expect(offered()).toContain("Cancel"); });
      await run("Cancel");
      await confirm();
      await waitFor(() => expect(Number(s.stored()?.docstatus)).toBe(2));
      await waitFor(() => expect(alerts).toHaveLength(3));
      await new Promise((r) => setTimeout(r, 50));
      expect(alerts).toEqual(["Saved", "Submitted", "Cancelled"]);
    });
  }
});
