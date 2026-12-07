/**
 * Record Page: the Recipe's code (the actual API) and the advanced-example links. The "complete" examples are printed
 * from the page's current toggles, so every toggle shows the prop it sets.
 */
import type { FormSidebarSectionId } from "@ui";
import { l } from "../../../i18n";
import type { AdvancedExample } from "../../../demos/canonical";
import type { FrappeRecordOptions } from "./FrappeRecordDemo";
import type { SayrRecordOptions } from "./SayrRecordVariant";

export const IMPORT_FRAPPE = `import { FrappeProvider, FrappeForm, FrappeFormSidebar, FrappeSidebarShare, FrappeSidebarLikes, FrappeComments,
  FrappeSidebarFollowers, FrappeSidebarSeenBy, FrappeTimeline, websiteRoute, useDoc, useMetaBundle } from "@solvfast/ui/frappe";`;
export const IMPORT_SAYR = `import { SayrRecordPage } from "@solvfast/ui/sayr";          // Sayr records only (lifecycle, SLA, playbook)`;
export const IMPORT_CORE = `import { RecordPage, RecordHeaderCard, RecordTabs, RecordRail, RecordRailCard, LifecycleRail } from "@solvfast/ui"; // non-Frappe data`;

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

export const MINIMAL = `// 1. A plain Frappe record (no Sayr needed): Desk's form page
<FrappeForm doctype="Service Request" name={name}
  aside={<FrappeFormSidebar doctype="Service Request" name={name} />} />
<FrappeTimeline doc={doc} docinfo={docinfo} user={session.user} />   // doc / docinfo from useDoc(doctype, name)

// 2. A Sayr record (lifecycle, SLA, playbook, tasks, rail)
<SayrRecordPage doctype="Repair Ticket" name={name} onBack={() => navigate(-1)} />

// 3. A non-Frappe record with the CRM look
<RecordPage back={{ label: "Deals", onClick: back }} header={<RecordHeaderCard variant="page" title={deal.title} />}
  aside={<RecordRail>{/* RecordRailCard … */}</RecordRail>}>{/* RecordTabs + your sections */}</RecordPage>`;

const ALL_SECTIONS: FormSidebarSectionId[] = ["assign", "attachments", "tags", "share", "stats", "meta", "comments"];

export function frappeCode(o: FrappeRecordOptions, workflow: boolean): string {
  const edit = o.editMode === "always" ? "" : `\n  sectionEdit${o.editMode === "record" ? ` editScope="record"` : ""}                 // read first; Edit opens ${o.editMode === "record" ? "the whole record" : "one section"}`;
  const conn = o.connections === "off" ? `\n  connections={false}                               // no Connections tab`
    : `\n  connections={{ ${o.connections === "hide-empty" ? "hideWhenEmpty: true, " : ""}canRead }}  // canRead from boot user.can_read (fail closed without)`;
  const sections = o.sections && o.sections.length !== ALL_SECTIONS.length ? `\n      sections={${JSON.stringify(o.sections)}}` : "";
  return `// ${workflow ? "The DocType has a Frappe Workflow: FrappeForm shows its actions instead of Submit (server data, no prop)." : "No Frappe Workflow on the DocType: Submit / Cancel / Amend follow docstatus."}
<FrappeForm doctype="Service Request" name="${o.record}"${edit}${conn}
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
    ...(o.surface === "glass" ? [`  surface="glass"                                        // needs @solvfast/ui/glass.css`] : []),
    `  notify={(m) => toast(m)} />`,
  ];
  return lines.join("\n");
}

/** Which features are automatic, opt-in or need the backend; how permissions, routing and responsive behaviour come in. */
export const SUPPLIED = [
  { k: l("Automatic", "تلقائي"), v: l(
    "FrappeForm: header, title / image, status pill, Submit / Cancel / Amend from docstatus, the ⋯ menu (Duplicate, Rename, Print, E-mail, Remind Me, Delete …), tabs, Frappe Workflow actions when the DocType has one, read-only fields from permlevels. SayrRecordPage: Lifecycle, SLA, Playbook, Assignment, Tasks, Pinned Notes and Attachments cards, the History tab when pageTabs is given, Customize sections, the phone Details sheet.",
    "FrappeForm: الرأس والعنوان والصورة وحبّة الحالة والاعتماد والإلغاء والتعديل وفق docstatus وقائمة ⋯ والتبويبات وإجراءات سير العمل والحقول للقراءة وفق permlevel. SayrRecordPage: بطاقات دورة الحياة وSLA والكتيّب والإسناد والمهام والملاحظات والمرفقات، وتبويب السجل، وتخصيص الأقسام، ولوحة التفاصيل على الهاتف.") },
  { k: l("Opt-in (props)", "اختياري (خصائص)"), v: l(
    "FrappeForm: sectionEdit / editScope, connections (with canRead), aside. FrappeFormSidebar: sections, share / likes / comments slots. FrappeTimeline: showFilters, allowPublish, copyLinks. SayrRecordPage: viewFirst / editScope, railExtras, slaCountdown, pageTabs, extraCards, headerLine / headerActions, oneForm, stateInHeader, surface.",
    "FrappeForm: ‏sectionEdit / editScope و connections و aside. ‏FrappeFormSidebar: ‏sections والفتحات. ‏FrappeTimeline: ‏showFilters. ‏SayrRecordPage: ‏viewFirst و railExtras و slaCountdown و pageTabs و extraCards و headerLine و oneForm و stateInHeader و surface.") },
  { k: l("Needs the backend", "يحتاج الخادم"), v: l(
    "Frappe: getdoc's docinfo (assignments, attachments, comments, versions, shares, likes, views), the DocType's track_changes / track_seen / has_web_view, a Workflow document, the dashboard (Connections). Sayr: sear_product's record_page, execute_transition, open_checklist and tick_step methods — lifecycle, SLA, playbook and assignment rules are Sayr's, not the DS's.",
    "فرابيه: docinfo من getdoc وإعدادات نوع المستند وسير العمل ولوحة الروابط. صاير: طرق record_page و execute_transition و open_checklist و tick_step — قواعد دورة الحياة وSLA والكتيّب لصاير وليست لنظام التصميم.") },
  { k: l("Permissions", "الأذونات"), v: l(
    "From the server only: the record's docinfo.permissions (DocPerm × roles, permlevels, if_owner, shares) and, for Sayr, the engine's actions / can_tick. The host passes the session and, for Connections, canRead. Nothing is shown for an unknown right (fail closed); a refused request opens Desk's Not Permitted dialog.",
    "من الخادم فقط: docinfo.permissions للسجل، ولصاير actions و can_tick من المحرّك. يمرّر المضيف الجلسة و canRead للروابط. لا يظهر شيء لحق غير معروف (إغلاق عند الشك).") },
  { k: l("Routing", "التوجيه"), v: l(
    "The host's: onBack / backLabel (Sayr), menu.onDeleted / onRenamed / onOpened and onSaved (FrappeForm). The components never change the URL.",
    "للمضيف: onBack و backLabel (صاير) و menu.onDeleted / onRenamed و onSaved (FrappeForm). لا تغيّر المكوّنات العنوان.") },
  { k: l("Responsive", "التجاوب"), v: l(
    "Built in. FrappeForm aside: a 3 + 1 grid from 1024 px; below it the sidebar stacks under the form (no Details sheet — see the note above). SayrRecordPage: the rail moves into a Details sheet on phones; the Back button becomes the phone Back. Arabic mirrors everything.",
    "مدمج. FrappeForm aside: شبكة 3 + 1 من 1024 بكسل وتحتها يتراكم الشريط أسفل النموذج (بلا لوحة تفاصيل). SayrRecordPage: الشريط في لوحة تفاصيل على الهاتف. العربية تعكس كل شيء.") },
  { k: l("Lower-level instead", "مكوّنات أدنى بدلاً منها"), v: l(
    "Use RecordPage + RecordHeaderCard + RecordTabs + RecordRail (and RecordEditSession) for data that is not a Frappe document; FormSidebar / Timeline / LifecycleRail / ActionBar on their own for a custom screen; SlaStateBadge / SlaCountdown / PlaybookChecklist on lists and dashboards. A plain Frappe record never imports @solvfast/ui/sayr.",
    "استخدم RecordPage و RecordHeaderCard و RecordTabs و RecordRail لبيانات ليست مستند فرابيه؛ و FormSidebar و Timeline و LifecycleRail منفردة لشاشة خاصة؛ و SlaStateBadge و SlaCountdown و PlaybookChecklist للقوائم واللوحات. سجل فرابيه العادي لا يستورد ‎@solvfast/ui/sayr‎ أبداً.") },
];

export const ADVANCED: AdvancedExample[] = [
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
  { id: "record-page-crm", title: l("Record page (CRM)", "صفحة السجل (CRM)"), what: l("RecordPage glass / plain, RecordHeaderCard page, RecordTabs, quick actions, RecordRail and its Customize, the phone Details sheet on RecordPage.", "RecordPage و RecordHeaderCard و RecordTabs و RecordRail ولوحة التفاصيل.") },
  { id: "responsive-headers", title: l("Phone headers", "رؤوس الهاتف"), what: l("RecordToolbar and RecordHeaderCard at phone widths.", "RecordToolbar و RecordHeaderCard على عرض الهاتف.") },
  { id: "type-config", title: l("Type configuration", "إعداد النوع"), what: l("TypeConfigPage and its sections, TypeFieldPicker, FormBuilder.", "TypeConfigPage وأقسامها و TypeFieldPicker.") },
  { id: "record-p35", title: l("Record status, lifecycle & feed", "حالة السجل ودورة الحياة والنشاط"), what: l("LifecycleDiagramDialog chrome, StatusBadge colours, the generic Timeline, skipped / failed lifecycle steps.", "حوار مخطط دورة الحياة وألوان StatusBadge و Timeline العام.") },
  { id: "record-extras", title: l("Like & assign dialog", "الإعجاب وحوار الإسناد"), what: l("LikeToggle and AssignDialog on their own.", "LikeToggle و AssignDialog منفردين.") },
  { id: "release-010", title: l("Lifecycle diagram & record editing", "مخطط دورة الحياة وتحرير السجل"), what: l("LifecycleGraphView on its own and a branching lifecycle diagram.", "LifecycleGraphView منفرداً ومخطط متفرّع.") },
  { id: "print-p36e", title: l("Print (browser)", "الطباعة (المتصفح)"), what: l("Host-rendered PrintView, PrintDocumentsDialog and PrintPreviewFrame.", "PrintView و PrintDocumentsDialog و PrintPreviewFrame.") },
  { id: "ref-coverage", title: l("Coverage map (89 items)", "خريطة التغطية (89 بنداً)"), what: l("The 89-item checklist map: which section covers which item.", "خريطة البنود الـ 89.") },
];

/** 0.12.0: the canonical page for a Frappe record (`FrappeRecordPage`). */
export function frappePageCode(o: FrappeRecordOptions): string {
  const edit = o.editMode === "always" ? "" : `\n  viewFirst${o.editMode === "record" ? ` editScope="record"` : ""}`;
  const conn = o.connections === "off" ? `\n  connections={false}` : `\n  connections={{ ${o.connections === "hide-empty" ? "hideWhenEmpty: true, " : ""}canRead }}`;
  return `import { FrappeRecordPage, DEFAULT_FRAPPE_RECORD_SECTIONS } from "@solvfast/ui/frappe";

// One page: Back, the header card, the form's own toolbar (Save / Submit / workflow actions / ⋯) in the page toolbar,
// the sections as cards, the CRM rail (Lifecycle, Assignment, Comments, Attachments, Tags, Shared With …) — in a
// Details sheet on phones. Rights fail closed (unknown → no change offered).
<FrappeRecordPage
  doctype="${"Service Request"}"
  name="${o.record}"
  onBack={() => navigate("/service-requests")}${edit}${conn}
  sections={{ sections: [...DEFAULT_FRAPPE_RECORD_SECTIONS, "followers", "seen", "likes"] }}
  notify={toast}
/>`;
}
