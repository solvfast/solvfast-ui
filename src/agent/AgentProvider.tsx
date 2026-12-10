/**
 * `<AgentProvider>` (SRS §7.1): connects an app to the AI Copilot layer. Inside it, DS components register their state
 * (Form fields, lists, tabs, dialogs), screens add context and tools through hooks, and the assistant (the
 * AssistantLauncher's panel, through its message bridge, or any `getActiveAgent()` caller) reads the `context_v1`
 * snapshot and runs UI tools. The on-page parts (highlight, tour, confirmation card, toast) load on first use.
 */
import * as React from "react";
import { AgentContext } from "./hooks";
import { createAgentRegistry, setActiveAgent, type AgentAuditEntry, type AgentRegistry, type AgentUi } from "./registry";
import type { AgentConfirmPolicy, AgentConfirmRequest, SiteMapEntry } from "./types";
import type { AgentOverlayHandle } from "./AgentOverlay";

const AgentOverlay = React.lazy(() => import("./AgentOverlay"));

export interface AgentProviderProps {
  /** App identifier, sent in every snapshot (`servefast`, `sayr`). */
  appId: string;
  /** The router's navigation function (no page reload; the conversation is kept). */
  navigate?: (route: string) => void | Promise<void>;
  /** Key pages and settings, for `find_page`. */
  siteMap?: readonly SiteMapEntry[];
  /** The backend agent's URL. Reserved for a direct transport: with the AssistantLauncher, the assistant's own panel
   *  is the endpoint and talks to the page through the launcher's bridge. */
  endpoint?: string;
  /** UI language of the snapshot (default: the document's `lang`). */
  locale?: string;
  /** Extra tools that always ask first. Save, submit, cancel and delete always do. */
  confirmPolicy?: AgentConfirmPolicy;
  /** Turn the layer on for this user (default true). Off: nothing registers and no tool runs. */
  enabled?: boolean;
  /** Route of a record / a new record (default Desk's `/app/<doctype-slug>/<name>` and `/app/<doctype-slug>/new`). */
  recordRoute?: (entity: string, id: string) => string;
  newRecordRoute?: (entity: string) => string;
  /** Every tool the agent ran (params redacted): forward it to the server's audit log. */
  onAudit?: (entry: AgentAuditEntry) => void;
  /** The current route, when the app knows it better than `location` (hash routers). */
  route?: string;
  /** Development: warn when a snapshot is trimmed to the token cap. */
  debug?: boolean;
  children: React.ReactNode;
}

export function AgentProvider(props: AgentProviderProps) {
  const { children, enabled = true } = props;
  const registryRef = React.useRef<AgentRegistry | null>(null);
  if (!registryRef.current) registryRef.current = createAgentRegistry({ appId: props.appId });
  const registry = registryRef.current;
  const routeRef = React.useRef(props.route);
  routeRef.current = props.route;

  registry.configure({
    appId: props.appId, navigate: props.navigate, siteMap: props.siteMap, confirmPolicy: props.confirmPolicy,
    recordRoute: props.recordRoute, newRecordRoute: props.newRecordRoute, onAudit: props.onAudit, debug: props.debug,
    locale: props.locale ?? (typeof document !== "undefined" ? document.documentElement.lang || undefined : undefined),
    currentRoute: () => routeRef.current ?? (typeof location !== "undefined" ? location.pathname + location.search : "/"),
  });

  // ---- the on-page parts, loaded on first use ----
  const [overlayOn, setOverlayOn] = React.useState(false);
  const handle = React.useRef<AgentOverlayHandle | null>(null);
  const waiting = React.useRef<((h: AgentOverlayHandle) => void)[]>([]);
  const withOverlay = React.useCallback(<T,>(fn: (h: AgentOverlayHandle) => T): Promise<T> => {
    if (handle.current) return Promise.resolve(fn(handle.current));
    setOverlayOn(true);
    return new Promise<T>((resolve) => waiting.current.push((h) => resolve(fn(h))));
  }, []);
  const onReady = React.useCallback((h: AgentOverlayHandle | null) => {
    handle.current = h;
    if (h) { const q = waiting.current.splice(0); q.forEach((f) => f(h)); }
  }, []);

  React.useEffect(() => {
    if (!enabled) return;
    const ui: AgentUi = {
      highlight: (el, message, placement) => void withOverlay((h) => h.highlight(el, message, placement)),
      clearHighlight: () => handle.current?.clear(),
      tour: (steps) => withOverlay((h) => h.tour(steps)).then((p) => p),
      toast: (message, type) => void withOverlay((h) => h.toast(message, type)),
      confirm: (req: AgentConfirmRequest) => withOverlay((h) => h.confirm(req)).then((p) => p),
    };
    registry.setUi(ui);
    setActiveAgent(registry);
    return () => { registry.setUi(null); setActiveAgent(null); };
  }, [enabled, registry, withOverlay]);

  // ---- route changes into the Event Log (FR-CTX-07) ----
  React.useEffect(() => {
    if (!enabled) return;
    let last = "";
    const check = () => {
      const r = registry.options.currentRoute?.() ?? "";
      if (r !== last) { if (last) registry.log(`route: ${r}`); last = r; handle.current?.clear(); }
    };
    check();
    const id = window.setInterval(check, 500);
    window.addEventListener("popstate", check);
    return () => { window.clearInterval(id); window.removeEventListener("popstate", check); };
  }, [enabled, registry]);

  return (
    <AgentContext.Provider value={enabled ? registry : null}>
      {children}
      {enabled && overlayOn && (
        <React.Suspense fallback={null}>
          <AgentOverlay ref={onReady} />
        </React.Suspense>
      )}
    </AgentContext.Provider>
  );
}
