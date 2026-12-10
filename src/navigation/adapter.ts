/**
 * NavigationAdapter — the package's one contract for in-app navigation (round 3, Addendum B). Components that need to go
 * back, open a record or keep list state in the URL talk to this interface, never to a router. Apps hand it in through
 * `NavigationProvider`; without one, components keep their previous behaviour (`useNavigation()` → null).
 *
 * `createBrowserNavigationAdapter` implements it on the History API (no router dependency) and tracks how deep the user
 * is inside the app with a counter in `history.state` — so `canGoBack()` is true only when the entry behind this one was
 * pushed by the app (never because of `history.length`, which also counts the pages before the app and the entries after
 * this one). The counter survives a refresh (the browser keeps `history.state`). A router that already numbers its
 * entries in `history.state.idx` (React Router 6 / 7, TanStack Router's `__TSR_index`) is read too, so an app that also
 * navigates through its own router keeps a right `canGoBack`.
 *
 * Safety: `navigate` stays on the page's origin and, with `basePath`, inside the app — anything else (another origin,
 * `javascript:` / `data:` URLs, a path outside `basePath`) is refused, and `safeInAppHref` turns it into the app's root.
 */

import { hasLeaveGuards, runGuarded } from "./leaveGuard";

export interface NavigationLocation { pathname: string; search: string; hash: string }

export interface NavigationAdapter {
  getLocation(): NavigationLocation;
  /** In-app navigation (through the app's router when the adapter wraps one). `replace` = no new history entry. */
  navigate(href: string, opts?: { replace?: boolean }): void;
  /** Exactly one history step back. */
  back(): void;
  /** An in-app entry exists behind this one. */
  canGoBack(): boolean;
  /** Location changes (popstate, and the adapter's own navigations). Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/** The key of the package's in-app depth counter in `history.state`. */
export const NAV_DEPTH_KEY = "__sfNavDepth";
/** The key of the path a pushed entry came from (`history.state`): Back is offered only when that path is in the app. */
export const NAV_FROM_KEY = "__sfNavFrom";

/** The in-app depth recorded in a `history.state` value: the package's counter, else a router's own index. */
export function readNavDepth(state: unknown): number {
  if (!state || typeof state !== "object") return 0;
  const s = state as Record<string, unknown>;
  for (const k of [NAV_DEPTH_KEY, "idx", "__TSR_index"]) {
    const v = s[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.floor(v);
  }
  return 0;
}

/** `/app/` → `/app`; "" and "/" → "". */
export function normalizeBasePath(basePath: string | undefined): string {
  if (!basePath) return "";
  const p = `/${basePath.replace(/^\/+|\/+$/g, "")}`;
  return p === "/" ? "" : p;
}

/** True when `pathname` is `basePath` itself or below it. */
export function isWithinBasePath(pathname: string, basePath: string | undefined): boolean {
  const base = normalizeBasePath(basePath);
  return !base || pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * `href` resolved against `current` when it is an in-app URL (same origin, http(s), inside `basePath`): its
 * path + query + hash; else null. Relative hrefs ("?a=1", "../x", "#top") resolve against `current`.
 */
export function resolveInAppHref(href: string, current: string, basePath?: string): string | null {
  let url: URL; let here: URL;
  try { here = new URL(current); url = new URL(href, here); } catch { return null; }
  if (url.origin !== here.origin || !/^https?:$/.test(url.protocol)) return null;
  if (!isWithinBasePath(url.pathname, basePath)) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** `href` if it is an in-app URL, else the app's root (`basePath`, or "/"). Never another origin or a script URL. */
export function safeInAppHref(href: string | undefined, current: string, basePath?: string): string {
  const root = normalizeBasePath(basePath) || "/";
  if (!href) return root;
  return resolveInAppHref(href, current, basePath) ?? root;
}

export interface BrowserNavigationAdapterOptions {
  /** The app's mount path (e.g. "/sear"): navigation outside it is refused. Default: the whole origin. */
  basePath?: string;
  /** For tests / iframes. Default: the global `window`. */
  window?: Window;
}

/**
 * The History API adapter. Nothing is written until the app navigates (an entry without a counter is depth 0, or the
 * router's index). Each push records depth + 1 and the path it came from; a replace keeps both and the rest of
 * `history.state` (e.g. a router's keys).
 *
 * 0.12.0-rc.1 (acceptance D2): the browser's own Back / Forward asks the leave guards too (`addLeaveGuard`: a dirty
 * record's Unsaved changes dialog). The browser has already moved when `popstate` fires, so the adapter holds the
 * previous location (subscribers are not told, `getLocation` keeps answering it), steps the history back to it and lets
 * the guard ask; leaving (Discard / Save and leave) repeats the step. A field still being typed in is committed first
 * (blurred), so its edit counts. Only entries the adapter can measure (its depth counter, or a router's index) are held.
 */
export function createBrowserNavigationAdapter(opts: BrowserNavigationAdapterOptions = {}): NavigationAdapter {
  return browserAdapter(opts, true);
}

const isEditing = (el: Element | null | undefined): el is HTMLElement =>
  !!el && typeof (el as HTMLElement).blur === "function"
  && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

function browserAdapter(opts: BrowserNavigationAdapterOptions, guardPop: boolean): NavigationAdapter {
  const win = opts.window ?? (typeof window === "undefined" ? undefined : window);
  const basePath = normalizeBasePath(opts.basePath);
  const listeners = new Set<() => void>();
  const emit = () => { for (const l of [...listeners]) l(); };
  const state = () => (win?.history.state ?? null) as Record<string, unknown> | null;
  const withDepth = (depth: number) => ({ ...(state() ?? {}), [NAV_DEPTH_KEY]: depth });
  const here = (): NavigationLocation => (win ? { pathname: win.location.pathname, search: win.location.search, hash: win.location.hash } : { pathname: basePath || "/", search: "", hash: "" });
  let popListening = false;
  // the location subscribers know (and its depth); while a Back / Forward is held, `held` is answered instead of the URL
  let shown = { loc: here(), depth: readNavDepth(state()) };
  let held: NavigationLocation | null = null;
  let restoring = false; // the step back to the held location: not a navigation
  let passing = false;   // the step a guard allowed: no second question
  const accept = () => { held = null; shown = { loc: here(), depth: readNavDepth(state()) }; emit(); };
  const decide = (delta: number) => {
    let sync = true; let allowed = false;
    runGuarded(() => { if (sync) { allowed = true; return; } passing = true; win!.history.go(delta); });
    sync = false;
    if (allowed) { accept(); return; }
    restoring = true;
    win!.history.go(-delta);
  };
  const onPop = () => {
    if (restoring) { restoring = false; held = null; return; }
    if (!guardPop || passing || !win) { passing = false; accept(); return; }
    const to = here();
    const delta = readNavDepth(state()) - shown.depth;
    // nothing measurable to step back over, or the same page (a hash change): no question
    if (delta === 0 || (to.pathname === shown.loc.pathname && to.search === shown.loc.search)) { accept(); return; }
    if (!hasLeaveGuards()) { accept(); return; }
    held = shown.loc; // first: a re-render during the blur below must still see the page being left
    // commit what is being typed (fields write on blur) before the guards look
    const active = typeof document === "undefined" ? null : document.activeElement;
    if (isEditing(active)) active.blur();
    decide(delta);
  };
  return {
    getLocation: () => held ?? here(),
    navigate(href, o) {
      if (!win) return;
      const target = resolveInAppHref(href, win.location.href, basePath);
      if (target === null) {
        if (typeof console !== "undefined") console.warn(`[solvfast/ui] navigation refused (not an in-app URL): ${href}`);
        return;
      }
      held = null; restoring = false; passing = false; // an in-app navigation ends any held Back / Forward
      const depth = readNavDepth(state());
      if (o?.replace) win.history.replaceState(withDepth(depth), "", target);
      else win.history.pushState({ [NAV_DEPTH_KEY]: depth + 1, [NAV_FROM_KEY]: win.location.pathname }, "", target);
      shown = { loc: here(), depth: readNavDepth(state()) };
      emit();
    },
    back() { win?.history.back(); },
    canGoBack: () => {
      const s = state();
      if (readNavDepth(s) <= 0) return false;
      // the entry behind was recorded by this adapter: it must be in the app (another base path → no in-app Back)
      const from = s?.[NAV_FROM_KEY];
      return typeof from !== "string" || isWithinBasePath(from, basePath);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (win && !popListening) { win.addEventListener("popstate", onPop); popListening = true; shown = { loc: here(), depth: readNavDepth(state()) }; }
      return () => {
        listeners.delete(listener);
        if (win && popListening && listeners.size === 0) { win.removeEventListener("popstate", onPop); popListening = false; }
      };
    },
  };
}

export interface RouterNavigationAdapterOptions {
  /** The router's navigate (React Router's `navigate(to, { replace })`, …). Receives an in-app href. */
  navigate: (href: string, opts: { replace: boolean }) => void;
  /** The router's location. Default: `window.location`. */
  getLocation?: () => NavigationLocation;
  /** The router's location listener. Default: `popstate` + this adapter's own navigations. */
  subscribe?: (listener: () => void) => () => void;
  /** As `createBrowserNavigationAdapter`. */
  basePath?: string;
  /** With `basePath`: hand the router paths WITHOUT it (React Router's `basename`). Default true. */
  stripBasePath?: boolean;
  window?: Window;
}

/**
 * An adapter over an app's router: navigation goes through the router; Back and `canGoBack` use the browser history,
 * whose entries the router numbers (`history.state.idx`, read by `readNavDepth`; trusted to be the router's own, i.e.
 * inside its basename). For routers that do not number their entries, prefer `createBrowserNavigationAdapter` and let
 * the router follow `popstate`.
 * Pass the router's `getLocation` and `subscribe` (e.g. React Router's `useLocation` value through a ref and a listener
 * fed from an effect on it): the defaults see only `popstate` and this adapter's own calls — not navigations the app
 * makes through its router directly, and not a router that updates its location asynchronously.
 */
export function createRouterNavigationAdapter(o: RouterNavigationAdapterOptions): NavigationAdapter {
  // the router follows popstate itself (and has its own blocker): the inner adapter does not hold Back / Forward
  const browser = browserAdapter({ basePath: o.basePath, window: o.window }, false);
  const win = o.window ?? (typeof window === "undefined" ? undefined : window);
  const basePath = normalizeBasePath(o.basePath);
  const own = new Set<() => void>();
  return {
    getLocation: o.getLocation ?? browser.getLocation,
    navigate(href, opts) {
      const current = win?.location.href ?? "http://localhost/";
      const target = resolveInAppHref(href, current, basePath);
      if (target === null) { if (typeof console !== "undefined") console.warn(`[solvfast/ui] navigation refused (not an in-app URL): ${href}`); return; }
      const routed = basePath && o.stripBasePath !== false ? target.slice(basePath.length) || "/" : target;
      o.navigate(routed.startsWith("/") ? routed : `/${routed}`, { replace: !!opts?.replace });
      if (!o.subscribe) for (const l of [...own]) l();
    },
    back: browser.back,
    canGoBack: browser.canGoBack,
    subscribe(listener) {
      if (o.subscribe) return o.subscribe(listener);
      own.add(listener);
      const off = browser.subscribe(listener);
      return () => { own.delete(listener); off(); };
    },
  };
}
