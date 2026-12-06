/**
 * A SIMULATED Sayr site for the Showcase's Sayr sections: the presentational components of `@solvfast/ui/sayr`
 * (SayrRecordPage, SayrNewRecordPage, SayrTypeFinder, LifecycleGraphDialog) need answers to Sayr's own methods
 * (record_page, execute_transition, open_checklist, tick_step, type_preview, decision_tree_walk) plus Frappe's
 * document_follow. This file plays a tiny, FAKE Sayr engine in the browser — a fixed lifecycle, one SLA policy whose clock
 * is set by the chosen scenario, one playbook — so the components can be driven. It is NOT Sayr's engine, its rules or its
 * data model; it only answers in the shapes the DS reads (src/sayr/recordPage.ts). Showcase / playground only.
 */
import { QueryClient } from "@tanstack/react-query";
import { createFrappeClient, toFrappeError, type DocPerm, type DocTypeMeta, type FrappeDoc } from "@ui/frappe";
import { createFixtureTransport, withSimulatedSidebar, type FixtureHandler, type FixtureStore, type FixtureTransport, type SimulatedPermissions } from "../../../src/frappe/testing";
import { RECORD_PAGE_METHOD, TRANSITION_METHOD, TYPE_PREVIEW_METHOD, WALK_TREE_METHOD, FOLLOW_USERS_METHOD, UPDATE_FOLLOW_METHOD, type ChecklistData, type RecordPageData, type TreeStep, type TypePreviewData } from "../../../src/sayr";
import { REAL_META, SM, userDocs } from "./sim-site";

const OPEN_CHECKLIST = "sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.open_checklist";
const TICK_STEP = "sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.tick_step";
const ALL: DocPerm = { ...SM, role: "All", delete: 0, submit: 0, cancel: 0, amend: 0 };

export const REPAIR = "Repair Ticket";
export const INSTALL = "Installation Ticket";
const common = (extra: DocTypeMeta["fields"]): DocTypeMeta["fields"] => [
  { fieldname: "subject", fieldtype: "Data", label: "Subject", reqd: 1, in_list_view: 1 },
  { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Contact" },
  { fieldname: "priority", fieldtype: "Select", label: "Priority", options: "low\nmedium\nhigh\nurgent", default: "medium" },
  { fieldname: "column_break_1", fieldtype: "Column Break" },
  ...extra,
  { fieldname: "details_section", fieldtype: "Section Break", label: "Details" },
  { fieldname: "description", fieldtype: "Small Text", label: "Description" },
  { fieldname: "workflow_state", fieldtype: "Data", label: "Status", hidden: 1, read_only: 1 },
  { fieldname: "route", fieldtype: "Data", label: "Route", hidden: 1 },
  { fieldname: "published", fieldtype: "Check", label: "Published on the portal" },
];
export const REPAIR_META: DocTypeMeta = {
  name: REPAIR, autoname: "RT-.####", title_field: "subject", track_changes: 1, track_seen: 1, has_web_view: 1, is_published_field: "published", permissions: [SM, ALL],
  fields: common([
    { fieldname: "asset_tag", fieldtype: "Data", label: "Asset tag" },
    { fieldname: "under_warranty", fieldtype: "Check", label: "Under warranty" },
  ]),
};
export const INSTALL_META: DocTypeMeta = {
  name: INSTALL, autoname: "IT-.####", title_field: "subject", track_changes: 1, permissions: [SM, ALL],
  fields: common([
    { fieldname: "site_address", fieldtype: "Small Text", label: "Site address" },
    { fieldname: "units", fieldtype: "Int", label: "Units to install" },
  ]),
};
export const TYPE_REGISTRY: DocTypeMeta = {
  name: "Service Ticket Type", autoname: "Prompt", permissions: [SM, ALL], fields: [
    { fieldname: "type_doctype", fieldtype: "Link", label: "DocType", options: "DocType", in_list_view: 1 },
    { fieldname: "type_name_ar", fieldtype: "Data", label: "Arabic name" },
    { fieldname: "description", fieldtype: "Small Text", label: "Description" },
    { fieldname: "enabled", fieldtype: "Check", label: "Enabled", default: "1" },
  ],
};
export const TICKET_PARENT: DocTypeMeta = {
  name: "Service Ticket", autoname: "hash", permissions: [SM, ALL], fields: [
    { fieldname: "inheritance_type", fieldtype: "Link", label: "Type", options: "Service Ticket Type" },
    { fieldname: "inheritance_doctype", fieldtype: "Link", label: "DocType", options: "DocType" },
    { fieldname: "inheritance_record", fieldtype: "Dynamic Link", label: "Record", options: "inheritance_doctype" },
  ],
};
export const FAMILY = { parent: "Service Ticket", registry: "Service Ticket Type", labelArField: "type_name_ar" };

/** The demo lifecycle (states with a Phase; Status = the state's name). */
const STATES = [
  { state_key: "new", name_en: "New", name_ar: "جديدة", phase: "open", color: null },
  { state_key: "triage", name_en: "Triage", name_ar: "الفرز", phase: "open", color: null },
  { state_key: "in_progress", name_en: "In Progress", name_ar: "قيد التنفيذ", phase: "open", color: null },
  { state_key: "waiting", name_en: "Waiting on Customer", name_ar: "بانتظار العميل", phase: "on_hold", color: null },
  { state_key: "resolved", name_en: "Resolved", name_ar: "تم الحل", phase: "closed", color: null },
];
const TRANSITIONS = [
  { transition_key: "t1", from_state: "new", to_state: "triage", action_en: "Start triage", action_ar: "بدء الفرز" },
  { transition_key: "t2", from_state: "triage", to_state: "in_progress", action_en: "Start work", action_ar: "بدء العمل" },
  { transition_key: "t3", from_state: "in_progress", to_state: "waiting", action_en: "Ask the customer", action_ar: "سؤال العميل" },
  { transition_key: "t4", from_state: "waiting", to_state: "in_progress", action_en: "Customer replied", action_ar: "ردّ العميل" },
  { transition_key: "t5", from_state: "in_progress", to_state: "resolved", action_en: "Resolve", action_ar: "حل" },
  { transition_key: "t6", from_state: "resolved", to_state: "in_progress", action_en: "Reopen", action_ar: "إعادة فتح" },
];
const PLAYBOOK: Record<string, { title: string; steps: string[] }> = {
  triage: { title: "Triage checklist", steps: ["Confirm the asset tag", "Check the warranty", "Set the priority"] },
  in_progress: { title: "Repair checklist", steps: ["Isolate power", "Replace the faulty part", "Run the self-test", "Photograph the result"] },
};

export type SlaScenario = "running" | "at-risk" | "breached" | "paused" | "fulfilled" | "none";
/** The Showcase's fixed clock (deterministic countdowns). */
export const SAYR_NOW = new Date(2026, 10, 30, 10, 0, 0).getTime();
/** System-time stamp ("YYYY-MM-DD HH:mm:00.000000") of an epoch, in the browser's zone (the demo site's system zone). */
export const sayrStamp = (ms: number) => stamp(ms);
const stamp = (ms: number) => { const d = new Date(ms); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:00.000000`; };
const H = 3600_000;

function slaOf(scenario: SlaScenario): RecordPageData["sla"] {
  if (scenario === "none") return { deployed: false };
  const targets = { first_response: 2 * 3600, resolution: 8 * 3600 };
  const fr = { due: stamp(SAYR_NOW - 4 * H), met_on: stamp(SAYR_NOW - 5 * H), breached: false };
  const res = {
    running: { due: stamp(SAYR_NOW + 5 * H), met_on: null, breached: false, at_risk: false, used_percent: 38 },
    "at-risk": { due: stamp(SAYR_NOW + 1 * H), met_on: null, breached: false, at_risk: true, used_percent: 88 },
    breached: { due: stamp(SAYR_NOW - 1 * H), met_on: null, breached: true, at_risk: false, used_percent: 112 },
    paused: { due: stamp(SAYR_NOW + 3 * H), met_on: null, breached: false },
    fulfilled: { due: stamp(SAYR_NOW + 2 * H), met_on: stamp(SAYR_NOW - 1 * H), breached: false },
  }[scenario];
  const status = scenario === "paused" ? "Paused" : scenario === "fulfilled" ? "Fulfilled" : "Running";
  return { deployed: true, policy: "SLA-0001", policy_name: "Gold support", level: "Service", calendar_name: "Riyadh business hours (Sun–Thu 08:00–17:00)", priority: "high", targets, clock: { status, first_response: fr, resolution: res } };
}

export interface SayrSite { transport: FixtureTransport; client: ReturnType<typeof createFrappeClient>; qc: QueryClient }

export interface SayrSiteOptions {
  sla?: SlaScenario;
  /** The Permissions Playground: the simulator's server-side session (DocPerm rows × roles decide getdoc / saves /
   *  docinfo.permissions). Without it every right is granted (the other Sayr sections). */
  permissions?: SimulatedPermissions;
  /** The Permissions Playground: Repair Ticket's DocPerm rows (default SM + All). */
  perms?: DocPerm[];
  /** What the FAKE engine lets this user do: list every valid transition (true), only the first ("limited") or none
   *  (false) — the DS shows what the server lists (`can_act`). `execute_transition` refuses (403) what is not listed. */
  canAct?: boolean | "limited";
  /** The checklist's `can_tick`; `tick_step` refuses (403) when false. */
  canTick?: boolean;
  extraUsers?: string[];
}

const refuse = (message: string) => toFrappeError(403, { exc_type: "PermissionError", _server_messages: JSON.stringify([JSON.stringify({ message, indicator: "red", title: "Not Permitted" })]) });

/** One fresh simulated Sayr site. `sla` picks the SLA clock the fake engine reports for RT-0001. */
export function createSayrSite(o: SayrSiteOptions = {}): SayrSite {
  const scenario = o.sla ?? "running";
  const canAct = o.canAct ?? true;
  const canTick = o.canTick ?? true;
  const allowed = (cur: string) => {
    const all = TRANSITIONS.filter((t) => t.from_state === cur);
    return canAct === true ? all : canAct === "limited" ? all.slice(0, 1) : [];
  };
  const checklists = new Map<string, ChecklistData>();
  const following = new Set<string>(["khaled@example.com"]);
  const T0 = stamp(SAYR_NOW - 26 * H);
  const docOf = (store: FixtureStore, dt: string, name: string) => store.docs.get(dt)?.get(name);
  const keyOf = (doc: FrappeDoc | undefined) => STATES.find((s) => s.name_en === doc?.workflow_state)?.state_key ?? "new";

  const handlers: Record<string, FixtureHandler> = {
    [RECORD_PAGE_METHOD]: (a, store, ctx) => {
      const doc = docOf(store, String(a.doctype), String(a.name));
      if (doc) ctx?.assertDoc(doc, "read");
      const cur = keyOf(doc);
      const state = STATES.find((s) => s.state_key === cur)!;
      const todos = [...(store.docs.get("ToDo")?.values() ?? [])].filter((t) => t.reference_type === a.doctype && t.reference_name === a.name);
      const data: RecordPageData = {
        header: { owner: "sara@example.com", owner_name: "Sara Q", creation: String(doc?.creation ?? T0), modified_by: "Administrator", modified_by_name: "Administrator", modified: String(doc?.modified ?? T0) },
        lifecycle_deployed: true,
        lifecycle: {
          lifecycle: "LC-SERVICE", title: "Service lifecycle", status: state.state_key, phase: state.phase, status_label_en: state.name_en, status_label_ar: state.name_ar,
          playbook: PLAYBOOK[cur] ? `PB-${cur}` : null,
          states: STATES.map((s) => ({ ...s, is_current: s.state_key === cur })),
          actions: allowed(cur).map((t) => ({ transition_key: t.transition_key, action_en: t.action_en, action_ar: t.action_ar, to_state: t.to_state, to_phase: STATES.find((s) => s.state_key === t.to_state)!.phase })),
          initial_state: "new", transitions: TRANSITIONS,
        },
        sla: a.doctype === REPAIR ? slaOf(scenario) : { deployed: false },
        assignment: { todo_description: "Please handle this ticket (assigned by the Gold support profile)" },
        tasks: todos.map((t) => ({ name: String(t.name), allocated_to: String(t.allocated_to), allocated_to_name: null, status: String(t.status), priority: String(t.priority ?? "Medium"), date: (t.date as string) ?? null, description: String(t.description ?? "").replace(/<[^>]+>/g, "") })),
      };
      return { message: data };
    },
    [TRANSITION_METHOD]: (a, store) => {
      const doc = docOf(store, String(a.doctype), String(a.name));
      if (doc && TRANSITIONS.some((x) => x.transition_key === a.transition_key && x.from_state === keyOf(doc)) && !allowed(keyOf(doc)).some((x) => x.transition_key === a.transition_key)) throw refuse("You are not permitted to perform this action.");
      const t = TRANSITIONS.find((x) => x.transition_key === a.transition_key && x.from_state === keyOf(doc));
      if (!doc || !t) throw toFrappeError(417, { exc_type: "ValidationError", _server_messages: JSON.stringify([JSON.stringify({ message: "This action is not available from the current status." })]) });
      const prev = doc.workflow_state;
      doc.workflow_state = STATES.find((s) => s.state_key === t.to_state)!.name_en;
      doc.modified = stamp(Date.now());
      const versions = store.docs.get("Version") ?? store.docs.set("Version", new Map()).get("Version")!;
      const vn = `V-${versions.size + 1}`;
      versions.set(vn, { doctype: "Version", name: vn, ref_doctype: a.doctype, docname: a.name, owner: "Administrator", creation: doc.modified, modified: doc.modified, data: JSON.stringify({ changed: [["workflow_state", prev, doc.workflow_state]], added: [], removed: [], row_changed: [] }) } as FrappeDoc);
      return { message: { ok: true, state: doc.workflow_state } };
    },
    [OPEN_CHECKLIST]: (a, store) => {
      const cur = keyOf(docOf(store, String(a.doctype), String(a.name)));
      const pb = PLAYBOOK[cur];
      if (!pb) return { message: null };
      const key = `${String(a.name)}:${cur}`;
      if (!checklists.has(key)) checklists.set(key, { name: `CL-${key}`, playbook_title: pb.title, checks_done: 0, checks_total: pb.steps.length, can_tick: canTick, steps: pb.steps.map((s, i) => ({ name: `${key}-${i}`, step_title: s, instruction: i === 0 ? "Read the tag on the unit's front panel." : null, done_check: true, done: false, done_by: null })) });
      return { message: checklists.get(key) };
    },
    [TICK_STEP]: (a) => {
      if (!canTick) throw refuse("You are not permitted to tick this playbook's steps.");
      const cl = [...checklists.values()].find((c) => c.name === a.checklist)!;
      const st = cl.steps.find((s) => s.name === a.step)!;
      st.done = !!Number(a.done); st.done_by = st.done ? "Administrator" : null;
      cl.checks_done = cl.steps.filter((s) => s.done).length;
      return { message: cl };
    },
    [TYPE_PREVIEW_METHOD]: (a) => {
      const data: TypePreviewData = {
        lifecycle: { lifecycle: "LC-SERVICE", title: "Service lifecycle", states_count: STATES.length, initial: STATES[0], states: STATES, initial_state: "new", transitions: TRANSITIONS },
        sla: a.doctype === REPAIR ? { deployed: true, policy: "SLA-0001", policy_name: "Gold support", level: "Service", calendar_name: "Riyadh business hours", targets: (["urgent", "high", "medium", "low"] as const).map((p, i) => ({ priority: p, first_response: (i + 1) * 3600, resolution: (i + 1) * 4 * 3600 })) } : { deployed: false },
        assignment: [{ profile: "AP-1", profile_name: "Field engineers", strategy: "Round-Robin" }],
      };
      return { message: data };
    },
    [WALK_TREE_METHOD]: (a) => {
      const answers = JSON.parse(String(a.answers ?? "[]")) as string[];
      const q = (question_en: string, question_ar: string, options: [string, string, string][]): TreeStep => ({ kind: "question", question_en, question_ar, options: options.map(([option_id, label_en, label_ar]) => ({ option_id, label_en, label_ar })) });
      let step: TreeStep;
      if (!answers.length) step = q("What does the customer need?", "ماذا يحتاج العميل؟", [["broken", "Something stopped working", "شيء توقف عن العمل"], ["new", "New equipment installed", "تركيب معدات جديدة"], ["quote", "A price quote", "عرض سعر"]]);
      else if (answers[0] === "broken" && answers.length === 1) step = q("Is the unit still under warranty?", "هل الجهاز ما زال تحت الضمان؟", [["yes", "Yes", "نعم"], ["no", "No / not sure", "لا / غير متأكد"]]);
      else if (answers[0] === "broken") step = { kind: "outcome", registry_doctype: "Service Ticket Type", type: "Repair", description: "A repair visit by a field engineer." };
      else if (answers[0] === "new") step = { kind: "outcome", registry_doctype: "Service Ticket Type", type: "Installation", description: "A scheduled installation." };
      else step = { kind: "outcome", registry_doctype: "Sales Quote Type", type: "Quote", description: "Handled by Sales." };
      return { message: step };
    },
    [FOLLOW_USERS_METHOD]: () => ({ message: [...following].map((user) => ({ user, full_name: user.split("@")[0].replace(/^./, (c) => c.toUpperCase()) + " Q" })) }),
    [UPDATE_FOLLOW_METHOD]: (a) => { if (Number(a.following)) following.add("Administrator"); else following.delete("Administrator"); return { message: Number(a.following) ? { name: "DF-1" } : null }; },
  };

  const base = createFixtureTransport({
    meta: { ...REAL_META, [REPAIR]: [o.perms ? { ...REPAIR_META, permissions: o.perms } : REPAIR_META], [INSTALL]: [INSTALL_META], "Service Ticket Type": [TYPE_REGISTRY], "Service Ticket": [TICKET_PARENT] },
    docs: {
      User: [...userDocs, ...(o.extraUsers ?? []).map((u) => ({ doctype: "User", name: u, email: u, full_name: `${u.split("@")[0].replace(/^./, (c) => c.toUpperCase())} Q`, enabled: 1, user_type: "System User" }) as FrappeDoc)],
      [REPAIR]: [{ doctype: REPAIR, name: "RT-0001", subject: "Chiller compressor tripping", customer: "Sara Al-Otaibi", priority: "high", asset_tag: "AST-778812", under_warranty: 1, description: "Trips every 20 minutes since Friday.", workflow_state: "In Progress", route: "support/rt-0001", published: 1, __onload: { is_website_generator: 1, published: 1 }, _seen: JSON.stringify(["Administrator", "khaled@example.com", "sara@example.com"]), _liked_by: JSON.stringify(["omar@example.com"]), owner: "sara@example.com", creation: T0, modified: stamp(SAYR_NOW - 2 * H), modified_by: "Administrator", docstatus: 0 } as FrappeDoc],
      [INSTALL]: [],
      "Service Ticket Type": [
        { doctype: "Service Ticket Type", name: "Repair", type_doctype: REPAIR, type_name_ar: "إصلاح", description: "Something stopped working.", enabled: 1 },
        { doctype: "Service Ticket Type", name: "Installation", type_doctype: INSTALL, type_name_ar: "تركيب", description: "New equipment on site.", enabled: 1 },
      ] as FrappeDoc[],
      "Service Ticket": [{ doctype: "Service Ticket", name: "ST-1", inheritance_type: "Repair", inheritance_doctype: REPAIR, inheritance_record: "RT-0001" } as FrappeDoc],
      ToDo: [
        { doctype: "ToDo", name: "TD-RT-1", description: "<p>Order the replacement relay</p>", status: "Open", priority: "High", allocated_to: "khaled@example.com", reference_type: REPAIR, reference_name: "RT-0001", date: "2026-12-01", owner: "Administrator", creation: T0, modified: T0 },
        { doctype: "ToDo", name: "TD-RT-2", description: "<p>Call the customer after the test</p>", status: "Open", priority: "Medium", allocated_to: "sara@example.com", reference_type: REPAIR, reference_name: "RT-0001", date: "2026-12-02", owner: "Administrator", creation: T0, modified: T0 },
      ] as FrappeDoc[],
      Version: [
        { doctype: "Version", name: "V-0a", ref_doctype: REPAIR, docname: "RT-0001", owner: "sara@example.com", creation: stamp(SAYR_NOW - 25 * H), modified: stamp(SAYR_NOW - 25 * H), data: JSON.stringify({ changed: [["workflow_state", "New", "Triage"]], added: [], removed: [], row_changed: [] }) },
        { doctype: "Version", name: "V-0b", ref_doctype: REPAIR, docname: "RT-0001", owner: "khaled@example.com", creation: stamp(SAYR_NOW - 6 * H), modified: stamp(SAYR_NOW - 6 * H), data: JSON.stringify({ changed: [["workflow_state", "Triage", "In Progress"]], added: [], removed: [], row_changed: [] }) },
      ] as FrappeDoc[],
      Tag: ["warranty", "vip", "onsite"].map((name) => ({ doctype: "Tag", name, creation: T0, modified: T0 })) as FrappeDoc[],
    },
    user: o.permissions?.user ?? "Administrator",
  }, { handlers, permissions: o.permissions, roles: o.permissions ? undefined : ["System Manager", "All"] });
  const transport = withSimulatedSidebar(base);
  return { transport, client: createFrappeClient({ transport, files: transport.files }), qc: new QueryClient({ defaultOptions: { queries: { retry: false } } }) };
}
