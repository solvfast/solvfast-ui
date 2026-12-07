/**
 * Build an Application → Record Page (`#ref-record`): the recommended record experience, in two variants over SIMULATED
 * backends —
 *  - "Frappe record": FrappeForm (header, status, toolbar, tabs, ⋯ menu, Connections, Frappe Workflow actions) with
 *    FrappeFormSidebar + Followed By + Seen By + See on Website in its `aside`, and FrappeTimeline below (reference site);
 *  - "Sayr record": SayrRecordPage, the #ref-sayr composition (fake Sayr engine).
 * The canonical controls drive real inputs only: the profile is the simulated server's session and DocPerm rows (and the
 * Sayr engine's can_act / can_tick), the data state is transport behaviour, the scenarios are server data (record,
 * lifecycle state, SLA clock, Frappe Workflow) and every toggle is a prop of the canonical component, printed in the
 * Recipe. Inner ids kept: `ref-record-page`; test ids `ref-record`, `ref-sidebar`, `ref-activity`, `see-on-website`.
 */
import * as React from "react";
import { Info } from "lucide-react";
import type { FormSidebarSectionId } from "@ui";
import { Example, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Readout } from "../frappe/shared";
import {
  AdvancedExamples, CanonicalControls, CodeBlock, PermissionScope, Recipe, useCanonicalProfile, type DataState,
} from "../../demos/canonical";
import { Covers, RequestLog, SimulatedBackend, useLog } from "./shared";
import { SAYR_ENGINE } from "./record/SayrRecordDemo";
import { Choice, MultiChoice, useStoredChoice } from "./record/Choice";
import { FrappeRecordDemo, FrappeRecordPageDemo, type ConnectionsMode, type EditMode, type FrappeRecordOptions } from "./record/FrappeRecordDemo";
import { SayrRecordVariant, type SayrRecordOptions } from "./record/SayrRecordVariant";
import { ADVANCED, IMPORT_CORE, IMPORT_FRAPPE, IMPORT_SAYR, MINIMAL, PROVIDER, SUPPLIED, frappeCode, frappePageCode, sayrCode } from "./record/recipe";
import {
  SAYR_STATES, frappeRecordSite, presentFor, sayrRecordSite, type ErrorKind, type FrappeRecordName, type SayrStateKey, type SlaScenario,
} from "./record/sites";

import { VARIANTS, VARIANT_STORAGE_KEY, type RecordVariant } from "./record/sites";

const SECTION_OPTIONS: { value: FormSidebarSectionId; label: L }[] = [
  { value: "assign", label: l("Assigned To", "مُسنَد إلى") },
  { value: "attachments", label: l("Attachments", "المرفقات") },
  { value: "tags", label: l("Tags", "الوسوم") },
  { value: "share", label: l("Shared With", "المشاركة") },
  { value: "stats", label: l("Likes & comments row", "صف الإعجابات والتعليقات") },
  { value: "meta", label: l("Created / modified", "الإنشاء والتعديل") },
  { value: "comments", label: l("Comment count", "عدد التعليقات") },
];
const ALL_SECTIONS = SECTION_OPTIONS.map((o) => o.value);

const SAYR_STATE_LABEL: Record<SayrStateKey, L> = {
  New: l("New (no playbook)", "جديدة (بلا كتيّب)"),
  Triage: l("Triage (playbook: 3 steps)", "الفرز (كتيّب: 3 خطوات)"),
  "In Progress": l("In Progress (playbook: 4 steps)", "قيد التنفيذ (كتيّب: 4 خطوات)"),
  "Waiting on Customer": l("Waiting on Customer (on hold)", "بانتظار العميل (معلّقة)"),
  Resolved: l("Resolved (closed)", "تم الحل (مغلقة)"),
};

const COVERS: [string, L][] = [
  ["A-15 / A-11", l("Header: title, image (Change), status pill", "الرأس: العنوان والصورة وحبّة الحالة")],
  ["B-01", l("Assigned To: add (with details), mark Done, remove", "مُسنَد إلى: إضافة مع التفاصيل وإنهاء وإزالة")],
  ["B-02", l("Attachments: upload / Library / Link, remove (max_attachments 5)", "المرفقات: رفع ومكتبة ورابط وحذف")],
  ["B-03", l("Tags: add with suggestions, remove", "الوسوم: إضافة مع اقتراحات وحذف")],
  ["B-04", l("Shared With: Share dialog (Everyone + users, Read / Write / Submit / Share)", "المشاركة: حوار المشاركة")],
  ["B-06", l("Created by / last edited by, relative times", "أنشأه / آخر تعديل")],
  ["B-05 / B-10 / A-19", l("Followed By (Follow / Unfollow), Seen By, See on Website (published route) — generic ./frappe pieces", "المتابعون وشوهد من والعرض على الموقع")],
  ["B-07", l("Like (heart) and liked-by list", "الإعجاب وقائمة المعجبين")],
  ["B-08", l("Timeline: field changes from Version rows, assignment logs, filters", "السجل: تغييرات الحقول وسجلات الإسناد والتصفية")],
  ["B-09", l("Comments with @mentions (edit, delete), an e-mail Communication", "التعليقات مع الإشارات ورسالة بريد")],
  ["G-13", l("Business words only (no DocType / docfield terms) in the sidebar", "كلمات أعمال فقط في الشريط الجانبي")],
  ["G-04", l("Sayr variant — Lifecycle card: the path, the current status, only the valid next actions; View full lifecycle → diagram", "متغيّر صاير — بطاقة دورة الحياة والإجراءات الصالحة والمخطط")],
  ["G-05 / G-06", l("Sayr variant — Phase and Status wording; the playbook checklist of the current status (pick Triage or In Progress)", "متغيّر صاير — المرحلة والحالة؛ قائمة الكتيّب للحالة الحالية")],
  ["G-07", l("Sayr variant — SLA before due / at risk / overdue / met", "متغيّر صاير — SLA قبل الموعد / معرّض للخطر / متأخر / مستوفى")],
];

type OnOff = "on" | "off";
const ON_OFF: { value: OnOff; label: L }[] = [{ value: "on", label: l("On", "مفعّل") }, { value: "off", label: l("Off", "معطّل") }];

export function RefRecordPage() {
  const tr = useTr();
  const [profile, setProfile] = useCanonicalProfile();
  const [state, setState] = React.useState<DataState>("normal");
  const [errorKind, setErrorKind] = React.useState<ErrorKind>(500);
  const [variant, setVariant] = useStoredChoice<RecordVariant>(VARIANT_STORAGE_KEY, VARIANTS, "frappe");
  const [editMode, setEditMode] = React.useState<EditMode>("always");
  // Frappe: scenario (server data) and props
  const [record, setRecord] = React.useState<FrappeRecordName>("SR-0001");
  const [workflow, setWorkflow] = React.useState<OnOff>("off");
  const [sections, setSections] = React.useState<FormSidebarSectionId[]>(ALL_SECTIONS);
  const [timelineFilters, setTimelineFilters] = React.useState<OnOff>("on");
  const [connections, setConnections] = React.useState<ConnectionsMode>("off");
  // Sayr: scenario (fake engine data) and props
  const [lifecycle, setLifecycle] = React.useState<SayrStateKey>("In Progress");
  const [sla, setSla] = React.useState<SlaScenario>("at-risk");
  const [railExtras, setRailExtras] = React.useState<OnOff>("on");
  const [pageTabs, setPageTabs] = React.useState<OnOff>("off");
  const [extraCards, setExtraCards] = React.useState<OnOff>("off");
  const [headerSlots, setHeaderSlots] = React.useState<OnOff>("off");
  const [oneForm, setOneForm] = React.useState<OnOff>("off");
  const [surface, setSurface] = React.useState<"plain" | "glass">("plain");
  const { log, push } = useLog();

  const frappeSite = React.useMemo(() => (variant !== "sayr" ? frappeRecordSite({ profile, state, errorKind, workflow: workflow === "on", record }) : null), [variant, profile, state, errorKind, workflow, record]);
  const sayrSite = React.useMemo(() => (variant === "sayr" ? sayrRecordSite({ profile, state, errorKind, sla, lifecycle }) : null), [variant, profile, state, errorKind, sla, lifecycle]);

  const frappeOptions: FrappeRecordOptions = {
    record, editMode, sections: sections.length === ALL_SECTIONS.length ? undefined : sections, timelineFilters: timelineFilters === "on", connections,
  };
  const sayrOptions: SayrRecordOptions = {
    editMode, railExtras: railExtras === "on", pageTabs: pageTabs === "on", extraCards: extraCards === "on", headerSlots: headerSlots === "on",
    oneForm: oneForm === "on", surface,
  };
  const code = variant === "frappe" ? frappeCode(frappeOptions, workflow === "on") : variant === "frappe-page" ? frappePageCode(frappeOptions) : sayrCode(sayrOptions);

  return (
    <div className="space-y-10">
      <SimulatedBackend engine={variant === "sayr" ? SAYR_ENGINE : undefined} />
      {/* not sticky here: the record's own toolbar, tab bar and sidebar are sticky (lg:top-24) and the bar would cover them */}
      <CanonicalControls pageId="ref-record" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
        <Choice testId="record-variant" legend={l("Variant", "المتغيّر")} value={variant} onChange={setVariant}
          options={[{ value: "frappe", label: l("Frappe record", "سجل فرابيه") }, { value: "frappe-page", label: l("FrappeRecordPage", "FrappeRecordPage") }, { value: "sayr", label: l("Sayr record", "سجل صاير") }]} />
        <Choice testId="record-edit-mode" legend={l("Editing", "التحرير")} value={editMode} onChange={setEditMode}
          options={[{ value: "always", label: l("Always editable", "قابل للتحرير دائماً") }, { value: "section", label: l("Read first · per section", "القراءة أولاً · لكل قسم") }, { value: "record", label: l("Read first · whole record", "القراءة أولاً · السجل كله") }]} />
        {state === "error" && (
          <Choice testId="record-error-kind" legend={l("Server answers", "يجيب الخادم")} value={String(errorKind) as "403" | "500"} onChange={(v) => setErrorKind(Number(v) as ErrorKind)}
            options={[{ value: "500", label: l("500 server error", "500 خطأ خادم") }, { value: "403", label: l("403 not permitted", "403 غير مسموح") }]} />
        )}
      </CanonicalControls>

      <div role="note" data-testid="record-honest-note" className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{tr(l(
          "0.12.0: a plain Frappe record has a composed page — FrappeRecordPage (pick it under Variant): one toolbar, the CRM rail, card sections, the rail in a Details sheet on phones. The \"Frappe record\" variant still shows the parts composed by hand (FrappeForm + aside + FrappeTimeline), which keep working.",
          "0.12.0: لسجل فرابيه العادي صفحة مركّبة — FrappeRecordPage (اختره من المتغيّر): شريط أدوات واحد وشريط CRM وأقسام كبطاقات ولوحة تفاصيل على الهاتف. ويبقى متغيّر «سجل فرابيه» يعرض التركيب اليدوي (FrappeForm مع aside و FrappeTimeline) الذي يظل يعمل."))}</span>
      </div>

      {state === "empty" && (
        <p role="note" data-testid="record-empty-note" className="text-xs text-muted-foreground">{tr(l(
          "Empty on a record page: the record exists, but nothing is attached to it — no comments, e-mails, attachments, assignments or tasks, versions, tags, likes or views. The timeline keeps the record's own created / edited lines; its Comments filter, the Sayr Tasks card and the sidebar show their empty states.",
          "الفراغ في صفحة السجل: السجل موجود لكن لا شيء مرتبط به — لا تعليقات ولا رسائل ولا مرفقات ولا إسنادات أو مهام ولا نسخ ولا وسوم ولا إعجابات ولا مشاهدات. يبقى في السجل سطرا الإنشاء والتعديل؛ ويعرض مرشّح التعليقات وبطاقة المهام والشريط الجانبي حالاتها الفارغة."))}</p>
      )}

      <PermissionScope profile={profile} present={presentFor(variant, profile, { record, workflow: workflow === "on", lifecycle })}>
        <Section id="ref-record-page" title={l("A complete record page", "صفحة سجل كاملة")}
          description={variant !== "sayr" ? l(
            "Desk's form page from package components: the header (title_field, image, status pill, Submit, custom buttons, ⋯ menu) and the tabs from FrappeForm; the sidebar (Assigned To, Attachments, Tags, Shared With, Likes, comment count, created / modified) in its aside; the activity timeline below with comments (@mentions), an e-mail Communication, field changes and assignment logs. Switch the profile: every right comes from the simulated server.",
            "صفحة نموذج ديسك من مكوّنات الحزمة: الرأس (العنوان والصورة وحبّة الحالة والاعتماد والأزرار المخصّصة وقائمة ⋯) والتبويبات من FrappeForm؛ الشريط الجانبي في aside؛ وسجل النشاط أسفلها مع التعليقات والإشارات ورسالة بريد وتغييرات الحقول وسجلات الإسناد. بدّل الملف: كل حق يأتي من الخادم المحاكى.")
            : l(
            "SayrRecordPage on Repair Ticket RT-0001: Lifecycle (valid next actions, the full diagram), SLA with a countdown on a fixed clock, the playbook of the current status, Assignment, Tasks, Pinned Notes, Attachments and the rail extras; on a phone the rail opens in a Details sheet. Pick the status and the SLA clock the fake engine reports; the profile decides which transitions the engine lists and whether steps can be ticked (No lifecycle transitions: none).",
            "SayrRecordPage على تذكرة الإصلاح RT-0001: دورة الحياة والإجراءات الصالحة والمخطط، SLA مع عدّ تنازلي على ساعة ثابتة، كتيّب الحالة الحالية، الإسناد والمهام والملاحظات والمرفقات وإضافات الشريط؛ وعلى الهاتف لوحة تفاصيل. اختر الحالة وساعة SLA؛ ويحدّد الملف الانتقالات المتاحة وإمكانية تأشير الخطوات.")}>
          <Covers items={COVERS} />
          <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-3" data-testid="record-scenario" data-variant={variant}>
            <p className="text-xs font-medium text-foreground">{tr(variant !== "sayr" ? l("Scenario (server data) and FrappeForm / FrappeFormSidebar / FrappeTimeline props", "السيناريو (بيانات الخادم) وخصائص FrappeForm و FrappeFormSidebar و FrappeTimeline") : l("Scenario (fake Sayr engine) and SayrRecordPage props", "السيناريو (محرّك صاير الوهمي) وخصائص SayrRecordPage"))}</p>
            {variant !== "sayr" ? (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Choice testId="record-docstatus" legend={l("Record", "السجل")} value={record} onChange={setRecord}
                  options={[{ value: "SR-0001", label: l("SR-0001 draft", "SR-0001 مسودة") }, { value: "SR-0002", label: l("SR-0002 submitted", "SR-0002 معتمد") }, { value: "SR-0003", label: l("SR-0003 cancelled", "SR-0003 ملغى") }]} />
                <Choice testId="record-workflow" legend={l("Frappe Workflow", "سير عمل فرابيه")} value={workflow} onChange={setWorkflow}
                  options={[{ value: "off", label: l("None", "بلا") }, { value: "on", label: l("Approval workflow", "سير موافقة") }]} />
                <Choice testId="record-connections" legend={l("connections", "connections")} value={connections} onChange={setConnections}
                  options={[{ value: "off", label: l("Off", "معطّل") }, { value: "on", label: l("On (canRead)", "مفعّل (canRead)") }, { value: "hide-empty", label: l("hideWhenEmpty", "hideWhenEmpty") }]} />
                <Choice testId="record-timeline-filters" legend={l("Timeline showFilters", "showFilters للسجل")} value={timelineFilters} onChange={setTimelineFilters} options={ON_OFF} />
                <MultiChoice testId="record-sidebar-sections" legend={l("Sidebar sections", "أقسام الشريط الجانبي")} value={sections} onChange={setSections} options={SECTION_OPTIONS} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Choice testId="record-lifecycle" legend={l("Status", "الحالة")} value={lifecycle} onChange={setLifecycle}
                  options={SAYR_STATES.map((s) => ({ value: s, label: SAYR_STATE_LABEL[s] }))} />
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
                <Choice testId="record-surface" legend={l("surface", "surface")} value={surface} onChange={setSurface}
                  options={[{ value: "plain", label: l("plain", "plain") }, { value: "glass", label: l("glass", "glass") }]} />
              </div>
            )}
          </div>
          <Example title={variant === "frappe" ? l("FrappeForm + FrappeFormSidebar + FrappeTimeline", "FrappeForm + FrappeFormSidebar + FrappeTimeline") : variant === "frappe-page" ? l("FrappeRecordPage", "FrappeRecordPage") : l("SayrRecordPage", "SayrRecordPage")} code={code} className="p-3 sm:p-6">
            {variant === "frappe" && frappeSite ? (
              <FrappeRecordDemo key={`${profile}-${state}-${errorKind}-${workflow}-${record}`} site={frappeSite} state={state} options={frappeOptions} push={push} />
            ) : variant === "frappe-page" && frappeSite ? (
              <FrappeRecordPageDemo key={`${profile}-${state}-${errorKind}-${workflow}-${record}`} site={frappeSite} state={state} options={frappeOptions} push={push} />
            ) : sayrSite ? (
              <SayrRecordVariant key={`${profile}-${state}-${errorKind}-${sla}-${lifecycle}`} site={sayrSite} options={sayrOptions} push={push} />
            ) : null}
          </Example>
          <div className="grid gap-3 lg:grid-cols-2">
            <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
            {variant !== "sayr" && frappeSite ? <RequestLog site={frappeSite} filter={(m) => !m.includes("getdoctype")} />
              : sayrSite ? <RequestLog site={sayrSite as never} filter={(m) => !m.includes("getdoctype")} /> : null}
          </div>
        </Section>
      </PermissionScope>

      <Recipe id="ref-record-recipe"
        description={l("A normal Frappe record does not depend on Sayr: it needs only @solvfast/ui/frappe. Use SayrRecordPage for records under a Sayr lifecycle, and the core Record* kit for data that is not a Frappe document.",
          "سجل فرابيه العادي لا يعتمد على صاير: يكفيه ‎@solvfast/ui/frappe‎. استخدم SayrRecordPage للسجلات تحت دورة حياة صاير، وعناصر Record* الأساسية لبيانات ليست مستند فرابيه.")}
        importLine={`${IMPORT_FRAPPE}\n${IMPORT_SAYR}\n${IMPORT_CORE}`} provider={PROVIDER} minimal={MINIMAL} complete={code} />
      <Section id="ref-record-supplied" title={l("What is automatic, opt-in or needs the backend", "ما هو تلقائي أو اختياري أو يحتاج الخادم")}>
        <dl className="grid gap-3 md:grid-cols-2" data-testid="record-supplied">
          {SUPPLIED.map((x) => (
            <div key={x.k.en} className="rounded-xl border border-border bg-card/60 p-3">
              <dt className="text-sm font-medium text-foreground">{tr(x.k)}</dt>
              <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr(x.v)}</dd>
            </div>
          ))}
        </dl>
        <CodeBlock label={l("The current variant's props (follow the toggles above)", "خصائص المتغيّر الحالي (تتبع المفاتيح أعلاه)")} code={code} />
      </Section>
      <AdvancedExamples id="ref-record-advanced" items={ADVANCED} />
    </div>
  );
}
