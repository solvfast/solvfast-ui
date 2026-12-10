/**
 * Top bar — Sear's StudioShell `TopBar` (baseline 7abc895-dirty): airy glass pane, page title, a help slot, search,
 * notifications, language and theme toggles; the brand logo shows on mobile only (the sidebar holds it on desktop).
 *
 * Changes from Sear (VENDORED.md): title / help / search / notifications are props instead of Sear routes, its
 * HEADER_HELP map and its notification store; works without a provider (BUG FIX — Sear's TopBar crashed outside its
 * AppProvider); aria-labels localized (Sear's were English-only).
 *
 * P36c (owner decision 2, phones only): below `md` the pane padding is 12px (was 16px) and the icon buttons sit 2px
 * apart (was 4px) — 18px more for the page title at every phone width. Buttons keep the DS header size (icon-sm,
 * 32×32, ≥ WCAG 2.5.8's 24px); desktop (`md:px-6`, `md:gap-1`) is unchanged.
 */
import * as React from "react";
import { Globe, Monitor, Moon, Search, Sun, X } from "lucide-react";
import { useIsPhone } from "../theme/breakpoints";
import { BackButton, HeaderOverflowMenu, HeaderPrimaryButton, type HeaderAction } from "../primitives/header-actions";
import { Button } from "../primitives/button";
import { Input } from "../primitives/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuSeparator, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { visibleActions } from "../lib/actions";
import { useLocale, useTheme } from "../theme/ThemeProvider";
import { Breadcrumbs } from "./Breadcrumbs";
import { ThemeChoiceItems } from "./ThemeChoice";
import { NotificationPanel, type NotificationPanelProps } from "./NotificationPanel";
import { CompanyLogo, type CompanyLogoProps } from "./CompanyLogo";
import { UserMenu, type ShellUser } from "./UserMenu";

export interface NavbarSearch {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Enter pressed. */
  onSubmit?: (value: string) => void;
  placeholder?: string;
}

/**
 * P36b (additive): a search node that manages its own responsive layout — rendered at every width (a plain node is
 * wrapped in `hidden md:block`). E.g. `search={{ slot: <GlobalSearchBar … /> }}`: the bar on desktop, its icon on phones.
 */
export interface NavbarSearchSlot {
  slot: React.ReactNode;
}

export interface NavbarProps {
  title: React.ReactNode;
  /** 0.11.0-dev.13: the steps before the title (AppShell `breadcrumbs`); a step with `onClick` is a link. */
  breadcrumbs?: { id: string; label: string; onClick?: () => void }[];
  /** Shown next to the title (Sear: the page's "ⓘ Need help" affordance). */
  help?: React.ReactNode;
  /** Mobile-only brand logo (desktop shows it in the sidebar). */
  logo?: { src: string; alt: string; onClick?: () => void };
  /**
   * Search box. Pass an object with `onChange` and/or `onSubmit` to show the DS search field wired to them, a node (or
   * `{ slot }`) to replace it, or `false` to hide it. 0.12.0 final: with no handler (omitted, or an object with neither
   * `onChange` nor `onSubmit`) nothing is shown — the bar never presents a search box that does nothing.
   */
  search?: NavbarSearch | NavbarSearchSlot | React.ReactNode | false;
  /** Bell + panel props, a custom node, or `false` (default: hidden). */
  notifications?: NotificationPanelProps | React.ReactNode | false;
  showLanguageToggle?: boolean;
  /** The theme button. `true` (default) toggles light / dark, as before. 0.11.0-rc.1 (GAP-15 / E-07), opt-in:
   *  `"with-auto"` opens a menu — Light · Dark · Automatic (system), which follows the operating system. */
  showThemeToggle?: boolean | "with-auto";
  /** Extra controls after the built-in ones. */
  actions?: React.ReactNode;
  /** 0.7.0-dev.7: the customer's logo before the title, desktop only (phones show the app logo). */
  companyLogo?: CompanyLogoProps & { onClick?: () => void };
  /** 0.7.0-dev.7: the signed-in user's menu (photo, My Profile, Log out), last in the bar. */
  user?: ShellUser;
  /** 0.11.0-rc.4 (R3), phones: a Back button in place of the logo (AppShell wires it to the navigation contract). */
  back?: { onClick: () => void; label?: string };
  /** 0.11.0-rc.4 (R3): the page's plain-text title — the tooltip of the truncated phone title. */
  titleText?: string;
  /** 0.11.0-rc.4 (R3), phones: the page's main action, kept visible in the bar (icon-only when it has an icon). */
  primaryAction?: HeaderAction;
  /** 0.11.0-rc.4 (R3), phones: actions for the bar's ⋯ menu (the language and theme switches join them there). */
  overflowActions?: readonly HeaderAction[];
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !React.isValidElement(v) && !Array.isArray(v);
/** 0.12.0 final: the built-in search field is shown only when it is wired (an `onChange` or `onSubmit` handler). */
const wiredSearch = (search: NavbarProps["search"]): NavbarSearch | null =>
  isPlainObject(search) && !("slot" in search) && (typeof search.onChange === "function" || typeof search.onSubmit === "function")
    ? (search as NavbarSearch) : null;

export function Navbar(props: NavbarProps) {
  const phone = useIsPhone();
  return phone ? <PhoneNavbar {...props} /> : <DesktopNavbar {...props} />;
}

/**
 * R3 (TASK-2026-03241): the phone bar — one line, 44 px targets: [Back | logo] title (truncated, full title as tooltip
 * and in the heading) · search (an icon that expands into a field over the bar) · primary · bell · ⋯ (page actions,
 * language, theme) · user. Nothing wraps.
 */
function PhoneNavbar({
  title, help, logo, search, notifications = false, showLanguageToggle = true, showThemeToggle = true, actions, user,
  back, titleText, primaryAction, overflowActions,
}: NavbarProps) {
  const { t, toggleLanguage } = useLocale();
  const { isDark, toggleTheme } = useTheme();
  const [searching, setSearching] = React.useState(false);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const openerRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => { if (searching) searchRef.current?.focus(); }, [searching]);
  const closeSearch = () => { setSearching(false); requestAnimationFrame(() => openerRef.current?.focus()); };

  let searchEl: React.ReactNode = null;
  let searchBox: React.ReactNode = null;
  if (isPlainObject(search) && "slot" in search) {
    searchEl = (search as unknown as NavbarSearchSlot).slot; // the slot manages its own phone layout
  } else if (wiredSearch(search)) {
    const s = wiredSearch(search)!;
    const name = s.placeholder ?? t("search");
    searchEl = (
      <Button ref={openerRef} variant="ghost" size="icon-sm" className="!rounded-lg text-muted-foreground hover:bg-muted" aria-label={name}
        aria-expanded={searching} onClick={() => setSearching(true)} data-phone-search-open="">
        <Search className="h-4 w-4" aria-hidden />
      </Button>
    );
    if (searching) {
      searchBox = (
        <div className="absolute inset-0 z-10 flex items-center gap-1.5 px-3 sf-glass-pane sf-glass-pane--airy" data-phone-search="">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <Input ref={searchRef} type="search" placeholder={name} aria-label={name} value={s.value} defaultValue={s.defaultValue}
            onChange={s.onChange ? (e) => s.onChange!(e.target.value) : undefined}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); closeSearch(); }
              else if (e.key === "Enter" && s.onSubmit) s.onSubmit((e.target as HTMLInputElement).value);
            }}
            className="min-w-0 flex-1 border-none bg-muted/50 text-base focus-visible:ring-1 focus-visible:ring-ring" />
          <Button variant="ghost" size="icon-sm" className="!rounded-lg shrink-0" aria-label={t("rlSearchClose")} onClick={closeSearch}>
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      );
    }
  }

  let notificationsEl: React.ReactNode = null;
  if (isPlainObject(notifications) && Array.isArray((notifications as NotificationPanelProps).items)) {
    notificationsEl = <NotificationPanel {...(notifications as NotificationPanelProps)} />;
  } else if (notifications !== false) {
    notificationsEl = notifications as React.ReactNode;
  }

  const menu: HeaderAction[] = [...(overflowActions ?? [])];
  if (showLanguageToggle) menu.push({ id: "language", label: t("toggleLanguage"), icon: Globe, onSelect: toggleLanguage, separatorBefore: menu.length > 0 });
  // 0.12.0 final (dedup "Theme choice in Navbar overflow vs ThemeChoiceItems"): "with-auto" puts the one theme choice
  // (ThemeChoiceItems: radio items, checked = the preference) after the ⋯ items — was three plain items whose label carried a check mark.
  // Separator rule unchanged: a line only when app actions precede it and there is no language item.
  let themeChoice: React.ReactNode = null;
  if (showThemeToggle === "with-auto") {
    themeChoice = <>{visibleActions(menu).length > 0 && !showLanguageToggle ? <DropdownMenuSeparator /> : null}<ThemeChoiceItems /></>;
  } else if (showThemeToggle) {
    menu.push({ id: "theme", label: t("toggleTheme"), icon: isDark ? Sun : Moon, onSelect: toggleTheme, separatorBefore: menu.length > 0 && !showLanguageToggle });
  }

  return (
    <div className="sf-glass-pane sf-glass-pane--airy  sticky top-0 z-50 h-14 flex items-center gap-1 px-3" data-sf-header="shell">
      {back ? <BackButton onClick={back.onClick} label={back.label} /> : logo && (
        <button type="button" onClick={logo.onClick} aria-label={logo.alt} className="shrink-0 rounded-lg p-1.5 hover:opacity-80 transition-opacity" data-sf-touch="">
          <img src={logo.src} alt={logo.alt} className="h-8 w-8 object-contain" />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <h1 className="min-w-0 truncate text-base font-medium text-foreground" title={titleText}>{title}</h1>
        {help}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {searchEl}
        {primaryAction ? <HeaderPrimaryButton action={primaryAction} compact /> : null}
        {notificationsEl}
        {/* 0.12.0-record.3: the app's own controls get the standard compact slot (32 px visible, 44 px hit area on touch;
            sf-mobile.css). HeaderIconButton is the ready-made icon button for it. */}
        {actions ? <div className="contents" data-sf-header-slot="">{actions}</div> : null}
        <HeaderOverflowMenu actions={menu}>{themeChoice}</HeaderOverflowMenu>
        {user && <UserMenu user={user} />}
      </div>
      {searchBox}
    </div>
  );
}

function DesktopNavbar({
  title, breadcrumbs, help, logo, search, notifications = false, showLanguageToggle = true, showThemeToggle = true, actions,
  companyLogo, user,
}: NavbarProps) {
  const { t, toggleLanguage } = useLocale();
  const { isDark, toggleTheme, themePreference } = useTheme();

  let searchEl: React.ReactNode = null;
  if (isPlainObject(search) && "slot" in search) {
    searchEl = (search as unknown as NavbarSearchSlot).slot; // P36b search
  } else if (wiredSearch(search)) {
    const s = wiredSearch(search)!;
    searchEl = (
      <div className="relative hidden md:block">
        <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          placeholder={s.placeholder ?? t("search")}
          aria-label={s.placeholder ?? t("search")}
          value={s.value}
          defaultValue={s.defaultValue}
          onChange={s.onChange ? (e) => s.onChange!(e.target.value) : undefined}
          onKeyDown={s.onSubmit ? (e) => { if (e.key === "Enter") s.onSubmit!((e.target as HTMLInputElement).value); } : undefined}
          className=" w-48 ps-8 text-sm bg-muted/50 border-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>
    );
  } else if (search !== false && search !== undefined && !isPlainObject(search)) {
    searchEl = <div className="hidden md:block">{search as React.ReactNode}</div>;
  }

  let notificationsEl: React.ReactNode = null;
  if (isPlainObject(notifications) && Array.isArray((notifications as NotificationPanelProps).items)) {
    notificationsEl = <NotificationPanel {...(notifications as NotificationPanelProps)} />;
  } else if (notifications !== false) {
    notificationsEl = notifications as React.ReactNode;
  }

  return (
    <div className="sf-glass-pane sf-glass-pane--airy  sticky top-0 z-50 h-14 flex items-center justify-between px-3 md:px-6">
      <div className="flex items-center gap-2 min-w-0">
        {logo && (
          <button type="button" onClick={logo.onClick} aria-label={logo.alt} className="md:hidden shrink-0 hover:opacity-80 transition-opacity">
            <img src={logo.src} alt={logo.alt} className="h-8 w-8 object-contain" />
          </button>
        )}
        {companyLogo && (companyLogo.onClick ? (
          <button type="button" onClick={companyLogo.onClick} aria-label={companyLogo.alt || undefined} className="hidden md:block shrink-0 hover:opacity-80 transition-opacity">
            <CompanyLogo {...companyLogo} className={companyLogo.className ?? "h-7 max-w-[120px] me-1"} />
          </button>
        ) : (
          <CompanyLogo {...companyLogo} className={["hidden md:block shrink-0", companyLogo.className ?? "h-7 max-w-[120px] me-1"].join(" ")} />
        ))}
        {/* 0.11.0-dev.13 AppShell breadcrumbs, desktop / tablet only (phones: one line — the trail is the Back target) */}
        {breadcrumbs?.length ? (
          <Breadcrumbs trailing data-shell-breadcrumbs="" className="hidden md:block min-w-0 shrink-[2] [&_ol]:text-lg [&_ol]:sm:gap-1.5"
            items={breadcrumbs.map((c) => ({ id: c.id, label: c.label, onSelect: c.onClick }))} />
        ) : null}
        {/* 0.12.0-record.4: the trail and the title share the row and truncate only when they don't fit (the trail first,
            twice as fast); the trail's old `max-w-[50%]` of a content-sized row clipped it with room to spare */}
        <h1 className="min-w-0 text-lg font-medium text-foreground truncate">{title}</h1>
        {help}
      </div>
      <div className="flex items-center gap-0.5 md:gap-1">
        {searchEl}
        {notificationsEl}
        {showLanguageToggle && (
          <Button variant="ghost" size="icon-sm" onClick={toggleLanguage} className="!rounded-lg text-muted-foreground hover:bg-muted" aria-label={t("toggleLanguage")}>
            <Globe className="h-4 w-4" />
          </Button>
        )}
        {showThemeToggle === "with-auto" ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="!rounded-lg text-muted-foreground hover:bg-muted" aria-label={t("toggleTheme")} data-theme-menu="">
                {themePreference === "auto" ? <Monitor className="h-4 w-4" /> : isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <ThemeChoiceItems />
            </DropdownMenuContent>
          </DropdownMenu>
        ) : showThemeToggle && (
          <Button variant="ghost" size="icon-sm" onClick={toggleTheme} className="!rounded-lg text-muted-foreground hover:bg-muted" aria-label={t("toggleTheme")}>
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        )}
        {actions}
        {user && <UserMenu user={user} />}
      </div>
    </div>
  );
}
