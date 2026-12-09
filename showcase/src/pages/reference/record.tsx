/**
 * Build an Application → Record Page (`#ref-record`): THE canonical record page (owner-approved, 0.12.0 P2) — one
 * RecordPage frame (one Back / Save / ⋯ / header card, the canonical RecordRail with glass cards, RecordTabs, a Details
 * sheet on phones) in three bindings, picked with the Binding switch:
 *  - Generic: RecordPage + RecordRail + RecordEditSession on illustrative data (no backend; the host passes the rights);
 *  - Frappe: FrappeRecordPage on the SIMULATED Frappe site (rights from the server, fail closed);
 *  - Sayr: SayrRecordPage / SayrNewRecordPage on the FAKE Sayr engine.
 * The canonical controls drive real inputs only: the profile is the simulated server's session and DocPerm rows (and the
 * Sayr engine's can_act / can_tick; for Generic the rights a host would pass), Rights: Unknown removes what the server
 * says the user may do, the data state is transport behaviour, the scenarios are server data (record, lifecycle state,
 * SLA clock, Frappe Workflow) and every toggle is a prop of the binding's component, printed in the Recipe.
 * record.5 (§5): THE only record-page demonstration. The configuration (binding, rights known / unknown / denied, lifecycle
 * on / off, SLA clock and playbook, submittable, records) is one stored object (record/config.ts), preset by the former
 * addresses (#ref-sayr, #ref-sayr-create, #record-page-crm → doc/compat.json); RecordCapabilities says which component to
 * use and which capabilities this configuration has.
 * The Desk-style form (FrappeForm + FrappeFormSidebar + FrappeTimeline) moved to `#desk-form` (Component Library).
 * Inner ids kept: `ref-record-page`, `ref-record-recipe`, `ref-record-supplied`, `ref-record-advanced`; test ids
 * `ref-record` (Frappe binding), `ref-record-sayr`, `ref-record-generic`, `record-variant` (the Binding switch).
 */
import * as React from "react";
import { Info } from "lucide-react";
import { FRAPPE_RECORD_SECTIONS, type FrappeRecordSectionId } from "@ui/frappe";
import { Example, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Readout } from "../frappe/shared";
import {
  AdvancedExamples, CanonicalControls, CodeBlock, PermissionScope, PROFILES, Recipe, useCanonicalProfile, type DataState,
} from "../../demos/canonical";
import { Covers, RequestLog, SimulatedBackend, useLog } from "./shared";
import { SAYR_ENGINE } from "./record/SayrRecordDemo";
import { Choice, MultiChoice } from "./record/Choice";
import { useRecordConfig, type RecordRights } from "./record/config";
import { RecordCapabilities } from "./record/Capabilities";
import { FrappeRecordPageDemo, type ConnectionsMode, type EditMode, type FrappeRecordOptions } from "./record/FrappeRecordDemo";
import { SayrRecordVariant, type SayrRecordOptions } from "./record/SayrRecordVariant";
import { GENERIC_SECTIONS, GENERIC_STAGES, GenericRecordDemo, genericPresent, type GenericRecordOptions, type GenericRights, type GenericSectionId, type GenericStage } from "./record/GenericRecordDemo";
import { ADVANCED, IMPORT_CORE, IMPORT_FRAPPE, IMPORT_SAYR, MINIMAL, PROVIDER, SUPPLIED, frappePageCode, genericCode, sayrCode } from "./record/recipe";
import {
  SAYR_STATES, WORKFLOW_STATES, frappeRecordSite, presentFor, sayrRecordSite, type ErrorKind, type FrappeRecordChoice, type SayrStateKey, type SlaScenario, type WorkflowStateKey,
} from "./record/sites";
import { VARIANTS, type RecordVariant } from "./record/sites";

const SAYR_STATE_LABEL: Record<SayrStateKey, L> = {
  New: l("New (no playbook)", "جديدة (بلا كتيّب)"),
  Triage: l("Triage (playbook: 3 steps)", "الفرز (كتيّب: 3 خطوات)"),
  "In Progress": l("In Progress (playbook: 4 steps)", "قيد التنفيذ (كتيّب: 4 خطوات)"),
  "Waiting on Customer": l("Waiting on Customer (on hold)", "بانتظار العميل (معلّقة)"),
  Resolved: l("Resolved (end of lifecycle)", "تم الحل (نهاية دورة الحياة)"),
};
const GENERIC_STAGE_LABEL: Record<GenericStage, L> = {
  qualification: l("Qualification", "تأهيل"), negotiation: l("Negotiation", "تفاوض"), won: l("Won (end of lifecycle)", "ربح (نهاية دورة الحياة)"),
};
const WORKFLOW_STATE_LABEL: Record<WorkflowStateKey, L> = {
  Draft: l("Draft", "مسودة"), "Pending Approval": l("Pending Approval", "بانتظار الموافقة"), Approved: l("Approved (end, submitted)", "معتمد (النهاية)"), Rejected: l("Rejected", "مرفوض"),
};
const GENERIC_SECTION_OPTIONS: { value: GenericSectionId; label: L }[] = [
  { value: "assignment", label: l("Assignment", "التعيين") }, { value: "organization", label: l("Organization", "المؤسسة") }, { value: "tasks", label: l("Tasks", "المهام") },
];
const FRAPPE_SECTION_LABEL: Record<FrappeRecordSectionId, L> = {
  lifecycle: l("Lifecycle", "دورة الحياة"), assignment: l("Assignment", "التعيين"), sla: l("SLA", "اتفاقية الخدمة"), playbook: l("Playbook", "دليل الإجراءات"), tasks: l("Tasks", "المهام"), notes: l("Notes", "الملاحظات"), attachments: l("Attachments", "المرفقات"),
  tags: l("Tags", "الوسوم"), shared: l("Shared With", "المشاركة"), followers: l("Followed By", "المتابعون"), seen: l("Seen By", "شوهد من"), likes: l("Likes", "الإعجابات"),
};
const FRAPPE_SECTION_OPTIONS = FRAPPE_RECORD_SECTIONS.map((v) => ({ value: v, label: FRAPPE_SECTION_LABEL[v] ?? l(v, v) }));

const COVERS: [string, L][] = [
  ["RP frame", l("One frame in every binding: one Back, one header card, one Save, one ⋯; RecordTabs; glass surfaces", "إطار واحد في كل ربط: رجوع واحد وبطاقة رأس واحدة وحفظ واحد و ⋯ واحدة")],
  ["RP rail", l("The canonical rail: Lifecycle pinned, the sections on / off, Customize sections (kept per key)", "الشريط المعتمد: دورة الحياة مثبّتة والأقسام وتخصيصها")],
  ["RP phone", l("Phones: Back · Details · Save · ⋯ in one row, the rail in a Details sheet; tablets stack", "الهاتف: رجوع · التفاصيل · حفظ · ⋯ والشريط في لوحة تفاصيل")],
  ["RP perms", l("Read-only / restricted / no transitions / unknown rights: no control the user may not use (unknown → none)", "قراءة فقط / مقيّد / بلا انتقالات / حقوق غير معروفة: لا عنصر غير مسموح")],
  ["G-04", l("Lifecycle: the path, the current state, only the valid next actions; end of lifecycle; a Frappe Workflow transition", "دورة الحياة: المسار والحالة والإجراءات الصالحة ونهاية الدورة وانتقال سير عمل فرابيه")],
  ["G-05 / G-06 / G-07", l("Sayr: Phase and Status wording; the playbook of the current status; SLA before due / at risk / overdue / met", "صاير: المرحلة والحالة والكتيّب و SLA")],
  ["B-01 … B-10", l("Frappe: Assignment, Notes, Attachments, Tags, Shared With, Followed By, Seen By, Likes as rail cards", "فرابيه: الإسناد والملاحظات والمرفقات والوسوم والمشاركة كبطاقات")],
];

type OnOff = "on" | "off";
const ON_OFF: { value: OnOff; label: L }[] = [{ value: "on", label: l("On", "مفعّل") }, { value: "off", label: l("Off", "معطّل") }];
const BINDING_LABEL: Record<RecordVariant, L> = { generic: l("Generic", "عام"), frappe: l("Frappe", "فرابيه"), sayr: l("Sayr", "صاير") };
const COMPONENT_OF: Record<RecordVariant, string> = { generic: "RecordPage + RecordRail", frappe: "FrappeRecordPage", sayr: "SayrRecordPage" };

export function RefRecordPage() {
  const tr = useTr();
  const [profile, setProfile] = useCanonicalProfile();
  const [state, setState] = React.useState<DataState>("normal");
  const [errorKind, setErrorKind] = React.useState<ErrorKind>(500);
  // record.5: one stored configuration (deep links preset it; the Tablet / Phone frames read the same one)
  const [cfg, setCfg] = useRecordConfig();
  const variant = cfg.binding;
  const setVariant = (binding: RecordVariant) => setCfg({ binding });
  const rights = cfg.rights;
  const setRights = (r: RecordRights) => setCfg({ rights: r });
  // 0.12.0-record.2: read first per section by default — the canonical record (D5; FrappeRecordPage's default)
  const [editMode, setEditMode] = React.useState<EditMode>("section");
  // Generic: the record state, the lifecycle stage and the rail (host data and RecordRail props)
  const genRecord = cfg.genRecord;
  const setGenRecord = (genRecord: "new" | "saved") => setCfg({ genRecord });
  const stage = cfg.stage;
  const setStage = (stage: GenericStage) => setCfg({ stage });
  const [genSections, setGenSections] = React.useState<GenericSectionId[]>(GENERIC_SECTIONS);
  const [customize, setCustomize] = React.useState<OnOff>("on");
  // Frappe: scenario (server data) and props
  const submittable = cfg.submittable === "yes";
  // a non-submittable DocType has no submitted / cancelled records and no Workflow with submit states
  const record: FrappeRecordChoice = !submittable && (cfg.frappeRecord === "SR-0002" || cfg.frappeRecord === "SR-0003") ? "SR-0001" : cfg.frappeRecord;
  const setRecord = (frappeRecord: FrappeRecordChoice) => setCfg({ frappeRecord });
  const workflow: OnOff = submittable ? cfg.workflow : "off";
  const setWorkflow = (w: OnOff) => setCfg({ workflow: w });
  const wfState = cfg.wfState;
  const setWfState = (wfState: WorkflowStateKey) => setCfg({ wfState });
  const [connections, setConnections] = React.useState<ConnectionsMode>("off");
  const [frappeSections, setFrappeSections] = React.useState<FrappeRecordSectionId[]>([...FRAPPE_RECORD_SECTIONS]);
  // Sayr: scenario (fake engine data) and props
  const sayrRecord = cfg.sayrRecord;
  const setSayrRecord = (sayrRecord: "new" | "saved") => setCfg({ sayrRecord });
  const lifecycle = cfg.sayrStatus;
  const setLifecycle = (sayrStatus: SayrStateKey) => setCfg({ sayrStatus });
  const sla = cfg.sla;
  const setSla = (s: SlaScenario) => setCfg({ sla: s });
  const [railExtras, setRailExtras] = React.useState<OnOff>("on");
  const [pageTabs, setPageTabs] = React.useState<OnOff>("off");
  const [extraCards, setExtraCards] = React.useState<OnOff>("off");
  const [headerSlots, setHeaderSlots] = React.useState<OnOff>("off");
  const [oneForm, setOneForm] = React.useState<OnOff>("off");
  const [surface, setSurface] = React.useState<"plain" | "glass">("glass");
  const { log, push } = useLog();
  const unknown = rights === "unknown";
  const denied = rights === "denied";

  const frappeSite = React.useMemo(() => (variant === "frappe" ? frappeRecordSite({
    profile, state, errorKind, workflow: workflow === "on", record: record === "new" ? "SR-0001" : record, workflowState: workflow === "on" && record === "SR-0001" ? wfState : undefined, unknownRights: unknown,
    denied, submittable,
  }) : null), [variant, profile, state, errorKind, workflow, record, wfState, unknown, denied, submittable]);
  const sayrSite = React.useMemo(() => (variant === "sayr" ? sayrRecordSite({ profile, state, errorKind, sla, lifecycle, unknownRights: unknown, denied }) : null), [variant, profile, state, errorKind, sla, lifecycle, unknown, denied]);

  const p = PROFILES[profile];
  const genericRights: GenericRights = { known: !unknown, write: p.sayr.canTick, transitions: p.sayr.canAct, denied };
  const genericOptions: GenericRecordOptions = { record: genRecord, stage, sections: genSections, customize: customize === "on", editMode, lifecycle: cfg.genLifecycle === "on", surface: cfg.surface };
  const frappeOptions: FrappeRecordOptions = {
    record, editMode, timelineFilters: true, connections, customize: customize === "on",
    railSections: frappeSections.length === FRAPPE_RECORD_SECTIONS.length ? undefined : frappeSections,
  };
  const sayrOptions: SayrRecordOptions = {
    record: sayrRecord, editMode, railExtras: railExtras === "on", pageTabs: pageTabs === "on", extraCards: extraCards === "on", headerSlots: headerSlots === "on",
    oneForm: oneForm === "on", surface,
  };
  const code = variant === "generic" ? genericCode(genericOptions) : variant === "frappe" ? frappePageCode(frappeOptions, workflow === "on") : sayrCode(sayrOptions);
  const present = variant === "generic" ? genericPresent(genericRights, stage, genRecord, cfg.genLifecycle === "on")
    : presentFor(variant, profile, { record, workflow: workflow === "on", lifecycle, unknownRights: unknown, denied, submittable });

  return (
    <div className="space-y-10">
      <SimulatedBackend engine={variant === "sayr" ? SAYR_ENGINE : undefined}
        note={variant === "generic" ? l("Generic binding: illustrative data in the page (no backend) — the host loads the record and passes the rights; Loading / Empty / Error are a simulated fetch.", "الربط العام: بيانات توضيحية في الصفحة (بلا خادم) — المضيف يحمّل السجل ويمرّر الحقوق؛ التحميل والفراغ والخطأ جلب محاكى.") : undefined} />
      {/* not sticky here: the record's own toolbar, tab bar and rail are sticky (lg:top-24) and the bar would cover them */}
      <CanonicalControls pageId="ref-record" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
        <Choice testId="record-variant" legend={l("Binding", "الربط")} value={variant} onChange={setVariant}
          options={VARIANTS.map((v) => ({ value: v, label: BINDING_LABEL[v] }))} />
        <Choice testId="record-rights" legend={l("Rights", "الحقوق")} value={rights} onChange={setRights}
          options={[{ value: "known", label: l("From the profile", "من الملف") }, { value: "unknown", label: l("Unknown (not reported)", "غير معروفة") }, { value: "denied", label: l("Denied (no access)", "مرفوضة (بلا وصول)") }]} />
        {variant === "generic" ? (
          <Choice testId="record-lifecycle-onoff" legend={l("Lifecycle", "دورة الحياة")} value={cfg.genLifecycle} onChange={(v) => setCfg({ genLifecycle: v })} options={ON_OFF} />
        ) : variant === "frappe" ? (
          <Choice testId="record-workflow" legend={l("Lifecycle (Frappe Workflow)", "دورة الحياة (سير عمل فرابيه)")} value={workflow} onChange={setWorkflow}
            options={submittable ? [{ value: "off", label: l("None", "بلا") }, { value: "on", label: l("Approval workflow", "سير موافقة") }] : [{ value: "off", label: l("None", "بلا") }]} />
        ) : (
          <span className="text-xs text-muted-foreground" data-testid="record-lifecycle-onoff">{tr(l("Lifecycle: always on (a Sayr record has one)", "دورة الحياة: دائماً (لسجل صاير دورة حياة)"))}</span>
        )}
        {variant === "frappe" && (
          <Choice testId="record-submittable" legend={l("DocType", "نوع المستند")} value={cfg.submittable} onChange={(v) => setCfg({ submittable: v })}
            options={[{ value: "yes", label: l("Submittable", "قابل للاعتماد") }, { value: "no", label: l("Not submittable", "غير قابل للاعتماد") }]} />
        )}
        <Choice testId="record-edit-mode" legend={l("Editing", "التحرير")} value={editMode} onChange={setEditMode}
          options={[{ value: "always", label: l("Always editable", "قابل للتحرير دائماً") }, { value: "section", label: l("Read first · per section", "القراءة أولاً · لكل قسم") }, { value: "record", label: l("Read first · whole record", "القراءة أولاً · السجل كله") }]} />
        {state === "error" && (
          <Choice testId="record-error-kind" legend={l("Server answers", "يجيب الخادم")} value={String(errorKind) as "403" | "500"} onChange={(v) => setErrorKind(Number(v) as ErrorKind)}
            options={[{ value: "500", label: l("500 server error", "500 خطأ خادم") }, { value: "403", label: l("403 not permitted", "403 غير مسموح") }]} />
        )}
      </CanonicalControls>

      <RecordCapabilities config={{ ...cfg, workflow }} />

      <div role="note" data-testid="record-honest-note" className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{tr(l(
          "The canonical record page: one RecordPage frame in three bindings — Generic (RecordPage + RecordRail), Frappe (FrappeRecordPage), Sayr (SayrRecordPage). Same toolbar, header card, rail and phone Details sheet in each. The Desk-style form (FrappeForm + FrappeFormSidebar + FrappeTimeline) is a specialised Desk-parity screen:",
          "صفحة السجل المعتمدة: إطار RecordPage واحد في ثلاثة ارتباطات — عام (RecordPage + RecordRail) وفرابيه (FrappeRecordPage) وصاير (SayrRecordPage)؛ صفحة مركّبة بشريط الأدوات وبطاقة الرأس والشريط ولوحة التفاصيل نفسها. أما نموذج ديسك (FrappeForm + FrappeFormSidebar + FrappeTimeline) فشاشة متخصّصة لتكافؤ ديسك:"))}{" "}
          <a href="#desk-form" className="font-medium text-primary underline-offset-2 hover:underline">{tr(l("Desk-style form (specialised)", "نموذج بنمط ديسك (متخصّص)"))}</a></span>
      </div>

      {unknown && variant !== "generic" && (
        <p role="note" data-testid="record-unknown-note" className="text-xs text-muted-foreground">{tr(l(
          "Unknown rights: the session reports no roles. A saved Frappe document still carries the server's own rights (docinfo.permissions — Frappe always sends them), so they decide there; on a new record (Record: New) nothing is known and nothing that changes the record is offered.",
          "حقوق غير معروفة: لا أدوار في الجلسة. يحمل مستند فرابيه المحفوظ صلاحيات الخادم (docinfo.permissions) فهي التي تقرّر؛ وفي السجل الجديد لا شيء معروف فلا يُعرض ما يغيّر السجل."))}</p>
      )}

      {state === "empty" && (
        <p role="note" data-testid="record-empty-note" className="text-xs text-muted-foreground">{tr(l(
          "Empty on a record page: the record exists, but nothing is attached to it — no comments, e-mails, attachments, assignments or tasks, versions, tags, likes or views. The rail cards show their own empty states.",
          "الفراغ في صفحة السجل: السجل موجود لكن لا شيء مرتبط به — لا تعليقات ولا رسائل ولا مرفقات ولا إسنادات أو مهام ولا نسخ ولا وسوم ولا إعجابات ولا مشاهدات. تعرض بطاقات الشريط حالاتها الفارغة."))}</p>
      )}

      <PermissionScope profile={profile} present={present}>
        <Section id="ref-record-page" title={l("A complete record page", "صفحة سجل كاملة")}
          description={variant === "generic" ? l(
            "RecordPage + RecordHeaderCard + RecordTabs + RecordRail + RecordEditSession on a deal (illustrative data): Back, Save, the lifecycle Actions and the ⋯ menu in one toolbar; the rail with Lifecycle pinned and Customize sections; on a phone the rail opens in a Details sheet. The profile decides what the host passes: write (Save, editable cards, ⋯) and transitions.",
            "RecordPage مع RecordHeaderCard و RecordTabs و RecordRail و RecordEditSession على صفقة (بيانات توضيحية): الرجوع والحفظ والإجراءات وقائمة ⋯ في شريط واحد؛ ودورة الحياة مثبّتة في الشريط؛ وعلى الهاتف لوحة تفاصيل. يحدّد الملف ما يمرّره المضيف.")
            : variant === "frappe" ? l(
            "FrappeRecordPage on Service Request SR-0001 (simulated Frappe site): the form's sections as cards, the form's own Save / Submit / workflow Actions / ⋯ in the page toolbar, the rail (Lifecycle, Assignment, Notes, Attachments, Tags, Shared With, Followed By, Seen By, Likes). Every right comes from the simulated server. Turn the Frappe Workflow on to run Send for Approval → Approve (Approved is the end of the lifecycle).",
            "FrappeRecordPage على طلب الخدمة SR-0001 (موقع فرابيه محاكى): أقسام النموذج كبطاقات، والحفظ والاعتماد وإجراءات سير العمل وقائمة ⋯ في شريط الصفحة، والشريط الجانبي. كل حق من الخادم المحاكى. فعّل سير العمل لتجربة الإرسال للموافقة ثم الاعتماد.")
            : l(
            "SayrRecordPage on Repair Ticket RT-0001: Lifecycle (valid next actions, the full diagram), SLA with a countdown on a fixed clock, the playbook of the current status, Assignment, Tasks, Pinned Notes, Attachments and the rail extras; on a phone the rail opens in a Details sheet. Record: New opens SayrNewRecordPage. The profile decides which transitions the engine lists and whether steps can be ticked.",
            "SayrRecordPage على تذكرة الإصلاح RT-0001: دورة الحياة والإجراءات الصالحة والمخطط، SLA مع عدّ تنازلي على ساعة ثابتة، كتيّب الحالة الحالية، الإسناد والمهام والملاحظات والمرفقات؛ وعلى الهاتف لوحة تفاصيل. «جديد» يفتح SayrNewRecordPage. يحدّد الملف الانتقالات وإمكانية تأشير الخطوات.")}>
          <Covers items={COVERS} />
          <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-3" data-testid="record-scenario" data-variant={variant}>
            <p className="text-xs font-medium text-foreground">{tr(variant === "generic" ? l("Scenario (host data) and RecordPage / RecordRail props", "السيناريو (بيانات المضيف) وخصائص RecordPage و RecordRail") : variant === "frappe" ? l("Scenario (server data) and FrappeRecordPage props", "السيناريو (بيانات الخادم) وخصائص FrappeRecordPage") : l("Scenario (fake Sayr engine) and SayrRecordPage props", "السيناريو (محرّك صاير الوهمي) وخصائص SayrRecordPage"))}</p>
            {variant === "generic" ? (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Choice testId="record-state" legend={l("Record", "السجل")} value={genRecord} onChange={setGenRecord}
                  options={[{ value: "new", label: l("New", "جديد") }, { value: "saved", label: l("Saved", "محفوظ") }]} />
                <Choice testId="record-lifecycle" legend={l("Lifecycle", "دورة الحياة")} value={stage} onChange={setStage}
                  options={GENERIC_STAGES.map((s) => ({ value: s, label: GENERIC_STAGE_LABEL[s] }))} />
                <MultiChoice testId="record-rail-sections" legend={l("Rail sections", "أقسام الشريط")} value={genSections} onChange={setGenSections} options={GENERIC_SECTION_OPTIONS} />
                <Choice testId="record-rail-customize" legend={l("Customize sections", "تخصيص الأقسام")} value={customize} onChange={setCustomize} options={ON_OFF} />
                <Choice testId="record-generic-surface" legend={l("surface", "surface")} value={cfg.surface} onChange={(v) => setCfg({ surface: v })}
                  options={[{ value: "glass", label: l("glass (default)", "glass (الافتراضي)") }, { value: "plain", label: l("plain", "plain") }]} />
              </div>
            ) : variant === "frappe" ? (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Choice testId="record-docstatus" legend={l("Record", "السجل")} value={record} onChange={setRecord}
                  options={submittable ? [{ value: "new", label: l("New", "جديد") }, { value: "SR-0001", label: l("SR-0001 draft", "SR-0001 مسودة") }, { value: "SR-0002", label: l("SR-0002 submitted", "SR-0002 معتمد") }, { value: "SR-0003", label: l("SR-0003 cancelled", "SR-0003 ملغى") }]
                    : [{ value: "new", label: l("New", "جديد") }, { value: "SR-0001", label: l("SR-0001 saved", "SR-0001 محفوظ") }]} />
                {workflow === "on" && record === "SR-0001" && (
                  <Choice testId="record-workflow-state" legend={l("Workflow state (server)", "حالة سير العمل (الخادم)")} value={wfState} onChange={setWfState}
                    options={WORKFLOW_STATES.map((s) => ({ value: s, label: WORKFLOW_STATE_LABEL[s] }))} />
                )}
                <Choice testId="record-connections" legend={l("connections", "connections")} value={connections} onChange={setConnections}
                  options={[{ value: "off", label: l("Off", "معطّل") }, { value: "on", label: l("On (canRead)", "مفعّل (canRead)") }, { value: "hide-empty", label: l("hideWhenEmpty", "hideWhenEmpty") }]} />
                <MultiChoice testId="record-rail-sections" legend={l("Rail sections", "أقسام الشريط")} value={frappeSections} onChange={setFrappeSections} options={FRAPPE_SECTION_OPTIONS} />
                <Choice testId="record-rail-customize" legend={l("Customize sections", "تخصيص الأقسام")} value={customize} onChange={setCustomize} options={ON_OFF} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Choice testId="record-state" legend={l("Record", "السجل")} value={sayrRecord} onChange={setSayrRecord}
                  options={[{ value: "new", label: l("New", "جديد") }, { value: "saved", label: l("Saved", "محفوظ") }]} />
                <Choice testId="record-lifecycle" legend={l("Status", "الحالة")} value={lifecycle} onChange={setLifecycle}
                  options={SAYR_STATES.map((s) => ({ value: s, label: SAYR_STATE_LABEL[s] }))} />
                <Choice testId="record-playbook" legend={l("Playbook", "الكتيّب")} value={lifecycle === "Triage" || lifecycle === "In Progress" ? "on" : "off"}
                  onChange={(v) => setLifecycle(v === "on" ? "In Progress" : "Waiting on Customer")}
                  options={[{ value: "on", label: l("Status with a playbook", "حالة لها كتيّب") }, { value: "off", label: l("Status without one", "حالة بلا كتيّب") }]} />
                <Choice testId="record-sla" legend={l("SLA clock", "ساعة SLA")} value={sla} onChange={setSla} options={[
                  { value: "running", label: l("Before due", "قبل الموعد") }, { value: "at-risk", label: l("At risk (88 %)", "معرّضة للخطر (88٪)") },
                  { value: "breached", label: l("Overdue", "متأخرة") }, { value: "fulfilled", label: l("Met", "مستوفاة") },
                  { value: "paused", label: l("Paused", "متوقفة") }, { value: "none", label: l("No SLA", "بلا SLA") },
                ]} />
                <Choice testId="record-rail-extras" legend={l("railExtras", "railExtras")} value={railExtras} onChange={setRailExtras} options={ON_OFF} />
                <Choice testId="record-page-tabs" legend={l("pageTabs (History)", "pageTabs (السجل)")} value={pageTabs} onChange={setPageTabs} options={ON_OFF} />
                <Choice testId="record-extra-cards" legend={l("extraCards", "extraCards")} value={extraCards} onChange={setExtraCards} options={ON_OFF} />
                <Choice testId="record-header-slots" legend={l("headerLine / headerActions", "headerLine / headerActions")} value={headerSlots} onChange={setHeaderSlots} options={ON_OFF} />
                <Choice testId="record-one-form" legend={l("oneForm", "oneForm")} value={oneForm} onChange={setOneForm} options={ON_OFF} />
                {sayrRecord === "saved" && ( // SayrRecordPage's surface (glass by default); the new-record page keeps its plain default
                  <Choice testId="record-surface" legend={l("surface", "surface")} value={surface} onChange={setSurface}
                    options={[{ value: "glass", label: l("glass (default)", "glass (الافتراضي)") }, { value: "plain", label: l("plain", "plain") }]} />
                )}
              </div>
            )}
          </div>
          {/* record.4: the frame doesn't clip as a scroller (Example `sticky`), so on a phone the record page's toolbar sticks
              under the Showcase's own sticky bars (its offset: --sf-record-toolbar-top) while the page scrolls */}
          <Example title={l(COMPONENT_OF[variant], COMPONENT_OF[variant])} code={code} className="p-0" sticky>
            <div data-testid="record-binding" data-binding={variant} data-rights={rights} data-lifecycle={variant === "generic" ? cfg.genLifecycle : variant === "frappe" ? workflow : "on"}
              data-submittable={variant === "frappe" ? cfg.submittable : undefined} data-record-choice={variant === "generic" ? genRecord : variant === "frappe" ? record : sayrRecord}
              data-sla={variant === "sayr" ? sla : undefined} data-status={variant === "sayr" ? lifecycle : undefined} className="[--sf-record-toolbar-top:6.75rem]">
              {variant === "generic" ? (
                <GenericRecordDemo key={`${profile}-${rights}-${state}-${genRecord}-${cfg.genLifecycle}`} state={state} rights={genericRights} options={genericOptions} push={push} />
              ) : variant === "frappe" && frappeSite ? (
                <FrappeRecordPageDemo key={`${profile}-${rights}-${state}-${errorKind}-${workflow}-${wfState}-${record}-${cfg.submittable}`} site={frappeSite} state={state} options={frappeOptions} push={push} />
              ) : sayrSite ? (
                <SayrRecordVariant key={`${profile}-${rights}-${state}-${errorKind}-${sla}-${lifecycle}-${sayrRecord}`} site={sayrSite} options={sayrOptions} push={push} />
              ) : null}
            </div>
          </Example>
          <div className="grid gap-3 lg:grid-cols-2">
            <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
            {variant === "frappe" && frappeSite ? <RequestLog site={frappeSite} filter={(m) => !m.includes("getdoctype")} />
              : sayrSite ? <RequestLog site={sayrSite as never} filter={(m) => !m.includes("getdoctype")} /> : null}
          </div>
        </Section>
      </PermissionScope>

      <Recipe id="ref-record-recipe"
        description={l("One record page, three bindings. Generic data: RecordPage + RecordRail (@solvfast/ui). A Frappe document: FrappeRecordPage (@solvfast/ui/frappe, no Sayr needed). A record under a Sayr lifecycle: SayrRecordPage / SayrNewRecordPage. FrappeForm + FrappeFormSidebar is the specialised Desk-style form (#desk-form).",
          "صفحة سجل واحدة وثلاثة ارتباطات. بيانات عامة: RecordPage + RecordRail. مستند فرابيه: FrappeRecordPage (بلا صاير). سجل تحت دورة حياة صاير: SayrRecordPage / SayrNewRecordPage. أما FrappeForm + FrappeFormSidebar فنموذج ديسك المتخصّص (‎#desk-form‎).")}
        importLine={`${IMPORT_CORE}\n${IMPORT_FRAPPE}\n${IMPORT_SAYR}`} provider={PROVIDER} minimal={MINIMAL} complete={code} />
      <Section id="ref-record-supplied" title={l("What is automatic, opt-in or needs the backend", "ما هو تلقائي أو اختياري أو يحتاج الخادم")}>
        <dl className="grid gap-3 md:grid-cols-2" data-testid="record-supplied">
          {SUPPLIED.map((x) => (
            <div key={x.k.en} className="rounded-xl border border-border bg-card/60 p-3">
              <dt className="text-sm font-medium text-foreground">{tr(x.k)}</dt>
              <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr(x.v)}</dd>
            </div>
          ))}
        </dl>
        <CodeBlock label={l("The current binding's props (follow the toggles above)", "خصائص الربط الحالي (تتبع المفاتيح أعلاه)")} code={code} />
      </Section>
      <AdvancedExamples id="ref-record-advanced" items={ADVANCED} title={l("Related components and specialised screens", "مكوّنات ذات صلة وشاشات متخصّصة")}
        description={l("Everything about the record page itself is configured above. These are the parts on their own and the specialised screens (Desk-style form, lifecycle diagram, type configuration).", "كل ما يخصّ صفحة السجل مهيّأ أعلاه. هذه هي الأجزاء منفردة والشاشات المتخصّصة.")} />
    </div>
  );
}
