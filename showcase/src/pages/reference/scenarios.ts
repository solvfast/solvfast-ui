/**
 * record.5 (§5): the scenarios of the canonical List View (`#ref-list`) and Form View (`#ref-form`) that need their own
 * DocType, data or server setup. Until record.4 each was a separate (link-only) Showcase entry; now each is a scenario of
 * its canonical page (demos/canonical/Scenarios.tsx), mounted on demand, under its former id. The page modules are
 * unchanged (tests import them by path). doc/compat.json maps every former address here.
 */
import { lazy, type ComponentType } from "react";
import { l } from "../../i18n";
import type { Scenario } from "../../demos/canonical";

const from = <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M) =>
  lazy(() => load().then((m) => ({ default: m[name] as ComponentType })));

export const LIST_SCENARIOS: Scenario[] = [
  { id: "frappe-list-view", component: "FrappeListView", title: l("ToDo: scenario server and sessions", "المهام: خادم السيناريوهات والجلسات"),
    what: l("ToDo list with the scenario picker (45 rows / loading / empty / 403), the admin vs Sales-only session, the 1,000+ count cap and exact count, bar mode.", "قائمة المهام مع منتقي السيناريو (45 صفاً / تحميل / فارغ / 403) وجلسة المدير مقابل المبيعات فقط وحدّ 1,000+ ووضع الشريط."),
    Component: from(() => import("../frappe"), "FrappeListViewPage") },
  { id: "frappe-list", component: "FrappeListView", title: l("ToDo: grouped chunks and Load more", "المهام: التجميع و«تحميل المزيد»"),
    what: l("The basic ToDo list, the grouped-chunk variant with Load more and the 403 error on a simulated site.", "قائمة المهام الأساسية، والتجميع مع «تحميل المزيد» وخطأ 403 على موقع محاكى."),
    Component: from(() => import("../data"), "FrappePage") },
  { id: "p35-list", component: "FrappeListView", title: l("Approval Memo: Desk list features", "مذكرة الموافقة: ميزات قائمة ديسك"),
    what: l("Workflow state in the indicator, Assigned To / Tags grouping, Is Global saved filters (admin vs reader), page lengths, Select all matching, List Settings, a custom create dialog (create.render), the Core card layout.", "حالة سير العمل في المؤشر، والتجميع بالمُسند والوسوم، والمرشحات العامة، وأحجام الصفحة، وتحديد كل المطابق، وإعدادات القائمة، وحوار إنشاء مخصّص، وتخطيط البطاقات."),
    Component: from(() => import("../p35-list"), "P35ListPage") },
  { id: "p36b-bulk", component: "FrappeViews (List + Report)", title: l("Demo Invoice: bulk Submit / Cancel", "فاتورة تجريبية: الاعتماد والإلغاء الجماعي"),
    what: l("Submit and Cancel on the checked rows of the List and Report views, gated by rights and the Frappe Workflow; mixed docstatus selections, per-document refusals, queued jobs.", "الاعتماد والإلغاء على الصفوف المحدّدة في القائمة والتقرير بحسب الحقوق وسير العمل؛ تحديدات مختلطة ورفض لكل مستند ومهام في الانتظار."),
    Component: from(() => import("../p36b-bulk"), "P36bBulkPage") },
  { id: "p36c-views", component: "FrappeViews (Image)", title: l("Image view: selection and bulk actions", "عرض الصور: التحديد والإجراءات الجماعية"),
    what: l("A checkbox per card; Add ↔ Actions; the same actions, rights, lifecycle rules and outcomes as the List view.", "مربع اختيار لكل بطاقة؛ الإضافة ↔ الإجراءات؛ والإجراءات والحقوق وقواعد دورة الحياة نفسها."),
    Component: from(() => import("../p36c-views"), "P36cViewsPage") },
  { id: "frappe-views", component: "FrappeViews + Core views", title: l("Views on the views demo site (and Core views)", "العروض على موقع العروض (والعروض الأساسية)"),
    what: l("Report, Image, Kanban and Calendar on their own demo data, Report child-table columns, standalone FrappeImageView, plus the Core ViewSwitcher, KanbanBoard, CalendarMonth and ImageView on plain data.", "التقرير والصور وكانبان والتقويم على بياناتها، وأعمدة الجداول الفرعية، و FrappeImageView مستقلاً، والعروض الأساسية على بيانات عادية."),
    Component: from(() => import("../views"), "ViewsPage") },
  { id: "frappe-import-export", component: "FrappeDataImport / export", title: l("Import and export (server flow)", "الاستيراد والتصدير (مسار الخادم)"),
    what: l("The real FrappeDataImport flow (upload a CSV, preview, warnings, column mapping, start) and the server's export refusal without the export right.", "مسار FrappeDataImport الحقيقي (رفع CSV والمعاينة والتحذيرات وربط الأعمدة والبدء) ورفض الخادم للتصدير بلا حق."),
    Component: from(() => import("../frappe"), "FrappeImportExportPage") },
  { id: "responsive-list", component: "FrappeListView + NavigationProvider", title: l("Responsive list app: List → Record → Linked record → Back", "تطبيق قائمة متجاوب: القائمة ← السجل ← السجل المرتبط ← رجوع"),
    what: l("An in-page app with its own route: phone cards and the Filters sheet, a record then a linked record, Back one step at a time with the filters kept in the URL, the phone Kanban with a locked card.", "تطبيق داخل الصفحة بمساره: بطاقات الهاتف ولوحة المرشحات، سجل ثم سجل مرتبط، والرجوع خطوة خطوة مع بقاء المرشحات في الرابط، وكانبان الهاتف."),
    Component: from(() => import("../responsive-list"), "ResponsiveListPage") },
];

export const FORM_SCENARIOS: Scenario[] = [
  { id: "frappe-forms", component: "FrappeForm", title: l("Real metas: Contact, ToDo, Travel Request, Approval Memo", "بيانات وصفية حقيقية: جهة اتصال ومهمة وطلب سفر ومذكرة"),
    what: l("Contact with child tables and a Dynamic Link inside a table; New ToDo (Missing Fields, clean Save); Travel Request with depends_on and Table MultiSelect; a submitted memo; save error, loading, permission denied.", "جهة اتصال بجداول فرعية؛ مهمة جديدة؛ طلب سفر مع depends_on واختيار متعدد؛ مذكرة معتمدة؛ خطأ حفظ وتحميل ورفض إذن."),
    Component: from(() => import("../frappe"), "FrappeFormsPage") },
  { id: "frappe-form-p35", component: "FrappeForm", title: l("Form events, shortcuts, Quick Entry and slots", "أحداث النموذج والاختصارات والإدخال السريع والمنافذ"),
    what: l("Ctrl/⌘+S, undo / redo, frm.addCustomButton from events.refresh, validate abort, setDfProperty, the menu and extraTabs slots, the unsaved-changes guard, standalone FrappeQuickEntry.", "Ctrl/⌘+S والتراجع والإعادة والأزرار المخصّصة وإيقاف validate و setDfProperty ومنفذا القائمة والتبويبات وحماية التغييرات والإدخال السريع."),
    Component: from(() => import("../frappe-p35-form"), "FrappeFormP35Page") },
  { id: "p36b-attachimage", component: "FrappeForm (Attach Image)", title: l("Attach Image and the header image", "إرفاق صورة وصورة الرأس"),
    what: l("The uploader (My Device / Library / Link), save after upload, preview, Clear with remove_attach, Reload File, the form image's Change menu; the Frappe-free AttachInput with cropper and camera.", "أداة الرفع والحفظ بعد الرفع والمعاينة والمسح وإعادة الرفع وقائمة تغيير الصورة؛ و AttachInput مع القص والكاميرا."),
    Component: from(() => import("../p36b-attachimage"), "P36bAttachImagePage") },
  { id: "frappe-ftypes-p36e", component: "FrappeField", title: l("Signature, Icon, Barcode, Geolocation edge states", "حالات حدّية للتوقيع والأيقونة والباركود والموقع"),
    what: l("Write, read, empty, required — and unsafe / invalid stored values (sanitised SVG, plain-text barcode, invalid GeoJSON).", "كتابة وقراءة وفارغ وإلزامي — وقيم محفوظة غير آمنة أو غير صالحة."),
    Component: from(() => import("../p36e-ftypes"), "FtypesP36ePage") },
];
