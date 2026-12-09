/**
 * "Scenarios that need their own setup" for the canonical List View (AdvancedExamples on #ref-list). Its own module so
 * tests can import it (a page module may export components only: routes.ts `from()`).
 */
import { l } from "../../../i18n";
import type { AdvancedExample } from "../../../demos/canonical";

export const ADVANCED: AdvancedExample[] = [
  { id: "frappe-workflow", title: l("Bulk workflow approval", "الموافقة الجماعية لسير العمل"), what: l("Approval Memo: the selection's workflow actions asked from the server.", "مذكرة الموافقة: إجراءات سير العمل للتحديد من الخادم.") },
  { id: "ref-permissions", title: l("Permissions Playground", "ملعب الصلاحيات"), what: l("Mixed records (SR-0005 refused on Delete), bulk.exportNeedsRight and the same profiles across form, record and app frame.", "سجلات مختلطة (رفض حذف SR-0005) و bulk.exportNeedsRight والملفات نفسها عبر النموذج والسجل وإطار التطبيق.") },
  { id: "frappe-permissions", title: l("Server permission scenarios", "سيناريوهات صلاحيات الخادم"), what: l("Seven per-document server scenarios (if_owner, user permissions, shares, baseFilters) on Travel Request.", "سبعة سيناريوهات خادم لكل مستند على طلب السفر.") },
  { id: "export-import", title: l("Core export and import dialogs", "حوارات التصدير والاستيراد الأساسية"), what: l("ExportDialog and DataImportDialog over plain adapters (unavailable / in-memory), no Frappe.", "ExportDialog و DataImportDialog فوق محوّلات بسيطة، بلا فرابيه.") },
  { id: "list-view", title: l("Core ListView", "ListView الأساسية"), what: l("The Core engine in client mode with plain data, column definitions and preferences.", "المحرّك الأساسي في وضع العميل ببيانات عادية.") },
  { id: "filters", title: l("FilterBuilder", "منشئ المرشحات"), what: l("The FilterBuilder alone and its query → Frappe filters output.", "منشئ المرشحات وحده ومخرجاته كمرشحات فرابيه.") },
  { id: "frappe-rtl", title: l("Side-by-side Arabic and English", "العربية والإنجليزية جنباً إلى جنب"), what: l("Two FrappeListView panes, LTR and RTL, at once (this page switches the whole page).", "لوحتان من FrappeListView باتجاهين معاً.") },
  { id: "frappe-themes", title: l("Side-by-side themes", "السمات جنباً إلى جنب"), what: l("Two FrappeListView panes in light and dark at once.", "لوحتان بالسمة الفاتحة والداكنة معاً.") },
  { id: "p36b-search", title: l("Global search", "البحث الشامل"), what: l("The awesome bar over the simulated site: DocType, record and recent-route results (uses the shared route history).", "شريط البحث الشامل فوق الموقع المحاكى: أنواع المستندات والسجلات والمسارات الأخيرة.") },
  { id: "table", title: l("Table primitive", "الجدول الأساسي"), what: l("The plain Table, outside the list engine.", "الجدول البسيط خارج محرّك القائمة.") },
  { id: "pagination", title: l("Pagination primitive", "ترقيم الصفحات"), what: l("The link pager, outside the list engine.", "مرقّم الروابط خارج محرّك القائمة.") },
];
