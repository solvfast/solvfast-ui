/**
 * List View (`#ref-list`) — the page-specific feature toggles. Each toggle is ONE real prop of the canonical component
 * (`FrappeViews` / its `list={…}` = `FrappeListView`), never page-JSX hiding; `listCode(t)` prints the same props as the
 * Recipe's complete example, so what the reader switches is what the code shows.
 */
import * as React from "react";
import { ToggleGroup, ToggleGroupItem, type ListViewType } from "@ui";
import { l, useTr, type L } from "../../../i18n";

export interface ListToggles {
  /** `views` allowlist on FrappeViews. */
  views: "all" | "list-report" | "list";
  /** `list.selectionMode`. */
  selectionMode: "header" | "bar";
  /** `list.sidebar`. */
  sidebar: "on" | "off";
  /** `list.create.quickEntry`. */
  quickEntry: "on" | "off";
  /** `list.realtime` (the provider's port, or `false`). */
  realtime: "on" | "off";
  /** `list.like`. */
  like: "on" | "off";
  /** `list.pageSize` (the picker keeps Desk's 20 / 100 / 500 / 2500). */
  pageSize: "20" | "5";
  /** `list.layout`. */
  layout: "auto" | "table" | "cards";
  /** `list.serverStorage` (List Filter rows + __UserSettings) or `false` (this browser's storage). */
  serverStorage: "server" | "browser";
  /** `list.menu.reportExport` (the ⋯ menu's "Export as report", export_query). */
  reportExport: "on" | "off";
  /** The status the simulated server answers in the Error data state (`DataStateConfig.errorStatus`). */
  errorStatus: "500" | "403";
}

export const DEFAULT_TOGGLES: ListToggles = {
  views: "all", selectionMode: "header", sidebar: "on", quickEntry: "on", realtime: "on", like: "on", pageSize: "20",
  layout: "auto", serverStorage: "server", reportExport: "on", errorStatus: "500",
};

export const VIEWS_OF: Record<ListToggles["views"], readonly ListViewType[] | undefined> = {
  all: undefined, "list-report": ["list", "report"], list: ["list"],
};

interface Spec<K extends keyof ListToggles> { key: K; prop: string; legend: L; options: { value: ListToggles[K]; label: L }[] }
const on = l("On", "تشغيل");
const off = l("Off", "إيقاف");
const onOff = [{ value: "on", label: on }, { value: "off", label: off }] as { value: "on" | "off"; label: L }[];

export const TOGGLE_SPECS: Spec<keyof ListToggles>[] = [
  { key: "views", prop: "views", legend: l("Views", "العروض"), options: [
    { value: "all", label: l("All the DocType offers", "كل ما يتيحه النوع") }, { value: "list-report", label: l("List + Report", "قائمة + تقرير") }, { value: "list", label: l("List only", "قائمة فقط") }] },
  { key: "selectionMode", prop: "list.selectionMode", legend: l("Selection", "التحديد"), options: [
    { value: "header", label: l("Header (Desk)", "الرأس (ديسك)") }, { value: "bar", label: l("Bar", "شريط") }] },
  { key: "sidebar", prop: "list.sidebar", legend: l("Group-by sidebar", "شريط التجميع"), options: onOff },
  { key: "quickEntry", prop: "list.create.quickEntry", legend: l("Quick Entry", "الإدخال السريع"), options: onOff },
  { key: "realtime", prop: "list.realtime", legend: l("Realtime", "التحديث الفوري"), options: onOff },
  { key: "like", prop: "list.like", legend: l("Like", "الإعجاب"), options: onOff },
  { key: "pageSize", prop: "list.pageSize", legend: l("Page size", "حجم الصفحة"), options: [{ value: "20", label: l("20", "20") }, { value: "5", label: l("5", "5") }] },
  { key: "layout", prop: "list.layout", legend: l("Layout", "التخطيط"), options: [
    { value: "auto", label: l("Auto", "تلقائي") }, { value: "table", label: l("Table", "جدول") }, { value: "cards", label: l("Cards", "بطاقات") }] },
  { key: "serverStorage", prop: "list.serverStorage", legend: l("Saved filters & settings", "المرشحات والإعدادات المحفوظة"), options: [
    { value: "server", label: l("Server", "الخادم") }, { value: "browser", label: l("This browser", "هذا المتصفح") }] },
  { key: "reportExport", prop: "list.menu.reportExport", legend: l("Report export in ⋯", "تصدير التقرير في ⋯"), options: onOff },
  { key: "errorStatus", prop: "Error data state", legend: l("Error answer", "ردّ الخطأ"), options: [
    { value: "500", label: l("500", "500") }, { value: "403", label: l("403", "403") }] },
] as Spec<keyof ListToggles>[];

/** The toggles panel (not sticky: the kit's bar stays short). 44 px targets on phones and coarse pointers. */
export function ListTogglesPanel({ value, onChange }: { value: ListToggles; onChange: (next: ListToggles) => void }) {
  const tr = useTr();
  return (
    <fieldset className="min-w-0 rounded-2xl border border-border bg-card/60 p-3" data-testid="ref-list-toggles">
      <legend className="px-1 text-xs font-medium text-muted-foreground">{tr(l("Feature toggles: real FrappeViews / FrappeListView props (Error answer: what the simulated server answers in the Error data state)", "مفاتيح الميزات: خصائص FrappeViews / FrappeListView حقيقية («ردّ الخطأ»: ما يجيب به الخادم المحاكى في حالة الخطأ)"))}</legend>
      <div className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {TOGGLE_SPECS.map((s) => (
          <div key={s.key} className="flex min-w-0 flex-wrap items-center gap-2" data-toggle={s.key}>
            <span className="min-w-0 text-xs font-medium text-foreground">{tr(s.legend)}
              <code className="ms-1.5 rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground" dir="ltr">{s.prop}</code>
            </span>
            <ToggleGroup type="single" value={value[s.key]} aria-label={tr(s.legend)} className="flex-wrap justify-start"
              onValueChange={(v) => { if (v) onChange({ ...value, [s.key]: v }); }}>
              {s.options.map((o) => (
                <ToggleGroupItem key={o.value} value={o.value} size="sm"
                  className="px-2.5 max-md:min-h-11 max-md:px-3 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11">{tr(o.label)}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/** The complete example's code for the current toggles (the Recipe shows exactly these props). */
export function listCode(t: ListToggles): string {
  const views = VIEWS_OF[t.views];
  const lines = [
    `import { FrappeProvider, FrappeViews } from "@solvfast/ui/frappe";`,
    `import { NavigationProvider, createRouterNavigationAdapter } from "@solvfast/ui";`,
    ``,
    `<NavigationProvider adapter={createRouterNavigationAdapter({ navigate })}>   // once, at the app root`,
    `  <FrappeProvider client={client} session={session} realtime={socketPort}>`,
    `    <FrappeViews doctype="Service Request" urlState                // filters, _q, _sort, _page, _size, _view in the URL`,
    `      showUnavailable${views ? ` views={${JSON.stringify(views)}}` : ""}   // ${views ? "the views this app offers" : "every view the DocType's meta allows (no views allowlist)"}`,
    `      bulk={{ onDone, onError }}                                     // Edit, Export, Assign To, Add Tags, Print, Submit, Cancel, Delete (by right)`,
    `      list={{`,
    `        sidebar: ${t.sidebar === "on" ? "true" : "false"}, groupByFields: ["status", "priority", "category", "_assign", "owner"],`,
    `        rowMeta: true, columnLimit: false,${t.like === "off" ? " like: false," : ""}`,
    `        selectionMode: "${t.selectionMode}", selectAllMatching: true,`,
    `        create: { quickEntry: ${t.quickEntry === "on"}${t.quickEntry === "off" ? ", onOpenFullForm: (doc) => navigate(\"/service-request/new\")" : ""} },`,
    `        realtime: ${t.realtime === "on" ? "socketPort" : "false"}, realtimeDebounceMs: 400,`,
    `        pageSize: ${t.pageSize}, layout: "${t.layout}",               // "auto": table, stacked cards below 768 px`,
    `        serverStorage: ${t.serverStorage === "server" ? "{ user: session.user }" : "false"},`,
    `        menu: { reportExport: ${t.reportExport === "on"} },`,
    `        onRowClick: (row) => navigate(\`/service-request/\${row.name}\`),`,
    `        onNavigate: (url) => navigate(url),                           // Import / Customize / permission targets`,
    `      }} />`,
    `  </FrappeProvider>`,
    `</NavigationProvider>`,
  ];
  return lines.join("\n");
}

export function useToggles(): [ListToggles, (t: ListToggles) => void] {
  return React.useState<ListToggles>(DEFAULT_TOGGLES);
}
