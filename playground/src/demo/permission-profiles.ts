/**
 * The Permissions Playground's SIMULATED profiles (Showcase `#ref-permissions` and the full-screen app frame
 * `#/demo/perm-app`). One table drives everything a profile changes — and every change reaches the components only
 * through their real inputs:
 *  - `permissions`: the simulator's server-side session (`createFixtureTransport(…, { permissions })`): roles × the
 *    DocPerm rows below decide getdoc / lists / saves / deletes / `docinfo.permissions`, permlevel stripping, if_owner and
 *    DocShare. The client session is `transport.store.session` (what the simulated server says about the user).
 *  - `sayr`: what the FAKE Sayr engine answers for this user — the lifecycle `actions` it lists (`can_act`) and the
 *    playbook's `can_tick`; `execute_transition` / `tick_step` refuse (403) when the profile may not.
 *  - `developerMode` + the provider's `canSeeTraceback={tracebackRoleCheck()}`: who may see a server traceback.
 *  - `boot`: the app's boot (`can_read` / `can_create` / `can_search` / `can_get_report`) for the awesome bar and the
 *    app's own navigation filter (navigation by role is APP code — the DS renders the items it is given).
 * Simulated users, simulated permissions, simulated backend: nothing here is evidence of a real site's behaviour.
 */
import type { DocPerm, DocTypeMeta, WorkflowInfo } from "@ui/frappe";
import type { SimulatedPermissions } from "../../../src/frappe/testing";
import { SERVICE_REQUEST, SR, SR_WORKFLOW } from "./reference-site";

type L = { en: string; ar: string };
const l = (en: string, ar: string): L => ({ en, ar });

export type ProfileId = "full" | "read-only" | "restricted-actions" | "zero-transitions" | "limited-fields" | "mixed-records" | "admin" | "developer";
export const PROFILE_ORDER: ProfileId[] = ["full", "read-only", "restricted-actions", "zero-transitions", "limited-fields", "mixed-records", "admin", "developer"];
export const PROFILE_STORAGE_KEY = "sfui-showcase-perm-profile";

const ALL_RIGHTS = { read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, amend: 1, print: 1, email: 1, report: 1, import: 1, export: 1, share: 1, select: 1 } as const;
/** The playground's DocPerm rows (Service Request and the Sayr Repair Ticket get the same ones). */
export const PLAYGROUND_PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, ...ALL_RIGHTS },
  { role: "System Manager", permlevel: 1, read: 1, write: 1 },
  // Full access: every level-0 right and permlevel 1
  { role: "Support Manager", permlevel: 0, ...ALL_RIGHTS },
  { role: "Support Manager", permlevel: 1, read: 1, write: 1 },
  // Read-only
  { role: "Support Viewer", permlevel: 0, read: 1, report: 1, print: 1, select: 1 },
  // Restricted actions: edit and create, but no delete / submit / cancel / amend / export / import; permlevel 1 read-only
  { role: "Support Agent", permlevel: 0, read: 1, write: 1, create: 1, print: 1, email: 1, report: 1, share: 1, select: 1 },
  { role: "Support Agent", permlevel: 1, read: 1 },
  // No lifecycle transitions: full editing rights, no submit, and no workflow transition / Sayr can_act
  { role: "Support Editor", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, email: 1, report: 1, export: 1, share: 1, select: 1 },
  { role: "Support Editor", permlevel: 1, read: 1, write: 1 },
  // Limited field visibility: every level-0 right, no permlevel-1 row → permlevel-1 fields hidden (stripped by the server)
  { role: "Support Lead", permlevel: 0, ...ALL_RIGHTS },
  // Mixed record permissions: read everything (Support Viewer) + write / delete / submit only on own records (if_owner)
  { role: "Support Owner", permlevel: 0, if_owner: 1, read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, print: 1, email: 1, report: 1, share: 1, select: 1 },
];

/** Service Request for the playground: the playground's DocPerm rows; Estimated cost and Internal notes at permlevel 1. */
export const PLAYGROUND_SR: DocTypeMeta = {
  ...SERVICE_REQUEST,
  permissions: PLAYGROUND_PERMS,
  fields: SERVICE_REQUEST.fields.map((f) => (f.fieldname === "estimated_cost" ? { ...f, permlevel: 1, description: "permlevel 1" } : f.fieldname === "internal_notes" ? { ...f, description: "permlevel 1" } : f)),
};

/** The optional Frappe Workflow for the playground: every editing role may edit in the draft states (one state row
 *  per role, as Frappe allows); Support Agent may only "Send for Approval"; Manager / Lead / System Manager may approve. */
const EDITORS = ["System Manager", "Support Manager", "Support Agent", "Support Editor", "Support Lead", "Support Owner"];
export const PLAYGROUND_WORKFLOW: WorkflowInfo = {
  ...SR_WORKFLOW,
  states: SR_WORKFLOW.states.flatMap((s) => (s.doc_status === "0" ? EDITORS.map((r) => ({ ...s, allow_edit: r })) : ["System Manager", "Support Manager", "Support Lead"].map((r) => ({ ...s, allow_edit: r })))),
  transitions: SR_WORKFLOW.transitions.flatMap((t) => {
    const roles = t.action === "Send for Approval" ? ["System Manager", "Support Manager", "Support Lead", "Support Agent"] : ["System Manager", "Support Manager", "Support Lead"];
    return roles.map((allowed) => ({ ...t, allowed }));
  }),
};

export interface PlaygroundProfile {
  id: ProfileId;
  label: L;
  /** One line: who this is and what is special. */
  blurb: L;
  user: string;
  fullName: string;
  roles: string[];
  permissions: SimulatedPermissions;
  /** The FAKE Sayr engine's answers for this user. */
  sayr: { canAct: boolean | "limited"; canTick: boolean };
  /** The simulated site's developer mode (System Settings / site_config) for this profile's site. */
  developerMode: boolean;
  /** The record the playground opens by default (mixed: one the user owns). */
  record: string;
  /** What a tester should see (manual test steps; the smoke test asserts the same). */
  expect: L[];
  /** Accessible names (EN and AR) that must NOT be a button / link / menu item / tab anywhere in this profile's demo —
   *  opened menus and sheets included (`data-perm-absent`). */
  absent: string[];
  /** Accessible names that MUST be reachable (`data-perm-present`). */
  present: string[];
}

const sim = (user: string, fullName: string, roles: string[], extra: Partial<SimulatedPermissions> = {}): SimulatedPermissions => ({ user, fullName, roles, clientRoles: "known", ...extra });

const PROFILE_DATA: Record<ProfileId, Omit<PlaygroundProfile, "absent" | "present">> = {
  full: {
    id: "full", label: l("Full access", "صلاحيات كاملة"), user: "sara@example.com", fullName: "Sara Q", roles: ["Support Manager"],
    blurb: l("Sara — Support Manager: every right on Service Request incl. permlevel 1; every lifecycle action; ticks playbook steps.", "سارة — مديرة الدعم: كل الحقوق على طلب الخدمة بما فيها permlevel 1؛ كل إجراءات دورة الحياة؛ تؤشّر خطوات الكتيّب."),
    permissions: sim("sara@example.com", "Sara Q", ["Support Manager"]), sayr: { canAct: true, canTick: true }, developerMode: true, record: "SR-0001",
    expect: [
      l("Form: Submit present (Save once a field changes); every field editable; Estimated cost and Internal notes visible; Parts table has Add row / Delete", "النموذج: «اعتماد» ظاهر («حفظ» بعد تغيير حقل)؛ كل الحقول قابلة للتعديل؛ التكلفة التقديرية والملاحظات الداخلية ظاهرة؛ جدول القطع فيه إضافة صف وحذف"),
      l("⋯ menu: Duplicate, Rename, Delete …; list: + Add, Actions with Edit, Export, Submit, Cancel, Delete", "قائمة ⋯: تكرار وإعادة تسمية وحذف…؛ القائمة: + إضافة والإجراءات مع التعديل والتصدير والاعتماد والإلغاء والحذف"),
      l("Sayr record: Lifecycle Actions trigger with its valid transitions; playbook steps tickable", "سجل صاير: زر إجراءات دورة الحياة مع الانتقالات الصالحة؛ خطوات الكتيّب قابلة للتأشير"),
      l("No traceback (Support Manager is not an authorized diagnostics role)", "لا يوجد تتبّع (مدير الدعم ليس دوراً مخوّلاً للتشخيص)"),
    ],
  },
  "read-only": {
    id: "read-only", label: l("Read-only", "قراءة فقط"), user: "lina@example.com", fullName: "Lina Q", roles: ["Support Viewer"],
    blurb: l("Lina — Support Viewer: read / report / print only. No mutation control anywhere; a forced save gets the server's 403.", "لينا — مشاهدة الدعم: قراءة وتقرير وطباعة فقط. لا عنصر تعديل في أي مكان؛ الحفظ القسري يُجاب بـ 403 من الخادم."),
    permissions: sim("lina@example.com", "Lina Q", ["Support Viewer"]), sayr: { canAct: false, canTick: false }, developerMode: true, record: "SR-0001",
    expect: [
      l("Form: no Save, no Submit; every field read-only; Parts table without Add row / Delete; permlevel-1 fields hidden", "النموذج: لا حفظ ولا اعتماد؛ كل الحقول للقراءة؛ جدول القطع بلا إضافة أو حذف؛ حقول permlevel 1 مخفية"),
      l("No empty menus: any ⋯ trigger that remains has at least one item (Print, Copy link, Reload …)", "لا قوائم فارغة: أي زر ⋯ متبقٍّ فيه عنصر واحد على الأقل"),
      l("List: no + Add; selecting rows offers no Edit / Delete / Submit; phone cards have no row actions", "القائمة: لا + إضافة؛ التحديد لا يعرض تعديلاً أو حذفاً أو اعتماداً؛ بطاقات الهاتف بلا إجراءات صف"),
      l("Sayr record: no Lifecycle Actions trigger (no transitions offered); playbook steps not tickable", "سجل صاير: لا زر لإجراءات دورة الحياة؛ خطوات الكتيّب غير قابلة للتأشير"),
      l("\"Send a save anyway\" → the simulated server answers 403 → Desk's Not Permitted dialog", "«أرسل حفظاً على أي حال» ← يُجيب الخادم المحاكى بـ 403 ← حوار «غير مسموح»"),
    ],
  },
  "restricted-actions": {
    id: "restricted-actions", label: l("Restricted actions", "إجراءات مقيّدة"), user: "omar@example.com", fullName: "Omar Q", roles: ["Support Agent"],
    blurb: l("Omar — Support Agent: edits and creates, but no delete / submit / cancel / export / import; permlevel 1 read-only; only \"Send for Approval\" in the workflow.", "عمر — وكيل الدعم: يعدّل وينشئ، بلا حذف أو اعتماد أو إلغاء أو تصدير أو استيراد؛ permlevel 1 للقراءة فقط؛ «إرسال للموافقة» فقط في سير العمل."),
    permissions: sim("omar@example.com", "Omar Q", ["Support Agent"]), sayr: { canAct: "limited", canTick: true }, developerMode: true, record: "SR-0001",
    expect: [
      l("Form: Save present, no Submit; Estimated cost / Internal notes shown read-only; ⋯ menu without Delete", "النموذج: حفظ ظاهر بلا اعتماد؛ التكلفة التقديرية والملاحظات الداخلية للقراءة فقط؛ قائمة ⋯ بلا حذف"),
      l("List Actions: Edit, Assign To, Add Tags, Print — no Export, Submit, Cancel, Delete", "إجراءات القائمة: تعديل وإسناد ووسوم وطباعة — بلا تصدير أو اعتماد أو إلغاء أو حذف"),
      l("Sayr record: Lifecycle Actions lists only the first transition the engine allows (limited)", "سجل صاير: إجراءات دورة الحياة تعرض الانتقال المسموح فقط"),
    ],
  },
  "zero-transitions": {
    id: "zero-transitions", label: l("No lifecycle transitions", "بلا انتقالات دورة حياة"), user: "hana@example.com", fullName: "Hana Q", roles: ["Support Editor"],
    blurb: l("Hana — Support Editor: may edit and delete, but no submit, no workflow transition and no Sayr transition (can_act = no).", "هناء — محرّرة الدعم: تعدّل وتحذف، بلا اعتماد ولا انتقال سير عمل ولا انتقال صاير."),
    permissions: sim("hana@example.com", "Hana Q", ["Support Editor"]), sayr: { canAct: false, canTick: true }, developerMode: true, record: "SR-0001",
    expect: [
      l("Form: Save present; no Submit; with the Frappe Workflow on, no workflow Actions menu", "النموذج: حفظ ظاهر؛ لا اعتماد؛ مع سير عمل فرابيه لا قائمة إجراءات سير العمل"),
      l("Sayr record: no Lifecycle Actions trigger and no empty menu; the current Status and Phase are still shown", "سجل صاير: لا زر لإجراءات دورة الحياة ولا قائمة فارغة؛ الحالة والمرحلة الحاليتان ظاهرتان"),
    ],
  },
  "limited-fields": {
    id: "limited-fields", label: l("Limited field visibility", "رؤية حقول محدودة"), user: "noor@example.com", fullName: "Noor Q", roles: ["Support Lead"],
    blurb: l("Noor — Support Lead: every level-0 right, no permlevel-1 row: Estimated cost and Internal notes are stripped by the server and hidden.", "نور — قائدة الدعم: كل حقوق المستوى 0 دون صف permlevel 1: يحذف الخادم التكلفة التقديرية والملاحظات الداخلية وتُخفى."),
    permissions: sim("noor@example.com", "Noor Q", ["Support Lead"]), sayr: { canAct: true, canTick: true }, developerMode: true, record: "SR-0001",
    expect: [
      l("Form: Estimated cost (Pricing tab) and Internal notes (Notes tab) absent; everything else as Full access", "النموذج: لا التكلفة التقديرية (تبويب التسعير) ولا الملاحظات الداخلية (تبويب الملاحظات)؛ والباقي كالصلاحيات الكاملة"),
    ],
  },
  "mixed-records": {
    id: "mixed-records", label: l("Mixed record permissions", "صلاحيات مختلطة بين السجلات"), user: "khaled@example.com", fullName: "Khaled Q", roles: ["Support Viewer", "Support Owner"],
    blurb: l("Khaled — reads every request; writes / deletes / submits only his own (if_owner: SR-0004, SR-0008, SR-0012) plus SR-0001 shared with him for write.", "خالد — يقرأ كل الطلبات؛ ويكتب ويحذف ويعتمد طلباته فقط (if_owner: SR-0004 و SR-0008 و SR-0012) و SR-0001 المشارَك معه للكتابة."),
    permissions: sim("khaled@example.com", "Khaled Q", ["Support Viewer", "Support Owner"], { shares: [{ share_doctype: SR, share_name: "SR-0001", user: "khaled@example.com", read: 1, write: 1, owner: "Administrator" }] }),
    // RT-0001 (the Sayr record) is not his: the fake engine offers him no transition and no tick there
    sayr: { canAct: false, canTick: false }, developerMode: true, record: "SR-0004",
    expect: [
      l("Record picker: SR-0004 (his) editable (Submit; Save once a field changes); SR-0005 (not his) read-only — each record's own docinfo, never another's", "منتقي السجل: SR-0004 (له) قابل للتعديل؛ SR-0005 (ليس له) للقراءة فقط — صلاحيات كل سجل من docinfo الخاص به"),
      l("List: select SR-0004 and SR-0005 → Delete → the server refuses SR-0005; the bar reports it as failed and keeps it", "القائمة: حدّد SR-0004 و SR-0005 ← حذف ← يرفض الخادم SR-0005 ويُبلَّغ عنه كفاشل"),
    ],
  },
  admin: {
    id: "admin", label: l("Administrator (configuration)", "المدير (الإعداد)"), user: "Administrator", fullName: "Administrator", roles: ["System Manager"],
    blurb: l("Administrator on a production site (developer mode off): every right and the configuration entries (Customize, Role / User Permissions, Settings in the app navigation) — no traceback.", "المدير على موقع إنتاج (وضع المطوّر معطّل): كل الحقوق وعناصر الإعداد (تخصيص، أذونات الأدوار والمستخدمين، الإعدادات في التنقّل) — بلا تتبّع."),
    permissions: { user: "Administrator", fullName: "Administrator", scenario: "administrator" }, sayr: { canAct: true, canTick: true }, developerMode: false, record: "SR-0001",
    expect: [
      l("List ⋯ menu: Customize, Role Permissions, User Permissions, Import; app navigation shows Settings", "قائمة ⋯ في القائمة: تخصيص وأذونات الأدوار والمستخدمين واستيراد؛ التنقّل يعرض الإعدادات"),
      l("Error panel: no Show traceback (developer mode off)", "لوحة الخطأ: لا «عرض التتبّع» (وضع المطوّر معطّل)"),
    ],
  },
  developer: {
    id: "developer", label: l("Developer (diagnostics)", "مطوّر (تشخيص)"), user: "dev@example.com", fullName: "Dev Q", roles: ["System Manager"],
    blurb: l("Dev — System Manager on a developer-mode site: everything the Administrator sees plus Show traceback on server errors (developerMode + canSeeTraceback).", "مطوّر — مدير نظام على موقع بوضع المطوّر: كل ما يراه المدير مع «عرض التتبّع» لأخطاء الخادم."),
    permissions: sim("dev@example.com", "Dev Q", ["System Manager"]), sayr: { canAct: true, canTick: true }, developerMode: true, record: "SR-0001",
    expect: [
      l("Error panel: Show traceback present; opens the server's traceback; navigation shows Developer → Error Log", "لوحة الخطأ: «عرض التتبّع» ظاهر ويفتح تتبّع الخادم؛ التنقّل يعرض المطوّر ← سجل الأخطاء"),
    ],
  },
};

/** The names each profile must not / must offer (EN|AR as the DS labels them: messages.ts). */
const NAMES: Record<ProfileId, { absent: string[]; present: string[] }> = {
  // positive controls: every name another profile must not see is reachable here
  full: { absent: [], present: ["Submit", "اعتماد", "Delete", "حذف", "Duplicate", "Rename", "Add Row", "إضافة صف", "Attach a file", "إرفاق ملف", "Add a tag", "إضافة وسم", "Share this document", "مشاركة هذا المستند", "Export", "تصدير", "Import", "استيراد"] },
  "read-only": { absent: ["Save", "حفظ", "Submit", "اعتماد", "Delete", "حذف", "Add Row", "إضافة صف", "Add row", "Duplicate", "Rename", "Export", "تصدير", "Amend", "Edit", "تعديل", "Attach a file", "Add a tag", "Remove tag onsite", "Share this document", "إرفاق ملف", "إضافة وسم", "إزالة الوسم onsite", "مشاركة هذا المستند"], present: [] },
  "restricted-actions": { absent: ["Submit", "اعتماد", "Delete", "حذف", "Export", "تصدير", "Amend"], present: ["Save", "حفظ"] },
  "zero-transitions": { absent: ["Submit", "اعتماد"], present: ["Save", "حفظ"] },
  "limited-fields": { absent: [], present: ["Submit", "اعتماد"] },
  "mixed-records": { absent: [], present: [] },
  admin: { absent: [], present: ["Submit", "اعتماد", "Customize", "User Permissions", "Role Permissions Manager", "Import", "استيراد"] },
  developer: { absent: [], present: ["Submit", "اعتماد", "Show traceback", "عرض تتبع الخطأ"] },
};
const TRACEBACK = ["Show traceback", "عرض تتبع الخطأ"];
export const PROFILES = Object.fromEntries(PROFILE_ORDER.map((id) => [id, {
  ...PROFILE_DATA[id], present: NAMES[id].present,
  // the traceback is for the developer profile only (developerMode + canSeeTraceback)
  absent: id === "developer" ? NAMES[id].absent : [...NAMES[id].absent, ...TRACEBACK],
}])) as Record<ProfileId, PlaygroundProfile>;

/** The playground's extra users (the simulator's User list gets them). */
export const PLAYGROUND_USERS = ["hana@example.com", "dev@example.com"];

/** The chosen profile: localStorage when the host allows it, else this module's memory (a host may block storage). */
let memory: ProfileId | null = null;
export function readProfile(): ProfileId {
  try {
    const v = localStorage.getItem(PROFILE_STORAGE_KEY) as ProfileId | null;
    if (v && PROFILE_ORDER.includes(v)) return v;
  } catch { /* storage blocked */ }
  return memory ?? "full";
}
export function storeProfile(id: ProfileId) {
  memory = id;
  try { localStorage.setItem(PROFILE_STORAGE_KEY, id); } catch { /* storage blocked: memory only */ }
}
