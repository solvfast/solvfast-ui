/**
 * App switcher — Sear's sidebar dropdown (StudioShell.tsx `AppSwitcher`, baseline 7abc895-dirty): a "My Workspace"
 * sub-menu listing the workspace apps by section / group, a light/dark item, and an exit row.
 *
 * Changes from Sear (VENDORED.md): sections, links and logos come from the app (`sections`, no hard-coded
 * WORKSPACE_SECTIONS or /client-s-ia URLs); BUG FIX — the current app is matched by a stable `id`
 * (Sear compared display names, "Sayr Studio" vs "Sear Studio", so it never highlighted); strings are localized
 * (Sear's were English-only); the trigger is the package Button rather than an inlined copy of its classes.
 */
import * as React from "react";
import { ChevronDown, LayoutGrid } from "lucide-react";
import { Button } from "../primitives/button";
import { isModifiedClick } from "./navLink";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuSeparator,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "../primitives/dropdown-menu";
import { cn } from "../lib/cn";
import { isActionAllowed } from "../lib/actions";
import { useLocale } from "../theme/ThemeProvider";
import { ThemeChoiceItems } from "./ThemeChoice";
import { loc, type Localized } from "./nav";

export interface SwitcherApp {
  id: string;
  name: Localized;
  href: string;
  logoSrc?: string;
  /** 0.11.0 final acceptance: the boot's app access; with the key present only `true` lists the app (false / unknown ⇒
   *  not listed). Hiding is UX only — the app's routes stay server-authorized. */
  permitted?: boolean | null | "unknown";
  hidden?: boolean;
}
export interface SwitcherSection {
  title: Localized;
  items?: SwitcherApp[];
  groups?: { label: Localized; items: SwitcherApp[] }[];
}
export interface AppSwitcherProps {
  sections: SwitcherSection[];
  /** id of the app the user is in — highlighted in the list. */
  currentAppId?: string;
  /** The first row of the list (Sear: "My Workspace" → the workspace home). Omit to hide. */
  home?: { href: string; label?: Localized };
  /** The exit row at the bottom (Sear: "Back to My Workspace"). Omit to hide. */
  exit?: { href: string; label?: Localized; iconSrc?: string };
  /** Show the light/dark item (default true). */
  showThemeToggle?: boolean;
  onNavigate: (href: string) => void;
}

export function AppSwitcher({ sections: givenSections, currentAppId, home, exit, showThemeToggle = true, onNavigate }: AppSwitcherProps) {
  const { language, t } = useLocale();
  // 0.11.0 final acceptance: unpermitted / hidden apps are not listed, and a group or section left empty is not drawn
  // (no heading over nothing); with no app left there is no "My Workspace" sub-menu
  const sections = React.useMemo(() => givenSections.map((sec) => {
    const groups = sec.groups?.map((g) => ({ ...g, items: g.items.filter(isActionAllowed) })).filter((g) => g.items.length > 0);
    return { ...sec, items: sec.items?.filter(isActionAllowed), groups };
  }).filter((sec) => (sec.groups ? sec.groups.length > 0 : (sec.items?.length ?? 0) > 0)), [givenSections]);

  // nothing to offer at all: no trigger (no empty menu)
  const anything = sections.length > 0 || !!home || showThemeToggle || !!exit;
  // Run 1 A-25: each app is a link; a modified / middle click is the browser's (new tab), a plain one the app's.
  // 0.12.0-record.3 fix: the plain click navigates HERE. It used to call preventDefault() and leave the navigation to the
  // item's onSelect, but under `asChild` the link's onClick runs first and Radix's MenuItem skips onSelect for a click
  // whose default was prevented (composeEventHandlers' checkForDefaultPrevented), so a plain click did nothing. The menu
  // is controlled so the plain click can close it too. Enter / Space reach the same handler (Radix turns them into
  // click()); a middle click never fires `click` (auxclick), so the browser opens the href in a new tab.
  const [open, setOpen] = React.useState(false);
  const row = (app: SwitcherApp) => {
    const isCurrent = app.id === currentAppId;
    return (
      <DropdownMenuItem key={app.id} asChild className="gap-2.5" aria-current={isCurrent ? "true" : undefined}>
        <a href={app.href} onClick={(e) => {
          if (isModifiedClick(e)) return; // the browser's (new tab / window); Radix then closes the menu
          e.preventDefault();
          setOpen(false);
          onNavigate(app.href);
        }}>
          {app.logoSrc && <img src={app.logoSrc} alt="" className="h-[26px] w-[26px] shrink-0 object-contain" />}
          <span className={cn("text-start", isCurrent && "font-semibold text-primary")}>{loc(app.name, language)}</span>
        </a>
      </DropdownMenuItem>
    );
  };

  if (!anything) return null;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t("openMenu")} className="!rounded-lg text-muted-foreground hover:bg-muted">
          <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        {(sections.length > 0 || home) && <DropdownMenuSub>
          <DropdownMenuSubTrigger className="gap-2">
            <LayoutGrid className="size-4 text-muted-foreground" />
            {t("myWorkspace")}
          </DropdownMenuSubTrigger>
          {/* Portaled: DropdownMenuContent scrolls, and SubContent is not portaled by default. */}
          <DropdownMenuPortal>
            <DropdownMenuSubContent className="max-h-[82vh] w-[17rem] overflow-y-auto">
              {home && (
                <>
                  <DropdownMenuItem className="gap-2.5" onSelect={() => onNavigate(home.href)}>
                    <LayoutGrid className="size-4 text-primary" />
                    <span className="font-semibold">{home.label ? loc(home.label, language) : t("myWorkspace")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {sections.map((sec, i) => (
                <React.Fragment key={`${loc(sec.title, "en")}-${i}`}>
                  {i > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-[0.09em] text-primary">
                    {loc(sec.title, language)}
                  </DropdownMenuLabel>
                  {sec.groups
                    ? sec.groups.map((grp, gi) => (
                        <React.Fragment key={`${loc(grp.label, "en")}-${gi}`}>
                          {gi > 0 && <DropdownMenuSeparator />}
                          <DropdownMenuLabel className="text-[10px] font-medium uppercase tracking-[0.07em] text-muted-foreground">
                            {loc(grp.label, language)}
                          </DropdownMenuLabel>
                          {grp.items.map(row)}
                        </React.Fragment>
                      ))
                    : sec.items?.map(row)}
                </React.Fragment>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>}

        {/* 0.11.0 final acceptance (DEDUP L5): the Navbar's Light / Dark / Auto choice, not a second on/off toggle */}
        {showThemeToggle && <>{(sections.length > 0 || home) && <DropdownMenuSeparator />}<ThemeChoiceItems /></>}

        {exit && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="gap-2" onSelect={() => onNavigate(exit.href)}>
              {exit.iconSrc && <img src={exit.iconSrc} alt="" className="h-[18px] w-[18px] object-contain" />}
              {exit.label ? loc(exit.label, language) : t("backToWorkspace")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
