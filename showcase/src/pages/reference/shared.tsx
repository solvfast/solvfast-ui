/**
 * Shared pieces of the "Build an app" group: the reference site hook and provider, the "Simulated backend" strip, the
 * request log (what the package asked the simulated server) and the covered-items list (checklist IDs → what to try).
 */
import * as React from "react";
import { Badge, cn } from "@ui";
import { FrappeProvider, type FrappeProviderProps } from "@ui/frappe";
import { createReferenceSite, type RefSite, type RefSiteOptions } from "../../../../playground/src/demo/reference-site";
import { l, useTr, type L } from "../../i18n";
import { Readout } from "../frappe/shared";

export function useRefSite(opts: RefSiteOptions, deps: React.DependencyList): RefSite {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useMemo(() => createReferenceSite(opts), deps);
}

export function RefProvider({ site, children, user = "Administrator", fullName = "Administrator", roles = ["System Manager", "All"], extra }: {
  site: RefSite; children: React.ReactNode; user?: string; fullName?: string; roles?: string[];
  /** More provider props (onSessionExpired, developerMode, canSeeTraceback, formatContext, boot …). */
  extra?: Omit<FrappeProviderProps, "client" | "queryClient" | "session" | "children">;
}) {
  const s = site.transport.store.session ?? { user, fullName, roles };
  return (
    <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: s.user, fullName: s.fullName, roles: s.roles }} realtime={site.realtime} {...extra}>
      {children}
    </FrappeProvider>
  );
}

/** The badge strip every "Build an app" section opens with. */
export function SimulatedBackend({ note, engine }: { note?: L; engine?: L }) {
  const tr = useTr();
  return (
    <div role="note" data-testid="simulated-backend" className="flex flex-wrap items-center gap-2 overflow-hidden rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
      <Badge variant="warning">{tr(l("Simulated backend", "خلفية محاكاة"))}</Badge>
      {engine && <Badge variant="outline" className="h-auto max-w-full whitespace-normal text-start">{tr(engine)}</Badge>}
      <span className="min-w-0 flex-1">
        {tr(note ?? l(
          "Real @solvfast/ui components over an in-browser Frappe simulator (createFixtureTransport) with demo data. Evidence level L3 — not real-backend verification.",
          "مكوّنات ‎@solvfast/ui‎ الحقيقية فوق محاكي فرابيه داخل المتصفّح (createFixtureTransport) ببيانات تجريبية. مستوى الدليل L3 — ليس تحققاً على خادم حقيقي."))}
      </span>
    </div>
  );
}

/** What the example covers: checklist ID → what to try. */
export function Covers({ items }: { items: [id: string, what: L][] }) {
  const tr = useTr();
  return (
    <details className="group rounded-xl border border-border bg-card/60 px-4 py-2 text-sm">
      <summary className="cursor-pointer select-none py-1 text-xs font-medium text-muted-foreground">
        {tr(l(`What this example covers (${items.length} checklist items) — try these`, `ما يغطيه هذا المثال (${items.length} بنداً) — جرّب ما يلي`))}
      </summary>
      <ul className="mt-2 grid gap-x-6 gap-y-1.5 pb-2 md:grid-cols-2">
        {items.map(([id, what]) => (
          <li key={id + what.en} className="flex min-w-0 gap-2 text-xs text-muted-foreground">
            <span className="shrink-0 font-mono text-[11px] text-foreground" dir="ltr">{id}</span><span className="min-w-0">{tr(what)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The last calls the package made to the simulated server (newest first), polled. */
export function RequestLog({ site, filter, max = 8, className }: { site: RefSite; filter?: (method: string) => boolean; max?: number; className?: string }) {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 700); return () => clearInterval(id); }, []);
  const short = (v: unknown) => { const s = JSON.stringify(v); return s.length > 140 ? `${s.slice(0, 140)}…` : s; };
  const rows = site.transport.store.calls.filter((c) => !filter || filter(c.method)).slice(-max).reverse();
  return (
    <div className={cn("min-w-0", className)} data-testid="request-log">
      <Readout label="SIMULATED server calls (newest first):">{rows.length ? rows.map((c) => `${c.method} ${short(c.args)}`).join("\n") : "—"}</Readout>
    </div>
  );
}

/** A callback log (what the host app received). */
export function useLog(max = 8) {
  const [log, setLog] = React.useState<string[]>([]);
  const push = React.useCallback((s: string) => setLog((x) => [s, ...x].slice(0, max)), [max]);
  return { log, push, clear: () => setLog([]) };
}
