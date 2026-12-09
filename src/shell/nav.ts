/** Navigation model shared by the Sidebar, Navbar title and MobileNav. Pure TS; routing is the consumer's. */
import type { ComponentType } from "react";
import type { Localized } from "../lib/localized";
import { isActionAllowed } from "../lib/actions";
export { loc, type Localized } from "../lib/localized";

export interface NavItem {
  /** Stable id (React key). */
  id: string;
  label: Localized;
  icon?: ComponentType<{ className?: string }>;
  /** Where the item navigates (handed to `onNavigate`). A parent's href is used when the rail is collapsed. */
  href?: string;
  children?: NavItem[];
  /** Hrefs under which this item must NOT read as active, even though they are nested under its href
   *  (a sibling owns that sub-tree) — Sear's `exclude`. */
  exclude?: string[];
  /** Run 1 (A-23): a section — the Sidebar shows its label as a (collapsible) heading over its `children` instead of an
   *  accordion row. MobileNav lists the children under it. */
  section?: boolean;
  /** 0.11.0 final acceptance (owner task §5.7 Global UI): not shown. */
  hidden?: boolean;
  /** 0.11.0 final acceptance: the effective visibility the host's boot gave (app / module / workspace access). With the
   *  key present only `true` shows the item (false / unknown ⇒ not in the Sidebar, MobileNav or page title); without it,
   *  unchanged. Hiding is UX only — the route must still be authorized by the server. */
  permitted?: boolean | null | "unknown";
}

/**
 * 0.11.0 final acceptance: the navigation tree as it may be drawn — hidden / unpermitted items removed (canonical rule,
 * src/lib/actions.ts), and a group or section left with no child and no own `href` removed (no empty heading or dead
 * row). Used by the Sidebar and MobileNav (desktop and phone draw the same tree).
 */
export function visibleNavItems(items: readonly NavItem[] | undefined): NavItem[] {
  const out: NavItem[] = [];
  for (const item of items ?? []) {
    if (!isActionAllowed(item)) continue;
    if (!item.children) { out.push(item); continue; }
    const children = visibleNavItems(item.children);
    if (!children.length && (!item.href || item.section)) continue;
    out.push(children.length === item.children.length && children.every((c, i) => c === item.children![i]) ? item : { ...item, children });
  }
  return out;
}

/** Exact match or nested under (`/a` is active for `/a/b`, not for `/ab`). */
export const pathMatches = (currentPath: string, href?: string): boolean =>
  !!href && (currentPath === href || currentPath.startsWith(href.endsWith("/") ? href : `${href}/`));

export type IsActive = (item: NavItem, currentPath: string) => boolean;

/** Default active rule (Sear's): own href or any descendant matches, unless an `exclude` path matches. */
export const defaultIsActive: IsActive = (item, currentPath) => {
  if (item.exclude?.some((ex) => pathMatches(currentPath, ex))) return false;
  return pathMatches(currentPath, item.href) || !!item.children?.some((c) => defaultIsActive(c, currentPath));
};

/** The deepest item whose href matches — the page title (Sear's TopBar rule). */
export function deepestActive(items: NavItem[], currentPath: string): NavItem | undefined {
  const flat: NavItem[] = [];
  const walk = (list: NavItem[]) => list.forEach((i) => { flat.push(i); if (i.children) walk(i.children); });
  walk(items);
  return flat
    .filter((i) => pathMatches(currentPath, i.href))
    .sort((a, b) => (b.href?.length ?? 0) - (a.href?.length ?? 0))[0];
}

/** The items from the top of the tree down to `target` (inclusive); empty when it is not in the tree. */
export function chainTo(items: NavItem[], target: NavItem | undefined): NavItem[] {
  if (!target) return [];
  for (const item of items) {
    if (item === target) return [item];
    const below = item.children ? chainTo(item.children, target) : [];
    if (below.length) return [item, ...below];
  }
  return [];
}

/**
 * 0.12.0-record.5 (dedup): where an item navigates — its own `href`, else the first `href` found depth-first in its
 * sub-tree. ONE rule for the Sidebar (collapsed rail) and MobileNav (bar and "More" rows); MobileNav used to look one
 * level down only, so a group whose only link was on a grandchild did nothing on a phone.
 */
export function navItemHref(item: NavItem): string | undefined {
  return item.href ?? item.children?.map(navItemHref).find(Boolean);
}
