/**
 * Mobile bottom navigation — Sear's StudioShell `StudioMobileNav` (baseline 7abc895-dirty): the first leaves in an
 * airy-glass bottom bar plus "More", which opens a sheet with the rest and an exit row. Hidden from `md` up.
 *
 * Changes from Sear (VENDORED.md): items and routing from props; BUG FIX — Sear passed `side={isRTL ? "right" :
 * "left"}` to a Sheet whose sides are already logical (start/end), so in Arabic the sheet opened on the LEFT edge;
 * it now opens on the start edge in both directions (left in LTR, right in RTL) and slides in from that edge.
 * 0.3.0: `primary` — the app picks the bar's items (an app whose navigation is all groups, e.g. PMO's modules, otherwise
 * gets only "More"); "More" then lists the whole navigation tree. Without `primary`, unchanged.
 */
import * as React from "react";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../primitives/sheet";
import { useLocale } from "../theme/ThemeProvider";
import { NavTarget } from "./NavTarget";
import { deepestActive, defaultIsActive, loc, visibleNavItems, type IsActive, type Localized, type NavItem } from "./nav";

export interface MobileNavProps {
  items: NavItem[];
  currentPath: string;
  onNavigate: (href: string, item?: NavItem) => void;
  isActive?: IsActive;
  brand?: { name: Localized; logoSrc?: string };
  /** The exit row at the bottom of the "More" sheet. Omit to hide. */
  exit?: { href: string; label?: Localized };
  /** Leaves shown in the bar before "More" (default 4). */
  maxItems?: number;
  /** The bar's items, chosen by the app (still capped by `maxItems`); a group goes to its `href` or its first child's.
   *  With `primary`, "More" lists the FULL `items` tree, so everything reachable on desktop is reachable here.
   *  Omitted: the first top-level leaves fill the bar and "More" holds the rest — a group with its children (indented),
   *  so every child is reachable on a phone (Run 1 A-27; before, only the group's first child was). */
  primary?: NavItem[];
  /** The bar's landmark name (default "Main navigation", translated). */
  ariaLabel?: string;
}

export function MobileNav({ items: givenItems, currentPath, onNavigate, isActive = defaultIsActive, brand, exit, maxItems = 4, primary: givenPrimary, ariaLabel }: MobileNavProps) {
  const { language, t } = useLocale();
  // 0.11.0 final acceptance (owner task §6.14): the same visible tree as the Sidebar — hidden / unpermitted items and empty
  // groups never reach the bottom bar or the "More" sheet
  const items = React.useMemo(() => visibleNavItems(givenItems), [givenItems]);
  const chosen = React.useMemo(() => (givenPrimary ? visibleNavItems(givenPrimary) : undefined), [givenPrimary]);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const sheetId = React.useId();
  if (!items.length) return null;
  let primary: NavItem[];
  let overflow: { item: NavItem; depth: number }[];
  let overflowActive: boolean;
  if (chosen) {
    // The app's bar items; "More" holds the whole tree (each level indented).
    primary = chosen.slice(0, maxItems);
    overflow = [];
    const walk = (list: NavItem[], depth: number) => list.forEach((item) => { overflow.push({ item, depth }); if (item.children?.length) walk(item.children, depth + 1); });
    walk(items, 0);
    overflowActive = !primary.some((i) => isActive(i, currentPath)) && items.some((i) => isActive(i, currentPath));
  } else {
    // Leaves fill the bar; parents (items with children) always go to "More".
    const leaves = items.filter((i) => !i.children?.length);
    const parents = items.filter((i) => i.children?.length);
    primary = leaves.slice(0, maxItems);
    // Run 1 A-27: a group is listed with its whole sub-tree (indented), not as one row to its first child
    overflow = leaves.slice(maxItems).map((item) => ({ item, depth: 0 }));
    const walk = (list: NavItem[], depth: number) => list.forEach((item) => { overflow.push({ item, depth }); if (item.children?.length) walk(item.children, depth + 1); });
    walk(parents, 0);
    overflowActive = overflow.some(({ item, depth }) => depth === 0 && isActive(item, currentPath));
  }
  const hrefOf = (item: NavItem) => item.href ?? item.children?.find((c) => c.href)?.href;
  const go = (item: NavItem) => {
    setMoreOpen(false);
    const href = hrefOf(item);
    if (href) onNavigate(href, item);
  };
  const brandName = brand ? loc(brand.name, language) : "";

  return (
    <>
      <nav aria-label={ariaLabel ?? t("navMain")} className="sf-glass-pane sf-glass-pane--airy  !fixed inset-x-0 bottom-0 z-50 md:hidden pb-[env(safe-area-inset-bottom,6px)]">
        <div className="flex h-16 items-stretch justify-between gap-0.5 px-1">
          {primary.map((item) => {
            const active = isActive(item, currentPath);
            const Icon = item.icon;
            return (
              <NavTarget key={item.id} href={hrefOf(item)} onGo={() => go(item)} aria-current={active ? "page" : undefined}
                className={`flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 transition-colors ${active ? "text-brand-flame font-medium" : "text-muted-foreground"}`}>
                {Icon && <Icon className="h-5 w-5 shrink-0" />}
                <span className="max-w-full truncate text-[11px] leading-none">{loc(item.label, language)}</span>
              </NavTarget>
            );
          })}
          <button onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} aria-haspopup="dialog" aria-controls={moreOpen ? sheetId : undefined}
            className={`flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 transition-colors ${overflowActive ? "text-brand-flame font-medium" : "text-muted-foreground"}`}>
            <MoreHorizontal className="h-5 w-5 shrink-0" />
            <span className="text-[11px] leading-none">{t("more")}</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        {/* `side="left"` is the logical START edge (the Sheet uses start-0 and already slides from that edge in RTL).
            `sf-app` repeats the app scope on this portal, as Sear does with `sear-studio`. */}
        <SheetContent id={sheetId} side="left" className="sf-app flex w-72 flex-col pb-8 pt-4">
          <SheetTitle className="sr-only">{t("more")}</SheetTitle>
          <SheetDescription className="sr-only">{brandName}</SheetDescription>
          <div className="flex items-center gap-3 px-3 pb-3">
            {brand?.logoSrc && <img src={brand.logoSrc} alt="" className="h-9 w-9 object-contain shrink-0" />}
            <span className="text-base font-semibold leading-tight text-brand-violet">{brandName}</span>
          </div>
          <div className="h-px bg-border mb-2" />
          <div className="flex-1 space-y-1 overflow-y-auto">
            {overflow.map(({ item, depth }) => {
              // In the full tree (`primary` given) only the deepest matching row reads as current.
              // A group's rows (default mode) use the same rule, so a parent does not read as current beside its child.
              const tree = chosen || depth > 0 || !!item.children?.length;
              const active = tree ? item.id === deepestActive(items, currentPath)?.id : isActive(item, currentPath);
              const Icon = item.icon;
              return (
                <NavTarget key={item.id} href={hrefOf(item)} onGo={() => go(item)} aria-current={active ? "page" : undefined}
                  style={depth ? { paddingInlineStart: `${0.75 + depth * 1.25}rem` } : undefined}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-3 text-sm transition-colors ${active ? "bg-brand-flame/10 text-brand-flame font-medium" : "text-foreground hover:bg-muted"}`}>
                  {Icon && <Icon className="h-5 w-5 shrink-0" />}
                  <span>{loc(item.label, language)}</span>
                </NavTarget>
              );
            })}
          </div>
          {exit && (
            <>
              <div className="h-px bg-border my-2" />
              <button onClick={() => { setMoreOpen(false); onNavigate(exit.href); }}
                className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted">
                <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
                <span>{exit.label ? loc(exit.label, language) : t("backToWorkspace")}</span>
              </button>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
