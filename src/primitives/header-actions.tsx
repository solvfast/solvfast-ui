/**
 * Header building blocks for phones (0.11.0-rc.4, R3 TASK-2026-03241): the Back button (through the navigation contract,
 * `useBackAction`), structured header actions (one primary kept visible, the rest in an overflow ⋯ menu), and the
 * overflow menu itself. Used by PageHeader, RecordPage, Navbar / AppShell and FrappeFormView; exported for apps that
 * draw their own headers. Router-free: navigation goes through `@solvfast/ui`'s NavigationProvider (src/navigation).
 */
import * as React from "react";
import { ArrowLeft, ArrowRight, MoreHorizontal } from "lucide-react";
import { useBackAction, useNavigation } from "../navigation";
import { useLocale } from "../theme/ThemeProvider";
import { cn } from "../lib/cn";
import { isActionAllowed, visibleActions } from "../lib/actions";
import { Button, type ButtonProps } from "./button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./dropdown-menu";

type IconType = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** One header action. The host decides what it does (routing, permissions). */
export interface HeaderAction {
  /** Stable key (default: the label). */
  id?: string;
  label: string;
  onSelect: () => void;
  icon?: IconType;
  disabled?: boolean;
  /** Shown in the destructive colour (e.g. Delete). */
  destructive?: boolean;
  /** Start a new group in the overflow menu (a separator before it). */
  separatorBefore?: boolean;
  /** 0.11.0: not drawn at all (button, menu item and — when nothing else is left — the trigger). */
  hidden?: boolean;
  /** 0.11.0: the effective permission, when the host passes it through: only `true` draws the action; `false` or
   *  unknown (`null` / `undefined` set explicitly) hides it (fail closed). Leave the key out when already resolved. */
  permitted?: boolean | null;
}

/** Where the header's Back goes. `fallbackHref`: where Back leads when the app has no previous entry of its own
 *  (e.g. the list a record belongs to). */
export interface HeaderBack {
  fallbackHref?: string;
  /** The button's name (default "Back" / "رجوع"). */
  label?: string;
}

/**
 * Whether the header shows Back, and what it does:
 *  - `onBack` (the host navigates itself) → always shown;
 *  - else, under a NavigationProvider: shown when an in-app entry is behind this one (one history step) or a
 *    `fallbackHref` is given (replace to it);
 *  - without a provider: only with a `fallbackHref` (browser history adapter; never leaves the app's origin);
 *  - nothing → hidden.
 */
export function useHeaderBack({ onBack, back }: { onBack?: () => void; back?: HeaderBack | false }): { show: boolean; onClick: () => void; label?: string } {
  const nav = useNavigation();
  const fallbackHref = back ? back.fallbackHref : undefined;
  const action = useBackAction({ fallbackHref });
  if (onBack) return { show: true, onClick: onBack, label: back ? back.label : undefined };
  if (back === false || back === undefined) return { show: false, onClick: action.goBack };
  const show = (!!nav && action.canGoBack) || !!fallbackHref;
  return { show, onClick: action.goBack, label: back.label };
}

/**
 * The Back arrow button (points the reading direction's way back). 44 × 44 on a coarse pointer. The one Back icon button
 * (PageHeader, Navbar, the record toolbar on phones — dedup row 89). 0.12.0-record.5 (additive): `icon` replaces the
 * arrow; a `label` that is not a string is the button's screen-reader text (no tooltip).
 */
export function BackButton({ onClick, label, className, icon }: { onClick: () => void; label?: React.ReactNode; className?: string; icon?: React.ComponentType<{ className?: string }> }) {
  const { t, isRTL } = useLocale();
  const Icon = icon ?? (isRTL ? ArrowRight : ArrowLeft);
  const name = label === undefined || label === null ? t("back") : typeof label === "string" ? label : undefined;
  return (
    <Button type="button" variant="ghost" size="icon-sm" className={cn("shrink-0", className)} onClick={onClick} aria-label={name} title={name} data-header-back="">
      <Icon className="h-4 w-4" aria-hidden />{name === undefined ? <span className="sr-only">{label}</span> : null}
    </Button>
  );
}

/** 0.12.0-record.3: the standard icon button for an app's own top-bar / header controls (AppShell / Navbar `actions`,
 *  PageHeader slots): a ghost 32 px button (`size="icon-sm"`) with the icon-button hook, so on a touch screen it keeps a
 *  44 × 44 hit area without drawing a 44 px circle. `label` names it (aria-label and tooltip). */
export const HeaderIconButton = React.forwardRef<HTMLButtonElement, Omit<ButtonProps, "size" | "variant"> & { label: string }>(
  function HeaderIconButton({ label, className, children, type = "button", ...props }, ref) {
    return (
      <Button ref={ref} type={type} variant="ghost" size="icon-sm" className={cn("shrink-0 !rounded-lg text-muted-foreground hover:bg-muted", className)}
        aria-label={label} title={label} data-sf-header-icon="" {...props}>
        {children}
      </Button>
    );
  },
);

/** The ⋯ overflow menu of a header: its visible actions as menu items (`visibleActions`: hidden / unpermitted ones
 *  dropped) — nothing at all, not even the trigger, when none is visible. 0.12.0 final (additive): `children` — more
 *  menu content after the actions (e.g. the shell's theme radio items, ThemeChoiceItems); the menu shows with it. */
export function HeaderOverflowMenu({ actions: given, label, className, align = "end", children }: { actions: readonly HeaderAction[]; label?: string; className?: string; align?: "start" | "end"; children?: React.ReactNode }) {
  const { t } = useLocale();
  const actions = visibleActions(given);
  if (!actions.length && !children) return null;
  const name = label ?? t("rlMoreActions");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className={cn("shrink-0", className)} aria-label={name} title={name} data-header-overflow="">
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-[12rem]">
        {actions.map((a, i) => (
          <React.Fragment key={a.id ?? a.label}>
            {a.separatorBefore && i > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem disabled={a.disabled} onSelect={() => a.onSelect()} className={a.destructive ? "text-destructive focus:text-destructive" : undefined} data-header-action={a.id ?? a.label}>
              {a.icon ? <a.icon className="me-2 h-4 w-4" aria-hidden /> : null}{a.label}
            </DropdownMenuItem>
          </React.Fragment>
        ))}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A header's primary action as a button. `compact` (phones): icon only when it has an icon (the label is its name).
 *  Nothing when the action is hidden or not permitted. */
export function HeaderPrimaryButton({ action, compact }: { action: HeaderAction; compact?: boolean }) {
  if (!isActionAllowed(action)) return null;
  const Icon = action.icon;
  const iconOnly = compact && !!Icon;
  return (
    <Button type="button" size={iconOnly ? "icon-sm" : "sm"} variant={action.destructive ? "destructive" : "default"} disabled={action.disabled}
      onClick={() => action.onSelect()} aria-label={iconOnly ? action.label : undefined} title={iconOnly ? action.label : undefined}
      className={cn("shrink-0", !iconOnly && compact && "max-w-[9rem]")} data-header-primary="">
      {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      {iconOnly ? null : <span className="truncate">{action.label}</span>}
    </Button>
  );
}

/** Desktop: the secondary actions as outline buttons (the layout of earlier versions). */
export function HeaderSecondaryButtons({ actions: given }: { actions: readonly HeaderAction[] }) {
  const actions = visibleActions(given);
  if (!actions.length) return null;
  return (
    <>
      {actions.map((a) => (
        <Button key={a.id ?? a.label} type="button" size="sm" variant={a.destructive ? "destructive" : "outline"} disabled={a.disabled} onClick={() => a.onSelect()} data-header-action={a.id ?? a.label}>
          {a.icon ? <a.icon className="h-4 w-4" aria-hidden /> : null}{a.label}
        </Button>
      ))}
    </>
  );
}
