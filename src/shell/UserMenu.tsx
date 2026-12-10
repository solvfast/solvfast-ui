/**
 * User menu (0.7.0-dev.7) — the signed-in user's photo at the end of the top bar, as in Sayr and Frappe's Desk: the
 * photo, else the initials; it opens the name and email, "My Profile" and "Log out". The app passes the user and both
 * actions; the package fetches nothing.
 */
import * as React from "react";
import { LogOut, UserRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../primitives/avatar";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "../primitives/dropdown-menu";
import { cn } from "../lib/cn";
import { initials } from "../lib/initials";
import { useLocale } from "../theme/ThemeProvider";
import { loc, type Localized } from "../lib/localized";

/** 0.11.0-rc.3 (E-03): an app's own entry in the user menu, between My Profile and Log out. */
export interface ShellUserMenuItem {
  id: string;
  label: Localized;
  icon?: React.ComponentType<{ className?: string }>;
  onSelect?: () => void;
  /** A link (opens in this tab; Ctrl/⌘-click opens a new one). */
  href?: string;
  /** A checkbox entry (e.g. "Full width") when defined; `onSelect` toggles it. */
  checked?: boolean;
  /** A separator above this entry. */
  separatorBefore?: boolean;
}

export interface ShellUser {
  /** The user id, shown under the name (Frappe: the email). */
  name: string;
  fullName: string;
  /** Photo URL (Frappe's `user_image`); without one the initials show. */
  image?: string | null;
  onProfile: () => void;
  onLogout: () => void | Promise<void>;
  /** 0.11.0-rc.3 (E-03), opt-in: the app's entries (e.g. My Settings, Full width, Apps, Help) between My Profile and
   *  Log out. Labels per language (`{ en, ar }`). Only what the app passes — no Desk-only admin entry is added. */
  menuItems?: readonly ShellUserMenuItem[];
}

export interface UserMenuProps {
  user: ShellUser;
  /** Size classes for the avatar (default `h-8 w-8`, the top bar's button size). */
  className?: string;
}

/** Frappe's avatar initials: the first letter of the first two words. */
export function userInitials(fullName: string): string {
  return initials(fullName, { fallback: "" }); // 0.12.0 final: the one lib/initials.ts
}

export function UserMenu({ user, className }: UserMenuProps) {
  const { t, language } = useLocale();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t("account")} title={user.fullName}
          // 0.12.0-record.3: an icon button (32 px avatar, a 44 px hit area on touch; size-8 reserves the P0 spacing
          // when the avatar keeps its default size). `ms-1` only from md: below it the P0 spacing is the margin.
          className={cn("sf-icon-button relative md:ms-1 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !className && "size-8")}>
          <Avatar className={cn("h-8 w-8", className)}>
            {user.image && <AvatarImage src={user.image} alt="" className="object-cover" />}
            <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">{userInitials(user.fullName)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium text-foreground">{user.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{user.name}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="gap-2" onSelect={() => user.onProfile()}>
          <UserRound className="h-4 w-4 text-muted-foreground" />
          {t("myProfile")}
        </DropdownMenuItem>
        {(user.menuItems ?? []).map((it) => {
          const Icon = it.icon;
          const label = loc(it.label, language);
          const icon = Icon ? <Icon className="h-4 w-4 text-muted-foreground" aria-hidden /> : null;
          return (
            <React.Fragment key={it.id}>
              {it.separatorBefore ? <DropdownMenuSeparator /> : null}
              {it.checked !== undefined ? (
                <DropdownMenuCheckboxItem checked={it.checked} onCheckedChange={() => it.onSelect?.()} onSelect={(e) => e.preventDefault()} data-user-menu-item={it.id}>
                  <span className="inline-flex items-center gap-2">{icon}{label}</span>
                </DropdownMenuCheckboxItem>
              ) : it.href ? (
                <DropdownMenuItem asChild className="gap-2" data-user-menu-item={it.id}>
                  <a href={it.href} onClick={() => it.onSelect?.()}>{icon}{label}</a>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem className="gap-2" onSelect={() => it.onSelect?.()} data-user-menu-item={it.id}>{icon}{label}</DropdownMenuItem>
              )}
            </React.Fragment>
          );
        })}
        {user.menuItems?.length ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem className="gap-2 text-destructive focus:text-destructive" onSelect={() => { void user.onLogout(); }}>
          <LogOut className="h-4 w-4" />
          {t("logOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
