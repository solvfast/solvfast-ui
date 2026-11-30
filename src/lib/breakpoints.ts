/**
 * breakpoints — the package's one set of responsive breakpoints (0.11.0-rc.4, R3 TASK-2026-03241).
 *
 *   phone   < 768 px   (Tailwind: below `md`)
 *   tablet  768 – 1023 (Tailwind: `md` up to below `lg`)
 *   desktop ≥ 1024     (Tailwind: `lg` and up)
 *
 * The media queries are written as `min-width` queries, exactly as Tailwind's `md:` / `lg:` variants, so the JS answer
 * flips at the same pixel as the CSS (also at fractional widths, e.g. 767.5 px with zoom). "Phone" is the negation of the
 * tablet query.
 *
 * Framework-free (src/lib may not import React — scripts/check-boundaries.mjs): this module holds the constants and a
 * shared store per media query — ONE `matchMedia` listener per query however many components subscribe, removed when the
 * last one unsubscribes. The React hooks (`useBreakpoint`, `useIsPhone`, `useMediaQuery`) are in theme/breakpoints.ts and
 * are exported from the package next to these.
 */

/** Lower bounds in CSS px. */
export const BREAKPOINTS = { phone: 0, tablet: 768, desktop: 1024 } as const;

export type Breakpoint = keyof typeof BREAKPOINTS;

/** Media queries. `phone` matches when `tablet` does not. */
export const MEDIA_QUERIES = {
  /** ≥ 768 px — Tailwind `md:`. */
  tablet: `(min-width: ${BREAKPOINTS.tablet}px)`,
  /** ≥ 1024 px — Tailwind `lg:`. */
  desktop: `(min-width: ${BREAKPOINTS.desktop}px)`,
  /** The primary pointer is coarse (a finger): touch targets grow to 44 × 44. */
  coarsePointer: "(pointer: coarse)",
  /** The user asked for less motion. */
  reducedMotion: "(prefers-reduced-motion: reduce)",
} as const;

/** Below 768 px (`not all and (min-width: 768px)`): the negation of Tailwind's `md:`, so JS flips exactly where CSS does.
 *  Phone / below-desktop are ASKED as negated queries (not derived by negating a min-width answer): a test or SSR stub
 *  whose matchMedia answers `false` to everything then reads as desktop, not as a phone. */
export const PHONE_QUERY = `not all and ${MEDIA_QUERIES.tablet}`;
/** Below 1024 px (`not all and (min-width: 1024px)`). */
export const BELOW_DESKTOP_QUERY = `not all and ${MEDIA_QUERIES.desktop}`;

interface Entry { mql: MediaQueryList | null; listeners: Set<() => void>; onChange: () => void }
const entries = new Map<string, Entry>();

const canMatch = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

/** Whether `query` matches now (`fallback` where there is no `matchMedia`: server rendering, old test DOMs). */
export function matchesMedia(query: string, fallback = false): boolean {
  if (!canMatch()) return fallback;
  try { return window.matchMedia(query).matches; } catch { return fallback; }
}

/**
 * Subscribe to changes of `query`. All subscribers of one query share one `MediaQueryList` and one listener; it is
 * attached on the first subscription and removed after the last. Returns the unsubscribe function.
 */
export function subscribeMedia(query: string, listener: () => void): () => void {
  if (!canMatch()) return () => {};
  let e = entries.get(query);
  if (!e) {
    let mql: MediaQueryList | null = null;
    try { mql = window.matchMedia(query); } catch { mql = null; }
    const created: Entry = { mql, listeners: new Set(), onChange: () => { for (const l of [...created.listeners]) l(); } };
    if (mql) {
      if (typeof mql.addEventListener === "function") mql.addEventListener("change", created.onChange);
      else mql.addListener?.(created.onChange); // Safari < 14
    }
    entries.set(query, created);
    e = created;
  }
  const entry = e;
  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
    if (entry.listeners.size || entries.get(query) !== entry) return;
    entries.delete(query);
    if (entry.mql) {
      if (typeof entry.mql.removeEventListener === "function") entry.mql.removeEventListener("change", entry.onChange);
      else entry.mql.removeListener?.(entry.onChange);
    }
  };
}

/** The breakpoint for a viewport width (no DOM needed). */
export function breakpointForWidth(width: number): Breakpoint {
  return width >= BREAKPOINTS.desktop ? "desktop" : width >= BREAKPOINTS.tablet ? "tablet" : "phone";
}

/** The current breakpoint from the media queries (`fallback` without `matchMedia`; default "desktop", the SSR answer). */
export function currentBreakpoint(fallback: Breakpoint = "desktop"): Breakpoint {
  if (!canMatch()) return fallback;
  return matchesMedia(PHONE_QUERY) ? "phone" : matchesMedia(BELOW_DESKTOP_QUERY) ? "tablet" : "desktop";
}

/** For tests: how many queries have a live listener. */
export function __mediaListenerCount(): number {
  return entries.size;
}
