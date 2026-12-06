import * as React from "react";
import { ArrowLeft, ArrowRight, ChevronDown, PanelBottomOpen } from "lucide-react";
import { cn } from "../lib/cn";
import { hasVisibleActions, visibleActions } from "../lib/actions";
import { useLocale } from "../theme/ThemeProvider";
import { Button } from "../primitives/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "../primitives/tabs";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../primitives/sheet";
import { useIsPhone } from "../theme/breakpoints";

/**
 * RecordPage — a record's details page as a layout: the toolbar (Back on the start side; Save, Actions and ⋯ on the
 * end side), then the 3 + 1 grid — the main column (the header card, then the tabs) and the right rail (`aside`, e.g. a
 * `RecordRail`). Its reference is the CRM record page (Deal / Lead / Contact / Organization / Ticket details), markup 1:1.
 *
 * Surfaces (`surface`): "glass" (default) sets `sf-record-page`, the record page's glass look (styles/src/sf-record-page.css,
 * shipped in glass.css — airy glass cards with 20px corners, in both themes, as the reference draws them); "plain" omits
 * it, so each component keeps its own surface. Presentational: routing, permissions and the save model are the host's
 * (`actions` takes them).
 */

type IconType = React.ComponentType<{ className?: string }>;

/** The record page's surfaces: "glass" (the default look) or "plain" (the components' own surfaces). */
export type RecordPageSurface = "glass" | "plain";

export interface RecordPageProps {
  /** "Back to <list>": the toolbar's start. */
  back?: { label: React.ReactNode; onClick: () => void; icon?: IconType };
  /** Above the toolbar (e.g. a "sample data" banner). */
  banner?: React.ReactNode;
  /** The toolbar's end: e.g. the page Save button, an Actions menu, the ⋯ menu. */
  actions?: React.ReactNode;
  /** The main column's first block (e.g. a `RecordHeaderCard variant="page"`). */
  header?: React.ReactNode;
  /** Rendered between the toolbar and the grid (dialogs, bridges — nothing visual). */
  between?: React.ReactNode;
  /** The right rail (e.g. `<RecordRail className="lg:col-span-1 lg:sticky lg:top-4 lg:self-start space-y-4" …/>`). */
  aside?: React.ReactNode;
  /** The main column after the header (e.g. the tabs). */
  children?: React.ReactNode;
  className?: string;
  /** "glass" (default): the record page's glass look (`sf-record-page`; needs glass.css). "plain": no record page
   *  surface styling — each component keeps its own surface classes. */
  surface?: RecordPageSurface;
  /** 0.11.0-rc.4 (R3): where `aside` goes below 768 px. "sheet" (default): behind a "Details" button in the toolbar, in a
   *  bottom sheet (the rail no longer sits under the whole form). "stack": under the main column (rc.3). */
  phoneAside?: "sheet" | "stack";
  /** The Details button's label and the sheet's title (default "Details" / "التفاصيل"). */
  asideLabel?: string;
}

/** 0.11.0-rc.4 (R3): the phone "Details" button that opens a record's rail in a bottom sheet. */
export function RecordAsideButton({ onClick, label, className, iconOnly = true }: { onClick: () => void; label?: string; className?: string; iconOnly?: boolean }) {
  const { t } = useLocale();
  const name = label ?? t("rlDetails");
  return (
    <Button type="button" variant="outline" size={iconOnly ? "icon-sm" : "sm"} className={cn("shrink-0 gap-1.5", className)} onClick={onClick}
      aria-label={iconOnly ? name : undefined} title={iconOnly ? name : undefined} data-record-aside-open="">
      <PanelBottomOpen className="h-4 w-4" aria-hidden />{iconOnly ? null : name}
    </Button>
  );
}

/** 0.11.0-rc.4 (R3): a record's rail (lifecycle, SLA, playbook, attachments, …) in a bottom sheet on phones. */
export function RecordAsideSheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (open: boolean) => void; title?: string; children: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="space-y-4 px-4" data-record-aside-sheet="">
        <SheetTitle className="text-base">{title ?? t("rlDetails")}</SheetTitle>
        <SheetDescription className="sr-only">{title ?? t("rlDetails")}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function RecordPage({ back, banner, actions, header, between, aside, children, className, surface = "glass", phoneAside = "sheet", asideLabel }: RecordPageProps) {
  const phone = useIsPhone();
  const [asideOpen, setAsideOpen] = React.useState(false);
  // R3: ONE tree at every width (the header, children and actions keep their place — nothing remounts when a phone
  // rotates past 768 px); on phones only the classes change, Back is an icon and the rail moves into a Details sheet.
  const asideInSheet = phone && !!aside && phoneAside === "sheet";
  return (
    <div className={cn(surface !== "plain" && "sf-record-page", phone ? "p-3 max-w-[1600px] mx-auto" : "p-4 md:p-6 max-w-[1600px] mx-auto", className)} data-record-page>
      {banner}
      <RecordToolbar back={back} actions={actions} className={phone ? "mb-3" : "mb-4"}
        details={asideInSheet ? <RecordAsideButton onClick={() => setAsideOpen(true)} label={asideLabel} /> : null} />
      {between}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        <div className="lg:col-span-3 min-w-0 space-y-5">
          {header}
          {children}
        </div>
        {asideInSheet ? null : aside}
      </div>
      {asideInSheet ? <RecordAsideSheet open={asideOpen} onOpenChange={setAsideOpen} title={asideLabel}>{aside}</RecordAsideSheet> : null}
    </div>
  );
}

export interface RecordToolbarProps {
  /** "Back to <list>": an icon button on phones (the label stays its accessible name and tooltip). */
  back?: RecordPageProps["back"];
  /** The end: Save, a status chip, Actions, ⋯ … On phones one row that scrolls sideways inside itself when it is wider
   *  than the screen (it never widens the page); put the least important items last. */
  actions?: React.ReactNode;
  /** Before the actions on phones (RecordPage: the Details button). */
  details?: React.ReactNode;
  /** After Back (e.g. a breadcrumb); hidden on phones. */
  start?: React.ReactNode;
  className?: string;
}

/**
 * 0.11.0-rc.4 (R3): the record page's toolbar on its own — Back on the start side, the actions on the end side — for apps
 * that draw their own record layout (RecordPage uses it). Desktop: rc.3 markup. Phones: one line, Back as an icon, the
 * actions in a row that scrolls inside itself, so a long Back label + Save + a status chip can never push the page wider
 * than the screen (RTL included).
 */
export function RecordToolbar({ back, actions, details, start, className }: RecordToolbarProps) {
  const { isRTL } = useLocale();
  const phone = useIsPhone();
  const BackIcon = back?.icon ?? (isRTL ? ArrowRight : ArrowLeft);
  const backName = typeof back?.label === "string" ? back.label : undefined;
  return (
    <div className={cn(phone ? "flex min-h-11 min-w-0 flex-nowrap items-center justify-between gap-1.5" : "flex items-center justify-between", className)} data-sf-header={phone ? "record-toolbar" : undefined}>
      {back ? (phone ? (
        <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" onClick={back.onClick} aria-label={backName} title={backName} data-header-back="">
          <BackIcon className="h-4 w-4" aria-hidden />{backName ? null : <span className="sr-only">{back.label}</span>}
        </Button>
      ) : (
        <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-brand-violet" onClick={back.onClick}>
          <BackIcon className="h-4 w-4" />{back.label}
        </Button>
      )) : <span />}
      {start && !phone ? start : null}
      <div className={phone ? "flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto [&>*]:shrink-0" : "flex items-center gap-2"} data-record-toolbar-actions={phone ? "" : undefined}>
        {details}
        {actions}
      </div>
    </div>
  );
}

export interface RecordQuickActionProps {
  icon: IconType;
  label: React.ReactNode;
  onClick?: () => void;
  /** `primary` = the secondary-filled pill (e.g. the record's main activity); default outline. */
  variant?: "ghost" | "primary";
  disabled?: boolean;
  className?: string;
}

/** A header quick action (Log Call, Note, …): an outline pill. */
export function RecordQuickAction({ icon: Icon, label, onClick, variant = "ghost", disabled, className }: RecordQuickActionProps) {
  return (
    <Button type="button" size="sm" variant={variant === "primary" ? "secondary" : "outline"} onClick={onClick} disabled={disabled}
      className={cn("h-8 gap-1.5 px-3 rounded-full text-xs font-medium", className)}>
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </Button>
  );
}

export interface RecordQuickActionMenuItem {
  label: React.ReactNode;
  icon?: IconType;
  /** The item icon's colour classes (default muted). */
  iconClassName?: string;
  onSelect: () => void;
  disabled?: boolean;
  /** 0.11.0: the effective permission — only `true` draws the item (`visibleActions`); leave it out when already resolved. */
  permitted?: boolean | null;
  hidden?: boolean;
}

export interface RecordQuickActionMenuProps {
  label: React.ReactNode;
  items: RecordQuickActionMenuItem[];
  /** `split` = an action with its variants (Meeting ▾: Schedule / Log; icon + label + small chevron);
   *  `more` = the "More ▾" overflow pill (label + chevron). */
  variant?: "split" | "more";
  icon?: IconType;
  /** The chevron glyph (default ChevronDown). */
  chevronIcon?: IconType;
  className?: string;
}

/** A header quick action with a menu: a split pill (e.g. Meeting ▾) or a More ▾ pill. */
export function RecordQuickActionMenu({ label, items: given, variant = "split", icon: Icon, chevronIcon: Chevron = ChevronDown, className }: RecordQuickActionMenuProps) {
  // 0.11.0 (owner task §5.2): unpermitted / hidden items are not drawn, and with none left neither is the pill
  const items = visibleActions(given);
  if (!hasVisibleActions(items)) return null;
  const trigger = variant === "more" ? (
    <Button type="button" size="sm" variant="outline" className={cn("h-8 gap-1 px-2.5 rounded-full text-xs font-medium", className)}>
      {label}<Chevron className="h-3.5 w-3.5" />
    </Button>
  ) : (
    <Button type="button" variant="outline" size="sm"
      className={cn(
        "inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors",
        "border border-border/70 bg-card/60 text-foreground/80 hover:border-brand-violet/30 hover:text-brand-violet hover:bg-brand-violet/5",
        className,
      )}>
      {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
      <span>{label}</span>
      <Chevron className="h-3 w-3 opacity-60" />
    </Button>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {items.map((it, i) => (
          <DropdownMenuItem key={i} disabled={it.disabled} onSelect={() => it.onSelect()}>
            {it.icon ? <it.icon className={cn("h-4 w-4 me-2", it.iconClassName ?? "text-muted-foreground")} /> : null}
            {it.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface RecordTab {
  value: string;
  /** The tab's label (a node: e.g. a label with a count). */
  label: React.ReactNode;
  icon?: IconType;
  /** Leave the tab out (e.g. a tab behind a feature flag). The host keeps `value` on a shown tab. */
  hidden?: boolean;
}

export interface RecordTabsProps {
  value: string;
  onValueChange: (value: string) => void;
  tabs: RecordTab[];
  /** "fill" (default): the tabs share the bar's width. "scroll": each tab keeps its content width (no truncation) and
   *  the bar scrolls horizontally when they don't fit (on a phone, or with many tabs); on a wide screen it still fills. */
  overflow?: "fill" | "scroll";
  /** The tab list's accessible name (e.g. "Activity sections"). */
  ariaLabel?: string;
  /** The panels (`TabsContent`), after the bar. */
  children?: React.ReactNode;
  className?: string;
}

/** The record page's full-width tab bar (About · History · Activities · …): equal tabs, an icon before each label. */
export function RecordTabs({ value, onValueChange, tabs, overflow = "fill", ariaLabel, children, className }: RecordTabsProps) {
  const scroll = overflow === "scroll";
  const list = (
    <TabsList className={scroll ? "flex w-full min-w-max" : "flex w-full"} aria-label={ariaLabel}>
      {tabs.filter((t) => !t.hidden).map((t) => (
        <TabsTrigger key={t.value} value={t.value} className={scroll ? "min-w-0 flex-1 gap-1.5 whitespace-nowrap" : "min-w-0 flex-1 gap-1.5"}>
          {t.icon ? <t.icon className="h-3.5 w-3.5" /> : null}{t.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
  return (
    <Tabs value={value} onValueChange={onValueChange} className={className}>
      {scroll ? <div className="w-full overflow-x-auto">{list}</div> : list}
      {children}
    </Tabs>
  );
}
