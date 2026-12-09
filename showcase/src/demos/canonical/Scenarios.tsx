/**
 * record.5 (§5): "Scenarios on other data" — the canonical page's in-page home for the scenarios that need their own
 * DocType, data or server setup (they used to be separate Showcase entries: `#p36b-bulk`, `#frappe-forms` …). They are
 * the SAME component as the page's main demo (FrappeViews / FrappeListView, FrappeForm), configured for another case;
 * one is mounted at a time, below the picker, inside `<div id="<old id>">` so the old address still scrolls to it.
 *
 * The choice is stored under `sfui-showcase-scenario:<host>` and re-read on `hashchange` and on the preset event that
 * App.tsx fires after a compat redirect (doc/compat.json `scenario`). An address that names a scenario selects it.
 */
import * as React from "react";
import { Layers } from "lucide-react";
import { Button, Skeleton, cn } from "@ui";
import { Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";

export const SCENARIO_STORAGE_PREFIX = "sfui-showcase-scenario:";
/** The same event as pages/reference/record/config.ts PRESET_EVENT. */
const PRESET_EVENT = "sfui-showcase-preset";

export interface Scenario {
  /** The scenario's id = its former Showcase address (`#<id>` keeps opening it). */
  id: string;
  title: L;
  /** What this scenario shows that the main demo above does not (and why it needs its own setup). */
  what: L;
  /** The component(s) it runs, e.g. "FrappeListView" (shown as code). */
  component: string;
  Component: React.ComponentType;
}

function stored(host: string, ids: string[]): string | null {
  const typed = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("?")[0];
  if (ids.includes(typed)) return typed;
  try { const s = sessionStorage.getItem(SCENARIO_STORAGE_PREFIX + host); if (s && ids.includes(s)) return s; } catch { /* storage blocked */ }
  return null;
}

export function Scenarios({ host, items, title = l("Scenarios on other data", "سيناريوهات على بيانات أخرى"), description }: {
  host: string; items: Scenario[]; title?: L; description?: L;
}) {
  const tr = useTr();
  const ids = React.useMemo(() => items.map((s) => s.id), [items]);
  const [current, setCurrent] = React.useState<string | null>(() => stored(host, ids));
  React.useEffect(() => {
    const on = () => setCurrent(stored(host, ids));
    window.addEventListener(PRESET_EVENT, on);
    window.addEventListener("hashchange", on);
    return () => { window.removeEventListener(PRESET_EVENT, on); window.removeEventListener("hashchange", on); };
  }, [host, ids]);
  const choose = (id: string | null) => {
    try { if (id) sessionStorage.setItem(SCENARIO_STORAGE_PREFIX + host, id); else sessionStorage.removeItem(SCENARIO_STORAGE_PREFIX + host); } catch { /* storage blocked */ }
    setCurrent(id);
  };
  const sel = items.find((s) => s.id === current);
  return (
    <Section id={`${host}-scenarios`} title={title} description={description ?? l(
      "The same component as above, configured for a case that needs its own DocType, data or server scenario. Pick one: it opens below (one at a time). Each keeps its former address.",
      "المكوّن نفسه أعلاه، مهيّأً لحالة تحتاج نوع مستند أو بيانات أو سيناريو خادم خاصاً. اختر واحداً فيُفتح أدناه (واحد في كل مرة). ويحتفظ كلٌّ بعنوانه السابق.")}>
      <div role="group" aria-label={tr(title)} className="grid gap-2 md:grid-cols-2" data-testid="scenario-picker" data-scenario-host={host} data-scenario-current={current ?? ""}>
        {items.map((s) => {
          const on = s.id === current;
          return (
            <button key={s.id} type="button" aria-pressed={on} data-scenario-id={s.id} onClick={() => choose(on ? null : s.id)}
              className={cn("flex min-h-11 items-start gap-3 rounded-xl border px-4 py-3 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary bg-primary/5" : "border-border bg-card/60 hover:bg-accent/60")}>
              <Layers className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">{tr(s.title)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{tr(s.what)}</span>
                <span className="mt-1 block font-mono text-[11px] text-muted-foreground" dir="ltr">{s.component} · #{s.id}</span>
              </span>
            </button>
          );
        })}
      </div>
      {sel && (
        <div id={sel.id} data-scenario={sel.id} className="scroll-mt-32 space-y-4 rounded-2xl border border-border p-3 sm:p-4 lg:scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">{tr(sel.title)}</h3>
            <Button size="sm" variant="outline" onClick={() => choose(null)}>{tr(l("Close scenario", "إغلاق السيناريو"))}</Button>
          </div>
          {/* `<old id>-content`: the root older scripts and links used for the page this scenario was */}
          <div id={`${sel.id}-content`} data-compat-root=""><React.Suspense fallback={<Skeleton className="h-48 w-full" />}><sel.Component /></React.Suspense></div>
        </div>
      )}
    </Section>
  );
}
