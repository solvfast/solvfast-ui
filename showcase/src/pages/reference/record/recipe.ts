/**
 * Record Page: the Recipe's code (the actual API) and the advanced-example links. The "complete" examples are printed
 * from the page's current toggles, so every toggle shows the prop it sets.
 */
import type { FormSidebarSectionId } from "@ui";
import { l } from "../../../i18n";
import type { AdvancedExample } from "../../../demos/canonical";
import type { FrappeRecordOptions } from "./FrappeRecordDemo";
import type { SayrRecordOptions } from "./SayrRecordVariant";
import type { GenericRecordOptions } from "./GenericRecordDemo";

/** The canonical bindings (`#ref-record`). */
export const IMPORT_FRAPPE = `import { FrappeProvider, FrappeRecordPage, DEFAULT_FRAPPE_RECORD_SECTIONS } from "@solvfast/ui/frappe"; // a Frappe document`;
export const IMPORT_SAYR = `import { SayrRecordPage, SayrNewRecordPage } from "@solvfast/ui/sayr";   // Sayr records only (lifecycle, SLA, playbook)`;
export const IMPORT_CORE = `import { RecordPage, RecordHeaderCard, RecordTabs, RecordRail, RecordEditSession, composeRecordSections } from "@solvfast/ui"; // generic data`;
/** The Desk-style form (`#desk-form`, specialised). */
export const IMPORT_DESK = `import { FrappeProvider, FrappeForm, FrappeFormSidebar, FrappeSidebarShare, FrappeSidebarLikes, FrappeComments,
  FrappeSidebarFollowers, FrappeSidebarSeenBy, FrappeTimeline, websiteRoute, useDoc, useMetaBundle } from "@solvfast/ui/frappe";`;

export const PROVIDER = `import { ThemeProvider } from "@solvfast/ui";
import { FrappeProvider, createFrappeClient, createFrappeQueryClient } from "@solvfast/ui/frappe";
import "@solvfast/ui/full.css";               // no Tailwind (path B); with Tailwind: "@solvfast/ui/theme.css" + "@solvfast/ui/glass.css"

const client = createFrappeClient();           // same origin as the Frappe site (baseUrl / csrfToken optional)
const queryClient = createFrappeQueryClient();

<ThemeProvider defaultLanguage="ar">           {/* language → dir="rtl", theme → light / dark */}
  <FrappeProvider client={client} queryClient={queryClient}
    session={{ user, fullName, roles }}>      {/* the session decides nothing by itself: rights come from docinfo.permissions */}
    <App />
  </FrappeProvider>
</ThemeProvider>`;

export const MINIMAL = `// One record page, three bindings — the same frame (one Back / Save / ⋯, the header card, the rail, a Details sheet on phones)

// 1. Generic data (no Frappe document): the host passes the data and the rights
<RecordEditSession pageSave commit={save}>
  <RecordPage back={{ label: "Deals", onClick: back }} actions={<RecordSaveButton />}
    header={<RecordHeaderCard variant="page" title={deal.title} statusNode={<StatusBadge label={stage} />} />}
    aside={<RecordRail sections={composeRecordSections(sections)} storageKey="deal" />}>
    <RecordTabs …>{/* RecordEditableCard / RecordSectionCard … */}</RecordTabs>
  </RecordPage>
</RecordEditSession>

// 2. A Frappe document (no Sayr needed): rights from the server, fail closed
<FrappeRecordPage doctype="Service Request" name={name} onBack={() => navigate(-1)} backLabel="Service Requests" />

// 3. A Sayr record (lifecycle, SLA, playbook, tasks)
<SayrRecordPage doctype="Repair Ticket" name={name} onBack={() => navigate(-1)} />

// Desk-style form (specialised, Desk parity): FrappeForm + FrappeFormSidebar + FrappeTimeline — see #desk-form`;

const ALL_SECTIONS: FormSidebarSectionId[] = ["assign", "attachments", "tags", "share", "stats", "meta", "comments"];

/** The Desk-style form (`#desk-form`): FrappeForm + FrappeFormSidebar + FrappeTimeline. */
export function frappeCode(o: FrappeRecordOptions, workflow: boolean): string {
  const edit = o.editMode === "always" ? "" : `\n  sectionEdit${o.editMode === "record" ? ` editScope="record"` : ""}                 // read first; Edit opens ${o.editMode === "record" ? "the whole record" : "one section"}`;
  const conn = o.connections === "off" ? `\n  connections={false}                               // no Connections tab`
    : `\n  connections={{ ${o.connections === "hide-empty" ? "hideWhenEmpty: true, " : ""}canRead }}  // canRead from boot user.can_read (fail closed without)`;
  const sections = o.sections && o.sections.length !== ALL_SECTIONS.length ? `\n      sections={${JSON.stringify(o.sections)}}` : "";
  return `// ${workflow ? "The DocType has a Frappe Workflow: FrappeForm shows its actions instead of Submit (server data, no prop)." : "No Frappe Workflow on the DocType: Submit / Cancel / Amend follow docstatus."}
<FrappeForm doctype="Service Request" name="${o.record}"${edit}${conn}${o.phoneAside === "sheet" ? `\n  phoneAside="sheet"                                 // 0.12.0 opt-in: the aside in a Details sheet on phones` : ""}
  onSaved={(doc, action) => toast(action)}
  menu={{ onDeleted: () => navigate("/requests"), onRenamed: (n) => navigate(\`/requests/\${n}\`) }}
  aside={<>
    <FrappeFormSidebar doctype="Service Request" name="${o.record}"${sections}
      share={<FrappeSidebarShare doctype="Service Request" name="${o.record}" />}
      likes={<FrappeSidebarLikes doctype="Service Request" name="${o.record}" />}
      comments={<FrappeComments doctype="Service Request" name="${o.record}" variant="count" />} />
    <FrappeSidebarFollowers doctype="Service Request" name="${o.record}" user={session.user} meta={meta} doc={doc} docinfo={docinfo} />
    <FrappeSidebarSeenBy doc={doc} meta={meta} docinfo={docinfo} />
    {websiteRoute(doc, meta) && <a href={websiteRoute(doc, meta)}>See on Website</a>}
  </>} />
<FrappeTimeline doc={doc} docinfo={docinfo} bundle={bundle} user={session.user}
  isSystemManager={session.roles.includes("System Manager")} canDeleteComment={canDeleteComment}  // from boot user.can_delete${o.timelineFilters ? `\n  showFilters` : ""} />`;
}

export function sayrCode(o: SayrRecordOptions): string {
  if (o.record === "new") return `<SayrNewRecordPage family={{ parent: "Service Ticket", registry: "Service Ticket Type" }} decisionTree="DT-SERVICE"
  onCreated={(doc) => navigate(\`/tickets/\${doc.name}\`)} onCancel={back} backLabel="Tickets" />
// 0.12.0: on the record frame with the canonical rail (type preview); on phones the rail is in a Details sheet`;
  const lines = [
    `<SayrRecordPage doctype="Repair Ticket" name="RT-0001" typeLabel="Repair"`,
    `  onBack={() => navigate("/tickets")} backLabel="Tickets"`,
    `  slaCountdown={{ atRiskRatio: 0.8 }}                     // At Risk from 80 % (the server's at_risk wins)`,
    o.railExtras ? `  railExtras={{ tags: true, share: true, followers: true, seenBy: true, likes: true, website: true, headerImage: true }}` : `  // railExtras omitted: no Tags / Shared With / Followed By / Seen By / Likes cards`,
    ...(o.editMode !== "always" ? [`  viewFirst${o.editMode === "record" ? ` editScope="record"` : ""}                                  // read first`] : []),
    ...(o.pageTabs ? [`  pageTabs={[{ id: "notes", label: "Customer notes", icon: MessageSquareText, render: (doc) => <Notes doc={doc} /> }]}  // About · History · Customer notes`] : []),
    ...(o.extraCards ? [`  extraCards={[{ id: "customer", label: "Customer", icon: Building2, render: (doc) => doc?.customer }]}`] : []),
    ...(o.headerSlots ? [`  headerLine={(doc) => \`\${doc.customer} · \${doc.asset_tag}\`}`, `  headerActions={<Button onClick={call}>Call customer</Button>}`] : []),
    ...(o.oneForm ? [`  oneForm                                                // one form, no tab bar`] : []),
    ...(o.surface === "plain" ? [`  surface="plain"                                        // 0.12.0 default: glass (@solvfast/ui/glass.css)`] : []),
    `  notify={(m) => toast(m)} />`,
  ];
  return lines.join("\n");
}

/** Which features are automatic, opt-in or need the backend; how permissions, routing and responsive behaviour come in. */
export const SUPPLIED = [
  { k: l("Automatic (every binding)", "تلقائي (كل ربط)"), v: l(
    "One RecordPage frame: Back, one header card, one toolbar (Save, lifecycle / workflow Actions, the ⋯ menu), RecordTabs, the canonical rail with Customize sections, glass surfaces, the rail in a Details sheet on phones (tablets stack it). FrappeRecordPage adds the form's sections as cards, Submit / Cancel / Amend from docstatus, Frappe Workflow actions, read-only fields from permlevels. SayrRecordPage adds the Lifecycle, SLA, Playbook, Assignment, Tasks, Notes and Attachments cards.",
    "إطار RecordPage واحد: رجوع وبطاقة رأس واحدة وشريط أدوات واحد (حفظ وإجراءات دورة الحياة وقائمة ⋯) و RecordTabs والشريط المعتمد مع تخصيص الأقسام والأسطح الزجاجية ولوحة التفاصيل على الهاتف. يضيف FrappeRecordPage أقسام النموذج كبطاقات والاعتماد وسير العمل؛ ويضيف SayrRecordPage بطاقات دورة الحياة وSLA والكتيّب والمهام.") },
  { k: l("Opt-in (props)", "اختياري (خصائص)"), v: l(
    "Generic: RecordRail sections (composeRecordSections include / exclude / order / extra), storageKey, customize; RecordEditSession pageSave. FrappeRecordPage: sections, extraSections, customize, viewFirst / editScope, connections, pageTabs, oneForm, sectionStyle, surface, phoneAside. SayrRecordPage: viewFirst / editScope, railExtras, slaCountdown, pageTabs, extraCards, headerLine / headerActions, oneForm, surface, railStyle.",
    "عام: أقسام RecordRail و storageKey و customize و RecordEditSession. ‏FrappeRecordPage: ‏sections و customize و viewFirst و connections و pageTabs و oneForm و surface. ‏SayrRecordPage: ‏viewFirst و railExtras و slaCountdown و pageTabs و extraCards و oneForm و surface و railStyle.") },
  { k: l("Needs the backend", "يحتاج الخادم"), v: l(
    "Generic: nothing from the DS — the host loads and saves. Frappe: getdoc's docinfo (assignments, attachments, comments, versions, shares, likes, views), the DocType's track_changes / track_seen, a Workflow document, the dashboard (Connections). Sayr: sear_product's record_page, execute_transition, open_checklist and tick_step methods — lifecycle, SLA, playbook and assignment rules are Sayr's, not the DS's.",
    "عام: لا شيء من نظام التصميم — المضيف يحمّل ويحفظ. فرابيه: docinfo من getdoc وسير العمل ولوحة الروابط. صاير: طرق record_page و execute_transition و open_checklist و tick_step.") },
  { k: l("Permissions", "الأذونات"), v: l(
    "Frappe and Sayr: from the server only (docinfo.permissions; the Sayr engine's actions / can_tick); unknown rights offer no change (fail closed); a refused request opens Desk's Not Permitted dialog. Generic: the host passes what the user may do — pass nothing that changes the record while the rights are unknown (the demo's Rights: Unknown).",
    "فرابيه وصاير: من الخادم فقط؛ لا تغيير يُعرض لحق غير معروف. عام: يمرّر المضيف ما يسمح به للمستخدم — ولا شيء يغيّر السجل والحقوق غير معروفة.") },
  { k: l("Routing", "التوجيه"), v: l(
    "The host's: back / onBack + backLabel, menu.onDeleted / onRenamed and onSaved. The components never change the URL.",
    "للمضيف: back / onBack و backLabel و menu.onDeleted / onRenamed و onSaved. لا تغيّر المكوّنات العنوان.") },
  { k: l("Responsive", "التجاوب"), v: l(
    "Built in, the same in every binding: phones (< 768 px) — Back · Details · Save · ⋯ in one row (a blocked workflow Actions leaves the row while edits are unsaved), the rail in a Details sheet; tablets stack the rail under the body; 1024 px and up a 3 + 1 grid. Arabic mirrors everything. Icon-only buttons keep their size on touch with a 44 px invisible hit area.",
    "مدمج وموحّد: على الهاتف رجوع · التفاصيل · حفظ · ⋯ في صف واحد والشريط في لوحة تفاصيل؛ الجهاز اللوحي يرصّ الشريط تحت المحتوى؛ ومن 1024 بكسل شبكة 3 + 1. العربية تعكس كل شيء.") },
  { k: l("Specialised instead", "بديل متخصّص"), v: l(
    "Desk-style form (#desk-form): FrappeForm + FrappeFormSidebar + FrappeTimeline for Desk parity (FrappeFormView phoneAside=\"sheet\" opt-in). FormSidebar / Timeline / LifecycleRail / ActionBar on their own for a custom screen; SlaStateBadge / SlaCountdown / PlaybookChecklist on lists and dashboards. A plain Frappe record never imports @solvfast/ui/sayr.",
    "نموذج بنمط ديسك (‎#desk-form‎) لتكافؤ ديسك؛ و FormSidebar و Timeline و LifecycleRail منفردة لشاشة خاصة. سجل فرابيه العادي لا يستورد ‎@solvfast/ui/sayr‎.") },
];

export const ADVANCED: AdvancedExample[] = [
  { id: "desk-form", title: l("Desk-style form (specialised)", "نموذج بنمط ديسك (متخصّص)"), what: l("FrappeForm + FrappeFormSidebar + FrappeTimeline as Desk draws a form, the standalone FrappeFormView aside with phoneAside=\"sheet\" — Desk parity, not the recommended record page.", "FrappeForm + FrappeFormSidebar + FrappeTimeline كما يرسم ديسك النموذج، و phoneAside=\"sheet\" — تكافؤ ديسك وليست صفحة السجل الموصى بها.") },
  { id: "ref-sayr", title: l("Sayr record page", "صفحة سجل صاير"), what: l("SLA clock incl. Paused and No SLA on the original page; the standalone SlaStateBadge, SlaCountdown (My Work recipe) and PlaybookChecklist (#ref-sayr-parts).", "ساعة SLA والقطع المنفردة: SlaStateBadge و SlaCountdown و PlaybookChecklist.") },
  { id: "ref-sayr-create", title: l("Sayr new record & Type Finder", "سجل صاير جديد ومُعين النوع"), what: l("SayrNewRecordPage: pick a type, the type preview rail, SayrTypeFinder walking a routing tree.", "SayrNewRecordPage: اختيار النوع ومعاينته و SayrTypeFinder.") },
  { id: "ref-permissions", title: l("Permissions Playground", "ملعب الأذونات"), what: l("The same profiles across form, list, Sayr record, errors and the app frame; a forced save refused by the server; connections.hideWhenEmpty.", "الملفات نفسها عبر النموذج والقائمة وسجل صاير والأخطاء وإطار التطبيق؛ حفظ قسري يرفضه الخادم.") },
  { id: "frappe-record", title: l("Record detail", "تفاصيل السجل"), what: l("FrappeStatusIndicator on its own, pill and dot variants.", "FrappeStatusIndicator منفرداً بشكلي الحبّة والنقطة.") },
  { id: "frappe-record-actions", title: l("Record actions", "إجراءات السجل"), what: l("The ⋯ menu per session (Customize for System Manager, shortcuts, Undo / Redo, Reload), print and e-mail dialogs opened, Connections from a recorded User dashboard.", "قائمة ⋯ لكل جلسة وحوارا الطباعة والبريد والروابط.") },
  { id: "frappe-form-sidebar", title: l("Form sidebar", "الشريط الجانبي للنموذج"), what: l("Core FormSidebar, AttachmentList and TagList without Frappe; max_attachments; the sidebar hidden on an unsaved document.", "FormSidebar الأساسي بلا فرابيه؛ حدّ المرفقات؛ إخفاء الشريط لمستند غير محفوظ.") },
  { id: "p36b-social", title: l("Form sidebar: Share, Like, Comments", "الشريط الجانبي: المشاركة والإعجاب والتعليقات"), what: l("The full comments list with edit / delete / publish rights, the Share dialog walk.", "قائمة التعليقات الكاملة مع حقوق التعديل والحذف والنشر.") },
  { id: "frappe-assign", title: l("Assignment & comments", "الإسناد والتعليقات"), what: l("Single and list assignee, the generic AssigneeGroup / AssignPicker, CommentComposer with @mentions on its own.", "مُسنَد واحد وقائمة، و AssigneeGroup و CommentComposer منفرداً.") },
  { id: "frappe-assign-user-group", title: l("Assign To User Group", "الإسناد إلى مجموعة مستخدمين"), what: l("AssignDialog with user groups.", "AssignDialog مع مجموعات المستخدمين.") },
  { id: "frappe-workflow", title: l("Lifecycle", "دورة الحياة"), what: l("FrappeWorkflowActions variants (actions with confirm, rail, compact), ActionBar buttons, the generic LifecycleRail / LifecycleActions wiring, self-approval.", "أشكال FrappeWorkflowActions و ActionBar والربط العام لدورة الحياة.") },
  { id: "record-page-crm", title: l("Record page parts (generic)", "أجزاء صفحة السجل (عامة)"), what: l("The generic binding's parts on their own: RecordPage glass / plain, RecordHeaderCard page with quick-action menus, RecordTabs, RecordRail and its Customize, RecordInteractions, a closed request with LifecycleActions.", "أجزاء الربط العام منفردة: RecordPage و RecordHeaderCard و RecordTabs و RecordRail وطلب مغلق.") },
  { id: "responsive-headers", title: l("Phone headers", "رؤوس الهاتف"), what: l("RecordToolbar and RecordHeaderCard at phone widths.", "RecordToolbar و RecordHeaderCard على عرض الهاتف.") },
  { id: "type-config", title: l("Type configuration", "إعداد النوع"), what: l("TypeConfigPage and its sections, TypeFieldPicker, FormBuilder.", "TypeConfigPage وأقسامها و TypeFieldPicker.") },
  { id: "record-p35", title: l("Record status, lifecycle & feed", "حالة السجل ودورة الحياة والنشاط"), what: l("LifecycleDiagramDialog chrome, StatusBadge colours, the generic Timeline, skipped / failed lifecycle steps.", "حوار مخطط دورة الحياة وألوان StatusBadge و Timeline العام.") },
  { id: "record-extras", title: l("Like & assign dialog", "الإعجاب وحوار الإسناد"), what: l("LikeToggle and AssignDialog on their own.", "LikeToggle و AssignDialog منفردين.") },
  { id: "release-010", title: l("Lifecycle diagram & record editing", "مخطط دورة الحياة وتحرير السجل"), what: l("LifecycleGraphView on its own and a branching lifecycle diagram.", "LifecycleGraphView منفرداً ومخطط متفرّع.") },
  { id: "print-p36e", title: l("Print (browser)", "الطباعة (المتصفح)"), what: l("Host-rendered PrintView, PrintDocumentsDialog and PrintPreviewFrame.", "PrintView و PrintDocumentsDialog و PrintPreviewFrame.") },
  { id: "ref-coverage", title: l("Coverage map (89 items)", "خريطة التغطية (89 بنداً)"), what: l("The 89-item checklist map: which section covers which item.", "خريطة البنود الـ 89.") },
];

/** The canonical Frappe binding (`FrappeRecordPage`). */
export function frappePageCode(o: FrappeRecordOptions, workflow = false): string {
  // 0.12.0-record.2: FrappeRecordPage reads first by default (viewFirst defaults to true)
  const edit = o.editMode === "always" ? `\n  viewFirst={false}                    // every field editable (default: read first)` : o.editMode === "record" ? `\n  editScope="record"                   // read first, one Edit` : "";
  const conn = o.connections === "off" ? `\n  connections={false}` : `\n  connections={{ ${o.connections === "hide-empty" ? "hideWhenEmpty: true, " : ""}canRead }}`;
  const sections = o.railSections ? JSON.stringify(o.railSections) : `[...DEFAULT_FRAPPE_RECORD_SECTIONS, "followers", "seen", "likes"]`;
  return `import { FrappeRecordPage, DEFAULT_FRAPPE_RECORD_SECTIONS } from "@solvfast/ui/frappe";

// One page: Back, the header card, the form's own toolbar (Save / Submit / workflow Actions / ⋯) in the page toolbar,
// the sections as cards, the canonical rail (Lifecycle, Assignment, Notes, Attachments, Tags, Shared With …) — in a
// Details sheet on phones. Rights fail closed (unknown → no change offered).${workflow ? "\n// The DocType has a Frappe Workflow (server data): the Actions replace Submit; the Lifecycle card shows the path." : ""}
<FrappeRecordPage
  doctype="Service Request"
  ${o.record === "new" ? "// no name: a new document (the rail appears once it is saved)" : `name="${o.record}"`}
  onBack={() => navigate("/service-requests")} backLabel="Service Requests"${edit}${conn}
  sections={{ sections: ${sections} }}${o.customize === false ? "\n  customize={false}                // no Customize sections" : ""}
  notify={toast}
/>`;
}

/** The canonical generic binding (RecordPage + RecordRail + RecordEditSession). */
export function genericCode(o: GenericRecordOptions): string {
  const hidden = ["assignment", "organization", "tasks"].filter((x) => !o.sections.includes(x as never));
  return `import { RecordPage, RecordHeaderCard, RecordTabs, RecordRail, RecordEditSession, RecordSaveButton, RecordMenu,
  LifecycleActions, composeRecordSections } from "@solvfast/ui";

// Generic data: the host loads the record and passes the rights (unknown rights → no Save, no Actions, no ⋯).
<RecordEditSession pageSave closed={!canWrite} commit={(patch) => api.save(deal.id, patch)}>
  <RecordPage back={{ label: "Back to Deals", onClick: back }}
    actions={<>{canWrite && <RecordSaveButton />}
      {transitions.length > 0 && <LifecycleActions actions={transitions} onAction={run} blockedReason={dirty ? "Save your changes first" : undefined} />}
      {canWrite && <RecordMenu items={[duplicate, remove]} />}</>}
    header={<RecordHeaderCard variant="page" title=${o.record === "new" ? `"New deal"` : `{deal.title}`} name=${o.record === "new" ? "{undefined}" : `"DEAL-0001"`}
      statusNode={<StatusBadge label="${o.stage}" />} titleExtra={<RecordNotSavedPill />} />}
    aside={<RecordRail storageKey="deal"${o.customize ? "" : " customize={false}"}
      sections={composeRecordSections([lifecycle /* pinned */, assignment, organization, tasks]${hidden.length ? `, { exclude: ${JSON.stringify(hidden)} }` : ""})} />}>
    <RecordTabs value={tab} onValueChange={setTab} tabs={[about, history]}>…</RecordTabs>
  </RecordPage>
</RecordEditSession>`;
}
