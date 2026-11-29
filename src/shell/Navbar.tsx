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
import { Globe, Monitor, Moon, Search, Sun } from "lucide-react";
import { Button } from "../primitives/button";
import { Input } from "../primitives/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { useLocale, useTheme, type ThemePreference } from "../theme/ThemeProvider";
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
  /** Shown next to the title (Sear: the page's "ⓘ Need help" affordance). */
  help?: React.ReactNode;
  /** Mobile-only brand logo (desktop shows it in the sidebar). */
  logo?: { src: string; alt: string; onClick?: () => void };
  /**
   * Search box. Default: Sear's search input with no behaviour. Pass an object to make it controlled, a node to
   * replace it, or `false` to hide it.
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
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !React.isValidElement(v) && !Array.isArray(v);

export function Navbar({
  title, help, logo, search, notifications = false, showLanguageToggle = true, showThemeToggle = true, actions,
  companyLogo, user,
}: NavbarProps) {
  const { t, toggleLanguage } = useLocale();
  const { isDark, toggleTheme, themePreference, setThemePreference } = useTheme();

  let searchEl: React.ReactNode = null;
  if (isPlainObject(search) && "slot" in search) {
    searchEl = (search as unknown as NavbarSearchSlot).slot; // P36b search
  } else if (search === undefined || isPlainObject(search)) {
    const s = (search ?? {}) as NavbarSearch;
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
  } else if (search !== false) {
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
        <h1 className="text-lg font-medium text-foreground truncate">{title}</h1>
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
              <DropdownMenuRadioGroup value={themePreference} onValueChange={(v) => setThemePreference(v as ThemePreference)}>
                <DropdownMenuRadioItem value="light" data-theme-choice="light"><Sun className="me-2 h-4 w-4" aria-hidden />{t("themeLight")}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark" data-theme-choice="dark"><Moon className="me-2 h-4 w-4" aria-hidden />{t("themeDark")}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="auto" data-theme-choice="auto"><Monitor className="me-2 h-4 w-4" aria-hidden />{t("themeAuto")}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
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
