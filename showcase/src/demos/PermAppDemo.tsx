/**
 * The Permissions Playground's app frame (`#/demo/perm-app`, plain `#demo-perm-app`): a small "Service Desk" app built
 * from the exported shell and Frappe components — AppShell (sidebar, top bar, MobileNav on phones, breadcrumbs, phone
 * Back), the awesome bar (useFrappeGlobalSearch), FrappeViews (list, phone cards, Filters sheet, bulk actions) and
 * FrappeForm — over the SIMULATED reference site with the profile chosen in the playground (localStorage
 * `sfui-showcase-perm-profile`). Everything the profile changes reaches the components through their real inputs: the
 * simulated server's session, DocPerm rows and docinfo; the boot (`can_read` / `can_create` / …) the simulated server
 * computes for the user. The navigation filter (which items an app shows for a boot) is APP code, shown here as an
 * app would write it — the DS renders the items it is given (E-08 is app-only).
 */
import * as React from "react";
import { ClipboardList, Code2, Contact, FileBarChart, Inbox, Settings, ShieldCheck, Wrench } from "lucide-react";
import { AppShell, Badge, GlobalSearchBar, NavigationProvider, useLocale, useShellCrumb, type NavItem } from "@ui";
import { FrappeErrorState, FrappeForm, FrappeListView, FrappeViews, toFrappeError, tracebackRoleCheck, useFrappeGlobalSearch, type DeskSearchBoot, type FrappeDoc } from "@ui/frappe";
import { createReferenceSite, SR } from "../../../playground/src/demo/reference-site";
import { PLAYGROUND_SR, PLAYGROUND_USERS, PROFILES, readProfile, type PlaygroundProfile } from "../../../playground/src/demo/permission-profiles";
import { RefProvider, createMemoryNavigation, simRights } from "../pages/reference/shared";

const BASE = "/desk";
const T = (isRTL: boolean, en: string, ar: string) => (isRTL ? ar : en);
const TRACE = "Traceback (most recent call last):\n  File \"apps/frappe/frappe/app.py\", line 114, in application\n    response = frappe.api.handle(request)\n  File \"apps/service_desk/service_desk/doctype/service_request/service_request.py\", line 42, in validate\n    frappe.throw(_(\"Estimated cost exceeds the approval limit\"))\nfrappe.exceptions.ValidationError: Estimated cost exceeds the approval limit";

/** The app's boot as the simulated server computes it for the session user (Frappe's boot `can_read` etc.). */
type Boot = { can_read: string[]; can_create: string[]; can_search: string[]; can_get_report: string[]; can_import: string[]; is_system_manager: boolean };
export function bootOf(site: ReturnType<typeof createReferenceSite>): Boot {
  const engine = site.transport.permissions;
  const has = (dt: string, p: "read" | "create" | "report" | "import") => (engine ? engine.hasPermission(dt, p) : true);
  const dts = [SR, "Contact", "ToDo"];
  const roles = site.transport.store.session?.roles ?? [];
  return {
    can_read: dts.filter((d) => has(d, "read")), can_create: dts.filter((d) => has(d, "create")), can_search: dts.filter((d) => has(d, "read")),
    can_get_report: dts.filter((d) => has(d, "report")), can_import: dts.filter((d) => has(d, "import")),
    is_system_manager: site.transport.store.session?.user === "Administrator" || roles.includes("System Manager"),
  };
}

/** APP code (record.5 §7.7): every page the app knows, for the top bar's title on a page this user's menu does not list
 *  (opened by a link); drawn nowhere, and the route itself stays server-authorized. */
const ROUTES: NavItem[] = [
  { id: "requests", label: { en: "Service Requests", ar: "طلبات الخدمة" }, href: `${BASE}/requests` },
  { id: "tasks", label: { en: "My Tasks", ar: "مهامي" }, href: `${BASE}/tasks` },
  { id: "contacts", label: { en: "Customers", ar: "العملاء" }, href: `${BASE}/contacts` },
  { id: "reports", label: { en: "Reports", ar: "التقارير" }, href: `${BASE}/reports` },
];

/** APP code: the navigation for a boot (an app filters its own menu; the DS shell renders the items). */
export function navFor(boot: Boot, developer: boolean): NavItem[] {
  const items: NavItem[] = [];
  if (boot.can_read.includes(SR)) items.push({ id: "requests", label: { en: "Service Requests", ar: "طلبات الخدمة" }, icon: Inbox, href: `${BASE}/requests` });
  if (boot.can_read.includes("ToDo")) items.push({ id: "tasks", label: { en: "My Tasks", ar: "مهامي" }, icon: ClipboardList, href: `${BASE}/tasks` });
  if (boot.can_read.includes("Contact")) items.push({ id: "contacts", label: { en: "Customers", ar: "العملاء" }, icon: Contact, href: `${BASE}/contacts` });
  if (boot.can_get_report.includes(SR)) items.push({ id: "reports", label: { en: "Reports", ar: "التقارير" }, icon: FileBarChart, href: `${BASE}/reports` });
  if (boot.is_system_manager) items.push({ id: "settings", label: { en: "Settings", ar: "الإعدادات" }, icon: Settings, href: `${BASE}/settings`, children: [
    { id: "role-permissions", label: { en: "Role Permissions", ar: "أذونات الأدوار" }, icon: ShieldCheck, href: `${BASE}/settings/role-permissions` },
    { id: "customize", label: { en: "Customize Form", ar: "تخصيص النموذج" }, icon: Wrench, href: `${BASE}/settings/customize` },
  ] });
  if (developer) items.push({ id: "developer", label: { en: "Error Log", ar: "سجل الأخطاء" }, icon: Code2, href: `${BASE}/developer/error-log` });
  return items;
}

function RecordPage({ name, onDone, rights }: { name: string; onDone: () => void; rights: ReturnType<typeof simRights> }) {
  useShellCrumb(name);
  return (
    <div className="px-3 py-4 md:px-8" data-perm-app-record="">
      <FrappeForm doctype={SR} name={name} guardUnload={false} menu={{ onDeleted: onDone }} connections={{ hideWhenEmpty: true, ...rights }} />
    </div>
  );
}

function Search({ boot, onNavigate }: { boot: DeskSearchBoot; onNavigate: (url: string) => void }) {
  const search = useFrappeGlobalSearch({ boot, onNavigate });
  return <GlobalSearchBar {...search} />;
}

function Body({ path, profile, go, isRTL, rights }: { path: string; profile: PlaygroundProfile; go: (href: string) => void; isRTL: boolean; rights: ReturnType<typeof simRights> }) {
  const rec = /^\/desk\/requests\/(.+)$/.exec(path);
  if (rec) return <RecordPage name={decodeURIComponent(rec[1])} onDone={() => go(`${BASE}/requests`)} rights={rights} />;
  if (path === `${BASE}/requests`) return (
    <div className="px-3 py-4 md:px-8" data-perm-app-list="">
      <FrappeViews doctype={SR} urlState showUnavailable calendarView={{ initialMonth: "2026-11-01", today: "2026-11-24" }}
        bulk={{ exportNeedsRight: true }}
        list={{ sidebar: true, rowMeta: true, selectionMode: "header", create: { quickEntry: true }, onRowClick: (row) => go(`${BASE}/requests/${encodeURIComponent(String((row as FrappeDoc).name))}`) }} />
    </div>
  );
  if (path === `${BASE}/tasks`) return <div className="px-3 py-4 md:px-8"><FrappeListView doctype="ToDo" /></div>;
  if (path === `${BASE}/contacts`) return <div className="px-3 py-4 md:px-8"><FrappeListView doctype="Contact" /></div>;
  if (path === `${BASE}/developer/error-log`) return (
    <div className="px-3 py-4 md:px-8"><FrappeErrorState error={toFrappeError(417, { exc_type: "ValidationError", exc: JSON.stringify([TRACE]), _server_messages: JSON.stringify([JSON.stringify({ message: "Estimated cost exceeds the approval limit" })]) })} onRetry={() => undefined} /></div>
  );
  return (
    <div className="space-y-2 px-3 py-6 text-sm md:px-8" data-perm-app-placeholder="">
      <p className="font-medium">{path}</p>
      <p className="text-muted-foreground">{path.startsWith(`${BASE}/settings`)
        ? T(isRTL, "Configuration lives in Frappe Desk (Role Permissions Manager, Customize Form); the app only links to it for an authorized user.", "يوجد الإعداد في ديسك فرابيه (مدير أذونات الأدوار، تخصيص النموذج)؛ يربط التطبيق إليه للمستخدم المخوّل فقط.")
        : T(isRTL, `Report view for ${profile.fullName} — see the playground's list (Report view).`, `عرض التقرير لـ ${profile.fullName} — راجع قائمة الساحة (عرض التقرير).`)}</p>
    </div>
  );
}

export default function PermAppDemo() {
  const { isRTL } = useLocale();
  const profile = PROFILES[readProfile()];
  const site = React.useMemo(() => createReferenceSite({ permissions: profile.permissions, srMeta: PLAYGROUND_SR, extraUsers: PLAYGROUND_USERS }), [profile]);
  const nav = React.useMemo(() => createMemoryNavigation(`${BASE}/requests`), []);
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => nav.subscribe(tick), [nav]);
  const path = nav.getLocation().pathname;
  const boot = React.useMemo(() => bootOf(site), [site]);
  const items = React.useMemo(() => navFor(boot, profile.developerMode && tracebackRoleCheck()(site.transport.store.session)), [boot, profile, site]);
  const go = (href: string) => nav.navigate(href);
  const session = site.transport.store.session;
  return (
    <RefProvider site={site} extra={{ developerMode: profile.developerMode, canSeeTraceback: tracebackRoleCheck() }}>
      <NavigationProvider adapter={nav}>
        <div data-perm-app={profile.id}>
          <AppShell brand={{ name: { en: "Service Desk", ar: "مكتب الخدمة" } }} items={items} routes={ROUTES} currentPath={path} onNavigate={(href) => go(href)}
            collapsedStorageKey={null} breadcrumbs assistant={false} documentTitle={false} showLanguageToggle showThemeToggle
            search={{ slot: <Search boot={boot} onNavigate={(url) => go(url.replace(/^\/app\/service-request/, `${BASE}/requests`))} /> }}
            user={{ name: session?.user ?? profile.user, fullName: profile.fullName, onProfile: () => undefined, onLogout: () => undefined }}
            back={{ fallbackHref: path.startsWith(`${BASE}/requests/`) ? `${BASE}/requests` : undefined }}>
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5 text-[11px] md:px-8" role="note" data-testid="perm-app-strip">
              <Badge variant="warning" className="h-auto max-w-full whitespace-normal text-start">{T(isRTL, "Simulated user · simulated permissions · simulated backend", "مستخدم محاكى · أذونات محاكاة · خلفية محاكاة")}</Badge>
              <span className="font-mono" dir="ltr">{profile.user} · {profile.roles.join(", ")}</span>
            </div>
            <Body path={path} profile={profile} go={go} isRTL={isRTL} rights={simRights(site.transport)} />
          </AppShell>
        </div>
      </NavigationProvider>
    </RefProvider>
  );
}
