/** 0.11.0-rc.3 round 2 — list fixes from the P36 real-site run: DS-C1 Link titles (`show_title_field_in_link`, Desk
 *  list_view.js:203-245, 814-817). SIMULATED backend (the simulator joins `<link>.<field>` as Frappe 15's db_query). */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { FrappeListView, FrappeProvider, createFrappeClient } from "../src/frappe";
import { createFixtureTransport } from "../src/frappe/testing";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";

afterEach(cleanup);
const SM = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 };
const CONTACT: DocTypeMeta = { name: "SFUI Contact", autoname: "hash", title_field: "contact_name", show_title_field_in_link: 1, permissions: [SM],
  fields: [{ fieldname: "contact_name", fieldtype: "Data", label: "Contact Name" }] } as DocTypeMeta;
const LEAD: DocTypeMeta = { name: "SFUI Lead", autoname: "hash", permissions: [SM],
  fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject", in_list_view: 1 }, { fieldname: "contact", fieldtype: "Link", options: "SFUI Contact", label: "Contact", in_list_view: 1 }] } as DocTypeMeta;
const T = "2026-11-02 09:00:00.000000";
const site = () => createFixtureTransport({
  meta: { "SFUI Lead": [LEAD], "SFUI Contact": [CONTACT] },
  docs: {
    "SFUI Contact": [{ doctype: "SFUI Contact", name: "SFUI-CON-0074", contact_name: "SFUI Contact 005", modified: T, creation: T }] as FrappeDoc[],
    "SFUI Lead": [{ doctype: "SFUI Lead", name: "L-1", subject: "Hello", contact: "SFUI-CON-0074", modified: T, creation: T, owner: "u@x.com", docstatus: 0 },
      { doctype: "SFUI Lead", name: "L-2", subject: "No contact", contact: "", modified: T, creation: T, owner: "u@x.com", docstatus: 0 }] as FrappeDoc[],
  },
});
function mount(t: ReturnType<typeof site>, provider: { linkTitleDoctypes?: string[] } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider storageKeys={null}><QueryClientProvider client={qc}><FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "u@x.com", roles: ["System Manager"] }} {...provider}>
    <FrappeListView doctype="SFUI Lead" storage={null} like={false} columnLimit={false} />
  </FrappeProvider></QueryClientProvider></ThemeProvider>);
  return (m: string) => t.store.calls.filter((c) => c.method === m);
}

describe("DS-C1 Link titles in list cells", () => {
  it("R3L.1 with linkTitleDoctypes (Desk boot.link_title_doctypes) a Link column shows the linked record's title, looked up beside the rows (rc.4: the row request does not wait for the target meta)", async () => {
    const calls = mount(site(), { linkTitleDoctypes: ["SFUI Contact"] });
    expect(await screen.findByText("SFUI Contact 005")).toBeTruthy();
    expect(screen.queryByText("SFUI-CON-0074")).toBeNull();
    expect(document.querySelector("[data-link-title]")!.getAttribute("title")).toBe("SFUI-CON-0074");
    const get = calls("frappe.desk.reportview.get").at(-1)!.args;
    expect(String(get.fields)).not.toContain(" as "); // no join: titles come from one lookup on the target
    const lookup = calls("frappe.client.get_list").find((c) => c.args.doctype === "SFUI Contact")!.args;
    expect(String(lookup.fields)).toContain("contact_name");
    expect(String(lookup.filters)).toContain("SFUI-CON-0074");
    expect(calls("frappe.desk.reportview.get")).toHaveLength(1); // titles never cause a second row request
  });
  it("R3L.2 default (no linkTitleDoctypes): names as before, no extra select, no target meta read", async () => {
    const calls = mount(site());
    expect(await screen.findByText("SFUI-CON-0074")).toBeTruthy();
    expect(String(calls("frappe.desk.reportview.get").at(-1)!.args.fields)).not.toContain("contact.contact_name");
    expect(calls("frappe.desk.form.load.getdoctype").map((c) => c.args.doctype)).not.toContain("SFUI Contact");
  });
});

describe("P36 F3 saved filters: never another user's personal filter", () => {
  it("R3L.3 list drops other users' personal rows the server sent; remove refuses an id not listed as own / global (no delete call)", async () => {
    const { createFrappeSavedFilters } = await import("../src/frappe/list/storage");
    const deletes: string[] = [];
    const rows = [
      { name: "LF-1", filter_name: "Mine", for_user: "u@x.com", filters: "[]" },
      { name: "LF-2", filter_name: "Everyone", for_user: "", filters: "[]" },
      { name: "LF-3", filter_name: "Theirs", for_user: "other@x.com", filters: "[]" }, // a server that ignored or_filters
    ];
    const client = {
      getList: async () => rows,
      call: async (m: string, a: Record<string, unknown>) => { if (m === "frappe.client.delete") deletes.push(String(a.name)); return {}; },
    } as never;
    const store = createFrappeSavedFilters(client, { user: "u@x.com", meta: () => undefined, doctype: "SFUI Lead" });
    expect((await store.list("SFUI Lead")).map((f) => f.label)).toEqual(["Mine", "Everyone"]);
    await expect(store.remove("SFUI Lead", "LF-3")).rejects.toThrow(/only your own/);
    expect(deletes).toEqual([]);
    await store.remove("SFUI Lead", "LF-1");
    // rc.4 (owner decision R3): a global filter is removed by authorized administrators only
    await expect(store.remove("SFUI Lead", "LF-2")).rejects.toThrow(/administrator/);
    const admin = createFrappeSavedFilters(client, { user: "u@x.com", meta: () => undefined, doctype: "SFUI Lead", canDeleteGlobal: true });
    await admin.list("SFUI Lead");
    await admin.remove("SFUI Lead", "LF-2");
    expect(deletes).toEqual(["LF-1", "LF-2"]);
  });
});

describe("P36 F2 Workflow allow_edit is enforced on the client (Frappe enforces it only in Desk's JS)", () => {
  it("R3L.4 a user without the state's allow_edit role gets read-only fields; with it, editable", async () => {
    const { FrappeForm } = await import("../src/frappe/form");
    const FLOW: DocTypeMeta = { name: "Flow Note", autoname: "hash", title_field: "title", permissions: [{ ...SM, role: "Sales User" }, SM],
      fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "workflow_state", fieldtype: "Link", options: "Workflow State", label: "State", hidden: 1 }] } as DocTypeMeta;
    const WF = { name: "Flow", document_type: "Flow Note", workflow_state_field: "workflow_state", states: [{ state: "Review", doc_status: "0", allow_edit: "Approver" }], transitions: [] };
    const run = async (roles: string[]) => {
      const t = createFixtureTransport({ meta: { "Flow Note": [FLOW] }, workflows: { "Flow Note": WF as never },
        docs: { "Flow Note": [{ doctype: "Flow Note", name: "FN-1", title: "Plan", docstatus: 0, workflow_state: "Review", modified: T, owner: "u@x.com" }] as FrappeDoc[] } });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const r = render(<ThemeProvider storageKeys={null}><QueryClientProvider client={qc}><FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "u@x.com", roles }}>
        <FrappeForm doctype="Flow Note" name="FN-1" guardUnload={false} />
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
      await screen.findAllByText("Plan");
      const box = [...document.querySelectorAll("input")].find((i) => i.value === "Plan" && !i.readOnly && !i.disabled) ?? null;
      r.unmount();
      return box;
    };
    expect(await run(["Sales User"])).toBeNull(); // Review is editable by Approver only: Title is shown as text
    expect(await run(["Sales User", "Approver"])).not.toBeNull();
  });
});
