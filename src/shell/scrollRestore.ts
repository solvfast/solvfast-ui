/**
 * 0.12.0 final (acceptance D5): Back to a list restores where the list was scrolled.
 *
 * AppShell's <main> is the one scroller and a list page remounts (and refetches) on Back, so the browser's own scroll
 * restoration never applies. This keeps <main>'s scroll position per history entry URL (path + query + hash — the URL
 * list state, so each filter / sort / page combination has its own position) and, on Back / Forward (`popstate`),
 * puts it back once a list has rendered its rows:
 *
 * - only on a real Back / Forward (a trusted `popstate`) — a fresh navigation (push / replace, or a router's synthetic
 *   `popstate` after its own push) never moves the scroll;
 * - only when a list (`[data-sf-list]`, ListView) has been mounted or reloaded since the Back and is no longer loading
 *   (`data-sf-list-loading`) — so the position is applied to the rows, not to a skeleton or to the page being left;
 * - never against the user: any wheel / touch / pointer / key input in the meantime cancels it, as do a later
 *   navigation (the URL no longer the Back target's) and a deadline.
 *
 * The positions are kept in memory for this tab (no storage); a reload starts at the top as before.
 */
import * as React from "react";

const LIST = "[data-sf-list]";
const LOADING = "data-sf-list-loading";
const MAX_ENTRIES = 100;
/** How long after Back a list may take to render its rows. */
export const SCROLL_RESTORE_DEADLINE_MS = 8000;
/** After the rows render, how long to wait for the content to be tall enough before applying (clamped). */
const SETTLE_MS = 1000;

const positions = new Map<string, number>();
const keyOf = (loc: Location) => `${loc.pathname}${loc.search}${loc.hash}`;

/** Test hook: forget every saved position. Module-internal. */
export function __resetScrollPositions() { positions.clear(); }

function remember(key: string, top: number) {
  positions.delete(key);
  positions.set(key, top);
  if (positions.size > MAX_ENTRIES) positions.delete(positions.keys().next().value as string);
}

/** Saves `main`'s scroll per URL and restores it on Back / Forward once a list has rendered. */
export function useListScrollRestoration(mainRef: React.RefObject<HTMLElement | null>, enabled = true) {
  React.useEffect(() => {
    const main = mainRef.current;
    if (!enabled || !main || typeof window === "undefined") return;
    let pending: null | {
      key: string; top: number; deadline: number; before: Set<Element>; sawLoading: Set<Element>; readyAt?: number;
      observer?: MutationObserver; frame?: number; timer?: ReturnType<typeof setTimeout>;
    } = null;

    const stop = () => {
      if (!pending) return;
      pending.observer?.disconnect();
      if (pending.frame !== undefined) cancelAnimationFrame(pending.frame);
      if (pending.timer !== undefined) clearTimeout(pending.timer);
      pending = null;
    };

    /** Apply once the content is tall enough for the position (a short wait for late layout), else clamped. */
    const apply = (p: NonNullable<typeof pending>) => {
      p.frame = requestAnimationFrame(() => {
        if (pending !== p) return;
        if (keyOf(window.location) !== p.key) { stop(); return; }
        const room = main.scrollHeight - main.clientHeight;
        if (main.scrollHeight > 0 && room < p.top - 1 && Date.now() - (p.readyAt ?? 0) < SETTLE_MS) { apply(p); return; }
        main.scrollTop = p.top;
        stop();
      });
    };

    const check = () => {
      const p = pending;
      if (!p || p.readyAt !== undefined) return;
      // another entry (a later navigation) or too late: never apply a stale position
      if (Date.now() > p.deadline || keyOf(window.location) !== p.key) { stop(); return; }
      const lists = [...main.querySelectorAll(LIST)];
      for (const l of lists) if (l.hasAttribute(LOADING)) p.sawLoading.add(l);
      // ready: a list that is new since the Back (or went through a load since), with its rows rendered
      const ready = lists.some((l) => !l.hasAttribute(LOADING) && (!p.before.has(l) || p.sawLoading.has(l)));
      if (!ready) return;
      p.observer?.disconnect();
      p.observer = undefined;
      p.readyAt = Date.now();
      apply(p); // after layout of the rows just rendered
    };

    const save = () => { if (!pending) remember(keyOf(window.location), main.scrollTop); };
    const onPop = (e: PopStateEvent) => {
      stop();
      if (!e.isTrusted) return; // a router's own `dispatchEvent(new PopStateEvent(…))` after a push is not Back
      const key = keyOf(window.location);
      const top = positions.get(key);
      if (top === undefined || top <= 0) return;
      pending = {
        key, top, deadline: Date.now() + SCROLL_RESTORE_DEADLINE_MS,
        before: new Set(main.querySelectorAll(LIST)), sawLoading: new Set(),
      };
      pending.observer = new MutationObserver(check);
      pending.observer.observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: [LOADING, "data-sf-list"] });
      pending.timer = setTimeout(stop, SCROLL_RESTORE_DEADLINE_MS);
      // the app re-renders on popstate; check after its render (a cached list mounts already rendered)
      queueMicrotask(check);
    };
    // the user's own input anywhere (in <main>, the sidebar, the top bar) wins over a pending restore
    const onUser = () => stop();
    const userEvents = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

    main.addEventListener("scroll", save, { passive: true });
    // leaving: a click / key that navigates (a row, Next page, a sort) records the position under the URL it is leaving,
    // also when the URL list state changed since the last scroll (no scroll event under the current URL yet)
    window.addEventListener("click", save, true);
    window.addEventListener("keydown", save, true);
    window.addEventListener("popstate", onPop);
    for (const e of userEvents) window.addEventListener(e, onUser, { capture: true, passive: true });
    return () => {
      stop();
      main.removeEventListener("scroll", save);
      window.removeEventListener("click", save, true);
      window.removeEventListener("keydown", save, true);
      window.removeEventListener("popstate", onPop);
      for (const e of userEvents) window.removeEventListener(e, onUser, true);
    };
  }, [mainRef, enabled]);
}
