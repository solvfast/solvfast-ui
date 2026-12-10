/**
 * Component Library → Desk-style form (specialised) (`#desk-form`): Desk's form page composed from `@solvfast/ui/frappe` —
 * FrappeForm (header, status, toolbar, tabs, ⋯ menu, Connections, Frappe Workflow actions) with FrappeFormSidebar +
 * Followed By + Seen By + See on Website in its `aside`, and FrappeTimeline below — over the SIMULATED Frappe site. It is
 * Desk parity and the form engine the record bindings use, NOT the recommended record page (that is `#ref-record`,
 * FrappeRecordPage for a Frappe document). Moved here from the Record Page in 0.12.0 (P2), unchanged, plus the opt-in
 * `phoneAside="sheet"` of FrappeForm / FrappeFormView.
 * Test ids kept from the old Record Page variant: `ref-record` (data-record-variant="desk"), `ref-sidebar`,
 * `ref-activity`, `see-on-website`, `record-*` choices.
 */
import * as React from "react";
import { Info } from "lucide-react";
import type { FormSidebarSectionId } from "@ui";
import { Example, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Readout } from "../frappe/shared";
import { AdvancedExamples, CanonicalControls, CodeBlock, PermissionScope, useCanonicalProfile, type DataState } from "../../demos/canonical";
import { Covers, RequestLog, SimulatedBackend, useLog } from "./shared";
import { Choice, MultiChoice } from "./record/Choice";
import { FrappeRecordDemo, type ConnectionsMode, type EditMode, type FrappeRecordOptions } from "./record/FrappeRecordDemo";
import { ADVANCED, frappeCode } from "./record/recipe";
import { frappeRecordSite, presentFor, type ErrorKind, type FrappeRecordName } from "./record/sites";
import { FormSidebarPage } from "../p36b-sidebar";
import { P36bSocialPage } from "../p36b-social";

/** 0.12.0 final (§5: no separate legacy Frappe sidebar demonstration): the former `#frappe-form-sidebar` page (the Desk
 *  sidebar on its own — Travel Request, the session switch, Library / Link attachments, Assign To User Group, the Core
 *  FormSidebar without Frappe) and its `#p36b-social` part (Share, likes & comments) are parts of this page, interactive
 *  as before; their addresses open them here (doc/compat.json). */
function Part({ id, title, children }: { id: string; title: L; children: React.ReactNode }) {
  return <div id={id} className="scroll-mt-32 space-y-6 lg:scroll-mt-24" data-merged-part={id}><Section title={title}><div id={`${id}-content`} data-compat-root="">{children}</div></Section></div>;
}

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
];

type OnOff = "on" | "off";
const ON_OFF: { value: OnOff; label: L }[] = [{ value: "on", label: l("On", "مفعّل") }, { value: "off", label: l("Off", "معطّل") }];
const DESK_LINKS = new Set(["frappe-record", "frappe-record-actions", "frappe-workflow", "frappe-assign", "frappe-assign-user-group", "ref-permissions"]);

export function DeskFormPage() {
  const tr = useTr();
  const [profile, setProfile] = useCanonicalProfile();
  const [state, setState] = React.useState<DataState>("normal");
  const [errorKind, setErrorKind] = React.useState<ErrorKind>(500);
  const [editMode, setEditMode] = React.useState<EditMode>("always");
  const [record, setRecord] = React.useState<FrappeRecordName>("SR-0001");
  const [workflow, setWorkflow] = React.useState<OnOff>("off");
  const [sections, setSections] = React.useState<FormSidebarSectionId[]>(ALL_SECTIONS);
  const [timelineFilters, setTimelineFilters] = React.useState<OnOff>("on");
  const [connections, setConnections] = React.useState<ConnectionsMode>("off");
  const [phoneAside, setPhoneAside] = React.useState<"stack" | "sheet">("stack");
  const { log, push } = useLog();

  const site = React.useMemo(() => frappeRecordSite({ profile, state, errorKind, workflow: workflow === "on", record }), [profile, state, errorKind, workflow, record]);
  const options: FrappeRecordOptions = {
    record, editMode, sections: sections.length === ALL_SECTIONS.length ? undefined : sections, timelineFilters: timelineFilters === "on", connections, phoneAside,
  };
  const code = frappeCode(options, workflow === "on");

  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <CanonicalControls pageId="desk-form" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
        <Choice testId="record-edit-mode" legend={l("Editing", "التحرير")} value={editMode} onChange={setEditMode}
          options={[{ value: "always", label: l("Always editable", "قابل للتحرير دائماً") }, { value: "section", label: l("Read first · per section", "القراءة أولاً · لكل قسم") }, { value: "record", label: l("Read first · whole record", "القراءة أولاً · السجل كله") }]} />
        {state === "error" && (
          <Choice testId="record-error-kind" legend={l("Server answers", "يجيب الخادم")} value={String(errorKind) as "403" | "500"} onChange={(v) => setErrorKind(Number(v) as ErrorKind)}
            options={[{ value: "500", label: l("500 server error", "500 خطأ خادم") }, { value: "403", label: l("403 not permitted", "403 غير مسموح") }]} />
        )}
      </CanonicalControls>

      <div role="note" data-testid="desk-form-note" className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>{tr(l(
          "Specialised: Desk parity. This is how Frappe Desk draws a form — FrappeForm with FrappeFormSidebar in its aside and FrappeTimeline below. For a record page use the canonical Record Page (#ref-record): FrappeRecordPage for a Frappe document, SayrRecordPage for a Sayr record, RecordPage for generic data.",
          "متخصّص: تكافؤ ديسك. هكذا يرسم ديسك النموذج — FrappeForm مع FrappeFormSidebar و FrappeTimeline. لصفحة سجل استخدم صفحة السجل المعتمدة (‎#ref-record‎): ‏FrappeRecordPage لمستند فرابيه و SayrRecordPage لسجل صاير و RecordPage للبيانات العامة."))}{" "}
          <a href="#ref-record" className="font-medium text-primary underline-offset-2 hover:underline">{tr(l("Open the Record Page", "افتح صفحة السجل"))}</a></span>
      </div>

      {state === "empty" && (
        <p role="note" data-testid="record-empty-note" className="text-xs text-muted-foreground">{tr(l(
          "Empty: the record exists, but nothing is attached to it — no comments, e-mails, attachments, assignments, versions, tags, likes or views. The timeline keeps the record's own created / edited lines.",
          "الفراغ: السجل موجود لكن لا شيء مرتبط به. يبقى في السجل سطرا الإنشاء والتعديل."))}</p>
      )}

      <PermissionScope profile={profile} present={presentFor("desk", profile, { record, workflow: workflow === "on", lifecycle: "In Progress" })}>
        <Section id="desk-form-page" title={l("Desk-style form: FrappeForm + FrappeFormSidebar + FrappeTimeline", "نموذج بنمط ديسك: FrappeForm + FrappeFormSidebar + FrappeTimeline")}
          description={l(
            "Desk's form page from package components: the header (title_field, image, status pill, Submit, custom buttons, ⋯ menu) and the tabs from FrappeForm; the sidebar (Assigned To, Attachments, Tags, Shared With, Likes, comment count, created / modified) in its aside; the activity timeline below with comments (@mentions), an e-mail Communication, field changes and assignment logs. Every right comes from the simulated server. phoneAside=\"sheet\" (0.12.0, opt-in) puts the aside in a Details sheet on phones.",
            "صفحة نموذج ديسك من مكوّنات الحزمة: الرأس والتبويبات من FrappeForm؛ الشريط الجانبي في aside؛ وسجل النشاط أسفلها. كل حق يأتي من الخادم المحاكى. ‏phoneAside=\"sheet\" (اختياري) يضع الشريط في لوحة تفاصيل على الهاتف.")}>
          <Covers items={COVERS} />
          <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-3" data-testid="record-scenario" data-variant="desk">
            <p className="text-xs font-medium text-foreground">{tr(l("Scenario (server data) and FrappeForm / FrappeFormSidebar / FrappeTimeline props", "السيناريو (بيانات الخادم) وخصائص FrappeForm و FrappeFormSidebar و FrappeTimeline"))}</p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Choice testId="record-docstatus" legend={l("Record", "السجل")} value={record} onChange={setRecord}
                options={[{ value: "SR-0001", label: l("SR-0001 draft", "SR-0001 مسودة") }, { value: "SR-0002", label: l("SR-0002 submitted", "SR-0002 معتمد") }, { value: "SR-0003", label: l("SR-0003 cancelled", "SR-0003 ملغى") }]} />
              <Choice testId="record-workflow" legend={l("Frappe Workflow", "سير عمل فرابيه")} value={workflow} onChange={setWorkflow}
                options={[{ value: "off", label: l("None", "بلا") }, { value: "on", label: l("Approval workflow", "سير موافقة") }]} />
              <Choice testId="record-connections" legend={l("connections", "connections")} value={connections} onChange={setConnections}
                options={[{ value: "off", label: l("Off", "معطّل") }, { value: "on", label: l("On (canRead)", "مفعّل (canRead)") }, { value: "hide-empty", label: l("hideWhenEmpty", "hideWhenEmpty") }]} />
              <Choice testId="record-timeline-filters" legend={l("Timeline showFilters", "showFilters للسجل")} value={timelineFilters} onChange={setTimelineFilters} options={ON_OFF} />
              <Choice testId="record-phone-aside" legend={l("phoneAside (FrappeForm / FrappeFormView)", "phoneAside (FrappeForm / FrappeFormView)")} value={phoneAside} onChange={setPhoneAside}
                options={[{ value: "stack", label: l("stack (default)", "stack (الافتراضي)") }, { value: "sheet", label: l("sheet (Details)", "sheet (التفاصيل)") }]} />
              <MultiChoice testId="record-sidebar-sections" legend={l("Sidebar sections", "أقسام الشريط الجانبي")} value={sections} onChange={setSections} options={SECTION_OPTIONS} />
            </div>
          </div>
          <Example title={l("FrappeForm + FrappeFormSidebar + FrappeTimeline", "FrappeForm + FrappeFormSidebar + FrappeTimeline")} code={code} className="p-3 sm:p-6">
            <FrappeRecordDemo key={`${profile}-${state}-${errorKind}-${workflow}-${record}`} site={site} state={state} options={options} push={push} />
          </Example>
          <div className="grid gap-3 lg:grid-cols-2">
            <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
            <RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />
          </div>
        </Section>
      </PermissionScope>
      <Section id="desk-form-props" title={l("The props of this composition (follow the toggles above)", "خصائص هذا التركيب (تتبع المفاتيح أعلاه)")}>
        <CodeBlock label={l("FrappeForm + FrappeFormSidebar + FrappeTimeline", "FrappeForm + FrappeFormSidebar + FrappeTimeline")} code={code} />
      </Section>
      <Part id="frappe-form-sidebar" title={l("The Desk sidebar on its own: another DocType, sessions, Core FormSidebar", "الشريط الجانبي لديسك منفرداً: نوع مستند آخر وجلسات و FormSidebar الأساسي")}><FormSidebarPage /></Part>
      <Part id="p36b-social" title={l("Share, likes & comments (SIMULATED)", "المشاركة والإعجاب والتعليقات (محاكاة)")}><P36bSocialPage /></Part>
      <AdvancedExamples id="desk-form-advanced" items={ADVANCED.filter((a) => DESK_LINKS.has(a.id))} />
    </div>
  );
}
