/**
 * App shell — Sear's StudioShell layout (sear_studio_app/StudioShell.tsx, baseline 7abc895-dirty): Sidebar + glass
 * top bar overlaying the content column + one scrolling <main> + mobile bottom navigation, on the `sf-app` surface
 * (flat background in light, Sear's aurora in dark).
 *
 * Everything app-specific is a prop: brand, navigation, routing (`currentPath` + `onNavigate`), switcher sections,
 * notifications, help, search. No router, no app data. The rail state persists under `collapsedStorageKey`
 * (Sear: "studio_sidebar_collapsed").
 * 0.3.0: a PageHeader inside the shell publishes its title to the top bar (Sear's one-title pattern); `mobile.primary`
 * picks the mobile bar's items. Neither changes anything when unused.
 */
import * as React from "react";
import { useLocale, useTheme } from "../theme/ThemeProvider";
import { ShellTitleContext, useShellTitleHost } from "../primitives/page-header";
import { MobileNav, type MobileNavProps } from "./MobileNav";
import { Navbar, type NavbarProps } from "./Navbar";
import { WorkspaceBackdrop } from "../theme/WorkspaceBackdrop";
import type { WorkspaceBackground } from "../theme/workspaceBackground";
import { Sidebar, type ShellBrand, type SidebarProps } from "./Sidebar";
import { chainTo, loc, titleItem, visibleNavItems, type IsActive, type Localized, type NavItem } from "./nav";
import { useIsPhone } from "../theme/breakpoints";
import { useHeaderBack, type HeaderAction, type HeaderBack } from "../primitives/header-actions";
import { ShellCrumbContext, useShellCrumbHost } from "../primitives/shell-crumb";
import { AssistantLauncher, useShellAssistant, type AssistantContext, type ShellAssistant } from "./AssistantLauncher";
import { runGuarded } from "../navigation/leaveGuard";
import { useListScrollRestoration } from "./scrollRestore";

export interface AppShellProps
  extends Pick<NavbarProps, "help" | "search" | "notifications" | "showLanguageToggle" | "showThemeToggle" | "actions" | "companyLogo" | "user"> {
  brand: ShellBrand;
  items: NavItem[];
  currentPath: string;
  onNavigate: (href: string, item?: NavItem) => void;
  isActive?: IsActive;
  /** Fixed page title (wins over everything); default: the title of a mounted `PageHeader`, else the label of the
   *  deepest menu item or `routes` entry the current path is (under), else the brand name. */
  title?: Localized;
  /** 0.12.0-record.5 (§7.7): the app's other known pages (same shape as `items`, drawn nowhere) — only to title a page
   *  the menu does not list for this user (e.g. a page outside the user's permission profile, opened by a link). Same
   *  visibility rule as `items`: a `hidden` / unpermitted entry names nothing. Default: none (the menu only). */
  routes?: readonly NavItem[];
  switcher?: SidebarProps["switcher"];
  /** Replaces the sidebar's navigation list. */
  sidebarBody?: React.ReactNode;
  /** Controlled rail state. Uncontrolled: `defaultCollapsed` + persistence under `collapsedStorageKey`. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** localStorage key for the rail state (default "sf-sidebar-collapsed"; `null` disables persistence). */
  collapsedStorageKey?: string | null;
  /** Mobile bottom-nav options (`primary`: the bar's items — see MobileNavProps). */
  mobile?: Pick<MobileNavProps, "maxItems" | "exit" | "primary">;
  /** 0.7.0-dev.7: a workspace background behind the sidebar and pages (over the dark aurora). Page roots stay clear. */
  background?: WorkspaceBackground;
  /** Run 1 (A-29, WCAG 2.4.2): the browser tab's title follows the page — default "{page title} · {brand}" (Desk
   *  page.js:747-764 / toolbar.js:71-74 set it per page); a function builds it; `false` leaves `document.title` alone.
   *  The previous title is restored when the shell unmounts. */
  documentTitle?: boolean | ((pageTitle: string, brand: string) => string);
  /** 0.11.0-rc.4 (R3), phones: the top bar's Back (in place of the logo) through the navigation contract — shown when a
   *  NavigationProvider reports an in-app entry behind this page, or when `fallbackHref` is set (e.g. a record's list);
   *  hidden otherwise. `false`: never. Tablet / desktop: unchanged (no Back in the bar). */
  back?: HeaderBack | false;
  /** 0.11.0-rc.4 (R3), phones: the page's main action, kept visible in the top bar. */
  primaryAction?: HeaderAction;
  /** 0.11.0-rc.4 (R3), phones: actions for the top bar's ⋯ menu (with the language and theme switches). */
  overflowActions?: readonly HeaderAction[];
  /** 0.11.0-dev.7: the site's assistant (floating button + side panel, `AssistantLauncher`). Default: the one the page
   *  boot announces, `window.__sf_boot.assistant`, so every app on the site shows it while the assistant is installed;
   *  `false` hides it. */
  assistant?: ShellAssistant | false;
  /** 0.13.0: the record the page shows, told to the assistant (`setAssistantRecord` does the same without AppShell). */
  assistantContext?: AssistantContext;
  /** 0.12.0 final (D5): Back / Forward to a list puts <main>'s scroll back where it was on that history entry (per
   *  URL, so per list state), once the list has rendered its rows; a fresh navigation never moves it, and any user
   *  scroll / input first cancels it. `false`: off (e.g. the app restores scroll itself). Default `true`. */
  restoreListScroll?: boolean;
  /** 0.11.0-dev.13: a breadcrumb trail before the top bar's title (Desk's breadcrumbs): the menu path to the page, each
   *  step a link (`onNavigate`), and a record page's own title last (`useShellCrumb`, e.g. `SayrRecordPage`). Desktop
   *  / tablet; phones keep their one-line bar — the trail's last step becomes the phone Back target when no in-app
   *  history entry is behind the page (and `back` is not `false`). Off by default. */
  breadcrumbs?: boolean;
  /** 0.12.0-record.5 (§7.6): the shell owns the page padding — its content is padded by the page gutter tokens
   *  (`--sf-page-px` / `--sf-page-py`: 12 px on phones, 24 px from 768 px), so a list, or a loading / error / 403 / empty
   *  state rendered as the page, gets the gutter without a wrapper of its own, and a `RecordPage` inside drops its own
   *  padding (never twice). Default `false`: each page pads itself, as before. */
  pagePadding?: boolean;
  children: React.ReactNode;
}

function readBool(key: string | null | undefined): boolean | undefined {
  if (!key) return undefined;
  try {
    const v = localStorage.getItem(key);
    return v === "1" ? true : v === "0" ? false : undefined;
  } catch {
    return undefined;
  }
}

export function AppShell({
  brand, items, routes, currentPath, onNavigate: navigateTo, isActive, title, switcher, sidebarBody,
  collapsed: collapsedProp, defaultCollapsed = false, onCollapsedChange, collapsedStorageKey = "sf-sidebar-collapsed",
  mobile, help, search, notifications, showLanguageToggle, showThemeToggle, actions, companyLogo, user, background, documentTitle = true,
  back = {}, primaryAction, overflowActions, assistant: assistantProp, assistantContext, breadcrumbs = false, pagePadding = false,
  restoreListScroll = true, children,
}: AppShellProps) {
  const phone = useIsPhone();
  // 0.12.0-rc.1 (acceptance D2): every shell link — sidebar, phone bottom nav, App Switcher, brand, breadcrumbs — asks
  // the leave guards first (a dirty record's Unsaved changes dialog), as the leave-guard contract says; the app's
  // `onNavigate` runs only when nothing would be lost or the user chose to leave
  const navRef = React.useRef(navigateTo);
  navRef.current = navigateTo;
  const onNavigate = React.useCallback((href: string, item?: NavItem) => runGuarded(() => navRef.current(href, item)), []);
  const backNav = useHeaderBack({ back });
  const { language, isRTL, t } = useLocale();
  const mainId = React.useId();
  const mainRef = React.useRef<HTMLElement>(null);
  useListScrollRestoration(mainRef, restoreListScroll);
  const { isDark } = useTheme();
  const [collapsedState, setCollapsedState] = React.useState<boolean>(() => readBool(collapsedStorageKey) ?? defaultCollapsed);
  const collapsed = collapsedProp ?? collapsedState;
  const setCollapsed = (next: boolean) => {
    if (collapsedProp === undefined) setCollapsedState(next);
    if (collapsedStorageKey) {
      try { localStorage.setItem(collapsedStorageKey, next ? "1" : "0"); } catch { /* ignore */ }
    }
    onCollapsedChange?.(next);
  };

  // 0.13.0: also found without a host app — `boot.assistant`, then `GET /api/method/sf_assistant` (AssistantLauncher v2)
  const assistant = useShellAssistant(assistantProp);
  const brandName = loc(brand.name, language);
  // 0.11.0 final acceptance: the page title / breadcrumb trail come from the VISIBLE tree only (no hidden module named)
  const shown = React.useMemo(() => visibleNavItems(items), [items]);
  // record.5 §7.7: a page the menu does not list is titled by its own route (`routes`) or the brand — never by a home /
  // base item it merely sits under (that read as "the first nav item"); the trail stays on the visible menu
  const named = React.useMemo(() => titleItem(shown, currentPath, routes), [shown, currentPath, routes]);
  const active = titleItem(shown, currentPath);
  const [publishedTitle, titleApiBase] = useShellTitleHost();
  // Run 1 G19: a PageHeader's node title (titleInShell) is portalled into the top bar's <h1>; while claimed, the
  // shell's own text is not shown (one title)
  const [titleSlot, setTitleSlot] = React.useState<HTMLElement | null>(null);
  const [claims, setClaims] = React.useState<string[]>([]);
  const titleApi = React.useMemo(() => ({
    ...titleApiBase, slot: titleSlot,
    claim: (id: string) => setClaims((c) => (c.includes(id) ? c : [...c, id])),
    release: (id: string) => setClaims((c) => c.filter((x) => x !== id)),
  }), [titleApiBase, titleSlot]);
  const [publishedCrumb, crumbApi] = useShellCrumbHost();
  const crumb = breadcrumbs && !title && publishedCrumb ? loc(publishedCrumb, language) : undefined;
  const pageTitle = title ? loc(title, language)
    : crumb ? crumb
    : publishedTitle ? loc(publishedTitle, language)
    : named ? loc(named.label, language) : brandName;
  // The menu path to the page; the page's own item is a step only when the title is something else (a record).
  const chain = breadcrumbs ? chainTo(shown, active) : [];
  const trail = (active && pageTitle !== loc(active.label, language) ? chain : chain.slice(0, -1)).map((item) => ({
    id: item.id, label: loc(item.label, language), onClick: item.href ? () => onNavigate(item.href!, item) : undefined,
  }));
  // Phones (merged rc.5 R3 + dev.13): no trail in the one-line bar; its last step (the page's parent) is Back's target
  // when the navigation contract has no in-app entry behind this page.
  const crumbBack = back !== false ? trail[trail.length - 1]?.onClick : undefined;

  // Run 1 A-29: the tab title follows the page; restored on unmount (the restore effect is declared first so it reads
  // the title from before the shell set it)
  const titleFn = typeof documentTitle === "function" ? documentTitle : null;
  React.useEffect(() => {
    if (documentTitle === false || typeof document === "undefined") return;
    const before = document.title;
    return () => { document.title = before; };
  }, [documentTitle === false]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (documentTitle === false || typeof document === "undefined") return;
    const next = titleFn ? titleFn(pageTitle, brandName) : pageTitle && pageTitle !== brandName ? `${pageTitle} · ${brandName}` : brandName;
    if (next) document.title = next;
  }, [documentTitle, titleFn, pageTitle, brandName]);

  return (
    <div className={`sf-app flex h-dvh w-full overflow-hidden bg-background text-foreground${background ? " relative isolate" : ""}`} dir={isRTL ? "rtl" : "ltr"} data-sf-app-shell="">
      {/* Behind everything in the shell's own stacking context: above its background (and the dark aurora), below the
          sidebar and pages. In dark the colours sit on the aurora instead of their own base, as on Sayr's home page. */}
      {background && <WorkspaceBackdrop bg={background} isDark={isDark} base={isDark ? "transparent" : undefined} className="-z-10" />}
      {/* Run 1 A-28 (WCAG 2.4.1): the first Tab stop (after the decorative backdrop, which takes no focus) skips the navigation; it focuses <main> without touching the URL
          (the app's router owns it) */}
      <a href={`#${mainId}`} onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }} data-skip-link=""
        className="sr-only focus:not-sr-only focus:absolute focus:start-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring">
        {t("skipToContent")}
      </a>
      <Sidebar
        brand={brand} items={items} body={sidebarBody} currentPath={currentPath} onNavigate={onNavigate}
        isActive={isActive} collapsed={collapsed} onCollapsedChange={setCollapsed} switcher={switcher}
      />

      {/* The glass header OVERLAYS the content column and <main> is the one scroller, so content passes under the
          blur. `pt-14` on the scroller keeps the first row below the 56px bar. 0.12.0-record.3: the root sets --sf-app-top
          (the bar) and --sf-app-bottom (the phone bottom nav, safe-area inset included, which `pb-16` alone missed). */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="absolute inset-x-0 top-0 z-50">
          <Navbar
            title={<><span ref={setTitleSlot} data-title-slot="" className="contents" />{claims.length ? null : pageTitle}</>} help={help} search={search} notifications={notifications}
            breadcrumbs={trail}
            showLanguageToggle={showLanguageToggle} showThemeToggle={showThemeToggle} actions={actions}
            companyLogo={companyLogo} user={user}
            back={phone ? (backNav.show ? { onClick: backNav.onClick, label: backNav.label } : crumbBack ? { onClick: crumbBack, label: backNav.label } : undefined) : undefined}
            titleText={claims.length ? undefined : pageTitle} primaryAction={primaryAction} overflowActions={overflowActions}
            logo={brand.logoSrc ? { src: brand.logoSrc, alt: brandName, onClick: brand.href ? () => onNavigate(brand.href!) : undefined } : undefined}
          />
        </div>
        <main ref={mainRef} id={mainId} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none overscroll-contain pt-14 pb-[var(--sf-app-bottom,4rem)] md:pb-0">
          <ShellTitleContext.Provider value={titleApi}>
            <ShellCrumbContext.Provider value={breadcrumbs ? crumbApi : null}>
              {pagePadding ? <div data-sf-page-padding="">{children}</div> : children}
            </ShellCrumbContext.Provider>
          </ShellTitleContext.Provider>
        </main>
      </div>

      <MobileNav
        items={items} currentPath={currentPath} onNavigate={onNavigate} isActive={isActive}
        brand={{ name: brand.name, logoSrc: brand.logoSrc }} exit={mobile?.exit} maxItems={mobile?.maxItems} primary={mobile?.primary}
      />
      {assistant && <AssistantLauncher assistant={assistant} context={assistantContext} />}
    </div>
  );
}
