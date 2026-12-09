import "/home/frappe/sfui-dev/rc6-form/showcase/src/index.css";
import "/home/frappe/sfui-dev/rc6-form/styles/glass.css";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider, PageHeader, FieldDesigner, type FieldDesignerAdapter, type DesignerItem, type DesignerState } from "@ui";
import { FrappeProvider, FrappeTypeForm, createFrappeClient, type FamilyDescriptor } from "@ui/frappe";
import { createFixtureTransport } from "/home/frappe/sfui-dev/rc6-form/src/frappe/testing";

const T = "2026-11-10 09:00:00.000000";
const ALL = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }];
const REGISTRY = {
  name: "Ticket Type", autoname: "field:type_name", title_field: "type_name", permissions: ALL,
  fields: [
    { fieldname: "type_name", fieldtype: "Data", label: "Name", reqd: 1 },
    { fieldname: "type_name_ar", fieldtype: "Data", label: "Arabic Name" },
    { fieldname: "icon", fieldtype: "Data", label: "Icon" },
    { fieldname: "color", fieldtype: "Data", label: "Color" },
    { fieldname: "description", fieldtype: "Small Text", label: "Description" },
    { fieldname: "type_doctype", fieldtype: "Link", label: "Records DocType", options: "DocType", read_only: 1 },
    { fieldname: "enabled", fieldtype: "Check", label: "Enabled", default: "1" },
    { fieldname: "configuration_section", fieldtype: "Section Break", label: "Configuration" },
    { fieldname: "lifecycle", fieldtype: "Link", label: "Linked Lifecycle", options: "Sear Lifecycle" },
    { fieldname: "sla_policy", fieldtype: "Link", label: "SLA Policy", options: "Sear SLA Policy" },
    { fieldname: "configuration_column", fieldtype: "Column Break" },
    { fieldname: "assignment_profile", fieldtype: "Link", label: "Assignment Profile", options: "Sear Assignment Profile" },
    { fieldname: "wizard_mode", fieldtype: "Check", label: "Wizard Mode" },
  ],
};
const PARENT = { name: "Ticket", autoname: "TKT-.#####", permissions: ALL, fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }] };
const typeDt = (name: string) => ({ name, autoname: "hash", permissions: ALL, fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }] });
const row = (doctype: string, name: string, extra: Record<string, unknown>) => ({ doctype, name, owner: "Administrator", creation: T, modified: T, docstatus: 0, ...extra });
const t = createFixtureTransport({
  meta: { "Ticket Type": [REGISTRY], Ticket: [PARENT], "Ticket Refund Request": [typeDt("Ticket Refund Request")] } as never,
  docs: { "Ticket Type": [row("Ticket Type", "Refund Request", { type_name: "Refund Request", type_name_ar: "طلب استرداد", icon: "receipt", color: "blue", type_doctype: "Ticket Refund Request", enabled: 1, description: "Money back", wizard_mode: 0 })] } as never,
});
const client = createFrappeClient({ transport: t });
const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const FAMILY: FamilyDescriptor = { parent: "Ticket", registry: "Ticket Type", labelField: "type_name", labelArField: "type_name_ar" };
const f = (id: string, extra: Partial<DesignerItem> = {}): DesignerItem => ({ id, kind: "field", label: id, ...extra });
function adapter(): FieldDesignerAdapter {
  let cur: DesignerState = { items: [f("title", { label: "Title", native: true, fieldtype: "Data" }), { id: "s1", kind: "section_break", label: "Refund Set", source: "Refund Set" }, f("amount", { label: "Amount", fieldtype: "Currency", source: "Refund Set" })] };
  return { load: async () => cur, listFieldSets: async () => [], fieldsOf: async () => [], makeTab: (label) => ({ id: "@tab::" + label, kind: "tab_break", label, own: true }), save: async (items) => (cur = { items }) };
}
const ad = adapter();
const name = new URLSearchParams(location.search).get("new") ? undefined : "Refund Request";
function App() {
  return (
    <div className="p-6 md:p-8 space-y-6">
      <PageHeader title={name ?? "New Ticket Type"} onBack={() => {}} backLabel="Ticket Types" />
      <FrappeTypeForm family={FAMILY} name={name}
        designer={(doctype, { wizard, onPendingChange }) => (
          <FieldDesigner adapter={ad} wizard={wizard} onPendingChange={onPendingChange} className="sf-glass rounded-2xl p-6"
            labels={{ fdTitle: { en: "Ticket form", ar: "نموذج التذكرة" }, fdDescription: { en: "Fields added on this type", ar: "الحقول المضافة" } }} />
        )} />
    </div>
  );
}
const lang = (localStorage.getItem("sf-lang") as "en" | "ar") || "en";
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={{ user: "Administrator", roles: ["System Manager"] }}>
    <ThemeProvider defaultLanguage={lang}><App /></ThemeProvider></FrappeProvider></QueryClientProvider>);
