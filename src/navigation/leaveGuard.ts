/**
 * 0.12.0-record.3 (D) — leave guards for in-app navigation. A page with unsaved changes (a dirty record) registers a guard
 * while it is dirty; every navigation that goes through the package's adapter (`useNavigation()`, `useBackAction()`, the
 * shell's links and Back) asks the guards first. A guard that returns false has taken over: it shows its own question
 * (the DS `UnsavedChangesDialog`: Keep editing / Discard / Save and leave) and calls `proceed()` if the user leaves.
 *
 * Covered: navigations made through the NavigationAdapter (navigate / back) and AppShell's links; 0.12.0-rc.1 (acceptance
 * D2): also the browser's own Back / Forward under `createBrowserNavigationAdapter` (it holds the step and asks). NOT
 * covered: a router the app drives without the adapter (and `createRouterNavigationAdapter`, whose router follows popstate
 * itself) — the app's router blocker (`useUnsavedChangesBlocker`) covers those; a reload or tab close keeps the browser's
 * native prompt (`beforeunload`, which browsers require).
 */
import type { NavigationAdapter } from "./adapter";

/** Return true to let the navigation go now; false when the guard asks first and will call `proceed()` itself. */
export type LeaveGuard = (proceed: () => void) => boolean;

const guards = new Set<LeaveGuard>();

/** Register a guard (the latest registered asks first); returns the unregister function. */
export function addLeaveGuard(guard: LeaveGuard): () => void {
  guards.add(guard);
  return () => { guards.delete(guard); };
}

/** Run `go` now when no guard objects, else when the guard that took over calls `proceed`. */
export function runGuarded(go: () => void): void {
  const list = [...guards].reverse();
  const step = (i: number) => {
    if (i >= list.length) { go(); return; }
    if (list[i]!(() => step(i + 1))) step(i + 1);
  };
  step(0);
}

/** True while a guard is registered — a page that may ask before it is left (0.12.0-rc.1: a FrappeRecordPage keeps its
 *  guard while mounted and asks only when its form has unsaved changes; `runGuarded` tells whether anything is lost). */
export function hasLeaveGuards(): boolean {
  return guards.size > 0;
}

const isEditing = (el: Element | null | undefined): el is HTMLElement =>
  !!el && typeof (el as HTMLElement).blur === "function"
  && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

/** 0.12.0 final (acceptance: "leave guard registers late"): commit the field being typed in — fields write on blur (a text
 *  field otherwise 500 ms after typing stops) — so a guard deciding NOW sees the edit, whether or not the navigation
 *  itself moved the focus (a programmatic navigate, a link that takes no focus, a browser Back). */
export function commitEditing(): void {
  const active = typeof document === "undefined" ? null : document.activeElement;
  if (isEditing(active)) active.blur();
}

const wrapped = new WeakMap<NavigationAdapter, NavigationAdapter>();
/** The adapter with its navigate / back asking the leave guards first (same object per adapter). */
export function guardedAdapter(adapter: NavigationAdapter): NavigationAdapter {
  let g = wrapped.get(adapter);
  if (!g) {
    g = {
      getLocation: () => adapter.getLocation(),
      navigate: (href, opts) => runGuarded(() => adapter.navigate(href, opts)),
      back: () => runGuarded(() => adapter.back()),
      canGoBack: () => adapter.canGoBack(),
      subscribe: (l) => adapter.subscribe(l),
    };
    wrapped.set(adapter, g);
  }
  return g;
}
