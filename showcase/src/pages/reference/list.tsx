/**
 * Build an Application → List View (`#ref-list`): THE recommended list. `FrappeViews` (its List view is `FrappeListView`)
 * over the SIMULATED reference site's Service Requests: metadata columns, standard + advanced filters, saved filters, sort,
 * group-by sidebar with counts, status indicators, assignees / tags / like / comment counts, selection + bulk actions,
 * + Add with Quick Entry, the view switcher (List, Report, Kanban, Calendar, Image), counts + paging, the ⋯ menu (Report
 * export included) and realtime refresh. A row opens the record in a sheet (FrappeForm).
 *
 * Every control drives a real input (canonical kit, showcase/src/demos/canonical/README.md):
 *  - the simulated profile → the site's session + DocPerms (PROFILES[id].permissions, PLAYGROUND_SR, PLAYGROUND_USERS),
 *    as #ref-permissions does; the demo sits in `PermissionScope`;
 *  - the data state → the transport (latency / emptied table / failing list reads, 500 or 403);
 *  - the feature toggles → one FrappeViews / FrappeListView prop each (`list/toggles.tsx`), printed in the Recipe.
 *
 * DOM contract kept: `#ref-list-complete`, `[data-testid=ref-list]`, `phone-note`, `address-bar` / `address`, the
 * "Simulate a server event" button, `request-log`, `simulated-backend`.
 */
import * as React from "react";
import { RadioTower } from "lucide-react";
import { Button, NavigationProvider, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, type ListViewType } from "@ui";
import { FrappeForm, FrappeViews, tracebackRoleCheck, type FrappeDoc } from "@ui/frappe";
import { SR, createReferenceSite } from "../../../../playground/src/demo/reference-site";
import { PLAYGROUND_SR, PLAYGROUND_USERS } from "../../../../playground/src/demo/permission-profiles";
import { Example, Props, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Readout } from "../frappe/shared";
import { AddressBar, Covers, RefProvider, RequestLog, SimulatedBackend, createMemoryNavigation, useLog } from "./shared";
import {
  AdvancedExamples, CanonicalControls, CodeBlock, PermissionScope, Recipe, siteForDataState, useCanonicalProfile, type AdvancedExample, type DataState,
} from "../../demos/canonical";
import { PAGES } from "../../routes";
import { ListTogglesPanel, VIEWS_OF, listCode, useToggles } from "./list/toggles";
import { LIST_PRESENT } from "./list/present";

const IMPORT = `import { FrappeProvider, FrappeViews, createFrappeClient } from "@solvfast/ui/frappe";   // package entry "@solvfast/ui/frappe"
import { NavigationProvider, ThemeProvider, createBrowserNavigationAdapter } from "@solvfast/ui";
import "@solvfast/ui/full.css";`;

const PROVIDER = `<ThemeProvider>                                                     // theme, language, RTL
  <NavigationProvider adapter={createBrowserNavigationAdapter()}>   // or createRouterNavigationAdapter({ navigate }) — once, at the app root
    <FrappeProvider client={createFrappeClient({ baseUrl })} session={{ user, fullName, roles }} realtime={socketPort}>
      {app}                                                         // roles decide every right; unknown roles → actions hidden
    </FrappeProvider>
  </NavigationProvider>
</ThemeProvider>`;

const MINIMAL = `<FrappeViews doctype="Service Request" urlState />
// = the List view (FrappeListView) with columns, filters, standard filters, saved filters, sort, paging, count,
//   like, Export / Import in ⋯ (by right), phone cards + Filters sheet, and the views the DocType's meta allows.`;

const LISTVIEW_ALONE = `import { FrappeListView } from "@solvfast/ui/frappe";

// Only the list (no view switcher): the same props as FrappeViews' list={…}
<FrappeListView doctype="Service Request" urlState sidebar rowMeta
  create={{ quickEntry: true }} serverStorage={{ user: session.user }}
  onRowClick={(row) => navigate(\`/service-request/\${row.name}\`)} />`;

const CORE_LISTVIEW = `import { ListView, type ColumnDef } from "@solvfast/ui";

// Data that is not a Frappe DocType (an API, a local array): the Core engine, client or server mode
const columns: ColumnDef<Invoice>[] = [
  { key: "number", label: "Number" }, { key: "customer", label: "Customer" },
  { key: "amount", label: "Amount", type: "number", currency: () => "SAR", total: true },
];
<ListView rows={invoices} columns={columns} rowKey={(r) => r.number} viewKey="invoices"
  selectable bulkActions={[…]} totals layout="auto" />
// server mode: mode="server" total={count} onStateChange={(q) => fetchPage(q)}`;

const HOOK = `import { useFrappeList } from "@solvfast/ui/frappe";

// A custom screen over a DocType: the hook reads rows, count and meta; you draw what you need
function MyBoard() {
  const f = useFrappeList({ doctype: "Service Request", pageSize: 50, rowMeta: true });
  return <MyOwnLayout rows={f.listProps.rows} total={f.listProps.total} loading={f.listProps.loading} />;
}`;

const ADVANCED: AdvancedExample[] = [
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

/** Automatic / opt-in / backend, permissions, routing, responsive — one row each (bilingual headers). */
const WHAT_YOU_GET: [kind: L, what: L][] = [
  [l("Automatic", "تلقائي"), l("Columns, standard filters and Quick Entry eligibility from the DocType meta; search, filters, saved filters, sort, count, paging, like, Import / Export in ⋯ (by right), status indicators, keyboard rows, phone cards + one Filters sheet (layout auto), Arabic / RTL and dark from ThemeProvider.", "الأعمدة والمرشحات القياسية وأهلية الإدخال السريع من البيانات الوصفية؛ البحث والمرشحات والمرشحات المحفوظة والترتيب والعدّ والصفحات والإعجاب والاستيراد والتصدير (بحسب الحق) والمؤشرات ولوحة المفاتيح وبطاقات الهاتف والعربية والوضع الداكن.")],
  [l("Opt-in (props)", "اختياري (خصائص)"), l("sidebar, rowMeta, bulk / selectionMode / selectAllMatching, create, serverStorage, realtime, urlState, views, menu.reportExport, menuTargets, layout table / cards; totals on the Core ListView.", "الشريط الجانبي وبيانات الصف والإجراءات الجماعية والإنشاء والتخزين على الخادم والتحديث الفوري وحالة الرابط والعروض وتصدير التقرير ووجهات القائمة والتخطيط؛ والمجاميع في ListView الأساسية.")],
  [l("Needs the backend", "يحتاج الخادم"), l("reportview.get / get_count (rows, count); get_group_by_count (sidebar); List Filter + __UserSettings (serverStorage); export_query (Report export); Data Import (Import); a socket list_update (realtime); Kanban Board and calendar fields in the meta (those views).", "reportview.get و get_count؛ get_group_by_count للشريط؛ List Filter و __UserSettings للتخزين؛ export_query لتصدير التقرير؛ Data Import؛ list_update عبر المقبس؛ حقول كانبان والتقويم.")],
  [l("Permissions", "الصلاحيات"), l("From the FrappeProvider session roles and the DocType's DocPerms. Unknown rights fail closed (no + Add, Export or mutating action); the server stays the authority and its refusals are shown.", "من أدوار جلسة FrappeProvider وصلاحيات النوع. الحقوق المجهولة تُخفي الإضافة والتصدير والتعديل؛ والخادم هو المرجع ويُعرض رفضه.")],
  [l("Routing", "التوجيه"), l("urlState writes through the app's NavigationAdapter (browser or router) under NavigationProvider; onRowClick, onNavigate and menuTargets hand routes to the host.", "حالة الرابط عبر محوّل التنقّل تحت NavigationProvider؛ ويتلقّى المضيف المسارات عبر onRowClick و onNavigate و menuTargets.")],
  [l("Responsive", "التجاوب"), l("layout=\"auto\" (default): the table from 768 px, stacked cards and one Filters bottom sheet below; \"table\" or \"cards\" forces one presentation.", "التخطيط التلقائي: جدول من 768 بكسل، وبطاقات ولوحة مرشحات سفلية تحتها؛ أو فرض أحدهما.")],
];

function WhatYouGet() {
  const tr = useTr();
  return (
    <div className="overflow-x-auto rounded-2xl border border-border" data-testid="ref-list-what-you-get">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th className="px-4 py-2 text-start font-medium">{tr(l("Kind", "النوع"))}</th><th className="px-4 py-2 text-start font-medium">{tr(l("What", "ماذا"))}</th></tr>
        </thead>
        <tbody>
          {WHAT_YOU_GET.map(([k, w]) => (
            <tr key={k.en} className="border-t border-border align-top">
              <th scope="row" className="whitespace-nowrap px-4 py-2 text-start font-medium text-foreground">{tr(k)}</th>
              <td className="px-4 py-2 text-muted-foreground">{tr(w)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RefListPage() {
  const tr = useTr();
  const [profile, setProfile, p] = useCanonicalProfile();
  const [state, setState] = React.useState<DataState>("normal");
  const [t, setT] = useToggles();
  const errorStatus = Number(t.errorStatus) as 403 | 500;
  const site = React.useMemo(
    () => siteForDataState((o) => createReferenceSite({ permissions: p.permissions, srMeta: PLAYGROUND_SR, extraUsers: PLAYGROUND_USERS, ...o }), state, { doctypes: [SR], errorStatus }),
    // the error status matters only in the Error state
    [profile, state, state === "error" ? errorStatus : 0], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const nav = React.useMemo(() => createMemoryNavigation(), [site]); // eslint-disable-line react-hooks/exhaustive-deps
  const respPage = PAGES.find((pg) => pg.id.startsWith("responsive-list"));
  const [open, setOpen] = React.useState<string | null>(null);
  const { log, push } = useLog();
  const extra = { developerMode: p.developerMode, canSeeTraceback: tracebackRoleCheck() };
  // props read at mount (layout, page size, storage, views, selection mode, create, sidebar) remount the list
  const listKey = [t.views, t.selectionMode, t.pageSize, t.layout, t.serverStorage, t.quickEntry, t.sidebar, t.like, t.reportExport].join("|");
  const serverEvent = () => {
    const name = site.addRequest();
    site.realtime.emit("list_update", { doctype: SR, name });
    push(t.realtime === "on"
      ? `realtime list_update → ${name} inserted by another user; the list reloads after 400 ms (not while rows are selected)`
      : `realtime list_update → ${name} inserted; realtime is off (list.realtime = false), so the list does not reload`);
  };
  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <Section id="ref-list-complete" title={l("A complete List View", "عرض قائمة كامل")}
        description={l(
          "Twelve service requests with statuses, priorities, assignees, tags, likes and comments. Search, use the standard filters (Subject, Customer, Category, Priority, Status, Engineer) or Filter for any field, save a filter, sort, group by in the sidebar, select rows for the Actions menu, + Add for Quick Entry, switch views, page, and open a row. Switch the simulated profile: under Read-only, + Add, the editing actions, Export and Delete disappear; Administrator adds List Settings, Customize and the permission entries to ⋯.",
          "اثنا عشر طلب خدمة بحالات وأولويات ومُسنَدين ووسوم وإعجابات وتعليقات. ابحث واستخدم المرشحات القياسية أو «تصفية» لأي حقل، واحفظ مرشحاً، ورتّب، وجمّع في الشريط الجانبي، وحدّد صفوفاً لقائمة الإجراءات، و«+ إضافة» للإدخال السريع، وبدّل العروض، وتنقّل بين الصفحات، وافتح صفاً. بدّل الملف المحاكى: في «قراءة فقط» تختفي الإضافة والتعديل والتصدير والحذف؛ ويضيف «المدير» إعدادات القائمة والتخصيص والصلاحيات إلى ⋯.")}>
        <CanonicalControls pageId="ref-list" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState} />
        <ListTogglesPanel value={t} onChange={setT} />
        <p role="note" className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid="ref-list-honest">
          {tr(l(
            "Not yet unified (owner decision LV F1): the Report, Image, Kanban and Calendar views read rows through a second engine (useFrappeViewList), so the list-only features (sidebar, like, row meta, server-saved settings, the ⋯ menu, the slow-load notice, built-in + Add) apply to the List view only. Filters, search and sort do carry between views.",
            "لم يُوحَّد بعد (قرار المالك LV F1): عروض التقرير والصور وكانبان والتقويم تقرأ الصفوف عبر محرّك ثانٍ (useFrappeViewList)، فالميزات الخاصة بالقائمة (الشريط الجانبي والإعجاب وبيانات الصف والإعدادات المحفوظة على الخادم وقائمة ⋯ وتنبيه البطء و«+ إضافة») تنطبق على عرض القائمة فقط. أما المرشحات والبحث والترتيب فتنتقل بين العروض."))}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11 [@media(pointer:coarse)]:min-h-11" onClick={serverEvent}><RadioTower className="size-4" aria-hidden />{tr(l("Simulate a server event", "محاكاة حدث من الخادم"))}</Button>
        </div>
        <p className="text-xs text-muted-foreground" data-testid="phone-note">
          {tr(l("On a phone (below 768 px) the same list shows stacked cards and one Filters button that opens a bottom sheet (filters, saved filters, sort, group-by, columns, the ⋯ entries). See it at ", "على الهاتف (أقل من 768 بكسل) تعرض القائمة نفسها بطاقات مكدّسة وزر «المرشحات» واحداً يفتح لوحة سفلية. شاهدها على "))}
          <a className="font-medium text-primary hover:underline" href="#vp390-ref-list">390 px</a>
          {respPage ? <> · <a className="font-medium text-primary hover:underline" href={`#${respPage.id}`}>{tr(respPage.title)}</a></> : null}.
          {" "}{tr(l("The address bar above the list is the list's URL state (urlState): filters, search, sort, page, size and view; refinements replace, a new view pushes, Back restores.", "شريط العنوان فوق القائمة هو حالة القائمة في الرابط (urlState): المرشحات والبحث والترتيب والصفحة والحجم والعرض؛ التحسينات تستبدل، والعرض الجديد يضيف، والرجوع يستعيد."))}
        </p>
        <Covers items={[
          ["C-03 (rc.4)", l("URL state: filter / search / sort → the address updates (replace); switch view → a new entry; Back restores", "حالة الرابط: المرشح والبحث والترتيب ← يتحدّث العنوان؛ تبديل العرض ← إدخال جديد؛ الرجوع يستعيد")],
          ["mobile", l("Phone viewport (or Layout: Cards): stacked cards, Filters bottom sheet, no sideways scroll", "عرض الهاتف (أو التخطيط: بطاقات): بطاقات مكدّسة ولوحة مرشحات سفلية")],
          ["C-01", l("Columns from in_list_view; Administrator profile: ⋯ → List Settings", "الأعمدة من in_list_view؛ ملف المدير: ⋯ ← إعدادات القائمة")],
          ["C-02", l("Standard filter bar from in_standard_filter", "شريط المرشحات القياسية")],
          ["C-03", l("Filter builder, sort, Saved filters (save, apply, delete; on the server or in this browser)", "منشئ المرشحات والترتيب والمرشحات المحفوظة")],
          ["C-04", l("Sidebar: Assigned To, Created By, Tags, Status / Priority / Category counts; Toggle Sidebar; the toggle turns list.sidebar off", "الشريط الجانبي: مُسنَد إلى، أنشأه، الوسوم، الأعداد")],
          ["C-05", l("Status indicator per row (Draft / Submitted / Cancelled / Status)", "مؤشر الحالة لكل صف")],
          ["C-06", l("Select rows → Actions (header) or the bar: Edit, Export, Assign To, Clear Assignment, Apply Assignment Rule, Add Tags, Print, Submit, Cancel, Delete — by profile", "تحديد الصفوف ← الإجراءات (الرأس) أو الشريط، بحسب الملف")],
          ["C-07", l("+ Add Service Request → Quick Entry (mandatory fields), full form link; Quick Entry off → the host's full-form route", "+ إضافة ← إدخال سريع؛ عند الإيقاف ← مسار النموذج الكامل")],
          ["C-08", l("View switcher: List, Report, Kanban (by Status), Calendar (Requested on → Due by), Image (Site photo); the Views toggle is the views allowlist", "مبدّل العروض؛ مفتاح العروض هو قائمة العروض المسموحة")],
          ["C-09", l("Count, 20 / 100 / 500 paging (Page size 5 shows the pager), comment + like counts", "العدد والصفحات (حجم 5 يُظهر المرقّم) وأعداد التعليقات والإعجابات")],
          ["C-10", l("Simulate a server event → list_update → the list reloads (Realtime off: it does not; a selection pauses it)", "محاكاة حدث ← إعادة تحميل القائمة (عند الإيقاف لا تُعاد)")],
          ["C-11", l("⋯ menu: Import, Export, Export as report (list.menu.reportExport), and for Administrator User / Role Permissions, Customize, List Settings; Toggle Sidebar", "قائمة ⋯: استيراد، تصدير، تصدير كتقرير، وللمدير الصلاحيات والتخصيص وإعدادات القائمة")],
          ["states", l("Data: Loading (skeleton), Empty (Create your first …), Error 500 / 403 (the error state with Retry)", "البيانات: تحميل وفارغ وخطأ 500 / 403")],
        ]} />
        <PermissionScope profile={profile} present={LIST_PRESENT[profile]}>
          <Example title={l("FrappeViews → FrappeListView — Service Request", "FrappeViews ← FrappeListView — طلب الخدمة")} code={listCode(t)} className="p-2 sm:p-4">
            <RefProvider site={site} key={`${profile}|${state}|${errorStatus}`} extra={extra}>
              <div data-testid="ref-list" data-list-state={state} data-list-profile={profile}>
                <NavigationProvider adapter={nav}>
                  <AddressBar nav={nav} />
                  <div className="mt-3" />
                  <FrappeViews key={listKey} doctype={SR} urlState onViewChange={(v: ListViewType) => push(`view → ${v}`)} showUnavailable
                    views={VIEWS_OF[t.views]}
                    calendarView={{ initialMonth: "2026-11-01", today: "2026-11-24" }}
                    bulk={{ onDone: (kind, outcome, names) => push(`bulk ${kind}: ${names.length} row(s)${outcome.failed.length ? `, failed ${outcome.failed.join(", ")}` : ""}`), onError: (e, kind) => push(`bulk ${kind} refused: ${e instanceof Error ? e.message : String(e)}`) }}
                    list={{
                      sidebar: t.sidebar === "on", groupByFields: ["status", "priority", "category", "_assign", "owner"], rowMeta: true, columnLimit: false,
                      like: t.like === "on",
                      selectionMode: t.selectionMode, selectAllMatching: true,
                      serverStorage: t.serverStorage === "server" ? { user: p.user } : false,
                      create: t.quickEntry === "on" ? { quickEntry: true } : { quickEntry: false, onOpenFullForm: () => push("create.onOpenFullForm → the host opens its full form for a new Service Request") },
                      realtime: t.realtime === "on" ? site.realtime : false, realtimeDebounceMs: 400,
                      pageSize: Number(t.pageSize), layout: t.layout,
                      menu: { reportExport: t.reportExport === "on" },
                      onRowClick: (row) => { setOpen(String((row as FrappeDoc).name)); push(`onRowClick → ${String((row as FrappeDoc).name)}`); },
                      onNavigate: (url, entry) => push(`onNavigate (${entry}) → ${url}`),
                    }} />
                </NavigationProvider>
              </div>
              <Sheet open={!!open} onOpenChange={(o) => { if (!o) setOpen(null); }}>
                <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-3xl">
                  <SheetHeader className="text-start">
                    <SheetTitle>{open}</SheetTitle>
                    <SheetDescription>{tr(l("The row opened as a form (the host decides: a route, a sheet or a page).", "الصف مفتوحاً كنموذج (يقرّر المضيف: مسار أو لوحة أو صفحة)."))}</SheetDescription>
                  </SheetHeader>
                  {open && <div className="mt-4"><FrappeForm doctype={SR} name={open} guardUnload={false} onSaved={(d, a) => push(`record ${a} → ${d.name}`)} /></div>}
                </SheetContent>
              </Sheet>
            </RefProvider>
          </Example>
        </PermissionScope>
        <div className="grid gap-3 lg:grid-cols-2">
          <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
          <RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />
        </div>
      </Section>
      <Section title={l("Props you will use", "الخصائص التي ستستخدمها")}>
        <Props rows={[
          ["views · showUnavailable · urlState", "ListViewType[] · boolean · boolean", l("The views this app offers (allowlist), the unavailable ones listed with their reason, and filters / search / sort / page / size / view kept in the URL.", "العروض المتاحة، وإظهار غير المتاحة مع السبب، وحفظ الحالة في الرابط.")],
          ["sidebar · groupByFields", "boolean | {…} · string[]", l("The group-by sidebar with counts (Assigned To, Created By, Tags + fields).", "الشريط الجانبي للتجميع مع الأعداد.")],
          ["rowMeta · like", "boolean", l("Indicator, assignees, tags, comment and like counts per row; like = the heart and Liked by me.", "المؤشر والمُسنَدون والوسوم وأعداد التعليقات والإعجابات.")],
          ["bulk · selectionMode · selectAllMatching", "FrappeBulkOptions · \"header\" | \"bar\" · boolean", l("Desk's Actions on the selection, gated by permissions, docstatus and workflow; in the header (Desk) or a bar.", "إجراءات ديسك على التحديد بحسب الصلاحيات.")],
          ["create", "false | { quickEntry, render, onCreate, onOpenFullForm }", l("+ Add with Quick Entry (per DocType meta) or your own dialog / route.", "+ إضافة مع الإدخال السريع أو حوار خاص.")],
          ["pageSize · pageSizes · layout", "number · number[] · \"auto\" | \"table\" | \"cards\"", l("The first page size (Desk's 20 / 100 / 500 / 2500 picker), and the table, cards, or cards on phones only.", "حجم الصفحة الأول، والجدول أو البطاقات.")],
          ["serverStorage", "boolean | { user, savedFilters, userSettings, global }", l("Saved filters as List Filter rows (global ones deletable only by admins) and user settings on the server; false = this browser.", "المرشحات المحفوظة وإعدادات المستخدم على الخادم.")],
          ["realtime · realtimeDebounceMs", "RealtimePort | false · number", l("Reload on list_update (or the provider's port); paused while rows are selected.", "إعادة التحميل عند list_update.")],
          ["menu · menuTargets · onNavigate", "{ import, export, reportExport, … } · … · (url, entry) => void", l("The ⋯ menu entries (reportExport is off by default) and where they lead; Desk-only targets hidden for business users.", "عناصر قائمة ⋯ ووجهاتها.")],
        ]} />
      </Section>
      <Recipe id="ref-list-recipe" importLine={IMPORT} provider={PROVIDER} minimal={MINIMAL} complete={listCode(t)}
        description={l("FrappeViews is the entry for a DocType list. The complete example is the page above with the current toggles.", "FrappeViews هو المدخل لقائمة نوع مستند. المثال الكامل هو الصفحة أعلاه بالمفاتيح الحالية.")} />
      <Section id="ref-list-what-you-get" title={l("What is automatic, opt-in, or needs the backend", "ما هو تلقائي أو اختياري أو يحتاج الخادم")}>
        <WhatYouGet />
      </Section>
      <Section id="ref-list-entry-points" title={l("When to use a lower-level component", "متى تستخدم مكوّناً أدنى")}
        description={l("FrappeViews covers a DocType list with views. Use these only when that does not fit.", "يغطي FrappeViews قائمة نوع مستند مع العروض. استخدم هذه فقط عندما لا يناسب.")}>
        <div className="grid gap-3 lg:grid-cols-2">
          <CodeBlock label={l("FrappeListView alone: a DocType list without the view switcher", "FrappeListView وحده: قائمة بلا مبدّل العروض")} code={LISTVIEW_ALONE} />
          <CodeBlock label={l("Core ListView: data that is not a DocType", "ListView الأساسية: بيانات ليست نوع مستند")} code={CORE_LISTVIEW} />
          <CodeBlock label={l("useFrappeList: a custom screen over a DocType", "useFrappeList: شاشة مخصّصة فوق نوع مستند")} code={HOOK} />
        </div>
      </Section>
      <AdvancedExamples id="ref-list-advanced" items={ADVANCED} />
    </div>
  );
}
