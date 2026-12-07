/**
 * Sections of the one-page showcase: groups → sections. Only what the package implements.
 *
 * Navigation (canonical consolidation): "Build an Application" first — the one recommended page per experience (App
 * Shell, List View, Form View, Record Page, Dashboard, Feedback and Errors) — then Getting started, Guides & playgrounds,
 * the Component Library and Advanced · Platform. The alternate List / Form / Record pages (groups and pages marked
 * `navHidden`) are link-only: reached from the canonical pages' Advanced examples and from their old `#id`. Every section
 * id of 28c240c still opens (a route id, or an alias in `doc/anchor-map.ts` for the removed dental example); moved / retitled entries and the aliases are listed in `doc/anchor-map.ts`.
 *
 * FORMAT CONTRACT (text parsers: e2e/showcase-smoke.mjs, e2e/responsive-matrix.mjs, e2e/final-badge-wrap.mjs):
 *  - one group per line: its id, its icon and the opening of its pages array on the same line;
 *  - one page per line: its id first, then title / description, then `Component: from(` (the smoke regex needs it);
 *  - every id appears once, and no other id-colon-quote text appears in this file.
 * Page modules and export names are unchanged (tests import them by path).
 */
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import {
  Bell, BookOpen, Compass, Component, Database, FileText, Hammer, Layers, ListChecks, PanelsTopLeft, Shapes, Table2, type LucideIcon,
} from "lucide-react";
import { l, type L } from "./i18n";

export interface Page {
  id: string; title: L; description: L; Component: LazyExoticComponent<ComponentType>;
  /** Link-only, as `Group.navHidden`, for one page of a visible group. */
  navHidden?: boolean;
}
export interface Group {
  id: string; title: L; icon: LucideIcon; pages: Page[];
  /** A sidebar heading shown above the first group of a run with the same section (Component Library, Advanced). */
  section?: L;
  /** Link-only (canonical Showcase): not in the sidebar and not in the page body; each page still opens from its
   *  `#id` (old deep links, the canonical pages' Advanced examples), then stays in the page. */
  navHidden?: boolean;
}

const from = <M extends Record<string, ComponentType>>(load: () => Promise<M>, name: keyof M) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const start = () => import("./pages/start");
const components = () => import("./pages/components");
const overlays = () => import("./pages/overlays");
const datetime = () => import("./pages/datetime");
const data = () => import("./pages/data");
const shell = () => import("./pages/shell");
const merged = () => import("./pages/merged");
const chart = () => import("./pages/chart");
const frappe = () => import("./pages/frappe");
const io = () => import("./pages/io");
const dashboard = () => import("./pages/dashboard");
const p35record = () => import("./pages/p35-record");
const p35core = () => import("./pages/p35-core");
const views = () => import("./pages/views");
const p35form = () => import("./pages/frappe-p35-form");
const p35List = () => import("./pages/p35-list");
const p36bBulk = () => import("./pages/p36b-bulk");
const p36bSocial = () => import("./pages/p36b-social");
const p36bSidebar = () => import("./pages/p36b-sidebar");
const p36bLinkInput = () => import("./pages/p36b-linkinput");
const p36bSearch = () => import("./pages/p36b-search");
const p36bAttachImage = () => import("./pages/p36b-attachimage");
const p36cViews = () => import("./pages/p36c-views");
const p36cUserGroup = () => import("./pages/p36c-usergroup");
const p36dFieldTypes = () => import("./pages/p36d-fieldtypes");
const p36eFtypes = () => import("./pages/p36e-ftypes");
const p36ePrint = () => import("./pages/p36e-print");
const recordPage = () => import("./pages/record-page");
const typeConfig = () => import("./pages/type-config");
const c010 = () => import("./pages/consolidation-010");
const layout = () => import("./pages/responsive-layout");
// the reference pages (complete examples on one reference DocType, playground/src/demo/reference-site.ts, SIMULATED)
const ref = {
  coverage: () => import("./pages/reference/coverage"),
  form: () => import("./pages/reference/form"),
  record: () => import("./pages/reference/record"),
  desk: () => import("./pages/reference/desk-form"),
  list: () => import("./pages/reference/list"),
  feedback: () => import("./pages/reference/feedback"),
  global: () => import("./pages/reference/global"),
  sayr: () => import("./pages/reference/sayr"),
  permissions: () => import("./pages/reference/permissions"),
  optional: () => import("./pages/reference/optional"),
};

const LIBRARY = l("Component Library", "مكتبة المكوّنات");
const ADVANCED = l("Advanced", "متقدّم");

/** Navigation, in sidebar order. Section bodies load per module, when a section is first opened. */
export const GROUPS: Group[] = [
  { id: "build", title: l("Build an Application", "بناء تطبيق"), icon: Hammer, pages: [
    { id: "app-shell", title: l("App Shell", "هيكل التطبيق"), description: l("Sidebar, top bar, app switcher, notifications and mobile navigation in one layout.", "الشريط الجانبي والعلوي ومبدّل التطبيقات والإشعارات والتنقّل على الجوال في تخطيط واحد."), Component: from(shell, "AppShellPage") },
    { id: "ref-list", title: l("List View", "عرض القائمة"), description: l("SIMULATED backend — FrappeViews / FrappeListView: metadata columns, standard and advanced filters, saved filters, sort, group-by sidebar, status indicators, bulk actions, + Add with Quick Entry, the view switcher, counts and paging, the list menu and realtime refresh.", "خلفية محاكاة — FrappeViews / FrappeListView: الأعمدة والمرشحات والمرشحات المحفوظة والترتيب والتجميع والمؤشرات والإجراءات الجماعية والإدخال السريع ومبدّل العروض والصفحات والقائمة والتحديث الفوري."), Component: from(ref.list, "RefListPage") },
    { id: "ref-form", title: l("Form View", "عرض النموذج"), description: l("SIMULATED backend — one complete FrappeForm: every common field type, tabs / sections / columns / collapsible, depends_on, fetch_from, Link + Quick Entry, child table with CSV / paste / reorder, Save / Submit / Cancel / Amend, Workflow, custom buttons, the ⋯ menu, Print, Email and Connections.", "خلفية محاكاة — نموذج FrappeForm كامل: كل أنواع الحقول الشائعة والتبويبات والأقسام والأعمدة والطي و depends_on والجلب التلقائي والرابط والإدخال السريع والجدول الفرعي والحفظ والاعتماد والإلغاء والتعديل وسير العمل والقائمة والطباعة والبريد والارتباطات."), Component: from(ref.form, "RefFormPage") },
    { id: "ref-record", title: l("Record Page", "صفحة السجل"), description: l("The canonical record page — one RecordPage frame in three bindings: Generic (RecordPage + RecordRail), Frappe (FrappeRecordPage, SIMULATED Frappe site) and Sayr (SayrRecordPage, FAKE Sayr engine). One Back / Save / ⋯ and header card, the canonical rail with Customize, RecordTabs, glass, the rail in a Details sheet on phones; profiles, unknown rights, lifecycle and data states.", "صفحة السجل المعتمدة — إطار RecordPage واحد في ثلاثة ارتباطات: عام (RecordPage + RecordRail) وفرابيه (FrappeRecordPage، موقع محاكى) وصاير (SayrRecordPage، محرّك وهمي). رجوع وحفظ و ⋯ وبطاقة رأس واحدة والشريط المعتمد ولوحة التفاصيل على الهاتف؛ الملفات والحقوق غير المعروفة ودورة الحياة وحالات البيانات."), Component: from(ref.record, "RefRecordPage") },
    { id: "dashboard", title: l("Dashboard", "لوحة المؤشرات"), description: l("A workspace dashboard from the package: StatCard with trends and loading / empty / error states, IconStatCard, a chart with legend and tooltip, and EmptyState for a panel with no data — desktop, tablet and phone, in both languages and themes.", "لوحة مؤشرات لمساحة عمل من الحزمة: ‏StatCard مع الاتجاهات وحالات التحميل والفراغ والخطأ، و IconStatCard، ورسم بياني مع مفتاح وتلميح، و EmptyState للوحة بلا بيانات — سطح المكتب والجهاز اللوحي والهاتف، باللغتين والسمتين."), Component: from(dashboard, "DashboardPage") },
    { id: "ref-feedback", title: l("Feedback and Errors", "التنبيهات والأخطاء"), description: l("SIMULATED backend — server refusals as Desk's dialogs by error kind (validation, mandatory, 403, link, timestamp, duplicate, linked), the error state with the role-gated developer traceback, toasts, confirmations, publish_progress and session expiry.", "خلفية محاكاة — رفض الخادم كحوارات ديسك بحسب نوع الخطأ، وحالة الخطأ مع تتبّع المطوّر المقيّد بالدور، والتنبيهات والتأكيدات والتقدّم وانتهاء الجلسة."), Component: from(ref.feedback, "RefFeedbackPage") },
  ] },
  { id: "foundations", title: l("Getting started", "البداية"), icon: Layers, pages: [
    { id: "overview", title: l("Overview", "نظرة عامة"), description: l("What @solvfast/ui is, its entry points, and how to start.", "ما هي ‎@solvfast/ui‎، ونقاط الدخول، وكيف تبدأ."), Component: from(start, "Overview") },
    { id: "theming", title: l("Theme & language", "السمة واللغة"), description: l("ThemeProvider: light and dark, Arabic and English, right-to-left; the colour tokens and type roles.", "‏ThemeProvider: الفاتح والداكن، العربية والإنجليزية، من اليمين إلى اليسار؛ رموز الألوان وأدوار الخطوط."), Component: from(start, "Theming") },
  ] },
  { id: "guides", title: l("Guides & playgrounds", "الأدلة وساحات التجربة"), icon: BookOpen, pages: [
    { id: "ref-permissions", title: l("Permissions Playground", "ساحة الأذونات"), description: l("SIMULATED users, permissions and backend — eight profiles (Full access, Read-only, Restricted actions, No lifecycle transitions, Limited field visibility, Mixed record permissions, Administrator, Developer) over the real form, record page and sidebar, list with bulk actions and phone cards, Lifecycle Actions and playbook, error handling with the traceback, and an app frame with navigation and search.", "مستخدمون وأذونات وخلفية محاكاة — ثمانية ملفات فوق النموذج وصفحة السجل والشريط الجانبي والقائمة والإجراءات الجماعية وبطاقات الهاتف وإجراءات دورة الحياة والكتيّب ومعالجة الأخطاء والتتبّع وإطار تطبيق مع التنقّل والبحث."), Component: from(ref.permissions, "RefPermissionsPage") },
    { id: "frappe-permissions", title: l("Permission scenarios (server evaluation)", "سيناريوهات الأذونات (تقييم الخادم)"), description: l("A role picker over usePermissions, canImport, canExport and bulkMenu: the rights, a permlevel-1 field's display status, and what the UI hides. Client-side mirror of Desk; the server is the authority.", "منتقي أدوار فوق usePermissions و canImport و canExport و bulkMenu: الحقوق وحالة عرض حقل permlevel 1 وما تخفيه الواجهة. مرآة في العميل لديسك؛ الخادم هو المرجع."), Component: from(frappe, "FrappePermissionsPage") },
    { id: "ref-global", title: l("Global UI & formats", "الواجهة العامة والتنسيقات"), description: l("SIMULATED backend — the top bar with global search, the notification bell, language, Light / Dark / Auto and the user menu; breadcrumbs; currency, number and date formats from the site's settings.", "خلفية محاكاة — الشريط العلوي مع البحث الشامل وجرس الإشعارات واللغة والسمة وقائمة المستخدم؛ مسار التنقّل؛ وتنسيقات العملة والأرقام والتواريخ."), Component: from(ref.global, "RefGlobalPage") },
    { id: "ref-coverage", title: l("Coverage map (89 items)", "خريطة التغطية (89 بنداً)"), description: l("Every Sayr UI parity requirement → the DS component and file, its import path, the Showcase section that demonstrates it, the docs, and what stays in the apps or is Sayr business logic.", "كل متطلب تكافؤ ← مكوّن نظام التصميم وملفه ومسار الاستيراد وقسم العرض والتوثيق وما يبقى في التطبيقات أو منطق أعمال صاير."), Component: from(ref.coverage, "RefCoveragePage") },
    { id: "ref-sayr", title: l("Sayr record page", "صفحة سجل صاير"), description: l("Sayr engine SIMULATED — SayrRecordPage: lifecycle rail, valid next actions and the full diagram, Phase / Status, SLA countdown with At Risk and Breached, the playbook checklist, tasks, and Followed By / Seen By / See on Website.", "محرّك صاير محاكى — SayrRecordPage: شريط دورة الحياة والإجراءات والمخطط، المرحلة والحالة، العدّ التنازلي لـ SLA، قائمة الكتيّب، المهام، المتابعون وشوهد من والموقع."), Component: from(ref.sayr, "RefSayrPage") },
    { id: "ref-sayr-create", title: l("Sayr new record & Type Finder", "سجل صاير جديد ومُعين النوع"), description: l("Sayr engine SIMULATED — SayrNewRecordPage with the type picker, the type preview rail and SayrTypeFinder walking a routing tree.", "محرّك صاير محاكى — SayrNewRecordPage مع منتقي النوع ومعاينة النوع و SayrTypeFinder."), Component: from(ref.sayr, "RefSayrCreatePage") },
    { id: "ref-optional-fields", title: l("Code editor & map (optional)", "محرّر الكود والخريطة (اختياري)"), description: l("The optional entries @solvfast/ui/fields/code (CodeEditor, CodeMirror 6) and @solvfast/ui/fields/map (GeolocationMap, Leaflet) — value in / value out, Frappe's stored formats; the map uses a local tile, no map host.", "المدخلان الاختياريان CodeEditor و GeolocationMap — قيمة للداخل وللخارج بصيغ فرابيه؛ الخريطة بمربع محلي دون خادم خرائط."), Component: from(ref.optional, "RefOptionalFieldsPage") },
  ] },
  { id: "components", title: l("Components", "المكوّنات"), icon: Component, section: LIBRARY, pages: [
    { id: "button", title: l("Button", "الزر"), description: l("Variants, sizes, states and icon buttons.", "الأنواع والأحجام والحالات وأزرار الأيقونات."), Component: from(components, "Buttons") },
    { id: "badge", title: l("Badge", "الشارة"), description: l("Compact status, category and count labels.", "تسميات مختصرة للحالة والفئة والعدد."), Component: from(components, "Badges") },
    { id: "card", title: l("Card", "البطاقة"), description: l("The glass container: header, content and footer.", "الحاوية الزجاجية: الرأس والمحتوى والتذييل."), Component: from(components, "Cards") },
    { id: "fields", title: l("Text fields", "حقول النص"), description: l("Input, Textarea and Label, with labels, hints and the disabled state.", "حقل الإدخال ومنطقة النص والتسمية، مع التسميات والتلميحات وحالة التعطيل."), Component: from(components, "Fields") },
    { id: "choices", title: l("Checkbox & Switch", "مربع الاختيار والمفتاح"), description: l("Binary choices.", "الخيارات الثنائية."), Component: from(components, "Choices") },
    { id: "radio-group", title: l("Radio group", "مجموعة الاختيار"), description: l("One choice from a short, visible list.", "اختيار واحد من قائمة قصيرة ظاهرة."), Component: from(components, "RadioPage") },
    { id: "select", title: l("Select", "القائمة المنسدلة"), description: l("Pick one value from a list, with groups.", "اختيار قيمة واحدة من قائمة، مع مجموعات."), Component: from(components, "SelectPage") },
    { id: "tabs", title: l("Tabs", "علامات التبويب"), description: l("Switch between views of the same context.", "التنقّل بين عروض السياق نفسه."), Component: from(components, "TabsPage") },
    { id: "avatar", title: l("Avatar", "الصورة الرمزية"), description: l("A person's image with an initials fallback.", "صورة الشخص مع الأحرف الأولى بديلاً."), Component: from(components, "AvatarPage") },
    { id: "feedback", title: l("Skeleton & Separator", "الهيكل والفاصل"), description: l("Loading placeholders and dividers.", "عناصر نائبة أثناء التحميل وفواصل."), Component: from(components, "SkeletonSeparator") },
    { id: "scroll-area", title: l("Scroll area", "منطقة التمرير"), description: l("A scroll container with a styled scrollbar.", "حاوية تمرير بشريط تمرير منسّق."), Component: from(components, "ScrollAreaPage") },
    { id: "calendar", title: l("Calendar", "التقويم"), description: l("Single dates and ranges, in both directions.", "تاريخ واحد أو نطاق، في الاتجاهين."), Component: from(datetime, "CalendarPage") },
    { id: "date-time-fields", title: l("Date & time fields", "حقول التاريخ والوقت"), description: l("DateField, TimeField and DateTimeField: glass pickers instead of native inputs.", "‏DateField و TimeField و DateTimeField: منتقيات زجاجية بدل الحقول الأصلية."), Component: from(datetime, "DateTimePage") },
    { id: "search-combobox", title: l("Search combobox", "مربع البحث والاختيار"), description: l("Pick one record found by a server search.", "اختيار سجل واحد يُعثر عليه ببحث على الخادم."), Component: from(merged, "SearchComboboxPage") },
    { id: "rich-text", title: l("Rich text", "النص المنسّق"), description: l("A light editor and its read-only view; sanitized HTML.", "محرّر خفيف وعرضه للقراءة فقط؛ HTML منقّى."), Component: from(merged, "RichTextPage") },
    { id: "form", title: l("Form", "النموذج"), description: l("@solvfast/ui/form — fields wired to react-hook-form.", "‏@solvfast/ui/form — حقول موصولة بـ react-hook-form."), Component: from(merged, "FormPage") },
    { id: "toggle", title: l("Toggle & toggle group", "زر التبديل ومجموعته"), description: l("Two-state buttons, alone or in a group.", "أزرار بحالتين، منفردة أو في مجموعة."), Component: from(merged, "TogglePage") },
    { id: "slider", title: l("Slider", "المنزلق"), description: l("A number in a range.", "رقم ضمن مدى."), Component: from(merged, "SliderPage") },
    { id: "accordion", title: l("Accordion & collapsible", "الأكورديون والقسم القابل للطي"), description: l("Sections that open and close.", "أقسام تُفتح وتُغلق."), Component: from(merged, "AccordionPage") },
    { id: "aspect-ratio", title: l("Aspect ratio", "نسبة الأبعاد"), description: l("Media at a fixed ratio.", "وسائط بنسبة ثابتة."), Component: from(merged, "AspectRatioPage") },
    { id: "core-fields", title: l("Field controls", "عناصر الحقول"), description: l("NumberInput, TimeInput, DurationInput, LinkInput, TagInput, Rating, ColorInput and DataGrid: Frappe-free, value in / value out.", "‏NumberInput و TimeInput و DurationInput و LinkInput و TagInput و Rating و ColorInput و DataGrid: بلا فرابيه، قيمة تدخل وقيمة تخرج."), Component: from(p35core, "CoreFieldsPage") },
    { id: "file-dropzone", title: l("File dropzone", "منطقة إفلات الملفات"), description: l("Pick or drop files: accept, size and count checks, a list with preview and remove. Client-side only.", "اختيار الملفات أو إفلاتها: فحص النوع والحجم والعدد، وقائمة مع معاينة وإزالة. في المتصفح فقط."), Component: from(p35core, "FileDropzonePage") },
    { id: "combobox-p35", title: l("Multi-select & grouped search", "الاختيار المتعدد والبحث المجمّع"), description: l("SearchCombobox with static options and multiple selection; LinkInput results with groups and icons.", "‏SearchCombobox بخيارات ثابتة واختيار متعدد؛ ونتائج LinkInput مع مجموعات وأيقونات."), Component: from(p35core, "ComboboxP35Page") },
    { id: "p36b-linkinput", title: l("LinkInput as a picker", "LinkInput كمنتقٍ"), description: l("Opt-in select-like LinkInput: open on click when filled, a check mark and aria-selected on the current value, Escape restores, a None row — in-memory options.", "‏LinkInput شبيه بالقائمة (اختياري): يفتح بالنقر وهو ممتلئ، وعلامة صح و aria-selected على القيمة الحالية، و Escape يستعيد، وصف «بدون» — خيارات في الذاكرة."), Component: from(p36bLinkInput, "LinkInputSelectLikePage") },
    { id: "print-p36e", title: l("Print (browser)", "الطباعة (المتصفح)"), description: l("PrintView and PrintDocumentsDialog: Desk's print page and list Print Documents dialog for a host that renders locally; the preview is the exact document the browser prints (Save as PDF there).", "PrintView و PrintDocumentsDialog: صفحة الطباعة ونافذة «طباعة المستندات» في ديسك لمضيف يعرض محليًا؛ المعاينة هي المستند نفسه الذي يطبعه المتصفح (حفظ PDF هناك)."), Component: from(p36ePrint, "PrintP36ePage") },
  ] },
  { id: "data", title: l("Data display", "عرض البيانات"), icon: Table2, section: LIBRARY, pages: [
    { id: "stat-cards", title: l("Stat cards", "بطاقات الإحصاء"), description: l("StatCard from the Design System and IconStatCard from Sear's overview: a number at a glance.", "‏StatCard من نظام التصميم و IconStatCard من نظرة سير العامة: رقم في لمحة."), Component: from(components, "StatCards") },
    { id: "status-pill", title: l("Status dot & pill", "نقطة الحالة والحبّة"), description: l("Frappe-style status and rounded chips.", "حالة بأسلوب فرابيه وشرائح دائرية."), Component: from(merged, "StatusPillPage") },
    { id: "progress", title: l("Progress", "شريط التقدّم"), description: l("How far a task has got.", "مدى تقدّم مهمة."), Component: from(merged, "ProgressPage") },
    { id: "chart", title: l("Chart", "الرسم البياني"), description: l("@solvfast/ui/chart — the Design System's chart helpers on recharts.", "‏@solvfast/ui/chart — أدوات الرسوم في نظام التصميم على recharts."), Component: from(chart, "ChartPage") },
    { id: "table", title: l("Table", "الجدول"), description: l("A plain table for small, fixed data.", "جدول بسيط لبيانات قليلة وثابتة."), Component: from(data, "TablePage") },
    { id: "empty-trend", title: l("Empty state & stat trend", "الحالة الفارغة واتجاه الإحصاء"), description: l("EmptyState for cards and panels; IconStatCard with a trend.", "‏EmptyState للبطاقات واللوحات؛ و IconStatCard مع اتجاه."), Component: from(p35core, "EmptyAndTrendPage") },
    { id: "list-view", title: l("Core ListView (plain data)", "ListView الأساسي (بيانات عادية)"), description: l("Search, saved filters, advanced filter, column manager, sorting and paging — Sear's data grid.", "البحث والتصفيات المحفوظة والتصفية المتقدّمة وإدارة الأعمدة والفرز والتصفّح — شبكة بيانات سير."), Component: from(data, "ListViewPage") },
    { id: "list-states", title: l("Core ListView states", "حالات ListView الأساسي"), description: l("Loading, empty and error.", "التحميل والفراغ والخطأ."), Component: from(data, "ListStatesPage") },
    { id: "filters", title: l("Filters", "التصفية"), description: l("The filter builder on its own, and the filter model behind it.", "منشئ التصفية وحده، ونموذج التصفية خلفه."), Component: from(data, "FiltersPage") },
    { id: "export-import", title: l("Export & Import", "التصدير والاستيراد"), description: l("ExportDialog and DataImportDialog from the core entry: the Design System's Export Data dialog and Data Import tool behind an adapter — no Frappe server.", "‏ExportDialog و DataImportDialog من المدخل الأساسي: حوار تصدير البيانات وأداة الاستيراد في نظام التصميم خلف محوّل — بلا خادم فرابيه."), Component: from(io, "CoreIoPage") },
  ] },
  { id: "overlays", title: l("Feedback & overlays", "التغذية والطبقات"), icon: Bell, section: LIBRARY, pages: [
    { id: "tooltip", title: l("Tooltip", "التلميح"), description: l("A short label for an icon or truncated control.", "تسمية قصيرة لأيقونة أو عنصر مقتطع."), Component: from(components, "TooltipPage") },
    { id: "alert", title: l("Alert", "التنبيه"), description: l("A static message in the page.", "رسالة ثابتة في الصفحة."), Component: from(merged, "AlertPage") },
    { id: "toast", title: l("Toast", "التنبيه العابر"), description: l("Short, non-blocking confirmations — @solvfast/ui/toast, on sonner.", "تأكيدات قصيرة لا تقاطع العمل — ‎@solvfast/ui/toast‎ على sonner."), Component: from(overlays, "ToastPage") },
    { id: "dialog", title: l("Dialog", "مربع الحوار"), description: l("A focused task on top of the page.", "مهمة مركّزة فوق الصفحة."), Component: from(overlays, "DialogPage") },
    { id: "alert-dialog", title: l("Alert dialog", "حوار التنبيه"), description: l("Confirm a consequential or destructive action.", "تأكيد إجراء مهم أو هدّام."), Component: from(overlays, "AlertDialogPage") },
    { id: "sheet", title: l("Sheet", "اللوحة الجانبية"), description: l("A panel that slides in from an edge.", "لوحة تنزلق من أحد الحواف."), Component: from(overlays, "SheetPage") },
    { id: "popover", title: l("Popover", "النافذة المنبثقة"), description: l("Rich content anchored to a trigger.", "محتوى غني مثبّت على زر."), Component: from(overlays, "PopoverPage") },
    { id: "dropdown-menu", title: l("Dropdown menu", "القائمة المنسدلة للإجراءات"), description: l("Actions and options in a menu.", "الإجراءات والخيارات في قائمة."), Component: from(overlays, "DropdownPage") },
    { id: "command", title: l("Command", "لوحة الأوامر"), description: l("A searchable list of commands, inline or as a dialog.", "قائمة أوامر قابلة للبحث، مضمّنة أو كحوار."), Component: from(overlays, "CommandPage") },
    { id: "hover-card", title: l("Hover card", "بطاقة التمرير"), description: l("A preview on hover or focus.", "معاينة عند التمرير أو التركيز."), Component: from(merged, "HoverCardPage") },
    { id: "context-menu", title: l("Context menu", "قائمة السياق"), description: l("Actions on right-click.", "إجراءات بالنقر الأيمن."), Component: from(merged, "ContextMenuPage") },
    { id: "menubar", title: l("Menubar", "شريط القوائم"), description: l("A desktop-style row of menus.", "صف قوائم بأسلوب سطح المكتب."), Component: from(merged, "MenubarPage") },
  ] },
  { id: "navigation", title: l("Navigation", "التنقّل"), icon: Compass, section: LIBRARY, pages: [
    { id: "breadcrumb", title: l("Breadcrumb", "مسار التنقل"), description: l("Where this page sits.", "موقع هذه الصفحة."), Component: from(merged, "BreadcrumbsPage") },
    { id: "pagination", title: l("Pagination", "ترقيم الصفحات"), description: l("Page links for server-paged lists.", "روابط الصفحات للقوائم المجزّأة على الخادم."), Component: from(merged, "PaginationPage") },
    { id: "navigation-menu", title: l("Navigation menu", "قائمة التنقّل"), description: l("Site-style top navigation with panels.", "تنقّل علوي بأسلوب المواقع مع لوحات."), Component: from(merged, "NavigationMenuPage") },
  ] },
  { id: "patterns", title: l("Patterns", "الأنماط"), icon: Shapes, section: LIBRARY, pages: [
    { id: "page-header", title: l("Page header", "رأس الصفحة"), description: l("Back, title, details and actions — PageHeader and EditableTitle.", "الرجوع والعنوان والتفاصيل والإجراءات — PageHeader و EditableTitle."), Component: from(merged, "PageHeaderPage") },
    { id: "stepper", title: l("Stepper", "خطوات المعالج"), description: l("Progress through a multi-step flow.", "التقدّم في معالج متعدّد الخطوات."), Component: from(shell, "StepperPage") },
    { id: "shell-parts", title: l("Shell parts", "أجزاء الهيكل"), description: l("The app switcher and the notification panel on their own.", "مبدّل التطبيقات ولوحة الإشعارات منفردين."), Component: from(shell, "ShellPartsPage") },
    { id: "record-p35", title: l("Record status, lifecycle & feed", "حالة السجل ودورة حياته وسجل النشاط"), description: l("Configured status colours, skipped / failed lifecycle steps, timeline icons and click-to-open, and the assignee role line.", "ألوان حالة مهيّأة، وخطوات متخطّاة / متعثّرة في دورة الحياة، وأيقونات سجل النشاط والفتح بالنقر، وسطر دور المُسنَد إليه."), Component: from(p35core, "RecordP35Page") },
    { id: "editor-stepper-p35", title: l("Editor inserts & stepper overflow", "إدراج المحرّر وفائض الخطوات"), description: l("RichTextEditor's insert API and toolbar slot; the Stepper's overflow cue.", "واجهة الإدراج في RichTextEditor وخانة شريط الأدوات؛ وإشارة الفائض في Stepper."), Component: from(p35core, "EditorStepperP35Page") },
    { id: "record-extras", title: l("Like & assign dialog", "الإعجاب وحوار الإسناد"), description: l("LikeToggle and AssignDialog: Desk's heart and Assign To dialog without Frappe.", "‏LikeToggle و AssignDialog: قلب ديسك وحوار الإسناد بلا فرابيه."), Component: from(p35core, "RecordExtrasPage") },
    { id: "frappe-assign", title: l("Assignment & comments", "الإسناد والتعليقات"), description: l("FrappeAssignTo through the simulator, the generic AssigneeGroup / AssignPicker, and CommentComposer with mentions.", "FrappeAssignTo عبر المحاكي، و AssigneeGroup / AssignPicker العامّان، و CommentComposer مع الإشارات."), Component: from(frappe, "FrappeAssignPage") },
    { id: "type-config", title: l("Type configuration", "إعداد النوع"), description: l("A type's settings page (Lead Type, Task Type, Asset Type…): appearance, settings, the Form section with the field library — all fields or selected fields — label checks and the save gate.", "صفحة إعداد النوع (نوع العميل المحتمل، نوع المهمة، نوع الأصل…): المظهر والإعدادات وقسم النموذج مع مكتبة الحقول — كل الحقول أو حقول محددة — وفحص التسميات وشرط الحفظ."), Component: from(typeConfig, "TypeConfigDemoPage"), },
  ] },
  { id: "desk", title: l("Desk-style form (specialised)", "نموذج بنمط ديسك (متخصّص)"), icon: FileText, section: LIBRARY, pages: [
    { id: "desk-form", title: l("Desk-style form (specialised)", "نموذج بنمط ديسك (متخصّص)"), description: l("SIMULATED backend — Desk parity, not the recommended record page: FrappeForm (header, status, toolbar, tabs) with FrappeFormSidebar (Assigned To, Attachments, Tags, Shared With, Likes, created / modified) in its aside and FrappeTimeline below; FrappeForm / FrappeFormView phoneAside=\"sheet\" (opt-in Details sheet on phones). For a record page use Record Page (FrappeRecordPage).", "خلفية محاكاة — تكافؤ ديسك وليست صفحة السجل الموصى بها: FrappeForm مع FrappeFormSidebar و FrappeTimeline؛ و phoneAside=\"sheet\" اختياري. لصفحة سجل استخدم صفحة السجل (FrappeRecordPage)."), Component: from(ref.desk, "DeskFormPage") },
    { id: "frappe-form-sidebar", title: l("Form sidebar (FormSidebar)", "الشريط الجانبي للنموذج (FormSidebar)"), description: l("SIMULATED backend operations: Assigned To (add with details, Done, remove), Attachments (upload, Library, Link, remove, max_attachments), Tags (add with suggestions, remove) and the Share / Likes / Comments slots, in Desk's order.", "عمليات خلفية محاكاة: مُسنَد إلى (إضافة مع التفاصيل، تم، إزالة)، والمرفقات (رفع، المكتبة، رابط، حذف، الحد الأقصى)، والوسوم (إضافة مع الاقتراحات، إزالة) ومنافذ المشاركة والإعجابات والتعليقات، بترتيب ديسك."), Component: from(p36bSidebar, "FormSidebarPage"), },
  ] },
  { id: "adv-list", title: l("Advanced · List View", "متقدّم · عرض القائمة"), icon: ListChecks, section: ADVANCED, navHidden: true, pages: [
    { id: "frappe-list-view", title: l("FrappeListView scenarios", "سيناريوهات FrappeListView"), description: l("FrappeListView on the simulated ToDo site: search, filters, saved filters, columns, sort, paging, selection, bulk actions, realtime, and the loading / empty / error states.", "FrappeListView على موقع ToDo المحاكى: البحث والتصفية والتصفيات المحفوظة والأعمدة والفرز والتصفّح والتحديد والإجراءات الجماعية والزمن الحقيقي وحالات التحميل والفراغ والخطأ."), Component: from(frappe, "FrappeListViewPage") },
    { id: "frappe-views", title: l("List views", "عروض القائمة"), description: l("SIMULATED: the view switcher and the Report, Image, Kanban and Calendar views on the in-browser simulator, plus the Core KanbanBoard and CalendarMonth.", "محاكاة: مبدّل العروض وعروض التقرير والصور وكانبان والتقويم على المحاكي داخل المتصفّح، مع KanbanBoard و CalendarMonth الأساسيين."), Component: from(views, "ViewsPage") },
    { id: "p35-list", title: l("Desk list features (SIMULATED)", "ميزات قائمة ديسك (محاكاة)"), description: l("Lifecycle state indicator, Assigned To / Tags, group-by sidebar with counts, Add {DocType}, page sizes, select all matching, Is Global saved filters, List Settings, card layout — on the in-page simulator.", "مؤشر حالة دورة الحياة، المُسند إليه / الوسوم، الشريط الجانبي بالأعداد، إضافة، أحجام الصفحة، تحديد كل المطابق، التصفيات العامة، إعدادات القائمة، تخطيط البطاقات — على المحاكي."), Component: from(p35List, "P35ListPage") },
    { id: "p36b-bulk", title: l("Bulk Submit / Cancel (SIMULATED)", "الإرسال والإلغاء الجماعي (محاكاة)"), description: l("Desk's Actions on the checked rows of the List and Report views: Submit and Cancel gated by the rights and the lifecycle (Frappe Workflow), mixed docstatus selections, per-document failures, queued jobs — on the in-page simulator.", "إجراءات ديسك على الصفوف المحدّدة في عرضي القائمة والتقرير: الإرسال والإلغاء بحسب الصلاحيات ودورة الحياة (Workflow في فرابيه)، وتحديدات بحالات مختلطة، وإخفاقات لكل مستند، ومهام في قائمة الانتظار — على المحاكي."), Component: from(p36bBulk, "P36bBulkPage") },
    { id: "p36c-views", title: l("Image view actions (SIMULATED)", "إجراءات عرض الصور (محاكاة)"), description: l("Desk's Image view keeps the List view's selection: a checkbox per card, Add ↔ Actions, the same actions, rights, lifecycle rules and outcomes (Submit / Cancel / Delete / Assign / Tags / Print / Export / Edit) — on the in-page simulator.", "يحتفظ عرض الصور في ديسك بتحديد عرض القائمة: مربع اختيار لكل بطاقة، والإضافة ↔ الإجراءات، والإجراءات والصلاحيات وقواعد دورة الحياة والنتائج نفسها — على المحاكي."), Component: from(p36cViews, "P36cViewsPage") },
    { id: "frappe-import-export", title: l("Import & export", "الاستيراد والتصدير"), description: l("Export only with the export right (0.11.0 final: canExport) and the gated Import entry: FrappeDataImport runs a SIMULATED import (upload a CSV, preview, mapping, start) — the simulator inserts the valid rows into the page's memory only; exports are labelled SIMULATED files without document values.", "التصدير فقط لمن يملك حق التصدير ومدخل الاستيراد المقيّد: يشغّل FrappeDataImport استيراداً محاكى (رفع CSV، المعاينة، ربط الأعمدة، البدء) — يُدرج المحاكي الصفوف الصالحة في ذاكرة الصفحة فقط؛ وملفات التصدير محاكاة موسومة بلا قيم المستندات."), Component: from(frappe, "FrappeImportExportPage") },
    { id: "list-features", title: l("Core ListView features", "ميزات ListView الأساسي"), description: l("Selection and bulk actions, group-by, sort menu, quick filters, row actions and row styles — all opt-in.", "التحديد والإجراءات الجماعية والتجميع وقائمة الفرز والتصفية السريعة وإجراءات الصفوف وتنسيقها — كلها اختيارية."), Component: from(data, "ListFeaturesPage") },
    { id: "frappe-list", title: l("FrappeListView basics", "أساسيات FrappeListView"), description: l("FrappeListView on a simulated Frappe site (no network).", "‏FrappeListView على موقع فرابيه محاكى (دون شبكة)."), Component: from(data, "FrappePage") },
  ] },
  { id: "frappe", title: l("Advanced · Form View", "متقدّم · عرض النموذج"), icon: FileText, section: ADVANCED, navHidden: true, pages: [
    { id: "frappe-forms", title: l("Frappe forms", "نماذج فرابيه"), description: l("FrappeForm: Contact with child tables, new ToDo, Travel Request with depends_on and Table MultiSelect, submitted memo, save error, loading, permission denied.", "FrappeForm: جهة اتصال مع جداول فرعية، مهمة جديدة، طلب سفر مع depends_on واختيار متعدد، مذكرة معتمدة، خطأ حفظ، تحميل، رفض إذن."), Component: from(frappe, "FrappeFormsPage") },
    { id: "frappe-form-p35", title: l("Form: shortcuts, Quick Entry, slots", "النموذج: الاختصارات والإدخال السريع والمنافذ"), description: l("SIMULATED — Ctrl/⌘+S runs the visible primary action, undo / redo, custom buttons, the menu and extraTabs slots, the unsaved-changes guard and Quick Entry, on the in-browser simulator.", "محاكاة — Ctrl/⌘+S ينفّذ الإجراء الأساسي الظاهر، والتراجع والإعادة، والأزرار المخصّصة، ومنفذا القائمة والتبويبات الإضافية، وحماية التغييرات غير المحفوظة، والإدخال السريع، على المحاكي داخل المتصفّح."), Component: from(p35form, "FrappeFormP35Page"), },
    { id: "p36b-attachimage", title: l("Attach Image (SIMULATED)", "إرفاق صورة (محاكاة)"), description: l("Desk's Attach Image control: the uploader (My Device / Library / Link), save after upload, preview, Clear with remove_attach, Reload File and the form image's Change menu, on the in-page simulator.", "عنصر إرفاق الصورة في ديسك: أداة الرفع (جهازي / المكتبة / رابط)، والحفظ بعد الرفع، والمعاينة، والمسح مع remove_attach، وإعادة رفع الملف، وقائمة تغيير صورة النموذج، على المحاكي."), Component: from(p36bAttachImage, "P36bAttachImagePage") },
    { id: "frappe-ftypes-p36e", title: l("Signature, Icon, Barcode, Geolocation", "التوقيع والأيقونة والباركود والموقع"), description: l("Frappe's Signature (Complete), Icon (Complete with Desk's sprite), Barcode and Geolocation (Partial: display only) through FrappeField from a DocField: write, read, empty, required — and unsafe / invalid stored values.", "حقول فرابيه: التوقيع (مكتمل) والأيقونة (مكتملة مع ملف رموز ديسك) والباركود والموقع الجغرافي (جزئي: عرض فقط) عبر FrappeField من DocField: كتابة وقراءة وفارغ وإلزامي — وقيم محفوظة غير آمنة أو غير صالحة."), Component: from(p36eFtypes, "FtypesP36ePage") },
  ] },
  { id: "frappe-field-types", title: l("Frappe Field Types", "أنواع حقول فرابيه"), icon: Shapes, section: ADVANCED, navHidden: true, pages: [
    { id: "fieldtypes-inventory", title: l("Inventory", "الجرد"), description: l("Every Frappe 15.110 field type (DocField.fieldtype, Long Int, Page Break, the six Data options): its native control, the DS component and what is Complete, Partial or Not implemented yet.", "كل أنواع حقول فرابيه 15.110 (DocField.fieldtype و Long Int و Page Break وخيارات Data الستة): عنصرها الأصلي ومكوّن نظام التصميم وما هو مكتمل أو جزئي أو غير منفَّذ بعد."), Component: from(p36dFieldTypes, "FieldTypesInventoryPage") },
    { id: "fieldtypes-inspector", title: l("Inspect a field type", "فحص نوع حقل"), description: l("One type at a time through FrappeField from a DocField: default, filled, required, read-only, read by permission, validation error, loading, with the stored value — in Arabic / English and light / dark.", "نوع واحد في كل مرة عبر FrappeField من DocField: افتراضي وممتلئ وإلزامي وللقراءة فقط وقراءة بالصلاحية وخطأ تحقّق وتحميل، مع القيمة المحفوظة — بالعربية / الإنجليزية والفاتح / الداكن."), Component: from(p36dFieldTypes, "FieldTypesInspectorPage") },
    { id: "fieldtypes-links", title: l("Links & files (SIMULATED)", "الروابط والملفات (محاكاة)"), description: l("Link, Dynamic Link, Table MultiSelect, Attach and Attach Image on the in-page simulator: search_link, validate_link, upload_file, a slow-server loading state and the request log.", "Link و Dynamic Link و Table MultiSelect و Attach و Attach Image على المحاكي: search_link و validate_link و upload_file وحالة تحميل مع خادم بطيء وسجل الطلبات."), Component: from(p36dFieldTypes, "FieldTypesLinksPage") },
    { id: "fieldtypes-layout", title: l("Layout & display types", "أنواع التخطيط والعرض"), description: l("Tab, Section and Column Breaks, Fold, Heading, HTML, Button, Image and Table in one FrappeFormView built from a DocType's fields.", "فواصل التبويب والقسم والعمود و Fold والعنوان و HTML والزر والصورة والجدول في FrappeFormView واحد مبني من حقول نوع مستند."), Component: from(p36dFieldTypes, "FieldTypesLayoutPage") },
  ] },
  { id: "adv-record", title: l("Advanced · Record Page", "متقدّم · صفحة السجل"), icon: PanelsTopLeft, section: ADVANCED, navHidden: true, pages: [
    { id: "frappe-record-actions", title: l("Record actions", "إجراءات السجل"), description: l("SIMULATED backend operations: the form ⋯ menu (Desk's toolbar rules), form print with a sandboxed server preview, Connections from meta.__dashboard with get_open_count, and the e-mail composer.", "عمليات خلفية محاكاة: قائمة ⋯ للنموذج (قواعد شريط ديسك)، وطباعة النموذج مع معاينة الخادم في إطار معزول، والارتباطات من meta.__dashboard مع get_open_count، ومحرّر البريد."), Component: from(p35record, "RecordActionsPage"), },
    { id: "p36b-social", title: l("Form sidebar: Share, Like, Comments (SIMULATED)", "الشريط الجانبي: المشاركة والإعجاب والتعليقات (محاكاة)"), description: l("SIMULATED — Desk's Share dialog (Everyone + users, Can Read / Write / Submit / Share), the liked-by heart and list, and comments with mentions, edit, delete and publish, on the in-browser simulator.", "محاكاة — حوار المشاركة في ديسك (الجميع والمستخدمون، القراءة / الكتابة / الاعتماد / المشاركة)، وقلب الإعجاب وقائمة المعجبين، والتعليقات مع الإشارات والتعديل والحذف والنشر، على المحاكي داخل المتصفّح."), Component: from(p36bSocial, "P36bSocialPage"), },
    { id: "frappe-assign-user-group", title: l("Assign To User Group (SIMULATED)", "الإسناد إلى مجموعة مستخدمين (محاكاة)"), description: l("Desk's Assign To User Group: a group's members replace the users to assign in Add to ToDo and the list's Assign To dialog; permissions and the members read on the in-page simulator.", "الإسناد إلى مجموعة مستخدمين في ديسك: يحلّ أعضاء المجموعة محلّ المستخدمين المختارين في «إضافة إلى المهام» ونافذة الإسناد في القائمة؛ الصلاحيات وقراءة الأعضاء على المحاكي."), Component: from(p36cUserGroup, "UserGroupAssignPage") },
    { id: "frappe-workflow", title: l("Lifecycle", "دورة الحياة"), description: l("FrappeWorkflowActions on the Approval Memo lifecycle (a Frappe Workflow; header Actions menu, Lifecycle rail and compact), plus the generic LifecycleRail, LifecycleActions and ActionBar.", "FrappeWorkflowActions على دورة حياة مذكرة الاعتماد (Workflow في فرابيه؛ قائمة إجراءات الترويسة وشريط دورة الحياة والمضغوط)، مع LifecycleRail و LifecycleActions و ActionBar العامّة."), Component: from(frappe, "FrappeWorkflowPage") },
    { id: "frappe-record", title: l("Record detail", "تفاصيل السجل"), description: l("FrappeStatusIndicator and FrappeTimeline with the comment composer, versions and assignment logs.", "FrappeStatusIndicator و FrappeTimeline مع صندوق التعليق والإصدارات وسجلات الإسناد."), Component: from(frappe, "FrappeRecordPage") },
    { id: "record-page-crm", title: l("Record page parts (generic)", "أجزاء صفحة السجل (عامة)"), description: l("The generic binding's parts on their own: the toolbar, the header card with quick actions, the tabs area and the right rail (RecordRail), glass or plain; a closed request with LifecycleActions. The canonical page is Build an Application › Record Page (Binding: Generic).", "أجزاء الربط العام منفردة: شريط الأدوات وبطاقة الرأس مع الإجراءات السريعة ومنطقة التبويبات والشريط الأيمن (RecordRail)؛ وطلب مغلق. الصفحة المعتمدة: بناء تطبيق › صفحة السجل (الربط: عام)."), Component: from(recordPage, "RecordPageDemoPage"), },
  ] },
  { id: "responsive", title: l("Advanced · Platform", "متقدّم · المنصّة"), icon: Database, section: ADVANCED, pages: [
    { id: "p36b-search", title: l("Global search (SIMULATED)", "البحث الشامل (محاكاة)"), description: l("Desk's awesome bar and Global Search dialog in the Navbar, on the in-page simulator: grouped results, More paging, keyboard, permissions.", "شريط البحث ونافذة البحث الشامل في الشريط العلوي على المحاكي: نتائج مجمّعة، المزيد، لوحة المفاتيح، الصلاحيات."), Component: from(p36bSearch, "P36bSearchPage") },
    { id: "release-010", title: l("Lifecycle diagram & record editing", "مخطط دورة الحياة وتعديل السجل"), description: l("LifecycleGraphView (a post's lifecycle, a branching one, and LifecycleGraphDialog through ./sayr) and FrappeForm sectionEdit with editScope \"section\" and \"record\" — SIMULATED form data.", "‏LifecycleGraphView (دورة حياة منشور، وأخرى متفرّعة، و LifecycleGraphDialog عبر ‎./sayr‎) و FrappeForm sectionEdit مع editScope «section» و«record» — بيانات نموذج محاكاة."), Component: from(c010, "Consolidation010Page"), },
    { id: "frappe-gallery", title: l("Frappe component gallery", "معرض مكوّنات فرابيه"), description: l("Every 0.4 Frappe component with its status from the completion matrix and a link to where it runs.", "كل مكوّن فرابيه 0.4 مع حالته من مصفوفة الإكمال ورابط إلى حيث يعمل."), Component: from(frappe, "FrappeGalleryPage") },
    { id: "frappe-rtl", title: l("RTL and LTR", "اليمين واليسار"), description: l("The same list and form in Arabic (right-to-left) and English (left-to-right), side by side, with mixed-direction text.", "القائمة والنموذج نفسهما بالعربية (يمين إلى يسار) والإنجليزية (يسار إلى يمين) جنباً إلى جنب، مع نص مختلط الاتجاه."), Component: from(frappe, "FrappeRtlPage") },
    { id: "frappe-themes", title: l("Light and dark", "الفاتح والداكن"), description: l("List, form and timeline in two themed containers at once.", "القائمة والنموذج والخط الزمني في حاويتَين بسمتَين في آن واحد."), Component: from(frappe, "FrappeThemesPage") },
    { id: "responsive-headers", title: l("Phone headers", "رؤوس الهاتف"), description: l("One-line page headers on phones: Back · title · the primary action · ⋯ (the rest), from 360 px up.", "رؤوس الصفحات في سطر واحد على الهاتف: رجوع · العنوان · الإجراء الأساسي · ⋯."), Component: from(layout, "ResponsiveHeadersPage") },
    { id: "responsive-overlays", title: l("Phone overlays", "النوافذ على الهاتف"), description: l("Dialogs and alerts as bottom sheets below 768 px, full-screen dialogs, the opt-out, side sheets, menus, selects and date pickers on phones.", "الحوارات والتنبيهات كلوحات سفلية تحت 768 بكسل، وحوارات ملء الشاشة، والاستثناء، واللوحات الجانبية والقوائم ومنتقيات التاريخ."), Component: from(layout, "ResponsiveOverlaysPage") },
    { id: "responsive-list", title: l("Phone list: List → Record → Linked record → Back", "قائمة الهاتف: القائمة ← السجل ← السجل المرتبط ← رجوع"), description: l("A filtered list as stacked cards with the Filters sheet; open a record, then a linked record; Back returns one step at a time with the filters kept in the URL.", "قائمة مرشّحة كبطاقات مع لوحة المرشحات؛ افتح سجلاً ثم سجلاً مرتبطاً؛ الرجوع يعود خطوة واحدة مع بقاء المرشحات في الرابط."), Component: from(() => import("./pages/responsive-list"), "ResponsiveListPage"), navHidden: true },
    { id: "responsive-dashboard", title: l("Phone dashboard", "لوحة المؤشرات على الهاتف"), description: l("Stat cards and charts at phone widths.", "بطاقات الإحصاء والرسوم البيانية بعرض الهاتف."), Component: from(layout, "ResponsiveDashboardPage") },
  ] },
];

// Responsive pages created as `pages/responsive-*.tsx` (RESPLIST / RESPLAYOUT own those files): `responsive-layout.tsx`'s
// three sections and `responsive-list.tsx` are listed above with fixed ids (e2e/responsive-matrix.mjs finds them); any
// other `responsive-*.tsx` is picked up by file name into Advanced · Platform — its `default` export (else its first
// exported component) is the section body, the title comes from the file name (e2e/showcase-smoke.mjs reads the names).
{
  const group = GROUPS.find((g) => g.id === "responsive")!;
  const mods = import.meta.glob<Record<string, unknown>>(["./pages/responsive-*.tsx", "!./pages/responsive-layout.tsx", "!./pages/responsive-list.tsx"]);
  for (const [file, load] of Object.entries(mods).sort(([a], [b]) => a.localeCompare(b))) {
    const id = file.replace(/^.*\/(responsive-[a-z0-9-]+)\.tsx$/, "$1");
    const words = id.replace(/^responsive-/, "").replace(/-/g, " ");
    group.pages.push({
      id, title: l(`Responsive: ${words}`, `التجاوب: ${words}`), description: l("A responsive-layout page (phones, tablets, desktop).", "صفحة تخطيط متجاوب (هاتف، جهاز لوحي، سطح مكتب)."),
      Component: lazy(() => load().then((m) => ({ default: (m.default ?? Object.values(m).find((v) => typeof v === "function")) as ComponentType }))),
    });
  }
}

/** Every page with its group, in navigation order (tests assert PAGES === GROUPS.flatMap(pages)). */
export const PAGES = GROUPS.flatMap((g) => g.pages.map((p) => ({ ...p, group: g })));
