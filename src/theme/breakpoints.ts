/**
 * React hooks over lib/breakpoints.ts (0.11.0-rc.4, R3): `useMediaQuery`, `useBreakpoint`, `useIsPhone`,
 * `useIsCoarsePointer`. Built on `useSyncExternalStore` and the shared `matchMedia` store (one listener per query for the
 * whole page). Server rendering and the first hydration pass use the server snapshot — desktop, not a phone, a fine
 * pointer — so the server HTML is the desktop layout and the client switches after hydration without a mismatch.
 */
import * as React from "react";
import { BELOW_DESKTOP_QUERY, MEDIA_QUERIES, PHONE_QUERY, matchesMedia, subscribeMedia, type Breakpoint } from "../lib/breakpoints";

/** Whether `query` matches; re-renders when it changes. `serverValue` is the answer on the server (default false). */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = React.useCallback((notify: () => void) => subscribeMedia(query, notify), [query]);
  return React.useSyncExternalStore(subscribe, () => matchesMedia(query, serverValue), () => serverValue);
}

/** "phone" (< 768) · "tablet" (768–1023) · "desktop" (≥ 1024). Server: "desktop". */
export function useBreakpoint(): Breakpoint {
  const phone = useMediaQuery(PHONE_QUERY, false);
  const belowDesktop = useMediaQuery(BELOW_DESKTOP_QUERY, false);
  return phone ? "phone" : belowDesktop ? "tablet" : "desktop";
}

/** True below 768 px (Tailwind: below `md`). Server, or a matchMedia that answers false to everything: false. */
export function useIsPhone(): boolean {
  return useMediaQuery(PHONE_QUERY, false);
}

/** True when the primary pointer is coarse (touch). Server: false. */
export function useIsCoarsePointer(): boolean {
  return useMediaQuery(MEDIA_QUERIES.coarsePointer, false);
}
