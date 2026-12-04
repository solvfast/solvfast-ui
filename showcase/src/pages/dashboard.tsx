/**
 * Build an Application → Dashboard (`#dashboard`): a workspace dashboard composed only of package components — StatCard
 * (trend pill; its own loading / empty / error states), IconStatCard (with a trend), the chart helpers of
 * `@solvfast/ui/chart` (bar chart with tooltip and legend) and EmptyState for a panel with nothing to show. Desktop,
 * tablet and phone: the grid goes 1 → 2 → 4 columns; the viewport links open the same section at 768 / 390 px.
 *
 * The data state (Normal / Loading / Empty / Error) is a SIMULATED fetch (`simulateFetch` of the canonical kit): the
 * cards receive what an app would derive from the request — never a flag set in this page's JSX.
 */
import * as React from "react";
import { AlertTriangle, BarChart3, CheckCircle2, Clock, Inbox, RefreshCw, Ticket } from "lucide-react";
import { Alert, AlertDescription, AlertTitle, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, IconStatCard, StatCard, useLocale } from "@ui";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Example, Section } from "../doc/Doc";
import { l, useTr, type L } from "../i18n";
import { AdvancedExamples, CanonicalControls, Recipe, simulateFetch, type DataState } from "../demos/canonical";

interface Metric { key: string; label: L; value: number; trend: { value: string; direction: "up" | "down" } }
interface DashboardData { metrics: Metric[]; byMonth: { m: L; opened: number; closed: number }[]; atRisk: number }

const DATA: DashboardData = {
  metrics: [
    { key: "open", label: l("Open tickets", "التذاكر المفتوحة"), value: 128, trend: { value: "+12%", direction: "up" } },
    { key: "due", label: l("Due today", "مستحقة اليوم"), value: 14, trend: { value: "-3%", direction: "down" } },
    { key: "risk", label: l("At risk", "معرّضة للخطر"), value: 6, trend: { value: "+2", direction: "up" } },
    { key: "closed", label: l("Closed this week", "أُغلقت هذا الأسبوع"), value: 73, trend: { value: "+18%", direction: "up" } },
  ],
  byMonth: [
    { m: l("Jan", "يناير"), opened: 18, closed: 9 }, { m: l("Feb", "فبراير"), opened: 30, closed: 21 }, { m: l("Mar", "مارس"), opened: 23, closed: 14 },
    { m: l("Apr", "أبريل"), opened: 11, closed: 20 }, { m: l("May", "مايو"), opened: 26, closed: 17 }, { m: l("Jun", "يونيو"), opened: 31, closed: 28 },
  ],
  atRisk: 6,
};
const EMPTY: DashboardData = { metrics: [], byMonth: [], atRisk: 0 };
const LABELS: L[] = DATA.metrics.map((m) => m.label);
const ICONS = [Ticket, Clock, AlertTriangle, CheckCircle2];

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: DashboardData };

/** The request an app would make, against the simulated fetch of the selected state. */
function useDashboard(state: DataState, attempt: number): Load {
  const [load, setLoad] = React.useState<Load>({ status: "loading" });
  React.useEffect(() => {
    let live = true;
    setLoad({ status: "loading" });
    simulateFetch(state, () => DATA, { empty: EMPTY })
      .then((data) => { if (live) setLoad({ status: "ready", data }); })
      .catch((e: unknown) => { if (live) setLoad({ status: "error", message: e instanceof Error ? e.message : String(e) }); });
    return () => { live = false; };
  }, [state, attempt]);
  return load;
}

const CODE = `import { StatCard, IconStatCard, EmptyState } from "@solvfast/ui";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "@solvfast/ui/chart";

const state = query.isLoading ? "loading" : query.isError ? "error" : !query.data?.length ? "empty" : undefined;
<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
  {metrics.map((m) => <StatCard key={m.key} label={m.label} value={m.value} trend={m.trend} state={state} />)}
</div>
<ChartContainer config={config} className="h-64 w-full">
  <BarChart data={byMonth} accessibilityLayer>…<ChartLegend content={<ChartLegendContent />} /></BarChart>
</ChartContainer>
{!byMonth.length && <EmptyState icon={BarChart3} title="No tickets in this period" />}`;

export function DashboardPage() {
  const tr = useTr();
  const { isRTL } = useLocale();
  const [state, setState] = React.useState<DataState>("normal");
  const [attempt, setAttempt] = React.useState(0);
  const load = useDashboard(state, attempt);
  const cardState = load.status === "loading" ? "loading" : load.status === "error" ? "error" : !load.data.metrics.length ? "empty" : undefined;
  const metrics = load.status === "ready" && load.data.metrics.length ? load.data.metrics : null;
  const byMonth = load.status === "ready" ? load.data.byMonth.map((r) => ({ ...r, m: tr(r.m) })) : [];
  const config = React.useMemo(() => ({
    opened: { label: tr(l("Opened", "مفتوحة")), color: "hsl(var(--primary))" },
    closed: { label: tr(l("Closed", "مغلقة")), color: "hsl(var(--brand-sky))" },
  }) satisfies ChartConfig, [tr]);

  return (
    <div className="space-y-10">
      <CanonicalControls pageId="dashboard" dataState={state} onDataStateChange={setState} />

      <Section id="dashboard-workspace" title={l("Workspace dashboard", "لوحة مؤشرات مساحة العمل")}
        description={l("Stat cards stack (one column on a phone, two on a tablet, four on a wide screen); the chart fits its card; a panel with no data shows EmptyState. Switch Data to see each card's own loading, empty and error state.",
          "تتراص بطاقات الإحصاء (عمود على الهاتف، عمودان على الجهاز اللوحي، أربعة على الشاشة العريضة)؛ ويتسع الرسم لبطاقته؛ واللوحة بلا بيانات تعرض EmptyState. بدّل «البيانات» لترى حالة التحميل والفراغ والخطأ لكل بطاقة.")}>
        <Example code={CODE} className="space-y-6 p-3 sm:p-6">
          <div data-testid="dashboard" aria-busy={load.status === "loading" || undefined} className="space-y-6">
            {load.status === "error" && (
              <Alert variant="destructive" data-testid="dashboard-error">
                <AlertTriangle className="size-4" aria-hidden />
                <AlertTitle>{tr(l("The dashboard could not load", "تعذّر تحميل لوحة المؤشرات"))}</AlertTitle>
                <AlertDescription className="flex flex-wrap items-center gap-3">
                  <span dir="ltr">{load.message}</span>
                  <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11 [@media(pointer:coarse)]:min-h-11" onClick={() => setAttempt((n) => n + 1)}><RefreshCw className="size-4" aria-hidden />{tr(l("Retry", "إعادة المحاولة"))}</Button>
                </AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {(metrics ?? LABELS.map((label, i) => ({ key: String(i), label, value: 0, trend: undefined }))).map((m) => (
                <StatCard key={m.key} label={m.label} value={m.value} trend={metrics ? m.trend : undefined} state={cardState} compact />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card className="min-w-0 lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">{tr(l("Tickets opened and closed", "التذاكر المفتوحة والمغلقة"))}</CardTitle>
                  <CardDescription>{tr(l("Last six months", "آخر ستة أشهر"))}</CardDescription>
                </CardHeader>
                <CardContent>
                  {byMonth.length ? (
                    <ChartContainer config={config} className="h-64 w-full" data-testid="dashboard-chart">
                      <BarChart data={byMonth} accessibilityLayer>
                        <CartesianGrid vertical={false} />
                        <XAxis dataKey="m" tickLine={false} axisLine={false} reversed={isRTL} />
                        <YAxis width={28} tickLine={false} axisLine={false} orientation={isRTL ? "right" : "left"} />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <ChartLegend content={<ChartLegendContent />} />
                        <Bar dataKey="opened" fill="var(--color-opened)" radius={4} />
                        <Bar dataKey="closed" fill="var(--color-closed)" radius={4} />
                      </BarChart>
                    </ChartContainer>
                  ) : load.status === "loading" ? (
                    <div className="h-64 w-full animate-pulse rounded-xl bg-muted" aria-hidden />
                  ) : (
                    <EmptyState icon={BarChart3} headingLevel={4} title={l("No tickets in this period", "لا تذاكر في هذه الفترة")}
                      description={load.status === "error" ? l("The data could not be read.", "تعذّرت قراءة البيانات.") : l("Tickets appear here once they are created.", "تظهر التذاكر هنا عند إنشائها.")} />
                  )}
                </CardContent>
              </Card>
              <div className="grid min-w-0 content-start gap-4">
                <IconStatCard label={l("Queues", "قوائم الانتظار")} value={metrics ? 4 : 0} icon={Inbox} state={cardState}
                  trend={metrics ? { value: "+1", direction: "up" } : undefined} />
                <IconStatCard label={l("Breached SLAs", "اتفاقيات خدمة متجاوزة")} value={metrics ? 2 : 0} icon={ICONS[2]} color="#e11d48" state={cardState}
                  trend={metrics ? { value: "-50%", direction: "down" } : undefined} />
              </div>
            </div>
          </div>
        </Example>
      </Section>

      <Recipe id="dashboard-recipe" importLine={`import { StatCard, IconStatCard, EmptyState } from "@solvfast/ui";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent } from "@solvfast/ui/chart";`}
        provider={`<ThemeProvider defaultLanguage="ar"><div className="sf-app">{dashboard}</div></ThemeProvider>`}
        minimal={`<StatCard label={{ en: "Open tickets", ar: "التذاكر المفتوحة" }} value={128} trend={{ value: "+12%", direction: "up" }} />`}
        complete={CODE} />

      <AdvancedExamples id="dashboard-advanced" items={[
        { id: "stat-cards", title: l("Stat cards", "بطاقات الإحصاء"), what: l("Every StatCard / IconStatCard variant, clickable cards and their props.", "كل أنواع StatCard و IconStatCard والبطاقات القابلة للنقر وخصائصها.") },
        { id: "chart", title: l("Chart", "الرسم البياني"), what: l("The chart helpers: chart types, legend, tooltip, colours.", "أدوات الرسم: الأنواع والمفتاح والتلميح والألوان.") },
        { id: "empty-trend", title: l("Empty state & stat trend", "الحالة الفارغة واتجاه الإحصاء"), what: l("EmptyState sizes and variants; IconStatCard trend forms.", "أحجام EmptyState وأنواعها؛ أشكال اتجاه IconStatCard.") },
        { id: "responsive-dashboard", title: l("Phone dashboard", "لوحة المؤشرات على الهاتف"), what: l("The responsive-matrix fixture of cards and a chart at phone widths.", "مثبّت مصفوفة التجاوب للبطاقات والرسم بعرض الهاتف.") },
      ]} />
    </div>
  );
}
