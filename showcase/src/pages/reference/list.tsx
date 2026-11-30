/**
 * Build an app → List View: the complete Desk list of Service Requests (FrappeViews → FrappeListView) on the SIMULATED
 * reference site: metadata columns, standard + advanced filters, saved filters, sort, group-by sidebar with counts,
 * status indicators, assignees / tags / like / comment counts, selection + bulk actions, + Add with Quick Entry, the view
 * switcher (List, Report, Kanban, Calendar, Image), counts + paging, the ⋯ menu and realtime refresh. A row opens the
 * record in a sheet (FrappeForm).
 */
import * as React from "react";
import { RadioTower } from "lucide-react";
import { Button, NavigationProvider, Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, type ListViewType } from "@ui";
import { FrappeForm, FrappeViews, type FrappeDoc } from "@ui/frappe";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Props, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { AddressBar, Covers, RefProvider, RequestLog, SimulatedBackend, createMemoryNavigation, useLog, useRefSite } from "./shared";
import { PAGES } from "../../routes";

const CODE = `import { FrappeViews } from "@solvfast/ui/frappe";

<NavigationProvider adapter={createBrowserNavigationAdapter()}>      // or createRouterNavigationAdapter(...) — once, at the app root
<FrappeViews doctype="Service Request" urlState                    // filters, _q, _sort, _page, _size, _view in the URL
  // List · Report · Kanban · Calendar · Image (from the meta); phones: stacked cards + Filters bottom sheet
  list={{
    sidebar: true, groupByFields: ["status", "priority", "category", "_assign", "owner"],  // group-by sidebar with counts
    rowMeta: true,                                // indicator, assignees, tags, like + comment counts
    selectionMode: "header", selectAllMatching: true, bulk: { onDone },   // Edit, Export, Assign To, Assignment Rule, Add Tags, Print, Submit, Cancel, Delete
    create: { quickEntry: true },                 // "+ Add Service Request" (create right) → Quick Entry
    serverStorage: { user },                      // saved filters (List Filter) + user settings (__UserSettings)
    realtime, realtimeDebounceMs: 400,            // list_update → reload
    onRowClick: (row) => openRecord(row.name),
    onNavigate: (url) => router.push(url),        // Import / Customize / permissions targets
  }} />`;

export function RefListPage() {
  const tr = useTr();
  const [session, setSession] = React.useState<"admin" | "viewer">("admin");
  const site = useRefSite({ permissions: session === "viewer" ? { user: "lina@example.com", fullName: "Lina Q", roles: ["Support Viewer"], clientRoles: "known" } : undefined }, [session]);
  const nav = React.useMemo(() => createMemoryNavigation(), [session]); // eslint-disable-line react-hooks/exhaustive-deps
  const respPage = PAGES.find((p) => p.id.startsWith("responsive-list"));
  const [open, setOpen] = React.useState<string | null>(null);
  const { log, push } = useLog();
  const user = session === "viewer" ? "lina@example.com" : "Administrator";
  const serverEvent = () => {
    const name = site.addRequest();
    site.realtime.emit("list_update", { doctype: SR, name });
    push(`realtime list_update → ${name} inserted by another user; the list reloads after 400 ms`);
  };
  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <Section id="ref-list-complete" title={l("A complete List View", "عرض قائمة كامل")}
        description={l(
          "Twelve service requests with statuses, priorities, assignees, tags, likes and comments. Search, use the standard filters (Subject, Customer, Category, Priority, Status, Engineer) or Filter for any field, save a filter, sort, group by in the sidebar, select rows for the Actions menu, + Add for Quick Entry, switch views, page, and open a row. Switch to a read-only role: + Add, editing actions and Delete disappear.",
          "اثنا عشر طلب خدمة بحالات وأولويات ومُسنَدين ووسوم وإعجابات وتعليقات. ابحث واستخدم المرشحات القياسية أو «تصفية» لأي حقل، واحفظ مرشحاً، ورتّب، وجمّع في الشريط الجانبي، وحدّد صفوفاً لقائمة الإجراءات، و«+ إضافة» للإدخال السريع، وبدّل العروض، وتنقّل بين الصفحات، وافتح صفاً. بدّل إلى دور للقراءة فقط: تختفي الإضافة والتعديل والحذف.")}>
        <div className="flex flex-wrap items-center gap-3">
          <Picker legend={l("Session", "الجلسة")} value={session} onChange={setSession} options={[
            { value: "admin", label: l("System Manager", "مدير النظام") }, { value: "viewer", label: l("Support Viewer (read-only)", "مشاهد الدعم (قراءة فقط)") },
          ]} />
          <Button size="sm" variant="outline" className="gap-1.5" onClick={serverEvent}><RadioTower className="size-4" aria-hidden />{tr(l("Simulate a server event", "محاكاة حدث من الخادم"))}</Button>
        </div>
        <p className="text-xs text-muted-foreground" data-testid="phone-note">
          {tr(l("On a phone (below 768 px) the same list shows stacked cards and one Filters button that opens a bottom sheet (filters, saved filters, sort, group-by, columns). See it at ", "على الهاتف (أقل من 768 بكسل) تعرض القائمة نفسها بطاقات مكدّسة وزر «المرشحات» واحداً يفتح لوحة سفلية. شاهدها على "))}
          <a className="font-medium text-primary hover:underline" href="#/viewport/ref-list?w=390">390 px</a>
          {respPage ? <> · <a className="font-medium text-primary hover:underline" href={`#${respPage.id}`}>{tr(respPage.title)}</a></> : null}.
          {" "}{tr(l("The address bar above the list is the list's URL state (urlState): filters, search, sort, page, size and view; refinements replace, a new view pushes, Back restores.", "شريط العنوان فوق القائمة هو حالة القائمة في الرابط (urlState): المرشحات والبحث والترتيب والصفحة والحجم والعرض؛ التحسينات تستبدل، والعرض الجديد يضيف، والرجوع يستعيد."))}
        </p>
        <Covers items={[
          ["C-03 (rc.4)", l("URL state: filter / search / sort → the address updates (replace); switch view → a new entry; Back restores", "حالة الرابط: المرشح والبحث والترتيب ← يتحدّث العنوان؛ تبديل العرض ← إدخال جديد؛ الرجوع يستعيد")],
          ["mobile", l("390 px: stacked cards, Filters bottom sheet, no sideways scroll", "390 بكسل: بطاقات مكدّسة ولوحة مرشحات سفلية")],
          ["C-01", l("Columns from in_list_view; ⋯ → List Settings", "الأعمدة من in_list_view؛ ⋯ ← إعدادات القائمة")],
          ["C-02", l("Standard filter bar from in_standard_filter", "شريط المرشحات القياسية")],
          ["C-03", l("Filter builder, sort, Saved filters (save, apply, delete)", "منشئ المرشحات والترتيب والمرشحات المحفوظة")],
          ["C-04", l("Sidebar: Assigned To, Created By, Tags, Status / Priority / Category counts; Toggle Sidebar", "الشريط الجانبي: مُسنَد إلى، أنشأه، الوسوم، الأعداد")],
          ["C-05", l("Status indicator per row (Draft / Submitted / Cancelled / Status)", "مؤشر الحالة لكل صف")],
          ["C-06", l("Select rows → Actions: Edit, Export, Assign To, Clear Assignment, Apply Assignment Rule, Add Tags, Print, Submit, Cancel, Delete", "تحديد الصفوف ← الإجراءات")],
          ["C-07", l("+ Add Service Request → Quick Entry (mandatory fields), full form link", "+ إضافة ← إدخال سريع")],
          ["C-08", l("View switcher: List, Report, Kanban (by Status), Calendar (Requested on → Due by), Image (Site photo)", "مبدّل العروض: قائمة، تقرير، كانبان، تقويم، صور")],
          ["C-09", l("Count, 20 / 100 / 500 paging, comment + like counts", "العدد والصفحات وأعداد التعليقات والإعجابات")],
          ["C-10", l("Simulate a server event → list_update → the list reloads", "محاكاة حدث ← إعادة تحميل القائمة")],
          ["C-11", l("⋯ menu: Import, Export, Report export, User / Role Permissions, Customize, List Settings, Toggle Sidebar (by right)", "قائمة ⋯ بحسب الصلاحية")],
        ]} />
        <Example title={l("FrappeViews → FrappeListView — Service Request", "FrappeViews ← FrappeListView — طلب الخدمة")} code={CODE} className="p-2 sm:p-4">
          <RefProvider site={site} key={session} user={user}>
            <div data-testid="ref-list">
              <NavigationProvider adapter={nav}>
              <AddressBar nav={nav} />
              <div className="mt-3" />
              <FrappeViews doctype={SR} urlState onViewChange={(v: ListViewType) => push(`view → ${v}`)} showUnavailable
                calendarView={{ initialMonth: "2026-11-01", today: "2026-11-24" }}
                bulk={{ onDone: (kind, outcome, names) => push(`bulk ${kind}: ${names.length} row(s)${outcome.failed.length ? `, failed ${outcome.failed.join(", ")}` : ""}`), onError: (e, kind) => push(`bulk ${kind} refused: ${e instanceof Error ? e.message : String(e)}`) }}
                list={{
                  sidebar: true, groupByFields: ["status", "priority", "category", "_assign", "owner"], rowMeta: true, columnLimit: false,
                  selectionMode: "header", selectAllMatching: true, serverStorage: { user },
                  create: { quickEntry: true },
                  realtime: site.realtime, realtimeDebounceMs: 400,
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
        <div className="grid gap-3 lg:grid-cols-2">
          <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
          <RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />
        </div>
      </Section>
      <Section title={l("Props you will use", "الخصائص التي ستستخدمها")}>
        <Props rows={[
          ["sidebar · groupByFields", "boolean | {…} · string[]", l("The group-by sidebar with counts (Assigned To, Created By, Tags + fields).", "الشريط الجانبي للتجميع مع الأعداد.")],
          ["rowMeta · like", "boolean", l("Indicator, assignees, tags, comment and like counts per row.", "المؤشر والمُسنَدون والوسوم وأعداد التعليقات والإعجابات.")],
          ["bulk · selectionMode · selectAllMatching", "FrappeBulkOptions · \"header\" · boolean", l("Desk's Actions on the selection, gated by permissions, docstatus and workflow.", "إجراءات ديسك على التحديد بحسب الصلاحيات.")],
          ["create", "false | { quickEntry, render, onCreate }", l("+ Add with Quick Entry (per DocType meta) or your own dialog / route.", "+ إضافة مع الإدخال السريع أو حوار خاص.")],
          ["serverStorage", "boolean | { user, savedFilters, userSettings }", l("Saved filters as List Filter rows (global ones deletable only by admins) and user settings on the server.", "المرشحات المحفوظة وإعدادات المستخدم على الخادم.")],
          ["realtime · realtimeDebounceMs", "RealtimePort · number", l("Reload on list_update (or the provider's port).", "إعادة التحميل عند list_update.")],
          ["menu · menuTargets · onNavigate", "…", l("The ⋯ menu entries and where they lead; Desk-only targets hidden for business users.", "عناصر قائمة ⋯ ووجهاتها.")],
        ]} />
      </Section>
    </div>
  );
}
