/**
 * The SIMULATED reference site behind the Showcase's "Build an app" group: one authored DocType, Service Request, that
 * exercises a complete Frappe form (every common field type, tabs / sections / columns / collapsible, depends_on /
 * mandatory_depends_on / read_only_depends_on, fetch_from, Link + Dynamic Link, a child table with allow_bulk_edit, a
 * Table MultiSelect, submit / cancel / amend, an optional Workflow, print format, a Connections dashboard) and a list of
 * a dozen realistic requests (status, priority, assignments, tags, likes, comment counts) for the List View example.
 * Everything runs in the browser through `createFixtureTransport` (+ the sidebar and submit-rule wrappers): nothing here
 * is evidence of real Frappe behaviour. Showcase / playground only.
 */
import { QueryClient } from "@tanstack/react-query";
import { createFrappeClient, createManualRealtime, toFrappeError, type DocPerm, type DocTypeMeta, type FrappeDoc, type WorkflowInfo } from "@ui/frappe";
import { createFixtureTransport, withSimulatedSidebar, withSubmitRules, type FixtureHandler, type FixtureTransport, type SimulatedPermissions } from "../../../src/frappe/testing";
import { CONTACT, REAL_META, SM, userDocs } from "./sim-site";

export const SR = "Service Request";
const SUPPORT: DocPerm = { role: "Support User", permlevel: 0, read: 1, write: 1, create: 1, report: 1, print: 1, email: 1, share: 1, select: 1, export: 1 };
const VIEWER: DocPerm = { role: "Support Viewer", permlevel: 0, read: 1, report: 1, print: 1, select: 1 };

/** Service Request — authored to exercise a complete Desk form. */
export const SERVICE_REQUEST: DocTypeMeta = {
  name: SR, autoname: "SR-.####", title_field: "subject", image_field: "photo", is_submittable: 1, track_changes: 1, track_seen: 1,
  allow_rename: 1, allow_import: 1, has_web_view: 1, is_published_field: "published", max_attachments: 5, sort_field: "modified", sort_order: "DESC",
  permissions: [SM, { ...SM, permlevel: 1, submit: 0, cancel: 0, amend: 0, create: 0, delete: 0 }, SUPPORT, VIEWER],
  __print_formats: [{ name: "Service Report", print_format_type: "Jinja" }],
  __dashboard: { fieldname: "reference_name", dynamic_links: { reference_name: [SR, "reference_type"] }, non_standard_fieldnames: {}, internal_links: {}, transactions: [{ label: "Follow-up", items: ["ToDo"] }] },
  fields: [
    { fieldname: "details_tab", fieldtype: "Tab Break", label: "Details" },
    { fieldname: "request_section", fieldtype: "Section Break", label: "Request" },
    { fieldname: "subject", fieldtype: "Data", label: "Subject", reqd: 1, in_list_view: 1, in_standard_filter: 1, bold: 1, in_global_search: 1 },
    { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Contact", reqd: 1, in_list_view: 1, in_standard_filter: 1, description: "Link search with \"Create a new Contact\" (Quick Entry)." },
    { fieldname: "customer_name", fieldtype: "Data", label: "Customer name", fetch_from: "customer.full_name", read_only: 1, description: "fetch_from customer.full_name" },
    { fieldname: "category", fieldtype: "Select", label: "Category", options: "\nInstallation\nRepair\nMaintenance\nConsulting", in_standard_filter: 1 },
    { fieldname: "priority", fieldtype: "Select", label: "Priority", options: "Low\nMedium\nHigh\nUrgent", default: "Medium", in_standard_filter: 1 },
    { fieldname: "column_break_req", fieldtype: "Column Break" },
    { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nIn Progress\nOn Hold\nClosed", default: "Open", in_standard_filter: 1 },
    { fieldname: "request_date", fieldtype: "Date", label: "Requested on", default: "Today" },
    { fieldname: "due_by", fieldtype: "Datetime", label: "Due by" },
    { fieldname: "preferred_time", fieldtype: "Time", label: "Preferred visit time" },
    { fieldname: "engineer", fieldtype: "Link", label: "Engineer", options: "User", in_standard_filter: 1 },
    { fieldname: "escalation_section", fieldtype: "Section Break", label: "Escalation", collapsible: 1, collapsible_depends_on: "eval:doc.priority=='Urgent'", description: "Collapsible; opens by itself while Priority is Urgent (collapsible_depends_on)." },
    { fieldname: "is_escalated", fieldtype: "Check", label: "Escalated" },
    { fieldname: "escalation_reason", fieldtype: "Small Text", label: "Escalation reason", depends_on: "eval:doc.is_escalated", mandatory_depends_on: "eval:doc.is_escalated", description: "depends_on + mandatory_depends_on: Escalated" },
    { fieldname: "column_break_esc", fieldtype: "Column Break" },
    { fieldname: "hold_reason", fieldtype: "Data", label: "On-hold reason", depends_on: "eval:doc.status=='On Hold'", mandatory_depends_on: "eval:doc.status=='On Hold'" },
    { fieldname: "customer_po", fieldtype: "Data", label: "Customer PO", read_only_depends_on: "eval:doc.priority=='Low'", description: "read_only_depends_on: Priority is Low" },
    { fieldname: "pricing_tab", fieldtype: "Tab Break", label: "Pricing" },
    { fieldname: "amounts_section", fieldtype: "Section Break", label: "Estimate" },
    { fieldname: "estimated_hours", fieldtype: "Float", label: "Estimated hours", precision: "1" },
    { fieldname: "visits", fieldtype: "Int", label: "Visits" },
    { fieldname: "discount", fieldtype: "Percent", label: "Discount" },
    { fieldname: "duration", fieldtype: "Duration", label: "On-site duration" },
    { fieldname: "column_break_amt", fieldtype: "Column Break" },
    { fieldname: "estimated_cost", fieldtype: "Currency", label: "Estimated cost", options: "currency" },
    { fieldname: "currency", fieldtype: "Link", label: "Currency", options: "Currency", default: "SAR", hidden: 1 },
    { fieldname: "satisfaction", fieldtype: "Rating", label: "Satisfaction", allow_on_submit: 1 },
    { fieldname: "label_color", fieldtype: "Color", label: "Label colour" },
    { fieldname: "parts_section", fieldtype: "Section Break", label: "Parts" },
    { fieldname: "items", fieldtype: "Table", label: "Parts", options: "Service Request Item", allow_bulk_edit: 1, description: "allow_bulk_edit: Download / Upload CSV; paste from a spreadsheet; drag to reorder." },
    { fieldname: "watchers_section", fieldtype: "Section Break", label: "People" },
    { fieldname: "watchers", fieldtype: "Table MultiSelect", label: "Watchers", options: "Service Request Watcher" },
    { fieldname: "contact_email", fieldtype: "Data", label: "Contact email", options: "Email" },
    { fieldname: "column_break_ppl", fieldtype: "Column Break" },
    { fieldname: "contact_phone", fieldtype: "Phone", label: "Contact phone" },
    { fieldname: "site_url", fieldtype: "Data", label: "Site URL", options: "URL" },
    { fieldname: "notes_tab", fieldtype: "Tab Break", label: "Notes" },
    { fieldname: "notes_section", fieldtype: "Section Break", label: "Description" },
    { fieldname: "description", fieldtype: "Text Editor", label: "Description" },
    { fieldname: "resolution", fieldtype: "Small Text", label: "Resolution", allow_on_submit: 1, description: "allow_on_submit: editable after Submit (Update)." },
    { fieldname: "internal_notes", fieldtype: "Long Text", label: "Internal notes", permlevel: 1 },
    { fieldname: "tech_section", fieldtype: "Section Break", label: "Technical", collapsible: 1 },
    { fieldname: "checklist_md", fieldtype: "Markdown Editor", label: "Checklist (Markdown)" },
    { fieldname: "config", fieldtype: "JSON", label: "Device configuration" },
    { fieldname: "script", fieldtype: "Code", label: "Diagnostic script", options: "JavaScript" },
    { fieldname: "site_tab", fieldtype: "Tab Break", label: "Site" },
    { fieldname: "site_heading", fieldtype: "Heading", label: "On-site record" },
    { fieldname: "site_help", fieldtype: "HTML", options: "<p>Attach the site photo and the signed job sheet. <strong>Barcode</strong> = the asset tag.</p>" },
    { fieldname: "photo", fieldtype: "Attach Image", label: "Site photo" },
    { fieldname: "job_sheet", fieldtype: "Attach", label: "Signed job sheet" },
    { fieldname: "signature", fieldtype: "Signature", label: "Customer signature" },
    { fieldname: "column_break_site", fieldtype: "Column Break" },
    { fieldname: "asset_tag", fieldtype: "Barcode", label: "Asset tag" },
    { fieldname: "location", fieldtype: "Geolocation", label: "Site location" },
    { fieldname: "icon", fieldtype: "Icon", label: "Icon" },
    { fieldname: "channel", fieldtype: "Autocomplete", label: "Channel", options: "Phone\nEmail\nWhatsApp\nWalk-in\nPortal" },
    { fieldname: "links_section", fieldtype: "Section Break", label: "Reference" },
    { fieldname: "reference_doctype", fieldtype: "Select", label: "Reference type", options: "\nContact\nUser\nToDo" },
    { fieldname: "reference_docname", fieldtype: "Dynamic Link", label: "Reference", options: "reference_doctype", description: "Dynamic Link: follows Reference type." },
    { fieldname: "published", fieldtype: "Check", label: "Show on the customer portal", description: "With a route, the record is a published web page (See on Website)." },
    { fieldname: "route", fieldtype: "Data", label: "Route", hidden: 1, no_copy: 1 },
    { fieldname: "workflow_state", fieldtype: "Link", label: "Workflow State", options: "Workflow State", hidden: 1, no_copy: 1 },
    { fieldname: "amended_from", fieldtype: "Link", label: "Amended From", options: SR, read_only: 1, no_copy: 1, print_hide: 1 },
  ],
};
export const SR_ITEM: DocTypeMeta = {
  name: "Service Request Item", istable: 1, editable_grid: 1, fields: [
    { fieldname: "part", fieldtype: "Data", label: "Part", reqd: 1, in_list_view: 1, columns: 3 },
    { fieldname: "qty", fieldtype: "Int", label: "Qty", in_list_view: 1, default: "1", columns: 1 },
    { fieldname: "rate", fieldtype: "Currency", label: "Rate", options: "currency", in_list_view: 1, columns: 2 },
    { fieldname: "warranty", fieldtype: "Check", label: "Under warranty", in_list_view: 1, columns: 1 },
    { fieldname: "note", fieldtype: "Small Text", label: "Note" },
  ],
};
export const SR_WATCHER: DocTypeMeta = {
  name: "Service Request Watcher", istable: 1, fields: [{ fieldname: "user", fieldtype: "Link", label: "User", options: "User", in_list_view: 1, reqd: 1 }],
};

/** The optional Frappe Workflow (picker "With a Workflow"): Draft → Pending Approval → Approved (submits) / Rejected. */
export const SR_WORKFLOW: WorkflowInfo = {
  name: "Service Request Approval", document_type: SR, workflow_state_field: "workflow_state",
  states: [
    { state: "Draft", doc_status: "0", allow_edit: "System Manager", style: "Warning" },
    { state: "Pending Approval", doc_status: "0", allow_edit: "System Manager", style: "Primary" },
    { state: "Approved", doc_status: "1", allow_edit: "System Manager", style: "Success" },
    { state: "Rejected", doc_status: "0", allow_edit: "System Manager", style: "Danger" },
  ],
  transitions: [
    { state: "Draft", action: "Send for Approval", next_state: "Pending Approval", allowed: "System Manager", allow_self_approval: 1 },
    { state: "Pending Approval", action: "Approve", next_state: "Approved", allowed: "System Manager", allow_self_approval: 1 },
    { state: "Pending Approval", action: "Reject", next_state: "Rejected", allowed: "System Manager", allow_self_approval: 1 },
    { state: "Rejected", action: "Reopen", next_state: "Draft", allowed: "System Manager", allow_self_approval: 1 },
  ],
};

const T0 = "2026-11-24 09:15:00.000000";
const stamp = (day: number, h: number) => `2026-11-${String(day).padStart(2, "0")} ${String(h).padStart(2, "0")}:10:00.000000`;
const CUSTOMERS: FrappeDoc[] = [
  CONTACT,
  { doctype: "Contact", name: "Faisal Al-Harbi", first_name: "Faisal", last_name: "Al-Harbi", full_name: "Faisal Al-Harbi", company_name: "Najd Facilities", email_id: "faisal@najd.example", status: "Open", owner: "Administrator", modified: T0, creation: T0, docstatus: 0 },
  { doctype: "Contact", name: "Mona Haddad", first_name: "Mona", last_name: "Haddad", full_name: "Mona Haddad", company_name: "Gulf Clinics", email_id: "mona@gulfclinics.example", status: "Open", owner: "Administrator", modified: T0, creation: T0, docstatus: 0 },
  { doctype: "Contact", name: "شركة الريان", first_name: "شركة", last_name: "الريان", full_name: "شركة الريان", company_name: "الريان للتجارة", email_id: "info@alrayan.example", status: "Open", owner: "Administrator", modified: T0, creation: T0, docstatus: 0 },
] as FrappeDoc[];

const SUBJECTS: [string, string, string, string, string][] = [
  // subject, customer, category, priority, status
  ["Chiller not cooling on floor 3", "Faisal Al-Harbi", "Repair", "Urgent", "In Progress"],
  ["Annual HVAC maintenance", "Mona Haddad", "Maintenance", "Medium", "Open"],
  ["Install access-control readers", "Sara Al-Otaibi", "Installation", "High", "Closed"],
  ["صيانة مولد الطاقة الاحتياطي", "شركة الريان", "Maintenance", "High", "Open"],
  ["Fire-alarm panel shows fault 12", "Faisal Al-Harbi", "Repair", "Urgent", "On Hold"],
  ["Network cabling survey", "Mona Haddad", "Consulting", "Low", "Open"],
  ["Replace lobby LED panels", "Sara Al-Otaibi", "Installation", "Medium", "In Progress"],
  ["تركيب كاميرات المراقبة — الفرع الثاني", "شركة الريان", "Installation", "High", "Open"],
  ["Elevator inspection follow-up", "Faisal Al-Harbi", "Maintenance", "Medium", "Closed"],
  ["Water leak in server room", "Mona Haddad", "Repair", "Urgent", "Open"],
  ["UPS battery replacement", "Sara Al-Otaibi", "Repair", "High", "In Progress"],
  ["Quarterly generator load test", "شركة الريان", "Maintenance", "Low", "Open"],
];
const ENGINEERS = ["sara@example.com", "khaled@example.com", "omar@example.com", "lina@example.com"];

/** Twelve requests: SR-0001 draft (full data), SR-0002 submitted, SR-0003 cancelled, the rest drafts. */
export function serviceRequests(): FrappeDoc[] {
  return SUBJECTS.map(([subject, customer, category, priority, status], i) => {
    const n = i + 1;
    const name = `SR-${String(n).padStart(4, "0")}`;
    const docstatus = n === 2 || n === 9 ? 1 : n === 3 ? 2 : 0;
    const eng = ENGINEERS[i % 4];
    const doc: FrappeDoc = {
      doctype: SR, name, subject, customer, customer_name: customer, category, priority, status: docstatus === 2 ? "Closed" : status,
      request_date: `2026-11-${String(10 + i).padStart(2, "0")}`, due_by: `2026-12-${String(1 + i).padStart(2, "0")} 17:00:00`, preferred_time: "10:30:00",
      engineer: eng, estimated_hours: 2 + (i % 5) * 1.5, visits: 1 + (i % 3), discount: i % 4 === 0 ? 10 : 0, estimated_cost: 850 + i * 420, currency: "SAR",
      satisfaction: docstatus === 1 ? 0.8 : 0, contact_email: `ops${n}@example.com`, channel: ["Phone", "Email", "WhatsApp", "Portal"][i % 4],
      is_escalated: priority === "Urgent" ? 1 : 0, escalation_reason: priority === "Urgent" ? "Customer operations are blocked." : undefined,
      hold_reason: status === "On Hold" ? "Waiting for the vendor's replacement board" : undefined,
      description: `<p>${subject}. Reported by the customer's facilities team.</p>`,
      items: [
        { doctype: "Service Request Item", name: `${name}-i1`, idx: 1, part: "Labour (hour)", qty: 2 + (i % 3), rate: 180, warranty: 0, parent: name, parentfield: "items", parenttype: SR },
        { doctype: "Service Request Item", name: `${name}-i2`, idx: 2, part: ["Compressor relay", "Filter set", "Card reader", "Fuel filter"][i % 4], qty: 1, rate: 240 + i * 15, warranty: i % 2, parent: name, parentfield: "items", parenttype: SR },
      ],
      watchers: [{ doctype: "Service Request Watcher", name: `${name}-w1`, idx: 1, user: ENGINEERS[(i + 1) % 4], parent: name, parentfield: "watchers", parenttype: SR }],
      _assign: JSON.stringify([eng]), _user_tags: [",onsite", ",onsite,vip", "", ",warranty"][i % 4], _liked_by: JSON.stringify(i % 3 === 0 ? ["khaled@example.com"] : []),
      _comments: JSON.stringify(i % 2 === 0 ? [{ comment: "Customer called again", by: "sara@example.com", name: `c-${n}` }] : []), _seen: JSON.stringify(["Administrator", eng]),
      owner: ENGINEERS[(i + 2) % 4], modified_by: eng, creation: stamp(10 + i, 9), modified: stamp(18 + (i % 10), 8 + (i % 9)), docstatus, idx: 0,
      ...(n === 1 ? { config: "{\n  \"model\": \"CH-300\",\n  \"setpoint\": 7.5\n}", script: "console.log(readSensor('T3'));", checklist_md: "- [x] Isolate power\n- [ ] Check refrigerant", asset_tag: "AST-778812", label_color: "#7c3aed", reference_doctype: "Contact", reference_docname: "Faisal Al-Harbi", duration: 5400, site_url: "https://najd.example/site/3", contact_phone: "+966 55 010 2030" } : {}),
      ...(n === 1 ? { published: 1, route: "service/sr-0001", _seen: JSON.stringify(["Administrator", "sara@example.com", "khaled@example.com", "omar@example.com"]) } : {}),
      ...(n === 3 ? { status: "Closed" } : {}),
    } as FrappeDoc;
    return doc;
  });
}

export interface RefSiteOptions {
  /** Apply the Service Request Approval workflow. */
  workflow?: boolean;
  /** SIMULATED server-side permissions (omitted: every right, Administrator). */
  permissions?: SimulatedPermissions;
  handlers?: Record<string, FixtureHandler>;
  latency?: number;
  /** The Permissions Playground: Service Request with other DocPerm rows / permlevels (default SERVICE_REQUEST). */
  srMeta?: DocTypeMeta;
  /** The Permissions Playground: another workflow definition (used when `workflow` is true; default SR_WORKFLOW). */
  workflowInfo?: WorkflowInfo;
  /** More simulated users (User records) beyond the simulator's default four + Noor. */
  extraUsers?: string[];
}
/** The host-fed realtime hub (`createManualRealtime`): `emit("list_update" | "progress" | "notification", data)`. */
export type RefRealtime = ReturnType<typeof createManualRealtime>;
export interface RefSite {
  transport: FixtureTransport; client: ReturnType<typeof createFrappeClient>; qc: QueryClient; realtime: RefRealtime;
  /** Add a Notification Log for the session user (then emit "notification" to refresh the bell). */
  notify(subject: string, ref?: { doctype: string; name: string }): void;
  /** Insert one more request straight into the store (the realtime demo: "another user" created it). */
  addRequest(): string;
  /** Seed activity on a request once: two comments (one with a mention), an assignment, an edit (Version rows), a like. */
  seedActivity(name?: string): Promise<void>;
}

/** One fresh simulated reference site (own data + React Query cache). */
export function createReferenceSite(o: RefSiteOptions = {}): RefSite {
  const docs = serviceRequests();
  if (o.workflow) for (const d of docs) d.workflow_state = d.docstatus === 1 ? "Approved" : d.docstatus === 2 ? "Approved" : d.name === "SR-0004" ? "Pending Approval" : d.name === "SR-0006" ? "Rejected" : "Draft";
  const todos: FrappeDoc[] = ["Order the compressor relay", "Confirm the visit window with the customer", "Send the service report"].map((d, i) => ({
    doctype: "ToDo", name: `TD-SR-${i + 1}`, description: `<p>${d}</p>`, status: i === 2 ? "Closed" : "Open", priority: "Medium", reference_type: SR, reference_name: "SR-0001",
    allocated_to: ENGINEERS[i], assigned_by: "Administrator", owner: "Administrator", modified: T0, creation: T0, date: "2026-11-28",
  })) as FrappeDoc[];
  // SIMULATED Notification Log (get_notification_logs / mark_as_read / mark_all_as_read) and a session-expiry probe
  const logs: FrappeDoc[] = [
    { doctype: "Notification Log", name: "NL-3", subject: "<b>Khaled Q</b> assigned you SR-0010: Water leak in server room", document_type: SR, document_name: "SR-0010", type: "Assignment", read: 0, creation: "2026-11-29 16:05:00.000000", from_user: "khaled@example.com", for_user: "Administrator" },
    { doctype: "Notification Log", name: "NL-2", subject: "<b>Sara Q</b> mentioned you in SR-0001", document_type: SR, document_name: "SR-0001", type: "Mention", read: 0, creation: "2026-11-29 11:40:00.000000", from_user: "sara@example.com", for_user: "Administrator" },
    { doctype: "Notification Log", name: "NL-1", subject: "SR-0002 was submitted", document_type: SR, document_name: "SR-0002", type: "Alert", read: 1, creation: "2026-11-28 09:00:00.000000", from_user: "omar@example.com", for_user: "Administrator" },
  ] as FrappeDoc[];
  const followers = new Set<string>(["sara@example.com"]);
  const notifHandlers: Record<string, FixtureHandler> = {
    "frappe.desk.doctype.notification_log.notification_log.get_notification_logs": () => ({ message: { notification_logs: JSON.parse(JSON.stringify(logs)), user_info: {} } }),
    "frappe.desk.doctype.notification_log.notification_log.mark_as_read": (a) => { const l = logs.find((x) => x.name === a.docname); if (l) l.read = 1; return { message: null }; },
    "frappe.desk.doctype.notification_log.notification_log.mark_all_as_read": () => { for (const l of logs) l.read = 1; return { message: null }; },
    "frappe.desk.form.document_follow.get_follow_users": () => ({ message: [...followers].map((user) => ({ user, full_name: `${user.split("@")[0].replace(/^./, (c) => c.toUpperCase())} Q` })) }),
    "frappe.desk.form.document_follow.update_follow": (a) => { if (Number(a.following)) followers.add(String(a.user ?? "Administrator")); else followers.delete(String(a.user ?? "Administrator")); return { message: Number(a.following) ? { name: "DF-1" } : null }; },
    "showcase.demo.session_check": () => { throw toFrappeError(401, { session_expired: 1, exc_type: "SessionExpired", _server_messages: JSON.stringify([JSON.stringify({ message: "Session Expired" })]) }); },
  };
  const base = createFixtureTransport({
    meta: { ...REAL_META, [SR]: [o.srMeta ?? SERVICE_REQUEST, SR_ITEM, SR_WATCHER], "Service Request Item": [SR_ITEM], "Service Request Watcher": [SR_WATCHER] },
    workflows: o.workflow ? { [SR]: o.workflowInfo ?? SR_WORKFLOW } : {},
    docs: {
      User: [...userDocs, ...(o.extraUsers ?? []).map((u) => ({ doctype: "User", name: u, email: u, full_name: `${u.split("@")[0].replace(/^./, (c) => c.toUpperCase())} Q`, first_name: u.split("@")[0], enabled: 1, user_type: "System User" }) as FrappeDoc)], Contact: CUSTOMERS, [SR]: docs, ToDo: todos,
      Communication: [
        { doctype: "Communication", name: "COMM-SR-1", communication_type: "Communication", communication_medium: "Email", sent_or_received: "Received", subject: "Re: Chiller not cooling on floor 3", content: "<p>The temperature is still 19 °C on floor 3. Can the engineer come before noon?</p>", sender: "faisal@najd.example", sender_full_name: "Faisal Al-Harbi", recipients: "support@example.com", reference_doctype: SR, reference_name: "SR-0001", communication_date: "2026-11-25 08:40:00.000000", creation: "2026-11-25 08:40:00.000000", modified: "2026-11-25 08:40:00.000000", owner: "Administrator", read_by_recipient: 1, delivery_status: "" },
      ] as FrappeDoc[],
      Tag: ["onsite", "vip", "warranty", "urgent", "عاجل"].map((name) => ({ doctype: "Tag", name, modified: T0, creation: T0 })) as FrappeDoc[],
      File: [
        { doctype: "File", name: "FILE-SR-1", file_name: "chiller-photo.jpg", file_url: "/files/chiller-photo.jpg", is_private: 0, attached_to_doctype: SR, attached_to_name: "SR-0001", owner: "Administrator", modified: T0, creation: T0 },
        { doctype: "File", name: "FILE-SR-2", file_name: "quote-SR-0001.pdf", file_url: "/private/files/quote-SR-0001.pdf", is_private: 1, attached_to_doctype: SR, attached_to_name: "SR-0001", owner: "Administrator", modified: T0, creation: T0 },
      ] as FrappeDoc[],
    },
    latency: o.latency ?? 0,
    user: o.permissions?.user ?? "Administrator",
  }, { handlers: { ...notifHandlers, ...(o.handlers ?? {}) }, permissions: o.permissions, roles: o.permissions ? undefined : ["System Manager", "All"] });
  const transport = withSimulatedSidebar(withSubmitRules(base));
  let extra = 0;
  const seeded = new Set<string>();
  return {
    transport, client: createFrappeClient({ transport, files: transport.files }), qc: new QueryClient({ defaultOptions: { queries: { retry: false } } }), realtime: createManualRealtime(),
    notify(subject, ref) {
      const n = logs.length + 1;
      logs.unshift({ doctype: "Notification Log", name: `NL-${n}`, subject, document_type: ref?.doctype, document_name: ref?.name, type: "Alert", read: 0, creation: new Date().toISOString().replace("T", " ").replace("Z", "000"), from_user: "khaled@example.com", for_user: "Administrator" } as FrappeDoc);
    },
    async seedActivity(name = "SR-0001") {
      if (seeded.has(name)) return;
      seeded.add(name);
      const t = transport;
      await t("frappe.desk.form.utils.add_comment", { reference_doctype: SR, reference_name: name, content: "<p>Customer confirmed access to the plant room from 09:00. — يرجى التأكيد قبل الخميس</p>", comment_email: "sara@example.com", comment_by: "Sara Q" });
      await t("frappe.desk.form.assign_to.add", { doctype: SR, name, assign_to: JSON.stringify(["khaled@example.com"]), description: "Bring the spare compressor relay" });
      const cur = (await t("frappe.desk.form.load.getdoc", { doctype: SR, name })).docs![0] as FrappeDoc;
      await t("frappe.desk.form.save.savedocs", { doc: JSON.stringify({ ...cur, status: "In Progress", estimated_hours: Number(cur.estimated_hours ?? 0) + 1 }), action: "Save" });
      await t("frappe.desk.form.utils.add_comment", { reference_doctype: SR, reference_name: name, content: "<p>Parts ordered; <span class=\"mention\" data-id=\"omar@example.com\" data-value=\"Omar Q\">@Omar Q</span> please collect them tomorrow.</p>", comment_email: "Administrator", comment_by: "Administrator" });
      await t("frappe.desk.like.toggle_like", { doctype: SR, name, add: "Yes" });
    },
    addRequest() {
      extra += 1;
      const name = `SR-RT-${String(extra).padStart(2, "0")}`;
      const now = new Date().toISOString().replace("T", " ").replace("Z", "000");
      transport.store.docs.get(SR)?.set(name, { doctype: SR, name, subject: `Pushed by another user #${extra}`, customer: "Mona Haddad", customer_name: "Mona Haddad", category: "Repair", priority: "High", status: "Open", request_date: now.slice(0, 10), estimated_cost: 600, currency: "SAR", owner: "khaled@example.com", modified_by: "khaled@example.com", creation: now, modified: now, docstatus: 0, items: [], watchers: [] } as FrappeDoc);
      return name;
    },
  };
}
