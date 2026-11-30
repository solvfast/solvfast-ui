// R3 loading delay (RESPLIST): the rows are requested whatever order the meta and List View Settings answer in.
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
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
