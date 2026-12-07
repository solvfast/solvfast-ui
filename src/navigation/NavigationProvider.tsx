/**
 * NavigationProvider / useNavigation / useBackAction / useNavigationLocation — the React side of `NavigationAdapter`.
 * Without a provider `useNavigation()` is null and components keep their previous behaviour; `useBackAction` then uses a
 * shared History API adapter (origin-wide), so a Back button still never leaves the app's origin.
 */
import * as React from "react";
import { createBrowserNavigationAdapter, safeInAppHref, type NavigationAdapter, type NavigationLocation } from "./adapter";
import { guardedAdapter } from "./leaveGuard";

interface NavigationContextValue { adapter: NavigationAdapter; basePath?: string }
const NavigationContext = React.createContext<NavigationContextValue | null>(null);

export interface NavigationProviderProps {
  adapter: NavigationAdapter;
  /** The app's mount path, for the Back fallback (default: the adapter's own refusal rules; fallback root "/"). */
  basePath?: string;
  children: React.ReactNode;
}

export function NavigationProvider({ adapter, basePath, children }: NavigationProviderProps): JSX.Element {
  const value = React.useMemo(() => ({ adapter, basePath }), [adapter, basePath]);
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

/** The provider's adapter, or null (no provider: components fall back to their previous behaviour). */
export function useNavigation(): NavigationAdapter | null {
  // 0.12.0-record.3 (D): navigate / back ask the leave guards first (a dirty record's Unsaved changes dialog)
  const adapter = React.useContext(NavigationContext)?.adapter;
  return adapter ? guardedAdapter(adapter) : null;
}

let shared: NavigationAdapter | null = null;
/** The provider's adapter, else one shared History API adapter (null without a window). Internal. */
export function useAdapterOrBrowser(): { adapter: NavigationAdapter | null; basePath?: string } {
  const ctx = React.useContext(NavigationContext);
  if (ctx) return ctx;
  if (typeof window === "undefined") return { adapter: null };
  return { adapter: (shared ??= createBrowserNavigationAdapter()) };
}

const noop = () => () => {};
const SERVER_LOCATION: NavigationLocation = { pathname: "/", search: "", hash: "" };

/** The current location, re-rendering on every change the adapter reports (provider's adapter, else the browser's). */
export function useNavigationLocation(): NavigationLocation {
  const { adapter } = useAdapterOrBrowser();
  const cache = React.useRef<{ key: string; value: NavigationLocation } | null>(null);
  const get = React.useCallback(() => {
    if (!adapter) return SERVER_LOCATION;
    const l = adapter.getLocation();
    const key = `${l.pathname}${l.search}${l.hash}`;
    if (cache.current?.key !== key) cache.current = { key, value: l };
    return cache.current.value;
  }, [adapter]);
  return React.useSyncExternalStore(adapter ? adapter.subscribe : noop, get, () => SERVER_LOCATION);
}

export interface BackAction {
  /** An in-app entry exists behind this one (Back goes there); false → `goBack` opens the fallback. */
  canGoBack: boolean;
  goBack(): void;
}

/**
 * The header's Back: one history step when the previous entry is the app's, else `fallbackHref` (replacing the current
 * entry, so Back is not a loop). The fallback is checked: another origin, a script URL or a path outside the provider's
 * `basePath` becomes the app's root — Back never leaves the app.
 */
export function useBackAction(opts: { fallbackHref?: string } = {}): BackAction {
  const raw = useAdapterOrBrowser();
  const basePath = raw.basePath;
  // 0.12.0-record.3 (D): the Back asks the leave guards first (URL list state keeps the raw adapter: no question)
  const adapter = raw.adapter ? guardedAdapter(raw.adapter) : null;
  const canGoBack = React.useSyncExternalStore(
    adapter ? adapter.subscribe : noop,
    () => !!adapter?.canGoBack(),
    () => false,
  );
  const fallback = opts.fallbackHref;
  const goBack = React.useCallback(() => {
    if (!adapter) return;
    if (adapter.canGoBack()) { adapter.back(); return; }
    const here = typeof window === "undefined" ? "http://localhost/" : window.location.href;
    adapter.navigate(safeInAppHref(fallback, here, basePath), { replace: true });
  }, [adapter, fallback, basePath]);
  return { canGoBack, goBack };
}
