/**
 * "Scenarios that need their own setup" for the canonical List View (AdvancedExamples on #ref-list). Its own module so
 * tests can import it (a page module may export components only: routes.ts `from()`).
 */
import { l } from "../../../i18n";
import type { AdvancedExample } from "../../../demos/canonical";

export const ADVANCED: AdvancedExample[] = [
  { id: "frappe-list-view", title: l("FrappeListView scenarios", "سيناريوهات FrappeListView"), what: l("ToDo list with the scenario picker (45 rows / loading / empty / 403) and the admin vs Sales-only session; the 1,000+ count cap and exact count.", "قائمة المهام مع منتقي السيناريو (45 صفاً / تحميل / فارغ / 403) وجلسة المدير مقابل المبيعات فقط؛ حدّ 1,000+ والعدّ الدقيق.") },
  { id: "frappe-import-export", title: l("Import and export", "الاستيراد والتصدير"), what: l("The real FrappeDataImport flow (preview, warnings, column mapping) and the server's export refusal.", "مسار FrappeDataImport الحقيقي (المعاينة والتحذيرات وربط الأعمدة) ورفض الخادم للتصدير.") },
  { id: "frappe-workflow", title: l("Bulk workflow approval", "الموافقة الجماعية لسير العمل"), what: l("Approval Memo: the selection's workflow actions asked from the server.", "مذكرة الموافقة: إجراءات سير العمل للتحديد من الخادم.") },
  { id: "p36b-bulk", title: l("Bulk Submit and Cancel", "الاعتماد والإلغاء الجماعي"), what: l("Demo Invoice in List and Report: Submit / Cancel with per-record refusals.", "فاتورة تجريبية في القائمة والتقرير: اعتماد وإلغاء مع رفض لكل سجل.") },
  { id: "p36c-views", title: l("Image view bulk", "إجراءات جماعية في عرض الصور"), what: l("Selection and bulk actions in the Image view.", "التحديد والإجراءات الجماعية في عرض الصور.") },
  { id: "ref-permissions", title: l("Permissions Playground", "ملعب الصلاحيات"), what: l("Mixed records (SR-0005 refused on Delete), bulk.exportNeedsRight and the same profiles across form, record and app frame.", "سجلات مختلطة (رفض حذف SR-0005) و bulk.exportNeedsRight والملفات نفسها عبر النموذج والسجل وإطار التطبيق.") },
  { id: "frappe-permissions", title: l("Server permission scenarios", "سيناريوهات صلاحيات الخادم"), what: l("Seven per-document server scenarios (if_owner, user permissions, shares, baseFilters) on Travel Request.", "سبعة سيناريوهات خادم لكل مستند على طلب السفر.") },
  { id: "responsive-list", title: l("Responsive list app", "تطبيق قائمة متجاوب"), what: l("Back through a record and a linked record, explicit table / cards, phone Kanban with a locked card, saved filters falling back to this browser.", "الرجوع عبر سجل وسجل مرتبط، وجدول / بطاقات صريحة، وكانبان الهاتف مع بطاقة مقفلة، والرجوع إلى تخزين المتصفح.") },
  { id: "p35-list", title: l("Memo list (P35 features)", "قائمة المذكرات"), what: l("Is Global saved filters (admin vs reader), a custom create dialog (create.render) and the Core cards / auto / table demo.", "المرشحات العامة (مدير مقابل قارئ) وحوار إنشاء مخصّص وعرض البطاقات.") },
  { id: "export-import", title: l("Core export and import dialogs", "حوارات التصدير والاستيراد الأساسية"), what: l("ExportDialog and DataImportDialog over plain adapters (unavailable / in-memory), no Frappe.", "ExportDialog و DataImportDialog فوق محوّلات بسيطة، بلا فرابيه.") },
  { id: "frappe-views", title: l("Views (Core and Frappe)", "العروض (الأساسية وفرابيه)"), what: l("Core ViewSwitcher, KanbanBoard, CalendarMonth and ImageView on plain data; standalone FrappeImageView; Report child-table columns.", "مبدّل العروض وكانبان والتقويم والصور على بيانات عادية؛ FrappeImageView مستقل؛ أعمدة الجداول الفرعية في التقرير.") },
  { id: "list-view", title: l("Core ListView", "ListView الأساسية"), what: l("The Core engine in client mode with plain data, column definitions and preferences.", "المحرّك الأساسي في وضع العميل ببيانات عادية.") },
  { id: "list-features", title: l("Core ListView features", "ميزات ListView الأساسية"), what: l("Customizable quick filters, rowClassName, row actions, the totals row and the sort menu without Frappe.", "مرشحات سريعة قابلة للتخصيص وأنماط الصفوف وإجراءات الصف وصف المجاميع.") },
  { id: "list-states", title: l("Core list states", "حالات القائمة الأساسية"), what: l("Empty and loading states of the Core ListView without a server.", "حالات الفراغ والتحميل في ListView بلا خادم.") },
  { id: "filters", title: l("FilterBuilder", "منشئ المرشحات"), what: l("The FilterBuilder alone and its query → Frappe filters output.", "منشئ المرشحات وحده ومخرجاته كمرشحات فرابيه.") },
  { id: "frappe-list", title: l("FrappeListView basics", "أساسيات FrappeListView"), what: l("ToDo list, the grouped-chunk variant with Load more and the 403 error.", "قائمة المهام والتجميع مع «تحميل المزيد» وخطأ 403.") },
  { id: "frappe-assign-user-group", title: l("Assign to a user group", "الإسناد إلى مجموعة مستخدمين"), what: l("AssignDialog with user groups (bulk Assign To's userGroups).", "حوار الإسناد مع مجموعات المستخدمين.") },
  { id: "frappe-rtl", title: l("Side-by-side Arabic and English", "العربية والإنجليزية جنباً إلى جنب"), what: l("Two FrappeListView panes, LTR and RTL, at once (this page switches the whole page).", "لوحتان من FrappeListView باتجاهين معاً.") },
  { id: "frappe-themes", title: l("Side-by-side themes", "السمات جنباً إلى جنب"), what: l("Two FrappeListView panes in light and dark at once.", "لوحتان بالسمة الفاتحة والداكنة معاً.") },
  { id: "p36b-search", title: l("Global search", "البحث الشامل"), what: l("The awesome bar over the simulated site: DocType, record and recent-route results (uses the shared route history).", "شريط البحث الشامل فوق الموقع المحاكى: أنواع المستندات والسجلات والمسارات الأخيرة.") },
  { id: "table", title: l("Table primitive", "الجدول الأساسي"), what: l("The plain Table, outside the list engine.", "الجدول البسيط خارج محرّك القائمة.") },
  { id: "pagination", title: l("Pagination primitive", "ترقيم الصفحات"), what: l("The link pager, outside the list engine.", "مرقّم الروابط خارج محرّك القائمة.") },
];
