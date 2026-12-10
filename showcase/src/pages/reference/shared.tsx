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
    <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: s.user, fullName: s.fullName, roles: s.roles }} realtime={site.realtime} deniedControls="hide" {...extra}>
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

/** Anything with a simulated transport's call log (a reference site, a SimSite, `{ transport }` of a page's own site). */
export interface CallLogSource { transport: { store: { calls: ReadonlyArray<{ method: string; args?: unknown }> } } }

/** The last calls the package made to the simulated server (newest first), polled. 0.12.0 final: the ONE request log of
 *  the Showcase (dedup "Showcase-internal helper copies": the sidebar, attach-image, user-group and field-type pages'
 *  copies) — `methods` / `filter` pick the calls, `max` how many, `truncate` the argument length (false = whole). */
export function RequestLog({ site, filter, methods, max = 8, truncate = 140, label = "SIMULATED server calls (newest first):", className }: {
  site: CallLogSource; filter?: (method: string) => boolean; methods?: readonly string[]; max?: number; truncate?: number | false; label?: string; className?: string;
}) {
  const [, tick] = React.useState(0);
  React.useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 700); return () => clearInterval(id); }, []);
  const short = (v: unknown) => { const s = JSON.stringify(v); return truncate !== false && s.length > truncate ? `${s.slice(0, truncate)}…` : s; };
  const rows = site.transport.store.calls.filter((c) => (!filter || filter(c.method)) && (!methods || methods.includes(c.method))).slice(-max).reverse();
  return (
    <div className={cn("min-w-0", className)} data-testid="request-log">
      <Readout label={label}>{rows.length ? rows.map((c) => `${c.method} ${short(c.args)}`).join("\n") : "—"}</Readout>
    </div>
  );
}

/** A callback log (what the host app received). */
export function useLog(max = 8) {
  const [log, setLog] = React.useState<string[]>([]);
  const push = React.useCallback((s: string) => setLog((x) => [s, ...x].slice(0, max)), [max]);
  return { log, push, clear: () => setLog([]) };
}

/**
 * A NavigationAdapter over an in-memory history (the Showcase itself uses `#section` addresses, which a list's URL state
 * must not overwrite). It behaves like the browser adapter: push / replace / back, an in-app depth for canGoBack. An app
 * uses `createBrowserNavigationAdapter()` or `createRouterNavigationAdapter(...)` instead.
 */
export function createMemoryNavigation(start = "/app/service-request") {
  const entries: string[] = [start];
  let index = 0;
  const subs = new Set<() => void>();
  const emit = () => { for (const f of [...subs]) f(); };
  const split = (href: string) => { const u = new URL(href, "http://showcase.local"); return { pathname: u.pathname, search: u.search, hash: u.hash }; };
  return {
    entries: () => entries.slice(0, index + 1),
    getLocation: () => split(entries[index]),
    navigate(href: string, opts?: { replace?: boolean }) {
      if (opts?.replace) entries[index] = href; else { entries.splice(index + 1); entries.push(href); index += 1; }
      emit();
    },
    back() { if (index > 0) { index -= 1; emit(); } },
    canGoBack: () => index > 0,
    subscribe(l: () => void) { subs.add(l); return () => { subs.delete(l); }; },
  };
}
export type MemoryNavigation = ReturnType<typeof createMemoryNavigation>;

/** A fake address bar over a memory navigation: the current URL and Back. */
export function AddressBar({ nav }: { nav: MemoryNavigation }) {
  const tr = useTr();
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => nav.subscribe(tick), [nav]);
  const loc = nav.getLocation();
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/40 px-2 py-1.5" data-testid="address-bar">
      <button type="button" disabled={!nav.canGoBack()} onClick={() => nav.back()} className="rounded-md border border-border px-2 py-0.5 text-xs disabled:opacity-40" aria-label={tr(l("Back", "رجوع"))}>←</button>
      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground" dir="ltr" data-testid="address">{decodeURIComponent(`${loc.pathname}${loc.search}`)}</span>
      <span className="shrink-0 text-[10px] text-muted-foreground">{nav.entries().length} {tr(l("entries", "إدخالات"))}</span>
    </div>
  );
}

/**
 * Per-DocType rights as the app's boot would give them (`user.can_read` / `can_create`), computed by the SIMULATED server
 * for the session (`transport.permissions`); a simulator without the permission model grants every right. Hosts pass
 * these to components that fail closed without them (e.g. FrappeForm `connections.canRead` / `canCreate`).
 */
export function simRights(transport: { permissions: { hasPermission(doctype: string, ptype?: "read" | "create"): boolean } | null }) {
  const engine = transport.permissions;
  return {
    canRead: (doctype: string) => (engine ? engine.hasPermission(doctype, "read") : true),
    canCreate: (doctype: string) => (engine ? engine.hasPermission(doctype, "create") : true),
  };
}
