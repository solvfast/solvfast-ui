// R3 loading delay (RESPLIST): the rows are requested whatever order the meta and List View Settings answer in.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider } from "../src";
import { FrappeProvider, createFrappeClient, useFrappeList, type DocMeta, type FrappeTransport } from "../src/frappe";

afterEach(() => cleanup());
const TASK = { name: "Task", title_field: "subject", fields: [{ fieldname: "subject", label: "Subject", fieldtype: "Data", in_list_view: 1 }] } as unknown as DocMeta;
const deferred = () => { let resolve!: () => void; const p = new Promise<void>((r) => { resolve = r; }); return { p, resolve }; };

function HookList() {
  const f = useFrappeList({ doctype: "Task" });
  const { quickFilterFields, loadOptions, ...data } = f.listProps;
  return <ListView key={f.ready ? "r" : "m"} viewKey="Task" storage={null} quickFilterFields={quickFilterFields} loadOptions={loadOptions} {...data} />;
}

describe("first load ordering", () => {
  it.each(["settings-after-meta", "meta-after-settings"])("%s: rows are requested and shown", async (order) => {
    const meta = deferred(), settings = deferred();
    const calls: string[] = [];
    const transport: FrappeTransport = async (method, args) => {
      calls.push(method);
      if (method === "frappe.desk.form.load.getdoctype") { await meta.p; return { docs: [TASK], user_settings: "{}" }; }
      if (method === "frappe.desk.listview.get_list_settings") { await settings.p; return { message: null }; }
      if (method === "frappe.desk.reportview.get") { const fields = JSON.parse(String(args.fields)) as string[]; return { message: { keys: fields, values: [fields.map((f) => (f.endsWith("name") || f === "name" ? "T-1" : f.endsWith("subject") ? "Visa" : null))], user_info: {} } }; }
      if (method === "frappe.desk.reportview.get_count") return { message: 1 };
      return { message: [] };
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}><FrappeProvider client={createFrappeClient({ transport })}><HookList /></FrappeProvider></QueryClientProvider></ThemeProvider>);
    const [first, second] = order === "settings-after-meta" ? [meta, settings] : [settings, meta];
    first.resolve();
    await new Promise((r) => setTimeout(r, 50));
    second.resolve();
    await waitFor(() => expect(calls).toContain("frappe.desk.reportview.get"), { timeout: 2000 });
    await waitFor(() => expect(document.body.textContent).toContain("Visa"));
    expect(calls.filter((c) => c === "frappe.desk.reportview.get")).toHaveLength(1);
  });
});

describe("R3 loading causes 1–3", () => {
  const LEAD = { name: "Lead", title_field: "subject", modified: "2026-11-01 10:00:00.000000", fields: [
    { fieldname: "subject", label: "Subject", fieldtype: "Data", in_list_view: 1 },
    { fieldname: "contact", label: "Contact", fieldtype: "Link", options: "Contact", in_list_view: 1 },
  ] } as unknown as DocMeta;
  const CONTACT = { name: "Contact", title_field: "full_name", show_title_field_in_link: 1, fields: [{ fieldname: "full_name", label: "Full Name", fieldtype: "Data" }] } as unknown as DocMeta;
  function mountLead(transport: FrappeTransport, linkTitleDoctypes?: string[]) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Hook = () => { const f = useFrappeList({ doctype: "Lead" }); const { quickFilterFields, loadOptions, ...data } = f.listProps; return <ListView key={f.ready ? "r" : "m"} viewKey="Lead" storage={null} layout="table" quickFilterFields={quickFilterFields} loadOptions={loadOptions} {...data} />; };
    return render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}><FrappeProvider client={createFrappeClient({ transport })} linkTitleDoctypes={linkTitleDoctypes}><Hook /></FrappeProvider></QueryClientProvider></ThemeProvider>);
  }
  const rowsOf = (args: Record<string, unknown>) => { const fields = JSON.parse(String(args.fields)) as string[]; return { message: { keys: fields, values: [fields.map((f) => (/\bname$/.test(f) ? "L-1" : /subject$/.test(f) ? "Visa" : /contact$/.test(f) ? "C-9" : null))], user_info: {} } }; };

  it("cause 1: the rows do not wait for the link target's meta; the title arrives beside them", async () => {
    localStorage.clear();
    const target = deferred(); const calls: string[] = [];
    mountLead(async (method, args) => {
      calls.push(`${method}:${String(args.doctype ?? "")}`);
      if (method === "frappe.desk.form.load.getdoctype") { if (args.doctype === "Contact") { await target.p; return { docs: [CONTACT] }; } return { docs: [LEAD], user_settings: "{}" }; }
      if (method === "frappe.desk.listview.get_list_settings") return { message: null };
      if (method === "frappe.desk.reportview.get") return rowsOf(args);
      if (method === "frappe.desk.reportview.get_count") return { message: 1 };
      if (method === "frappe.client.get_list" && args.doctype === "Contact") return { message: [{ name: "C-9", full_name: "Sara Q" }] };
      return { message: [] };
    }, ["Contact"]);
    await waitFor(() => expect(document.body.textContent).toContain("C-9")); // the rows, with the link's name
    expect(calls).toContain("frappe.desk.reportview.get:Lead");
    target.resolve();
    await waitFor(() => expect(document.body.textContent).toContain("Sara Q"));
    expect(calls.filter((c) => c.startsWith("frappe.desk.reportview.get:"))).toHaveLength(1);
  });

  it("cause 3: a repeat visit asks for the rows from the stored meta and revalidates it (cached_timestamp → use_cache)", async () => {
    localStorage.clear();
    const handler = (hold?: Promise<void>, seen: Record<string, unknown>[] = []): FrappeTransport => async (method, args) => {
      if (method === "frappe.desk.form.load.getdoctype") { seen.push(args); if (hold) await hold; return args.cached_timestamp === LEAD.modified ? { message: "use_cache", user_settings: "{}" } : { docs: [LEAD], user_settings: "{}" }; }
      if (method === "frappe.desk.listview.get_list_settings") return { message: null };
      if (method === "frappe.desk.reportview.get") { seen.push({ rows: true }); return rowsOf(args); }
      if (method === "frappe.desk.reportview.get_count") return { message: 1 };
      return { message: [] };
    };
    const first = mountLead(handler());
    await waitFor(() => expect(document.body.textContent).toContain("Visa"));
    first.unmount(); cleanup();
    const hold = deferred(); const seen: Record<string, unknown>[] = [];
    mountLead(handler(hold.p, seen));
    // the meta request is still unanswered, yet the rows were asked for and shown
    await waitFor(() => expect(document.body.textContent).toContain("Visa"));
    expect(seen[0]).toMatchObject({ doctype: "Lead", cached_timestamp: LEAD.modified });
    expect(seen.some((x) => x.rows)).toBe(true);
    hold.resolve();
  });
});
