/**
 * R3 (RESPLIST) — the responsive List View on the SIMULATED Frappe site: desktop table vs phone cards, the phone filter
 * sheet, the list state in the URL (`urlState`), Back from a record and a linked record (`NavigationProvider` +
 * `useBackAction`), and the phone Kanban. Nothing here talks to a real site. SHOWCASE wires it into routes.ts
 * (`ResponsiveListPage`, suggested id "responsive-list").
 *
 * The in-page "app" keeps its own route in the query string (`?rl=todo/TD-0001`, `?rl=user/sara@example.com`) and the
 * list state beside it (`status=Open&_q=…`), so the browser's Back / Forward / refresh behave exactly as in an app.
 */
import * as React from "react";
import { BackButton, Badge, Card, KanbanBoard, NavigationProvider, createBrowserNavigationAdapter, useBackAction, useIsPhone, useNavigation, useNavigationLocation, type KanbanMove } from "@ui";
import { FrappeListView, useDoc } from "@ui/frappe";
import { Example, Section } from "../doc/Doc";
import { l, useTr } from "../i18n";
import { SimProvider, StatusStrip, useSimSite } from "./frappe/shared";

const ROUTE_KEY = "rl";
/** The demo's own route (`?rl=…`), the rest of the query string untouched. */
function routeHref(route: string | null, keepListState: boolean): string {
  const u = new URL(window.location.href);
  const p = keepListState ? new URLSearchParams(u.search) : new URLSearchParams();
  if (route) p.set(ROUTE_KEY, route); else p.delete(ROUTE_KEY);
  const s = p.toString();
  return `${u.pathname}${s ? `?${s}` : ""}${u.hash}`;
}

/** record.5 (dedup): the DS BackButton (`@solvfast/ui`, points the reading direction's way, 44 × 44 on a coarse pointer) on
 *  `useBackAction`; the wrapper keeps the e2e hooks (rl-back, data-can-go-back). */
function RouteBack({ fallback }: { fallback: string }) {
  const tr = useTr();
  const { goBack, canGoBack } = useBackAction({ fallbackHref: fallback });
  return (
    <span className="inline-flex" data-testid="rl-back" data-can-go-back={String(canGoBack)}>
      <BackButton onClick={goBack} label={tr(l("Back", "رجوع"))} />
    </span>
  );
}

function TodoRecord({ name }: { name: string }) {
  const tr = useTr();
  const nav = useNavigation()!;
  const d = useDoc("ToDo", name);
  const doc = d.data?.doc as Record<string, unknown> | undefined;
  const user = doc ? String(doc.allocated_to ?? "") : "";
  return (
    <Card className="space-y-3 p-4" data-testid="rl-record">
      <div className="flex flex-wrap items-center gap-2"><RouteBack fallback={routeHref(null, false)} /><h4 className="text-base font-semibold">{name}</h4>{doc && <Badge variant="secondary">{String(doc.status)}</Badge>}</div>
      {doc ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">{tr(l("Description", "الوصف"))}</dt><dd className="[overflow-wrap:anywhere]">{String(doc.description ?? "").replace(/<[^>]+>/g, "")}</dd>
          <dt className="text-muted-foreground">{tr(l("Allocated to", "مُسند إلى"))}</dt>
          <dd>{user ? <a href={routeHref(`user/${user}`, false)} data-testid="rl-linked" className="text-primary underline-offset-2 hover:underline"
            onClick={(e) => { e.preventDefault(); nav.navigate(routeHref(`user/${user}`, false)); }}>{user}</a> : "—"}</dd>
        </dl>
      ) : <p className="text-sm text-muted-foreground">{tr(l("Loading…", "جارٍ التحميل…"))}</p>}
    </Card>
  );
}

function UserRecord({ name }: { name: string }) {
  const d = useDoc("User", name);
  const doc = d.data?.doc as Record<string, unknown> | undefined;
  return (
    <Card className="space-y-3 p-4" data-testid="rl-linked-record">
      <div className="flex flex-wrap items-center gap-2"><RouteBack fallback={routeHref(null, false)} /><h4 className="text-base font-semibold">{String(doc?.full_name ?? name)}</h4></div>
      <p className="text-sm text-muted-foreground" dir="ltr">{name}</p>
    </Card>
  );
}

/** List → record → linked record, all in the URL: Back, Back, refresh restore the list with its filters. */
function MiniApp() {
  const loc = useNavigationLocation();
  const nav = useNavigation()!;
  const route = new URLSearchParams(loc.search).get(ROUTE_KEY);
  if (route?.startsWith("todo/")) return <TodoRecord name={route.slice(5)} />;
  if (route?.startsWith("user/")) return <UserRecord name={route.slice(5)} />;
  return (
    <div data-testid="rl-list">
      <FrappeListView doctype="ToDo" urlState like={false} serverStorage={{ savedFilters: { fallback: "local" }, userSettings: false }} bulk={{}} groupByFields={["status", "priority"]} controls={{ sortMenu: true }}
        onRowClick={(r) => nav.navigate(routeHref(`todo/${String((r as { name?: unknown }).name)}`, false))} />
    </div>
  );
}

type KCard = { id: string; title: string; col: string; locked?: boolean };
const KCOLS = [{ key: "open", label: l("Open", "مفتوحة"), indicator: "Blue" }, { key: "review", label: l("In review", "قيد المراجعة"), indicator: "Orange" }, { key: "done", label: l("Done", "منجزة"), indicator: "Green" }];

export function ResponsiveListPage() {
  const tr = useTr();
  const phone = useIsPhone();
  const site = useSimSite({ todoCount: 45 }, []);
  const nav = React.useMemo(() => createBrowserNavigationAdapter(), []);
  // e2e (Scenario C): the simulator's request log — what the list really asked the "server"
  React.useEffect(() => { (window as unknown as { __sfSimCalls?: () => unknown[] }).__sfSimCalls = () => site.transport.store.calls; }, [site]);
  const [cards, setCards] = React.useState<KCard[]>([
    { id: "1", title: "Draft the visa checklist", col: "open" }, { id: "2", title: "Review the hotel contract — locked by its lifecycle", col: "review", locked: true },
    { id: "3", title: "Publish the travel policy", col: "done" }, { id: "4", title: "Call the airline", col: "open" },
  ]);
  const move = (m: KanbanMove<KCard>) => { setCards((cs) => cs.map((c) => (c.id === m.key ? { ...c, col: m.to } : c))); return Promise.resolve(); };
  return (
    <div className="space-y-12">
      <StatusStrip parts={[["Stacked cards (ListView layout=\"auto\")", "simulated"], ["Phone filter sheet", "simulated"], ["URL list state + Back (NavigationAdapter)", "simulated"], ["Phone Kanban", "generic"]]}
        note={l("SIMULATED: the in-browser Frappe simulator. Phone behaviour shows below 768 px — resize the window or open this page on a phone; the current width is reported at the top of each example.",
          "محاكاة: محاكي فرابيه داخل المتصفّح. يظهر سلوك الجوال تحت 768 بكسل — صغّر النافذة أو افتح الصفحة على جوال؛ يُذكر العرض الحالي أعلى كل مثال.")} />
      <p className="text-sm" data-testid="rl-breakpoint">{tr(l("Layout now:", "التخطيط الآن:"))} <Badge variant={phone ? "info" : "secondary"}>{phone ? tr(l("phone — cards + filter sheet", "جوال — بطاقات + لوحة التصفية")) : tr(l("desktop — table + toolbar", "سطح المكتب — جدول + شريط أدوات"))}</Badge></p>

      <SimProvider site={site}>
        <Section title={l("List → record → linked record, with Back and the URL", "قائمة ← سجل ← سجل مرتبط، مع الرجوع والرابط")}
          description={l("Filter, search, sort or page the list: the URL follows (replace — no history spam). Open a record, then its linked user; Back, Back returns to the list exactly as it was; refresh keeps it; the URL can be shared. Default since rc.4 on phones: stacked cards and one Filters button.",
            "صفِّ القائمة أو ابحث أو رتّب أو انتقل بين الصفحات: يتبعها الرابط (استبدال — دون تضخيم السجل). افتح سجلاً ثم المستخدم المرتبط به؛ رجوع ثم رجوع يعيد القائمة كما كانت؛ التحديث يحفظها؛ ويمكن مشاركة الرابط. الافتراضي منذ rc.4 على الجوال: بطاقات متراصّة وزر تصفية واحد.")}>
          <Example code={`<NavigationProvider adapter={createBrowserNavigationAdapter()}>
  <FrappeListView doctype="ToDo" urlState onRowClick={(r) => nav.navigate(\`…?rl=todo/\${r.name}\`)} />
</NavigationProvider>
// record page: const { goBack } = useBackAction({ fallbackHref: "/app/todo" })`}>
            <NavigationProvider adapter={nav}><MiniApp /></NavigationProvider>
          </Example>
        </Section>

        <Section title={l("Desktop table vs phone cards (same data, same columns)", "جدول سطح المكتب مقابل بطاقات الجوال (البيانات والأعمدة نفسها)")}
          description={l("Forced layouts side by side: layout=\"table\" (the rc.3 default) and layout=\"cards\". The default \"auto\" picks cards below 768 px.", "تخطيطان مفروضان جنباً إلى جنب: layout=\"table\" (افتراضي rc.3) و layout=\"cards\". الافتراضي \"auto\" يختار البطاقات تحت 768 بكسل.")}>
          <div className="grid gap-4 lg:grid-cols-2">
            <Example title={l("layout=\"table\"", "layout=\"table\"")} className="p-3"><FrappeListView doctype="ToDo" layout="table" like={false} storage={null} pageSizes={[]} phoneControls={false} /></Example>
            <Example title={l("layout=\"cards\"", "layout=\"cards\"")} className="p-3"><FrappeListView doctype="ToDo" layout="cards" like={false} storage={null} pageSizes={[]} bulk={{}} /></Example>
          </div>
        </Section>
      </SimProvider>

      <Section title={l("Kanban on a phone", "كانبان على الجوال")} description={l("Below 768 px: one column at a time — the column switcher shows the counts, a horizontal swipe on the board changes the column, cards move with their Move-to menu. The locked card cannot move (the host's canMove — e.g. a lifecycle rule).", "تحت 768 بكسل: عمود واحد في كل مرة — مبدّل الأعمدة يعرض الأعداد، والسحب الأفقي على اللوحة يغيّر العمود، وتُنقل البطاقات بقائمة \"نقل إلى\". البطاقة المقفلة لا تتحرك (canMove لدى المضيف — مثل قاعدة دورة حياة).")}>
        <Example className="p-3" code={`<KanbanBoard columns={cols} rows={cards} rowKey={(c) => c.id} columnOf={(c) => c.col} title={(c) => c.title}
  onMove={move} canMove={(c) => !c.locked} />`}>
          <KanbanBoard<KCard> columns={KCOLS} rows={cards} rowKey={(c) => c.id} columnOf={(c) => c.col} title={(c) => c.title} onMove={move} canMove={(c) => !c.locked} />
        </Example>
      </Section>
    </div>
  );
}
